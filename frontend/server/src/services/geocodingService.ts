import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { HospitalModel } from '../models/Hospital.js';

export const geocodeAddress = async (address: string) => {
  const trimmedKey = env.TOMTOM_API_KEY?.trim() || null;

  if (trimmedKey) {
    try {
      const params = new URLSearchParams({ key: trimmedKey, limit: '1', countrySet: 'IN', language: 'en-US' });
      const endpoint = `https://api.tomtom.com/search/2/geocode/${encodeURIComponent(address)}.json?${params}`;
      const response = await fetch(endpoint);
      const payload = await response.json().catch(() => null) as {
        results?: Array<{ id?: string; address?: { freeformAddress?: string }; position?: { lat?: number; lon?: number } }>;
      } | null;

      if (response.ok && payload?.results?.length) {
        const result = payload.results[0]!;
        const location = result.position;
        if (typeof location?.lat === 'number' && typeof location.lon === 'number') {
          return {
            placeId: result.id ?? '',
            formattedAddress: result.address?.freeformAddress ?? address,
            latitude: location.lat,
            longitude: location.lon,
          };
        }
      }
    } catch {
      // Continue to local MongoDB facility fallback on network or DNS errors.
    }
  }

  // Search local hospitals before reporting an address lookup failure.
  const escaped = address.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(escaped, 'i');
  try {
    const match = await HospitalModel.findOne({
      $or: [{ name: regex }, { address: regex }, { city: regex }],
      latitude: { $exists: true, $ne: null },
      longitude: { $exists: true, $ne: null },
    }).lean();

    if (match && typeof match.latitude === 'number' && typeof match.longitude === 'number') {
      return {
        placeId: match._id.toString(),
        formattedAddress: [match.name, match.address, match.city].filter(Boolean).join(', '),
        latitude: match.latitude,
        longitude: match.longitude,
      };
    }
  } catch {
    // Continue to error throw if lookup fails
  }

  if (!trimmedKey) {
    throw new AppError('MAPS_API_KEY_MISSING', 'Server-side TomTom API key is not configured and no local facility matched that address', 503);
  }

  throw new AppError('GEOCODING_FAILED', 'No location was found for that address', 404);
};

export const reverseGeocodeCoordinates = async (latitude: number, longitude: number) => {
  const key = env.TOMTOM_API_KEY?.trim();
  if (!key) throw new AppError('MAPS_API_KEY_MISSING', 'Pickup address lookup is not configured.', 503);

  try {
    const params = new URLSearchParams({ key, language: 'en-US' });
    const endpoint = `https://api.tomtom.com/search/2/reverseGeocode/${latitude},${longitude}.json?${params}`;
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(6000) });
    const payload = await response.json().catch(() => null) as {
      addresses?: Array<{ address?: { freeformAddress?: string } }>;
    } | null;
    const address = payload?.addresses?.[0]?.address?.freeformAddress?.trim();

    if (!response.ok || !address) {
      throw new AppError('REVERSE_GEOCODING_FAILED', 'No street address could be found for this pickup location.', 404);
    }

    return { formattedAddress: address };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError('REVERSE_GEOCODING_UNAVAILABLE', 'Pickup address lookup is temporarily unavailable.', 503);
  }
};