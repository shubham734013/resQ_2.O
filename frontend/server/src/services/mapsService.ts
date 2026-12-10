import { AppError } from '../utils/AppError.js';
import { env } from '../config/env.js';
import type { z } from 'zod';
import type { routeRequestSchema } from '../schemas/maps.js';

type RouteInput = z.infer<typeof routeRequestSchema>;

interface TomTomInstruction {
  instruction?: string;
  message?: string;
  street?: string;
  roadNumbers?: string[];
  routeOffsetInMeters?: number;
  travelTimeInSeconds?: number;
  maneuver?: string;
  combinedMessage?: string;
}
interface TomTomRoute {
  summary?: {
    lengthInMeters?: number;
    travelTimeInSeconds?: number;
    trafficDelayInSeconds?: number;
  };
  legs?: Array<{ points?: Array<{ latitude: number; longitude: number }> }>;
  guidance?: { instructions?: TomTomInstruction[] };
}
interface TomTomRoutingResponse {
  routes?: TomTomRoute[];
  error?: { code?: string; description?: string };
}

export const describeTomTomRoutingFailure = (httpStatus: number, payload: TomTomRoutingResponse | null): { code: string; message: string; statusCode: number } => {
  const providerCode = (payload?.error?.code ?? '').toUpperCase();
  if (httpStatus === 401 || httpStatus === 403 || providerCode.includes('KEY') || providerCode.includes('PERMISSION')) {
    return {
      code: 'ROUTES_API_CONFIGURATION_ERROR',
      message: 'TomTom Routing API rejected the server key. Check the key and enabled Routing API products.',
      statusCode: 502,
    };
  }
  if (httpStatus === 429 || providerCode.includes('THROTT')) {
    return {
      code: 'ROUTES_API_QUOTA_EXCEEDED',
      message: 'TomTom Routing API quota or rate limit was reached. Check your TomTom plan and then retry.',
      statusCode: 503,
    };
  }
  if (httpStatus === 400 || providerCode.includes('INVALID')) {
    return {
      code: 'ROUTES_API_INVALID_REQUEST',
      message: 'TomTom Routing API rejected the route request. Check the selected travel mode and coordinates.',
      statusCode: 400,
    };
  }
  return {
    code: 'ROUTE_PROVIDER_UNAVAILABLE',
    message: 'TomTom Routing could not calculate a route right now. Check server connectivity and TomTom status, then retry.',
    statusCode: 502,
  };
};


const trafficCondition = (durationSeconds: number, staticSeconds: number): 'LIGHT' | 'MODERATE' | 'HEAVY' | 'UNKNOWN' => {
  if (!durationSeconds || !staticSeconds) return 'UNKNOWN';
  const ratio = durationSeconds / staticSeconds;
  if (ratio >= 1.2) return 'HEAVY';
  if (ratio >= 1.05) return 'MODERATE';
  return 'LIGHT';
};

const formatDistance = (meters: number): string => meters >= 1000 ? (meters / 1000).toFixed(1) + ' km' : Math.round(meters) + ' m';
const formatDuration = (seconds: number): string => {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return minutes + ' min';
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder ? hours + ' hr ' + remainder + ' min' : hours + ' hr';
};

const maneuver = (value?: string): 'straight' | 'turn-right' | 'turn-left' | 'slight-right' | 'slight-left' | 'u-turn' | 'arrive' => {
  const normalized = (value ?? '').toUpperCase();
  if (normalized.includes('UTURN')) return 'u-turn';
  if (normalized.includes('RIGHT')) return normalized.includes('SLIGHT') ? 'slight-right' : 'turn-right';
  if (normalized.includes('LEFT')) return normalized.includes('SLIGHT') ? 'slight-left' : 'turn-left';
  if (normalized.includes('ARRIVE') || normalized.includes('DESTINATION')) return 'arrive';
  return 'straight';
};

const buildFallbackRoute = (
  input: RouteInput,
  reason: string,
  errorCode = 'ROUTES_API_QUOTA_EXCEEDED'
) => {
  const R = 6371e3; // meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const phi1 = toRad(input.origin.latitude);
  const phi2 = toRad(input.destination.latitude);
  const deltaPhi = toRad(input.destination.latitude - input.origin.latitude);
  const deltaLambda = toRad(input.destination.longitude - input.origin.longitude);
  const a = Math.sin(deltaPhi / 2) ** 2 + Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) ** 2;
  const crowDistanceMeters = 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  const distanceMeters = Math.max(150, Math.round(crowDistanceMeters * 1.35));
  const durationSeconds = Math.max(60, Math.round(distanceMeters / 8.33));

  const waypointsCount = Math.min(10, Math.max(3, Math.round(distanceMeters / 400)));
  const polyline: Array<{ latitude: number; longitude: number }> = [];
  for (let i = 0; i <= waypointsCount; i++) {
    const fraction = i / waypointsCount;
    const lat = input.origin.latitude + (input.destination.latitude - input.origin.latitude) * fraction;
    const lng = input.origin.longitude + (input.destination.longitude - input.origin.longitude) * fraction;
    polyline.push({ latitude: Number(lat.toFixed(6)), longitude: Number(lng.toFixed(6)) });
  }

  const instructions = [
    {
      id: 'fallback-step-1',
      stepNumber: 1,
      maneuver: 'straight' as const,
      instruction: 'Head toward destination along main arterial corridor',
      streetName: 'Main road',
      distanceToNext: formatDistance(Math.round(distanceMeters * 0.4)),
      remainingTime: formatDuration(durationSeconds),
      remainingDistance: formatDistance(distanceMeters),
    },
    {
      id: 'fallback-step-2',
      stepNumber: 2,
      maneuver: 'straight' as const,
      instruction: 'Continue toward destination along main corridor',
      streetName: 'Arterial corridor',
      distanceToNext: formatDistance(Math.round(distanceMeters * 0.6)),
      remainingTime: formatDuration(Math.round(durationSeconds * 0.6)),
      remainingDistance: formatDistance(Math.round(distanceMeters * 0.6)),
    },
    {
      id: 'fallback-step-3',
      stepNumber: 3,
      maneuver: 'arrive' as const,
      instruction: 'Arrive at destination',
      streetName: 'Destination entrance',
      distanceToNext: '0 m',
      remainingTime: '0 min',
      remainingDistance: '0 m',
    },
  ];

  return {
    routes: [
      {
        id: 'route-fallback-estimate',
        distanceMeters,
        durationSeconds,
        distanceText: formatDistance(distanceMeters),
        durationText: formatDuration(durationSeconds),
        polyline,
        summary: 'Direct arterial route (Estimated)',
        trafficCondition: 'UNKNOWN' as const,
        recommended: true,
        instructions,
      },
    ],
    origin: input.origin,
    destination: input.destination,
    fetchedAt: new Date().toISOString(),
    isFallback: true,
    fallbackReason: reason,
    fallbackCode: errorCode,
  };
};

type RouteCalculationOptions = {
  maxAlternatives?: number;
  includeInstructions?: boolean;
};

type RouteResponsePayload = ReturnType<typeof buildFallbackRoute> | {
  routes: Array<{
    id: string;
    distanceMeters: number;
    durationSeconds: number;
    distanceText: string;
    durationText: string;
    polyline: Array<{ latitude: number; longitude: number }>;
    summary: string;
    viaRoute?: string;
    trafficCondition: 'LIGHT' | 'MODERATE' | 'HEAVY' | 'UNKNOWN';
    recommended: boolean;
    instructions: Array<{
      id: string;
      stepNumber: number;
      maneuver: 'straight' | 'turn-right' | 'turn-left' | 'slight-right' | 'slight-left' | 'u-turn' | 'arrive';
      instruction: string;
      streetName: string;
      distanceToNext: string;
      remainingTime: string;
      remainingDistance: string;
    }>;
  }>;
  origin: RouteInput['origin'];
  destination: RouteInput['destination'];
  fetchedAt: string;
  isFallback?: boolean;
  fallbackReason?: string;
  fallbackCode?: string;
};

const ROUTE_CACHE_TTL_MS = 60_000;
const ROUTE_CACHE_MAX_ENTRIES = 250;
const routeCache = new Map<string, { expiresAt: number; value: RouteResponsePayload }>();
const inFlightRoutes = new Map<string, Promise<RouteResponsePayload>>();

const routeCacheKey = (input: RouteInput, options: Required<RouteCalculationOptions>): string => [
  input.origin.latitude.toFixed(4),
  input.origin.longitude.toFixed(4),
  input.destination.latitude.toFixed(4),
  input.destination.longitude.toFixed(4),
  input.travelMode ?? 'DRIVE',
  options.maxAlternatives,
  options.includeInstructions ? '1' : '0',
].join(':');

const getCachedRoute = (key: string): RouteResponsePayload | null => {
  const entry = routeCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    routeCache.delete(key);
    return null;
  }
  return entry.value;
};

const setCachedRoute = (key: string, value: RouteResponsePayload): void => {
  if (routeCache.size >= ROUTE_CACHE_MAX_ENTRIES) {
    const oldestKey = routeCache.keys().next().value;
    if (oldestKey !== undefined) routeCache.delete(oldestKey);
  }
  routeCache.set(key, { expiresAt: Date.now() + ROUTE_CACHE_TTL_MS, value });
};

export const calculateTomTomRoutes = async (
  input: RouteInput,
  options: RouteCalculationOptions = {},
): Promise<RouteResponsePayload> => {
  const apiKey = env.TOMTOM_API_KEY?.trim();
  if (!apiKey) {
    return buildFallbackRoute(input, 'Server-side TomTom API key is not configured', 'MAPS_API_KEY_MISSING');
  }

  const normalizedOptions: Required<RouteCalculationOptions> = {
    maxAlternatives: Math.max(0, Math.min(2, options.maxAlternatives ?? 2)),
    includeInstructions: options.includeInstructions ?? true,
  };
  const cacheKey = routeCacheKey(input, normalizedOptions);
  const cached = getCachedRoute(cacheKey);
  if (cached) return cached;

  const existingInFlight = inFlightRoutes.get(cacheKey);
  if (existingInFlight) return existingInFlight;

  const requestPromise = (async (): Promise<RouteResponsePayload> => {
    let response: Response;
    try {
      const locations = `${input.origin.latitude},${input.origin.longitude}:${input.destination.latitude},${input.destination.longitude}`;
      const travelMode = input.travelMode === 'TWO_WHEELER' ? 'bicycle' : 'car';
      const params = new URLSearchParams({
        key: apiKey,
        routeType: 'fastest',
        travelMode,
        traffic: 'true',
        language: 'en-US',
      });
      if (normalizedOptions.includeInstructions) {
        params.set('instructionsType', 'text');
      }
      if (normalizedOptions.maxAlternatives > 0) {
        params.set('maxAlternatives', String(normalizedOptions.maxAlternatives));
      }
      response = await fetch(`https://api.tomtom.com/routing/1/calculateRoute/${locations}/json?${params}`, {
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      return buildFallbackRoute(input, 'TomTom Routing could not be reached. Estimated route provided.', 'ROUTE_PROVIDER_UNAVAILABLE');
    }

    const payload = await response.json().catch(() => null) as TomTomRoutingResponse | null;
    if (!response.ok) {
      const failure = describeTomTomRoutingFailure(response.status, payload);
      if (failure.statusCode === 400) {
        throw new AppError(failure.code, failure.message, failure.statusCode);
      }
      return buildFallbackRoute(input, failure.message, failure.code);
    }
    if (!payload?.routes?.length) {
      return buildFallbackRoute(input, 'No TomTom road route found. Estimated direct route provided.', 'ROUTE_NOT_FOUND');
    }

    const routes = payload.routes.map((route, index) => {
      const distanceMeters = route.summary?.lengthInMeters ?? 0;
      const durationSeconds = route.summary?.travelTimeInSeconds ?? 0;
      const trafficDelaySeconds = route.summary?.trafficDelayInSeconds ?? 0;
      const staticSeconds = Math.max(0, durationSeconds - trafficDelaySeconds);
      const polyline = route.legs?.flatMap((leg) => leg.points ?? []) ?? [];
      const guidance = route.guidance?.instructions ?? [];
      let remainingSeconds = durationSeconds;
      let remainingMeters = distanceMeters;
      const instructions = guidance.map((step, stepIndex) => {
        const stepMeters = Math.max(0, (guidance[stepIndex + 1]?.routeOffsetInMeters ?? distanceMeters) - (step.routeOffsetInMeters ?? 0));
        const stepDuration = step.travelTimeInSeconds ?? 0;
        remainingSeconds = Math.max(0, remainingSeconds - stepDuration);
        remainingMeters = Math.max(0, remainingMeters - stepMeters);
        const text = step.combinedMessage ?? step.instruction ?? 'Continue';
        return {
          id: 'step-' + index + '-' + stepIndex,
          stepNumber: stepIndex + 1,
          maneuver: maneuver(step.maneuver),
          instruction: text,
          streetName: text,
          distanceToNext: formatDistance(stepMeters),
          remainingTime: formatDuration(Math.max(0, remainingSeconds)),
          remainingDistance: formatDistance(Math.max(0, remainingMeters)),
        };
      });

      const roadMeters = new Map<string, number>();
      guidance.forEach((step, stepIndex) => {
        const stepMeters = Math.max(0, (guidance[stepIndex + 1]?.routeOffsetInMeters ?? distanceMeters) - (step.routeOffsetInMeters ?? 0));
        const roadName = step.street?.trim() || step.roadNumbers?.[0]?.trim();
        if (roadName && !/^unnamed/i.test(roadName)) {
          roadMeters.set(roadName, (roadMeters.get(roadName) ?? 0) + stepMeters);
        }
      });
      const topRoads = [...roadMeters.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .map(([name]) => name);
      const viaRoute = topRoads.length > 0 ? `via ${topRoads.join(' & ')}` : undefined;

      const condition = trafficCondition(durationSeconds, staticSeconds);
      const delayMinutes = Math.round(trafficDelaySeconds / 60);
      const trafficLabel = condition === 'HEAVY'
        ? delayMinutes > 0 ? `Heavy traffic (+${delayMinutes} min)` : 'Heavy traffic'
        : condition === 'MODERATE'
          ? delayMinutes > 0 ? `Moderate traffic (+${delayMinutes} min)` : 'Moderate traffic'
          : 'Light traffic';

      return {
        id: 'tomtom-route-' + index,
        distanceMeters,
        durationSeconds,
        distanceText: formatDistance(distanceMeters),
        durationText: formatDuration(durationSeconds),
        polyline,
        viaRoute,
        summary: viaRoute ? `${viaRoute} · ${trafficLabel}` : (index === 0 ? `Fastest · ${trafficLabel}` : `Alternative · ${trafficLabel}`),
        trafficCondition: condition,
        recommended: index === 0,
        instructions,
      };
    }).sort((a, b) => a.distanceMeters - b.distanceMeters || a.durationSeconds - b.durationSeconds);

    const result: RouteResponsePayload = {
      routes,
      origin: input.origin,
      destination: input.destination,
      fetchedAt: new Date().toISOString(),
    };
    setCachedRoute(cacheKey, result);
    return result;
  })();

  inFlightRoutes.set(cacheKey, requestPromise);
  try {
    return await requestPromise;
  } finally {
    inFlightRoutes.delete(cacheKey);
  }
};