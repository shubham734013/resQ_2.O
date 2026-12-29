import { useQuery } from '@tanstack/react-query';
import { mapsApi } from '../services/mapsApi';

interface PickupCoordinates {
  latitude: number | null;
  longitude: number | null;
  label?: string | null;
}

const GENERIC_PICKUP_LABELS = new Set([
  'current location',
  'map pin location',
  'pickup location',
  'confirmed pickup location',
  'emergency location',
  'pickup location shared',
  'jaipur, rajasthan',
  'location unavailable',
]);

export const isGenericPickupLabel = (label: string) => {
  const normalized = label.trim().toLowerCase();
  return GENERIC_PICKUP_LABELS.has(normalized) || /^-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?$/.test(normalized);
};

export const usePickupAddress = (
  pickup: PickupCoordinates | null | undefined,
  forceLookup = false,
) => {
  const label = pickup?.label?.trim() ?? '';
  const latitude = pickup?.latitude ?? null;
  const longitude = pickup?.longitude ?? null;
  const needsLookup = forceLookup || !label || isGenericPickupLabel(label);
  const hasCoordinates =
    typeof latitude === 'number' &&
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    typeof longitude === 'number' &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180;

  const reverseGeocode = useQuery({
    queryKey: ['pickup-address', latitude, longitude],
    queryFn: () => {
      if (typeof latitude !== 'number' || typeof longitude !== 'number') {
        throw new Error('Pickup coordinates are unavailable.');
      }
      return mapsApi.reverseGeocode(latitude, longitude);
    },
    enabled: needsLookup && hasCoordinates,
    staleTime: 24 * 60 * 60 * 1000,
    retry: 1,
  });

  const address = reverseGeocode.data?.formattedAddress
    ?? (needsLookup
      ? reverseGeocode.isError || !hasCoordinates
        ? 'Pickup address unavailable'
        : 'Finding nearby address…'
      : label);

  return {
    address,
    isLoading: needsLookup && reverseGeocode.isLoading,
    isError: needsLookup && reverseGeocode.isError,
  };
};
