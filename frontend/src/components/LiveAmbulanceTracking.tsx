import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  MapPin,
  Navigation,
  Phone,
  Radio,
  RefreshCw,
  ShieldCheck,
  Wifi,
  WifiOff,
  Clock,
  Ambulance,
  UserCheck,
  MessageSquare,
  Send,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Button } from './common/Button';
import { MapView } from './map/MapView';
import { createTrackingSocket, subscribeTrackingRoom, type TrackingEnvelope } from '../services/trackingSocket';
import { trackingApi, trackingRouteOption, type TrackingSnapshot } from '../services/trackingApi';
import { emergencyApi } from '../services/emergencyApi';
import { usePickupAddress } from '../hooks/usePickupAddress';
import type { MapMarker, RouteOptionItem } from '../types/route';

interface LiveAmbulanceTrackingProps {
  emergencyRequestId: string;
  subscribeHospitalOperations?: boolean;
}
interface LocationEvent {
  emergencyRequestId: string;
  tripId: string;
  tripStatus: string;
  ambulanceId: string;
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  locationUpdatedAt: string;
  sourceTimestamp?: string;
  freshness: 'FRESH' | 'STALE';
  coordinatesAreLive: boolean;
}

const statusLabels: Record<string, string> = {
  ASSIGNED: 'Looking for driver',
  ACCEPTED: 'Driver accepted · On the way to you',
  TO_PICKUP: 'Ambulance is on the way to pickup',
  AT_PICKUP: 'Ambulance has arrived at pickup',
  PATIENT_ONBOARD: 'Patient onboard · Heading to hospital',
  TO_HOSPITAL: 'En route to hospital',
  AT_HOSPITAL: 'Arrived at hospital',
  COMPLETED: 'Trip completed',
  CANCELLED: 'Trip cancelled',
};

const dispatchStatusLabels: Record<string, string> = {
  PENDING: 'Searching nearby ambulances…',
  SEARCHING: 'Searching nearby ambulances…',
  OFFERED: 'Emergency request sent to nearby driver…',
  ACCEPTED: 'Driver accepted the request!',
  EXHAUSTED: 'No nearby ambulance is free',
  ESCALATED: 'A dispatcher is checking the request',
  CANCELLED: 'Request cancelled',
};

const RIDE_STEPS = [
  { key: 'ACCEPTED', label: 'Assigned' },
  { key: 'TO_PICKUP', label: 'En Route' },
  { key: 'AT_PICKUP', label: 'At Pickup' },
  { key: 'TO_HOSPITAL', label: 'To Hospital' },
  { key: 'AT_HOSPITAL', label: 'Arrived' },
] as const;

const stepIndexForStatus = (status?: string): number => {
  if (!status || status === 'ASSIGNED') return -1;
  if (status === 'ACCEPTED') return 0;
  if (status === 'TO_PICKUP') return 1;
  if (status === 'AT_PICKUP') return 2;
  if (status === 'PATIENT_ONBOARD' || status === 'TO_HOSPITAL') return 3;
  if (status === 'AT_HOSPITAL' || status === 'COMPLETED') return 4;
  return 0;
};

const labelStatus = (status?: string) => statusLabels[status ?? ''] ?? status ?? 'Waiting for a driver';

const formatAge = (ageMs: number | null | undefined) => {
  if (typeof ageMs !== 'number') return 'Live GPS';
  if (ageMs < 5000) return 'Updated just now';
  if (ageMs < 60000) return `Updated ${Math.floor(ageMs / 1000)}s ago`;
  return `Updated ${Math.floor(ageMs / 60000)}m ago`;
};

export const LiveAmbulanceTracking = ({
  emergencyRequestId,
  subscribeHospitalOperations = false,
}: LiveAmbulanceTrackingProps) => {
  const { isAuthenticated, role } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = useMemo(() => ['tracking', 'emergency', emergencyRequestId] as const, [emergencyRequestId]);
  const [connected, setConnected] = useState(false);
  const [socketError, setSocketError] = useState<string | null>(null);
  const [messageDraft, setMessageDraft] = useState('');

  const snapshotQuery = useQuery({
    queryKey,
    queryFn: () => trackingApi.getEmergency(emergencyRequestId),
    enabled: Boolean(emergencyRequestId && isAuthenticated),
    staleTime: 0,
    refetchInterval: (query) => {
      const data = query.state.data;
      if (data?.trip && !data.trackingActive) return false;
      return data?.trackingActive ? 4000 : 3000;
    },
    refetchOnWindowFocus: true,
    retry: 1,
  });

  const snapshot = snapshotQuery.data;
  const pickupAddress = usePickupAddress(snapshot?.pickup);
  const canUseCustomerConversation =
    role === 'USER' &&
    Boolean(snapshot?.trip && snapshot.trackingActive && !['COMPLETED', 'CANCELLED'].includes(snapshot.trip.status));
  const messagesQuery = useQuery({
    queryKey: ['emergency-messages', emergencyRequestId],
    queryFn: () => emergencyApi.listMessages(emergencyRequestId),
    enabled: canUseCustomerConversation,
    refetchInterval: 3000,
    refetchOnWindowFocus: true,
  });
  const sendMessage = useMutation({
    mutationFn: (body: string) => emergencyApi.sendMessage(emergencyRequestId, body),
    onSuccess: async () => {
      setMessageDraft('');
      await queryClient.invalidateQueries({ queryKey: ['emergency-messages', emergencyRequestId] });
    },
  });

  useEffect(() => {
    if (!emergencyRequestId || !isAuthenticated || snapshotQuery.isError) return;
    const socket = createTrackingSocket();
    let disposed = false;
    const refresh = () => {
      void queryClient.invalidateQueries({ queryKey });
    };

    socket.on('connect', () => {
      setConnected(true);
      setSocketError(null);
      void subscribeTrackingRoom(socket, { type: 'emergency', id: emergencyRequestId })
        .then(refresh)
        .catch(() => {
          if (!disposed) setSocketError('Live updates are not available.');
        });
      if (subscribeHospitalOperations && snapshot?.hospital.id) {
        void subscribeTrackingRoom(socket, { type: 'hospital-operations', id: snapshot.hospital.id }).catch(() => {
          if (!disposed) setSocketError('Hospital updates are not available.');
        });
      }
      refresh();
    });

    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', (error) => {
      setConnected(false);
      if (error?.message === 'UNAUTHORIZED' || error?.message?.includes('UNAUTHORIZED')) {
        setSocketError('Your sign-in ended. Sign in again to see live updates.');
        socket.disconnect();
      } else {
        setSocketError('Reconnecting live feed…');
      }
    });

    const onLocation = (envelope: TrackingEnvelope<LocationEvent>) => {
      const event = envelope?.data;
      if (!event || event.emergencyRequestId !== emergencyRequestId) return;
      queryClient.setQueryData<TrackingSnapshot>(queryKey, (current) => {
        if (!current?.trip || current.trip.id !== event.tripId || !current.trackingActive || ['COMPLETED', 'CANCELLED'].includes(event.tripStatus)) {
          return current;
        }
        const incomingTime = Date.parse(event.locationUpdatedAt);
        const currentTime = current.location?.updatedAt ? Date.parse(current.location.updatedAt) : 0;
        if (!Number.isFinite(incomingTime) || incomingTime < currentTime) return current;
        return {
          ...current,
          location: {
            latitude: event.latitude,
            longitude: event.longitude,
            accuracyMeters: event.accuracyMeters ?? null,
            updatedAt: event.locationUpdatedAt,
            sourceTimestamp: event.sourceTimestamp ?? null,
            ageMs: 0,
            freshness: event.freshness,
            coordinatesAreLive: event.coordinatesAreLive,
          },
          serverTime: envelope.timestamp,
        };
      });
    };

    const onState = () => refresh();
    socket.on('tracking:location', onLocation);
    socket.on('ambulance:locationUpdated', onLocation);
    socket.on('tracking:status', onState);
    socket.on('dispatch:accepted', onState);
    socket.on('dispatch:declined', onState);
    socket.on('hospital:incoming-patient', onState);

    return () => {
      disposed = true;
      socket.emit('tracking:unsubscribe', { type: 'emergency', id: emergencyRequestId });
      if (snapshot?.hospital.id && subscribeHospitalOperations) {
        socket.emit('tracking:unsubscribe', { type: 'hospital-operations', id: snapshot.hospital.id });
      }
      socket.disconnect();
      socket.removeAllListeners();
    };
  }, [emergencyRequestId, isAuthenticated, snapshotQuery.isError, queryClient, queryKey, subscribeHospitalOperations, snapshot?.hospital.id]);

  const routePhase = snapshot?.routeTarget ?? 'PICKUP';
  const location = snapshot?.location;
  const hasAmbulanceCoords = typeof location?.latitude === 'number' && typeof location?.longitude === 'number';
  const roundedLat = hasAmbulanceCoords ? location!.latitude!.toFixed(4) : 'none';
  const roundedLng = hasAmbulanceCoords ? location!.longitude!.toFixed(4) : 'none';

  const routeEnabled = Boolean(
    snapshot?.trip &&
      snapshot.trackingActive &&
      hasAmbulanceCoords &&
      !['AT_HOSPITAL', 'COMPLETED', 'CANCELLED'].includes(snapshot.trip.status),
  );

  const routeQuery = useQuery({
    queryKey: ['tracking-route', snapshot?.trip?.id, routePhase, roundedLat, roundedLng],
    queryFn: () => trackingApi.getRoute(snapshot!.trip!.id),
    enabled: routeEnabled,
    staleTime: 15000,
    placeholderData: (previousData) => previousData,
    refetchInterval: routeEnabled ? 18000 : false,
    retry: 1,
  });

  const activeRoute: RouteOptionItem | null = useMemo(() => {
    const route = routeQuery.data?.routes[0];
    return route && !routeQuery.isError && snapshot?.trip?.status !== 'AT_HOSPITAL' ? trackingRouteOption(route) : null;
  }, [routeQuery.data, routeQuery.isError, snapshot?.trip?.status]);

  const markers: MapMarker[] = useMemo(() => {
    if (!snapshot) return [];
    const result: MapMarker[] = [];
    if (typeof snapshot.location?.latitude === 'number' && typeof snapshot.location.longitude === 'number' && snapshot.ambulance) {
      result.push({
        id: 'ambulance',
        type: 'AMBULANCE',
        latitude: snapshot.location.latitude,
        longitude: snapshot.location.longitude,
        title: routePhase === 'HOSPITAL'
          ? `${snapshot.ambulance.vehicleNumber || 'Ambulance'} · Patient Onboard`
          : snapshot.ambulance.vehicleNumber || 'Ambulance',
        subtitle: snapshot.ambulance.driverName ?? snapshot.ambulance.ambulanceType,
      });
    }
    // Before OTP pickup, show the static pickup pin; after OTP (HOSPITAL phase), patient is merged with the ambulance.
    if (routePhase !== 'HOSPITAL' && typeof snapshot.pickup.latitude === 'number' && typeof snapshot.pickup.longitude === 'number') {
      result.push({
        id: 'pickup',
        type: 'USER',
        latitude: snapshot.pickup.latitude,
        longitude: snapshot.pickup.longitude,
        title: 'Pickup Location',
        subtitle: pickupAddress.address,
        isEmergency: true,
      });
    }
    if (typeof snapshot.hospital.latitude === 'number' && typeof snapshot.hospital.longitude === 'number') {
      result.push({
        id: 'hospital',
        type: 'HOSPITAL',
        latitude: snapshot.hospital.latitude,
        longitude: snapshot.hospital.longitude,
        title: snapshot.hospital.name,
        subtitle: snapshot.hospital.address,
      });
    }
    return result;
  }, [snapshot, routePhase, pickupAddress.address]);

  const center =
    typeof location?.latitude === 'number' && typeof location?.longitude === 'number'
      ? { latitude: location.latitude, longitude: location.longitude }
      : typeof snapshot?.pickup.latitude === 'number' && typeof snapshot?.pickup.longitude === 'number'
        ? { latitude: snapshot.pickup.latitude, longitude: snapshot.pickup.longitude }
        : undefined;

  const target = routePhase === 'HOSPITAL' ? snapshot?.hospital : snapshot?.pickup;
  const destination =
    target && typeof target.latitude === 'number' && typeof target.longitude === 'number'
      ? {
          latitude: target.latitude,
          longitude: target.longitude,
          name: routePhase === 'HOSPITAL' ? snapshot?.hospital.name ?? 'Hospital' : 'Patient Pickup',
          address: routePhase === 'HOSPITAL' ? snapshot?.hospital.address : pickupAddress.address,
        }
      : undefined;

  if (snapshotQuery.isLoading) {
    return (
      <section role="status" aria-live="polite" className="rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl p-5 text-sm text-zinc-400 flex items-center gap-3">
        <span className="h-3 w-3 rounded-full bg-rose-500 animate-ping" />
        <span>Loading live ambulance tracking…</span>
      </section>
    );
  }

  if (snapshotQuery.isError || !snapshot) {
    return (
      <section className="space-y-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 backdrop-blur-xl p-5">
        <p className="text-sm text-amber-200">We could not load tracking details right now.</p>
        <Button size="sm" variant="outline" onClick={() => void snapshotQuery.refetch()} className="min-h-12" icon={<RefreshCw className="h-4 w-4" />}>
          Try again
        </Button>
      </section>
    );
  }

  const tripAccepted = Boolean(snapshot.trip && snapshot.trip.status !== 'ASSIGNED' && snapshot.trip.status !== 'CANCELLED');
  const currentStepIdx = stepIndexForStatus(snapshot.trip?.status);
  const timestampValue = Date.parse(location?.updatedAt ?? snapshot.serverTime);
  const mapLocationTimestamp = Number.isFinite(timestampValue) ? timestampValue : 0;

  return (
    <section className="rounded-2xl border border-white/10 bg-zinc-950/90 backdrop-blur-xl p-4 sm:p-6 space-y-5 shadow-2xl">
      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${tripAccepted && snapshot.trackingActive ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500 animate-ping'}`} />
            <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-400">
              {tripAccepted ? 'Live Ambulance Tracking' : 'Ambulance Dispatch'}
            </p>
          </div>
          <h3 className="mt-1 text-lg sm:text-xl font-bold text-white tracking-tight font-mono">
            {snapshot.emergency.requestCode}
          </h3>
          <p role="status" aria-live="polite" aria-atomic="true" className="mt-1 text-xs sm:text-sm text-emerald-300 font-semibold">
            {snapshot.trip?.status === 'ASSIGNED'
              ? 'Searching for nearby driver…'
              : snapshot.trip && snapshot.trackingActive
                ? labelStatus(snapshot.trip.status)
                : snapshot.trip && ['COMPLETED', 'CANCELLED'].includes(snapshot.trip.status)
                  ? labelStatus(snapshot.trip.status)
                  : snapshot.dispatch
                    ? dispatchStatusLabels[snapshot.dispatch.status] ?? snapshot.dispatch.status.toLowerCase().replaceAll('_', ' ')
                    : 'Waiting for an ambulance'}
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
            connected
              ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
              : 'border-amber-500/30 bg-amber-500/15 text-amber-300'
          }`}
        >
          {connected ? <Wifi className="h-3.5 w-3.5 text-emerald-400" /> : <WifiOff className="h-3.5 w-3.5 text-amber-400" />}
          {connected ? 'Live' : 'Reconnecting'}
        </span>
      </header>

      {/* Uber/Ola Ride Progress Stepper (when driver accepted) */}
      {routePhase !== 'HOSPITAL' && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-500/20 bg-rose-500/[0.06] p-4">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <div className="min-w-0">
            <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400">Pickup address</p>
            <p className="mt-1 break-words text-sm font-semibold text-zinc-100">{pickupAddress.address}</p>
          </div>
        </div>
      )}

      {/* Uber/Ola Ride Progress Stepper (when driver accepted) */}
      {tripAccepted && snapshot.trackingActive && (
        <div role="list" aria-label="Ambulance trip progress" className="grid grid-cols-5 gap-1.5 sm:gap-2">
          {RIDE_STEPS.map((step, idx) => {
            const done = idx < currentStepIdx;
            const active = idx === currentStepIdx;
            return (
              <div key={step.key} role="listitem" aria-current={active ? 'step' : undefined} className="space-y-1.5">
                <div
                  className={`h-1.5 rounded-full transition-all ${
                    done
                      ? 'bg-emerald-500'
                      : active
                        ? 'bg-rose-500 animate-pulse'
                        : 'bg-white/10'
                  }`}
                />
                <p
                  className={`text-[10px] leading-tight font-mono text-center ${
                    active ? 'text-white font-bold' : done ? 'text-emerald-400' : 'text-zinc-400'
                  }`}
                >
                  {step.label}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Live Map + Floating Uber/Ola ETA Card */}
      {tripAccepted && snapshot.trackingActive && (
        <div className="space-y-3">
          <div className="relative h-[62svh] max-h-[520px] min-h-[320px] overflow-hidden rounded-2xl border border-white/15 sm:h-[400px] shadow-2xl">
            <MapView
              center={center}
              userLocation={
                routePhase === 'HOSPITAL' && typeof location?.latitude === 'number' && typeof location?.longitude === 'number'
                  ? {
                      latitude: location.latitude,
                      longitude: location.longitude,
                      label: 'Onboard Ambulance (Merged Live Location)',
                      accuracy: 'high',
                      timestamp: mapLocationTimestamp,
                    }
                  : typeof snapshot.pickup.latitude === 'number' && typeof snapshot.pickup.longitude === 'number'
                    ? {
                        latitude: snapshot.pickup.latitude,
                        longitude: snapshot.pickup.longitude,
                        label: pickupAddress.address,
                        accuracy: 'high',
                        timestamp: mapLocationTimestamp,
                      }
                    : undefined
              }
              destination={destination}
              markers={markers}
              activeRoute={activeRoute}
              isNavigating
              interactive
              className="h-full w-full"
            />

            {/* Shared Live Turn-by-Turn Direction Banner (Top of Map) */}
            {activeRoute?.instructions?.[0]?.instruction && (
              <div className="absolute top-3 left-14 right-3 z-20 pointer-events-none">
                <div className="pointer-events-auto inline-flex max-w-md items-center gap-2.5 rounded-2xl bg-zinc-950/90 backdrop-blur-md border border-white/15 px-3.5 py-2 shadow-2xl">
                  <Navigation className="h-4 w-4 text-rose-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 font-bold">
                      {routePhase === 'HOSPITAL' ? 'Shared Route · To Hospital' : 'Live Route · Next Step'}
                    </p>
                    <p className="text-xs font-semibold text-white truncate">
                      {activeRoute.instructions[0].instruction}
                    </p>
                  </div>
                </div>
              </div>
            )}

          </div>
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
              <div className="inline-flex min-w-0 items-center gap-3 rounded-2xl bg-white/[0.04] border border-white/10 px-4 py-3">
                <div className="h-9 w-9 rounded-xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400 shrink-0">
                  <Clock className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                    {routePhase === 'HOSPITAL' ? 'Estimated arrival at hospital' : 'Ambulance arriving in'}
                  </p>
                  {activeRoute ? (
                    <p className="text-sm sm:text-base font-bold text-white font-mono break-words">
                      {activeRoute.duration} <span className="text-zinc-400 font-normal">•</span>{' '}
                      <span className="text-emerald-400">{activeRoute.distance}</span>
                    </p>
                  ) : (
                    <p className="text-xs font-semibold text-amber-300">
                      {routeQuery.isFetching ? 'Calculating live TomTom ETA…' : 'Live GPS connected'}
                    </p>
                  )}
                </div>
              </div>

              <div className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white/[0.04] border border-white/10 px-3 text-[11px] font-medium text-zinc-200">
                <MapPin className="h-3.5 w-3.5 text-rose-400" />
                <span>{routePhase === 'HOSPITAL' ? 'Ambulance → Hospital' : 'Ambulance → You'}</span>
              </div>
          </div>
        </div>
      )}

      {/* Exhausted Fallback */}
      {snapshot.dispatch?.status === 'EXHAUSTED' && !snapshot.trip && (
        <div role="alert" className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-100 space-y-3">
          <div className="flex items-start gap-2.5">
            <Radio className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <div>
              <p className="font-bold text-sm text-rose-200">No ambulance is free right now</p>
              <p className="mt-1 leading-relaxed text-zinc-300">
                All nearby ambulances are assisting other calls. Call 112/108 immediately or contact the hospital directly:
              </p>
            </div>
          </div>
          <div className="grid gap-2 pt-1 sm:flex sm:flex-wrap">
            <a href="tel:108" className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-bold text-white hover:bg-rose-500 transition">
              Call 108 (Ambulance)
            </a>
            <a href="tel:112" className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-white/10 border border-white/15 px-3.5 text-xs font-bold text-white hover:bg-white/20 transition">
              Call 112 (Emergency)
            </a>
            {snapshot.hospital?.phone && (
              <a href={`tel:${snapshot.hospital.phone}`} className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-emerald-500 transition">
                Call {snapshot.hospital.name}
              </a>
            )}
          </div>
        </div>
      )}

      {/* Searching State */}
      {(!snapshot.trip || snapshot.trip.status === 'ASSIGNED') && snapshot.dispatch?.status !== 'EXHAUSTED' && (
        <div className="rounded-2xl border border-sky-500/30 bg-sky-500/10 p-4 text-xs text-sky-200 flex items-start gap-3">
          <Radio className="mt-0.5 h-4.5 w-4.5 shrink-0 text-sky-400 animate-pulse" />
          <p className="leading-relaxed">
            <strong className="text-white">Looking for nearby ambulance driver:</strong> As soon as a driver accepts your request,
            you will see their live location on the map, driver details, and estimated arrival time (ETA) here.
          </p>
        </div>
      )}

      {/* Driver & Live GPS Telemetry Cards */}
      {tripAccepted && snapshot.trackingActive && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <Ambulance className="h-3.5 w-3.5 text-rose-400" />
                Assigned Ambulance
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-300 border border-white/10">
                {snapshot.ambulance?.ambulanceType ?? 'ALS'}
              </span>
            </div>
            <p className="font-bold text-white text-base font-mono">
              {snapshot.ambulance?.vehicleNumber ?? 'Ambulance Assigned'}
            </p>
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-xs text-zinc-300 flex items-center gap-1.5">
                <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
                {snapshot.ambulance?.driverName ?? 'Driver Assigned'}
              </span>
              {snapshot.ambulance?.driverPhone && (
                <a
                  href={`tel:${snapshot.ambulance.driverPhone.replace(/[^0-9+]/g, '')}`}
                  className="inline-flex min-h-12 items-center justify-center gap-1 px-3 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 text-[11px] font-semibold transition"
                >
                  <Phone className="h-3 w-3" />
                  <span>Call</span>
                </a>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <Navigation className="h-3.5 w-3.5 text-emerald-400" />
                Live GPS Telemetry
              </span>
              {location?.coordinatesAreLive && (
                <span className="flex h-2.5 w-2.5 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
                </span>
              )}
            </div>
            <p className={`font-bold text-base ${location?.coordinatesAreLive ? 'text-emerald-400' : 'text-amber-300'}`}>
              {location?.coordinatesAreLive ? 'Live tracking active' : location ? 'Last known location' : 'Waiting for GPS'}
            </p>
            <p className="text-xs text-zinc-400 font-mono">
              {formatAge(location?.ageMs)}
              {location?.accuracyMeters ? ` · ±${Math.round(location.accuracyMeters)}m` : ''}
            </p>
          </div>
        </div>
      )}

      {role === 'USER' && (
        <section className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5">
          <div className="flex items-center gap-3 border-b border-white/10 pb-3">
            <div className="rounded-xl border border-blue-500/20 bg-blue-500/10 p-2.5 text-blue-300">
              <MessageSquare className="h-4 w-4" />
            </div>
            <div>
              <h4 className="text-sm font-semibold text-zinc-100">Message your driver</h4>
            </div>
          </div>

          {!canUseCustomerConversation ? (
            <p className="rounded-xl bg-white/[0.02] p-3 text-xs text-zinc-400">
              Messaging becomes available after a driver is assigned and remains open during the trip.
            </p>
          ) : messagesQuery.isPending ? (
            <p className="p-3 text-xs text-zinc-400">Loading conversation…</p>
          ) : messagesQuery.isError ? (
            <div role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3">
              <p className="text-xs text-rose-200">
                {messagesQuery.error instanceof Error
                  ? messagesQuery.error.message
                  : 'Could not load messages.'}
              </p>
              <button
                type="button"
                onClick={() => void messagesQuery.refetch()}
                className="mt-2 text-xs font-semibold text-rose-300 hover:text-rose-200"
              >
                Try again
              </button>
            </div>
          ) : (
            <>
              <div className="max-h-72 space-y-3 overflow-y-auto rounded-xl bg-black/20 p-3">
                {messagesQuery.data.items.length === 0 ? (
                  <p className="py-5 text-center text-xs text-zinc-400">No messages yet. Send your driver an update.</p>
                ) : (
                  messagesQuery.data.items.map((message) => (
                    <div
                      key={message.id}
                      className={`flex ${message.senderRole === 'USER' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 ${
                          message.senderRole === 'USER'
                            ? 'bg-blue-500/15 text-blue-100'
                            : 'bg-white/[0.07] text-zinc-200'
                        }`}
                      >
                        <p className="mb-1 text-[9px] font-semibold uppercase tracking-wide text-zinc-400">
                          {message.senderRole === 'USER' ? 'You' : 'Driver'}
                        </p>
                        <p className="whitespace-pre-wrap break-words text-xs leading-relaxed">{message.body}</p>
                        <time className="mt-1 block text-right text-[9px] text-zinc-400">
                          {new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </time>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {sendMessage.isError && (
                <p role="alert" className="text-xs text-rose-300">
                  {sendMessage.error instanceof Error ? sendMessage.error.message : 'Could not send your message.'}
                </p>
              )}
              <form
                className="flex items-end gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const body = messageDraft.trim();
                  if (!body || sendMessage.isPending) return;
                  sendMessage.mutate(body);
                }}
              >
                <label className="sr-only" htmlFor={`customer-message-${emergencyRequestId}`}>
                  Message your driver
                </label>
                <textarea
                  id={`customer-message-${emergencyRequestId}`}
                  value={messageDraft}
                  onChange={(event) => setMessageDraft(event.target.value)}
                  maxLength={1000}
                  rows={2}
                  placeholder="Write a message…"
                  className="min-h-12 flex-1 resize-y rounded-xl border border-white/10 bg-zinc-950/70 px-3 py-2.5 text-xs text-zinc-100 placeholder:text-zinc-400 focus:border-blue-500/50 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!messageDraft.trim() || sendMessage.isPending}
                  className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-bold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  {sendMessage.isPending ? 'Sending' : 'Send'}
                </button>
              </form>
            </>
          )}
        </section>
      )}

      {/* Trip Ended */}
      {snapshot.trip && !snapshot.trackingActive && ['COMPLETED', 'CANCELLED'].includes(snapshot.trip.status) && (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-xs text-zinc-300 flex items-center gap-2.5">
          <ShieldCheck className="h-4.5 w-4.5 text-emerald-400 shrink-0" />
          <span>{labelStatus(snapshot.trip.status)}. Live location tracking has ended.</span>
        </div>
      )}

      {snapshot.trip && snapshot.trackingActive && routeQuery.isError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          <span>Route ETA temporarily unavailable. Map continues showing live ambulance position.</span>
          <Button size="sm" variant="outline" onClick={() => void routeQuery.refetch()}>
            Retry route
          </Button>
        </div>
      )}

      {snapshot.trip?.status === 'AT_HOSPITAL' && (
        <p className="text-xs text-emerald-300 font-medium">
          Ambulance has arrived at the hospital. Hospital care team is receiving the patient.
        </p>
      )}

      {socketError && (
        <p role="status" className="text-xs text-amber-300 font-medium">
          {socketError}
        </p>
      )}
    </section>
  );
};
