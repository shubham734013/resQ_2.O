import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { authenticatedFetch, API_BASE_URL } from '../services/apiConfig';
import {
  enqueueOfflineEvent,
  listQueuedEvents,
  removeQueuedEvent,
  updateQueuedEventRetry,
} from '../services/driverOfflineStore';

export interface ReliableGpsFix {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  headingDegrees?: number;
  speedMps?: number;
  timestamp: number;
  isSimulated: boolean;
}

export type GpsFreshness = 'FRESH' | 'STALE' | 'UNAVAILABLE';

const JAIPUR_DEMO_BASE = {
  latitude: 26.8950,
  longitude: 75.8020,
  accuracyMeters: 10,
};

const isWithinDemoArea = (lat: number, lng: number) =>
  Math.abs(lat - JAIPUR_DEMO_BASE.latitude) < 0.9 && Math.abs(lng - JAIPUR_DEMO_BASE.longitude) < 0.9;

const isValidCoordinate = (lat: number, lng: number) =>
  Number.isFinite(lat) && lat >= -90 && lat <= 90 && Number.isFinite(lng) && lng >= -180 && lng <= 180;

export function useReliableDriverGps(enabled: boolean) {
  const [fix, setFix] = useState<ReliableGpsFix | null>(null);
  const [freshnessOverride, setFreshnessOverride] = useState<GpsFreshness | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [online, setOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [pendingCount, setPendingCount] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const lastSentAtRef = useRef(0);

  const flushQueue = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const queued = await listQueuedEvents();
    setPendingCount(queued.length);
    const now = Date.now();
    for (const item of queued) {
      if (item.nextRetryAt > now) continue;
      try {
        const res = await authenticatedFetch(`${API_BASE_URL}${item.endpoint}`, {
          method: item.method,
          headers: {
            'Content-Type': 'application/json',
            'X-Idempotency-Key': item.idempotencyKey,
          },
          body: item.body ? JSON.stringify(item.body) : undefined,
        });
        if (res.ok || (res.status >= 400 && res.status < 500)) {
          await removeQueuedEvent(item.id);
          setLastSyncedAt(new Date().toISOString());
        } else {
          await updateQueuedEventRetry(item);
        }
      } catch {
        await updateQueuedEventRetry(item);
      }
    }
    const remaining = await listQueuedEvents();
    setPendingCount(remaining.length);
  }, []);

  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      void flushQueue();
    };
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    const initTimer = window.setTimeout(() => {
      void flushQueue();
    }, 0);
    const interval = window.setInterval(() => {
      void flushQueue();
    }, 10000);
    return () => {
      window.clearTimeout(initTimer);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.clearInterval(interval);
    };
  }, [flushQueue]);

  useEffect(() => {
    if (!fix) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 3000);
    return () => window.clearInterval(timer);
  }, [fix]);

  const freshness: GpsFreshness = useMemo(() => {
    if (freshnessOverride) return freshnessOverride;
    if (!fix) return 'UNAVAILABLE';
    return nowMs - fix.timestamp <= 15000 ? 'FRESH' : 'STALE';
  }, [fix, freshnessOverride, nowMs]);

  useEffect(() => {
    if (!enabled) return;

    const pushFix = async (nextFix: ReliableGpsFix) => {
      setFix(nextFix);
      setFreshnessOverride(null);
      setNowMs(Date.now());
      setGpsError(null);
      const minInterval = nextFix.speedMps && nextFix.speedMps > 5 ? 3000 : 5000;
      if (Date.now() - lastSentAtRef.current < minInterval) return;
      lastSentAtRef.current = Date.now();
      const body = {
        latitude: nextFix.latitude,
        longitude: nextFix.longitude,
        accuracy: nextFix.accuracyMeters,
        timestamp: nextFix.timestamp,
      };
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        await enqueueOfflineEvent({
          type: 'LOCATION_UPDATE',
          endpoint: '/ambulance-driver/location',
          method: 'PATCH',
          body,
        });
        const q = await listQueuedEvents();
        setPendingCount(q.length);
        return;
      }
      try {
        const res = await authenticatedFetch(`${API_BASE_URL}/ambulance-driver/location`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (res.ok) {
          setLastSyncedAt(new Date().toISOString());
        }
      } catch {
        await enqueueOfflineEvent({
          type: 'LOCATION_UPDATE',
          endpoint: '/ambulance-driver/location',
          method: 'PATCH',
          body,
        });
        const q = await listQueuedEvents();
        setPendingCount(q.length);
      }
    };

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const unavailableTimer = window.setTimeout(() => {
        if (!import.meta.env.PROD) {
          void pushFix({ ...JAIPUR_DEMO_BASE, timestamp: Date.now(), isSimulated: true });
        } else {
          setGpsError('Device geolocation is unavailable.');
          setFreshnessOverride('UNAVAILABLE');
        }
      }, 0);
      return () => window.clearTimeout(unavailableTimer);
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy, heading, speed } = pos.coords;
        if (!isValidCoordinate(latitude, longitude)) {
          setGpsError('Invalid GPS fix ignored.');
          return;
        }
        // Strictly isolate JAIPUR_DEMO_BASE from production builds
        if (!import.meta.env.PROD && !isWithinDemoArea(latitude, longitude)) {
          void pushFix({
            ...JAIPUR_DEMO_BASE,
            timestamp: Date.now(),
            isSimulated: true,
          });
          return;
        }
        void pushFix({
          latitude,
          longitude,
          accuracyMeters: Math.min(1000, Math.max(0, accuracy || 15)),
          headingDegrees: typeof heading === 'number' && Number.isFinite(heading) ? heading : undefined,
          speedMps: typeof speed === 'number' && Number.isFinite(speed) ? speed : undefined,
          timestamp: pos.timestamp || Date.now(),
          isSimulated: false,
        });
      },
      (err) => {
        if (!import.meta.env.PROD) {
          void pushFix({ ...JAIPUR_DEMO_BASE, timestamp: Date.now(), isSimulated: true });
        } else {
          setGpsError(err.message || 'Location access unavailable.');
          setFreshnessOverride('UNAVAILABLE');
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 3000,
        timeout: 10000,
      },
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [enabled]);

  return {
    fix,
    freshness,
    online,
    pendingCount,
    lastSyncedAt,
    gpsError,
    flushQueue,
  };
}
