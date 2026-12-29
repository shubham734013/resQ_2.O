import { useCallback, useEffect, useState } from 'react';
import type { GeoPoint, LocationPermissionState, LocationState } from '../types/maps';

const errorMessage = (error: GeolocationPositionError): string => {
  if (error.code === error.PERMISSION_DENIED) return 'LOCATION_PERMISSION_DENIED';
  if (error.code === error.POSITION_UNAVAILABLE) return 'LOCATION_UNAVAILABLE';
  if (error.code === error.TIMEOUT) return 'LOCATION_TIMEOUT';
  return 'LOCATION_UNAVAILABLE';
};

const readPermission = async (): Promise<LocationPermissionState> => {
  if (!navigator.geolocation) return 'unsupported';
  if (!('permissions' in navigator)) return 'unknown';
  try {
    const result = await navigator.permissions.query({ name: 'geolocation' });
    return result.state as LocationPermissionState;
  } catch {
    return 'unknown';
  }
};

interface SharedLocSnapshot {
  location: GeoPoint | null;
  loading: boolean;
  permissionState: LocationPermissionState;
  error: string | null;
}

let snapshot: SharedLocSnapshot = {
  location: null,
  loading: false,
  permissionState: 'unknown',
  error: null,
};
const listeners = new Set<(next: SharedLocSnapshot) => void>();
let watchId: number | null = null;
let initialized = false;

const notify = (patch: Partial<SharedLocSnapshot>) => {
  snapshot = { ...snapshot, ...patch };
  for (const listener of listeners) listener(snapshot);
};

const startWatchingIfPermitted = async () => {
  if (initialized) return;
  initialized = true;
  const state = await readPermission();
  notify({ permissionState: state });
  if (state === 'granted' && navigator.geolocation && watchId === null) {
    watchId = navigator.geolocation.watchPosition(
      (position) => {
        notify({
          location: {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracyMeters: position.coords.accuracy,
            timestamp: position.timestamp,
          },
          permissionState: 'granted',
          loading: false,
        });
      },
      (positionError) => {
        notify({
          error: errorMessage(positionError),
          permissionState: positionError.code === positionError.PERMISSION_DENIED ? 'denied' : 'unknown',
          loading: false,
        });
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 15_000 },
    );
  }
};

const triggerRefresh = () => {
  if (!navigator.geolocation) {
    notify({
      permissionState: 'unsupported',
      error: 'Your browser does not support location services.',
    });
    return;
  }
  notify({ loading: true, error: null });
  navigator.geolocation.getCurrentPosition(
    (position) => {
      notify({
        location: {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyMeters: position.coords.accuracy,
          timestamp: position.timestamp,
        },
        permissionState: 'granted',
        loading: false,
      });
    },
    (positionError) => {
      notify({
        error: errorMessage(positionError),
        permissionState: positionError.code === positionError.PERMISSION_DENIED ? 'denied' : 'unknown',
        loading: false,
      });
    },
    { enableHighAccuracy: true, maximumAge: 60_000, timeout: 10_000 },
  );
};

export function useCurrentLocation(): LocationState {
  const [localState, setLocalState] = useState<SharedLocSnapshot>(() => snapshot);

  useEffect(() => {
    listeners.add(setLocalState);
    const timer = window.setTimeout(() => {
      void startWatchingIfPermitted();
    }, 300);
    return () => {
      window.clearTimeout(timer);
      listeners.delete(setLocalState);
      if (listeners.size === 0 && watchId !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
        initialized = false;
      }
    };
  }, []);

  const refreshLocation = useCallback(() => {
    triggerRefresh();
  }, []);

  return {
    location: localState.location,
    loading: localState.loading,
    permissionState: localState.permissionState,
    error: localState.error,
    refreshLocation,
  };
}