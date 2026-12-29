const DB_NAME = 'resq_driver_offline';
const DB_VERSION = 1;
const QUEUE_STORE = 'pending_events';
const TRIP_CACHE_STORE = 'active_trip_cache';
const TRIP_CACHE_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours max local retention for minimized trip data

export interface OfflineQueuedEvent {
  id: string;
  idempotencyKey: string;
  type: 'LOCATION_UPDATE' | 'TRIP_ACTION' | 'MESSAGE';
  endpoint: string;
  method: 'POST' | 'PATCH';
  body?: unknown;
  createdAt: string;
  attempts: number;
  nextRetryAt: number;
}

export interface CachedActiveTrip {
  key: 'current';
  tripId: string;
  emergencyRequestId: string;
  requestCode?: string;
  status: string;
  hospitalName?: string;
  cachedAt: number;
  expiresAt: number;
}

const openDb = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(QUEUE_STORE)) {
        db.createObjectStore(QUEUE_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(TRIP_CACHE_STORE)) {
        db.createObjectStore(TRIP_CACHE_STORE, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });

export const enqueueOfflineEvent = async (
  event: Omit<OfflineQueuedEvent, 'id' | 'idempotencyKey' | 'createdAt' | 'attempts' | 'nextRetryAt'>,
): Promise<OfflineQueuedEvent> => {
  const item: OfflineQueuedEvent = {
    ...event,
    id: crypto.randomUUID(),
    idempotencyKey: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    attempts: 0,
    nextRetryAt: Date.now(),
  };
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(QUEUE_STORE, 'readwrite');
      tx.objectStore(QUEUE_STORE).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback gracefully if IndexedDB is blocked in private browsing
  }
  return item;
};

export const listQueuedEvents = async (): Promise<OfflineQueuedEvent[]> => {
  try {
    const db = await openDb();
    return await new Promise<OfflineQueuedEvent[]>((resolve, reject) => {
      const tx = db.transaction(QUEUE_STORE, 'readonly');
      const req = tx.objectStore(QUEUE_STORE).getAll();
      req.onsuccess = () => resolve((req.result as OfflineQueuedEvent[]) ?? []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
};

export const removeQueuedEvent = async (id: string): Promise<void> => {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(QUEUE_STORE, 'readwrite');
      tx.objectStore(QUEUE_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore cleanup failures
  }
};

export const updateQueuedEventRetry = async (item: OfflineQueuedEvent): Promise<void> => {
  const attempts = item.attempts + 1;
  const backoffMs = Math.min(60_000, 1000 * Math.pow(2, attempts));
  const updated: OfflineQueuedEvent = {
    ...item,
    attempts,
    nextRetryAt: Date.now() + backoffMs,
  };
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(QUEUE_STORE, 'readwrite');
      tx.objectStore(QUEUE_STORE).put(updated);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
};

export const cacheActiveTripSummary = async (
  trip: Omit<CachedActiveTrip, 'key' | 'cachedAt' | 'expiresAt'>,
): Promise<void> => {
  const now = Date.now();
  const entry: CachedActiveTrip = {
    ...trip,
    key: 'current',
    cachedAt: now,
    expiresAt: now + TRIP_CACHE_TTL_MS,
  };
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(TRIP_CACHE_STORE, 'readwrite');
      tx.objectStore(TRIP_CACHE_STORE).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
};

export const getCachedActiveTripSummary = async (): Promise<CachedActiveTrip | null> => {
  try {
    const db = await openDb();
    const record = await new Promise<CachedActiveTrip | undefined>((resolve, reject) => {
      const tx = db.transaction(TRIP_CACHE_STORE, 'readonly');
      const req = tx.objectStore(TRIP_CACHE_STORE).get('current');
      req.onsuccess = () => resolve(req.result as CachedActiveTrip | undefined);
      req.onerror = () => reject(req.error);
    });
    if (!record || record.expiresAt <= Date.now()) {
      await clearCachedActiveTripSummary();
      return null;
    }
    return record;
  } catch {
    return null;
  }
};

export const clearCachedActiveTripSummary = async (): Promise<void> => {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(TRIP_CACHE_STORE, 'readwrite');
      tx.objectStore(TRIP_CACHE_STORE).delete('current');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
};
