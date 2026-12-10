import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { HospitalModel } from '../models/Hospital.js';

export const searchTomTomPlaces = async (query: string) => {
  const trimmedKey = env.TOMTOM_API_KEY?.trim() || null;

  if (trimmedKey) {
    try {
      const params = new URLSearchParams({ key: trimmedKey, limit: '8', countrySet: 'IN', language: 'en-US' });
      const response = await fetch(`https://api.tomtom.com/search/2/search/${encodeURIComponent(query)}.json?${params}`);

      if (response.ok) {
        const payload = await response.json().catch(() => null) as {
          results?: Array<{ id?: string; poi?: { name?: string }; address?: { freeformAddress?: string }; position?: { lat?: number; lon?: number } }>;
        } | null;
        const tomTomItems = (payload?.results ?? []).flatMap((place) => {
          const latitude = place.position?.lat;
          const longitude = place.position?.lon;
          if (!place.id || typeof latitude !== 'number' || typeof longitude !== 'number') return [];
          return [{
            id: place.id,
            displayName: place.poi?.name ?? 'Place',
            formattedAddress: place.address?.freeformAddress ?? '',
            location: { latitude, longitude },
          }];
        });
        if (tomTomItems.length > 0) {
          return tomTomItems;
        }
      }
    } catch {
      // Continue to local MongoDB facility fallback on network or DNS errors.
    }
  }

  // Fallback: search healthcare facilities in MongoDB matching the query
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(escaped, 'i');
  try {
    const matchingHospitals = await HospitalModel.find({
      $or: [
        { name: regex },
        { address: regex },
        { city: regex },
        { hospitalType: regex },
      ],
      latitude: { $exists: true, $ne: null },
      longitude: { $exists: true, $ne: null },
    }).limit(8).lean();

    if (matchingHospitals.length > 0) {
      return matchingHospitals.map((h) => ({
        id: h._id.toString(),
        displayName: h.name,
        formattedAddress: [h.address, h.city, h.state].filter(Boolean).join(', ') || h.name,
        location: { latitude: h.latitude!, longitude: h.longitude! },
      }));
    }
  } catch {
    // If database search also fails and no API key configured, report configuration error.
  }

  if (!trimmedKey) {
    throw new AppError('PLACES_API_KEY_MISSING', 'Server-side TomTom API key is not configured and no local facilities match the query', 503);
  }

  return [];
};

