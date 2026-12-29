import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Building2,
  Calendar,
  Clock,
  Navigation,
  MapPin,
  Ambulance,
  Share2,
  FileText,
  Users,
  Zap,
  HeartPulse,
  ArrowRight,
  PhoneCall,
  XCircle,
  LifeBuoy,
  BarChart3,
  ListChecks,
  Cross,
  ChevronRight,
} from 'lucide-react';
import { emergencyApi, emergencyCancellationErrorMessage } from '../../services/emergencyApi';
import { clearCachedUserRecord } from '../../services/userOfflineStore';
import { hospitalAppointmentApi } from '../../services/hospitalAppointmentApi';
import { hospitalCareRequestApi } from '../../services/hospitalCareRequestApi';
import { facilityApi } from '../../services/facilityApi';
import { mapsApi } from '../../services/mapsApi';
import { userApi } from '../../services/userApi';
import heroScene from '../../assets/admin-login-scene.webp';
import type { Facility } from '../../types/facility';
import { ROUTES } from '../../routes/routePaths';
import { MapView } from '../../components/map/MapView';
import { darkMapStyle } from '../../components/map/darkMapStyle';
import { useLocationState } from '../../hooks/useLocationState';

const requestStatusPill = (status: string): string => {
  if (status === 'RESOLVED' || status === 'CONFIRMED' || status === 'COMPLETED' || status === 'ACCEPTED') {
    return 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300';
  }
  if (status === 'CANCELLED' || status === 'REJECTED') {
    return 'border-rose-500/30 bg-rose-500/15 text-rose-300';
  }
  if (['RECEIVED', 'REVIEWING', 'PREPARING', 'AMBULANCE_COORDINATION'].includes(status)) {
    return 'border-sky-500/30 bg-sky-500/15 text-sky-300';
  }
  return 'border-rose-500/30 bg-rose-500/15 text-rose-200';
};

const requestStatusLabel = (status: string): string => {
  const map: Record<string, string> = {
    RESOLVED: 'Resolved',
    CONFIRMED: 'Confirmed',
    COMPLETED: 'Completed',
    ACCEPTED: 'Accepted',
    CANCELLED: 'Cancelled',
    REJECTED: 'Declined',
    PENDING: 'Pending',
    RECEIVED: 'Active',
    REVIEWING: 'Reviewing',
    PREPARING: 'Preparing',
    AMBULANCE_COORDINATION: 'Assigned',
  };
  return map[status] ?? status.replaceAll('_', ' ').toLowerCase();
};

const distanceBetween = (latitudeA: number, longitudeA: number, latitudeB: number, longitudeB: number) => {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = toRadians(latitudeB - latitudeA);
  const longitudeDelta = toRadians(longitudeB - longitudeA);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(toRadians(latitudeA)) *
      Math.cos(toRadians(latitudeB)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
};

const formatDistance = (meters: number) =>
  meters < 1000
    ? `${Math.round(meters / 50) * 50} m`
    : `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(meters / 1000)} km`;

const formatLocationAge = (updatedAt: string) => {
  const timestamp = Date.parse(updatedAt);
  if (!Number.isFinite(timestamp)) return 'GPS time unavailable';
  const ageInSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (ageInSeconds < 10) return 'GPS updated just now';
  if (ageInSeconds < 60) return `GPS updated ${ageInSeconds} sec ago`;
  return `GPS updated ${Math.floor(ageInSeconds / 60)} min ago`;
};

const formatRelativeTime = (iso: string) => {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return 'Recent';
  const mins = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
};

export const UserDashboardPage = () => {
  const { currentLocation, location: geoLocation, refreshLocation } = useLocationState();
  const [shareMessage, setShareMessage] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const [isCancellingEmergency, setIsCancellingEmergency] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [shouldLoadMap, setShouldLoadMap] = useState(false);

  // Defer third-party Leaflet engine + OpenStreetMap tiles until first user interaction
  useEffect(() => {
    if (shouldLoadMap) return;
    const activate = () => setShouldLoadMap(true);
    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'touchstart', 'wheel', 'scroll'];
    for (const evt of events) {
      window.addEventListener(evt, activate, { passive: true, once: true });
    }
    return () => {
      for (const evt of events) {
        window.removeEventListener(evt, activate);
      }
    };
  }, [shouldLoadMap]);

  const shareLocation = async () => {
    setShareMessage(null);
    const hasCoordinates =
      Number.isFinite(currentLocation.latitude) && Number.isFinite(currentLocation.longitude);
    const mapUrl = hasCoordinates
      ? `https://www.google.com/maps/search/?api=1&query=${currentLocation.latitude},${currentLocation.longitude}`
      : undefined;
    const locationText = currentLocation.label || 'My current location';
    const text = mapUrl ? `${locationText}\n${mapUrl}` : locationText;

    try {
      if (navigator.share) {
        await navigator.share({ title: 'My location - ResQ', text });
        return;
      }
      if (!navigator.clipboard?.writeText) {
        setShareMessage('Location sharing is not available in this browser.');
        return;
      }
      await navigator.clipboard.writeText(text);
      setShareMessage('Location details copied to clipboard.');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setShareMessage('Could not share or copy your location. Please try again.');
    }
  };

  const hasGeoLocation =
    typeof geoLocation?.latitude === 'number' &&
    Number.isFinite(geoLocation.latitude) &&
    typeof geoLocation?.longitude === 'number' &&
    Number.isFinite(geoLocation.longitude);
  const userLat = hasGeoLocation ? geoLocation!.latitude : undefined;
  const userLng = hasGeoLocation ? geoLocation!.longitude : undefined;

  const emergenciesQ = useQuery({
    queryKey: ['emergency-requests', 'dashboard'],
    queryFn: () => emergencyApi.list({ limit: 10 }),
    refetchInterval: 30_000,
  });

  const appointmentsQ = useQuery({
    queryKey: ['citizen-appointments', 'dashboard'],
    queryFn: () => hospitalAppointmentApi.listMyAppointments({ limit: 10 }),
  });

  const careRequestsQ = useQuery({
    queryKey: ['citizen-care-requests', 'dashboard'],
    queryFn: () => hospitalCareRequestApi.listMyRequests({ limit: 10 }),
  });

  const nearbyHospitalsQ = useQuery({
    queryKey: ['facilities', 'dashboard-nearby', userLat, userLng],
    queryFn: () =>
      facilityApi.search({
        ...(typeof userLat === 'number' && typeof userLng === 'number'
          ? { latitude: userLat, longitude: userLng, radiusMeters: 15000 }
          : {}),
        limit: 12,
      }),
  });

  const nearbyAmbulancesQ = useQuery({
    queryKey: ['maps', 'nearby-ambulances', userLat, userLng],
    queryFn: () => mapsApi.nearbyAmbulances(userLat!, userLng!, 15000, 8),
    enabled: hasGeoLocation,
    refetchInterval: 10_000,
  });

  const ambulancesQ = useQuery({
    queryKey: ['user', 'ambulances'],
    queryFn: userApi.ambulances,
    refetchInterval: 30_000,
  });

  const ambulances = useMemo(() => ambulancesQ.data?.items ?? [], [ambulancesQ.data?.items]);
  const hospitals = useMemo(() => nearbyHospitalsQ.data?.items ?? [], [nearbyHospitalsQ.data?.items]);
  const allEmergencies = useMemo(() => emergenciesQ.data?.items ?? [], [emergenciesQ.data?.items]);
  const allAppointments = useMemo(() => appointmentsQ.data?.items ?? [], [appointmentsQ.data?.items]);
  const allCareRequests = useMemo(() => careRequestsQ.data?.items ?? [], [careRequestsQ.data?.items]);

  const activeEmergency = allEmergencies.find((e) =>
    ['RECEIVED', 'REVIEWING', 'PREPARING', 'AMBULANCE_COORDINATION'].includes(e.status),
  );

  const handleCancelEmergency = async () => {
    if (!activeEmergency) return;
    if (!window.confirm(`Cancel this open emergency request (${activeEmergency.requestCode})?`)) return;
    setIsCancellingEmergency(true);
    setCancelError(null);
    try {
      await emergencyApi.cancel(activeEmergency.id);
      await clearCachedUserRecord('active_sos');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['emergency-requests'] }),
        queryClient.invalidateQueries({ queryKey: ['user', 'emergencies'] }),
        queryClient.invalidateQueries({ queryKey: ['emergency-requests', 'dashboard'] }),
      ]);
    } catch (error) {
      setCancelError(emergencyCancellationErrorMessage(error));
    } finally {
      setIsCancellingEmergency(false);
    }
  };

  const totalCareRequestsCount = allCareRequests.length + allEmergencies.length;

  const recentFeed = useMemo(() => {
    const emergencyRows = allEmergencies.slice(0, 3).map((req) => ({
      id: `em-${req.id}`,
      title: req.situationType || 'Medical Emergency',
      subtitle: currentLocation.label || 'Emergency dispatch',
      time: formatRelativeTime(req.createdAt),
      status: req.status,
      to: ROUTES.USER.TRACKING(req.id),
      isAmbulance: req.status === 'AMBULANCE_COORDINATION',
    }));

    const careRows = allCareRequests.slice(0, 2).map((req) => ({
      id: `cr-${req._id}`,
      title:
        req.serviceDepartment ||
        req.requestType.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (l) => l.toUpperCase()),
      subtitle:
        typeof req.hospitalId === 'object' && req.hospitalId
          ? req.hospitalId.name
          : 'Hospital Care Request',
      time: formatRelativeTime(req.createdAt),
      status: req.status,
      to: ROUTES.USER.CARE_INQUIRIES,
      isAmbulance: false,
    }));

    const apptRows = allAppointments.slice(0, 2).map((item) => ({
      id: `ap-${item._id}`,
      title: item.serviceDepartment || 'Doctor Appointment',
      subtitle:
        typeof item.hospitalId === 'object' && item.hospitalId
          ? item.hospitalId.name
          : 'Scheduled Visit',
      time: `${item.slotDate} · ${item.startTime}`,
      status: item.status,
      to: ROUTES.USER.APPOINTMENTS,
      isAmbulance: false,
    }));

    return [...emergencyRows, ...careRows, ...apptRows].slice(0, 4);
  }, [allEmergencies, allCareRequests, allAppointments, currentLocation.label]);

  const hospitalMarkers = useMemo(
    () =>
      hospitals
        .filter(
          (h) =>
            typeof (h as Facility & { latitude?: number }).latitude === 'number' &&
            typeof (h as Facility & { longitude?: number }).longitude === 'number',
        )
        .map((h) => ({
          id: h.id,
          latitude: (h as Facility & { latitude: number }).latitude,
          longitude: (h as Facility & { longitude: number }).longitude,
          title: h.name,
          type: 'HOSPITAL' as const,
          subtitle: h.type,
          isEmergency: true,
        })),
    [hospitals],
  );

  const ambulanceMarkers = useMemo(() => {
    if (!hasGeoLocation || typeof userLat !== 'number' || typeof userLng !== 'number') return [];
    return (nearbyAmbulancesQ.data?.items ?? [])
      .map((ambulance) => ({
        ambulance,
        distanceMeters: distanceBetween(userLat, userLng, ambulance.latitude, ambulance.longitude),
      }))
      .sort((a, b) => a.distanceMeters - b.distanceMeters)
      .map(({ ambulance, distanceMeters }) => ({
        id: ambulance.id,
        latitude: ambulance.latitude,
        longitude: ambulance.longitude,
        title: `Ambulance · ${formatDistance(distanceMeters)}`,
        subtitle: `${ambulance.status === 'AVAILABLE' ? 'Available' : 'Assigned'} · ${formatLocationAge(ambulance.updatedAt)}`,
        type: 'AMBULANCE' as const,
        metadata: { isAvailable: ambulance.status === 'AVAILABLE' },
      }));
  }, [hasGeoLocation, userLat, userLng, nearbyAmbulancesQ.data?.items]);

  const mapMarkers = useMemo(
    () => [...hospitalMarkers, ...ambulanceMarkers],
    [hospitalMarkers, ambulanceMarkers],
  );

  const maxOverviewBar = Math.max(
    ambulances.length,
    hospitals.length,
    allAppointments.length,
    totalCareRequestsCount,
    1,
  );

  return (
    <div className="mx-auto w-full max-w-[1440px] min-w-0 flex-1 bg-[#070709] p-4 font-sans text-zinc-100 sm:p-6 lg:p-8 space-y-5">
      {/* Active Emergency Banner (if open) */}
      {activeEmergency && (
        <div className="space-y-3 rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 backdrop-blur-xl shadow-2xl shadow-rose-950/40 sm:px-5">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-600 to-rose-700 shadow-lg shadow-rose-950/60">
                <AlertTriangle className="h-5 w-5 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-500" />
                  </span>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-rose-400">
                    Emergency request is open
                  </p>
                </div>
                <p className="mt-0.5 text-sm font-bold text-white">{activeEmergency.situationType}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {activeEmergency.canCancel !== false && (
                <button
                  type="button"
                  disabled={isCancellingEmergency}
                  onClick={() => void handleCancelEmergency()}
                  className="flex cursor-pointer items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/15 px-4 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-50"
                >
                  <XCircle className="h-4 w-4" />
                  <span>{isCancellingEmergency ? 'Cancelling…' : 'Cancel request'}</span>
                </button>
              )}
              <Link
                to={ROUTES.USER.TRACKING(activeEmergency.id)}
                className="flex shrink-0 items-center gap-2 rounded-full bg-gradient-to-r from-rose-600 to-rose-500 px-5 py-2 text-xs font-semibold text-white shadow-lg shadow-rose-950/60 transition hover:from-rose-500 hover:to-rose-400"
              >
                <Navigation className="h-3.5 w-3.5" />
                <span>Track dispatch</span>
              </Link>
            </div>
          </div>
          {cancelError && (
            <p role="alert" className="rounded-xl border border-rose-500/30 bg-black/30 px-3.5 py-2 text-xs text-rose-200">
              {cancelError}
            </p>
          )}
        </div>
      )}

      {/* ─── 1. Hero Banner ─────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0d0a0e] p-6 shadow-2xl sm:p-8">
        <img
          src={heroScene}
          alt=""
          aria-hidden="true"
          width={960}
          height={540}
          loading="eager"
          decoding="sync"
          fetchPriority="high"
          className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-[58%] object-cover object-right opacity-80 md:block"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(13,10,14,0.98) 0%, rgba(13,10,14,0.9) 45%, rgba(13,10,14,0.28) 100%)',
          }}
        />
        <div className="pointer-events-none absolute -left-16 top-0 h-56 w-56 rounded-full bg-rose-600/15 blur-3xl" />

        <div className="relative z-10 max-w-xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1 text-xs font-medium text-zinc-300 backdrop-blur-md">
            <span>Welcome to ResQ Citizen Portal</span>
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-[42px] lg:leading-[1.12]">
            Emergency medical care,
            <span className="block text-rose-500">just a tap away</span>
          </h1>

          <p className="mt-3 max-w-md text-xs leading-relaxed text-zinc-400 sm:text-sm">
            Coordinate urgent response, locate verified hospitals, and track care in real time.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              to={ROUTES.USER.EMERGENCY}
              className="inline-flex items-center gap-2 rounded-full border border-rose-500/45 bg-rose-950/35 px-5 py-2.5 text-xs font-semibold text-white transition hover:border-rose-400 hover:bg-rose-600/35"
            >
              <span>Emergency help</span>
              <ArrowRight className="h-3.5 w-3.5 text-rose-400" />
            </Link>
            <Link
              to={ROUTES.USER.SOS}
              className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-5 py-2.5 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.08]"
            >
              <span>Quick SOS</span>
              <ArrowRight className="h-3.5 w-3.5 text-zinc-400" />
            </Link>
          </div>
        </div>
      </section>

      {/* ─── 2. 2x2 Citizen Navigation Cards ────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {[
          {
            label: 'Find Ambulance',
            tag: 'Request help',
            description: 'Locate available BLS/ALS ambulances and trigger urgent dispatch.',
            icon: Ambulance,
            to: ROUTES.USER.AMBULANCES,
          },
          {
            label: 'Nearby Hospitals',
            tag: 'Search care',
            description: 'Browse verified emergency centers, live availability, and directions.',
            icon: Building2,
            to: ROUTES.USER.HOSPITALS,
          },
          {
            label: 'Appointments',
            tag: 'Book a visit',
            description: 'View scheduled doctor visits or book a consultation at nearby hospitals.',
            icon: Calendar,
            to: ROUTES.USER.APPOINTMENTS,
          },
          {
            label: 'Care Requests',
            tag: 'Direct connect',
            description: 'Track direct hospital care inquiries and active medical coordination.',
            icon: HeartPulse,
            to: ROUTES.USER.CARE_INQUIRIES,
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="group relative flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-[#0d0a0d]/95 p-5 transition-colors hover:border-rose-500/40 hover:bg-white/[0.04] shadow-xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-400 shadow-[0_0_20px_rgba(244,63,94,0.14)] transition group-hover:bg-rose-500/20">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-white">{card.label}</h2>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-400">{card.description}</p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[10px] font-medium text-zinc-300">
                  {card.tag}
                </span>
              </div>

              <div className="flex items-center justify-between pt-1">
                <Link
                  to={card.to}
                  aria-label={`Open ${card.label}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.06] px-4 py-2 text-xs font-medium text-zinc-100 transition hover:border-rose-500 hover:bg-rose-600 hover:text-white"
                >
                  <span>Open</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          );
        })}
      </div>

      {/* ─── 3. Live Nearby Map Card ────────────────────────────────────────── */}
      <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#0d0a0d]/95 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <MapPin className="h-4 w-4 text-rose-500" />
            <h2 className="text-sm font-semibold text-white">Live Nearby Care &amp; Hospitals</h2>
          </div>

          <Link
            to={ROUTES.USER.HOSPITALS}
            aria-label="View all nearby hospitals"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.08]"
          >
            <span>View All</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="relative h-[340px] w-full bg-zinc-950">
          {(hospitalMarkers.length > 0 || hasGeoLocation) && shouldLoadMap ? (
            <MapView
              center={
                hasGeoLocation
                  ? { latitude: userLat!, longitude: userLng! }
                  : {
                      latitude: (hospitalMarkers[0] as { latitude: number }).latitude,
                      longitude: (hospitalMarkers[0] as { longitude: number }).longitude,
                    }
              }
              userLocation={hasGeoLocation ? currentLocation : undefined}
              zoom={13}
              markers={mapMarkers}
              interactive
              showZoomControls={false}
              scrollWheelZoom={false}
              autoFitBounds={false}
              onRecenter={refreshLocation}
              options={{ styles: darkMapStyle }}
              styles={darkMapStyle}
              className="h-full w-full"
            />
          ) : hospitalMarkers.length > 0 || hasGeoLocation ? (
            <div className="grid-texture flex h-full flex-col items-center justify-center gap-3 bg-[#09090d] text-xs text-zinc-400">
              <MapPin className="h-6 w-6 text-rose-500" aria-hidden="true" />
              <p>Interactive nearby hospital &amp; ambulance map ready.</p>
              <button
                type="button"
                onClick={() => setShouldLoadMap(true)}
                className="cursor-pointer rounded-full border border-white/10 bg-white/[0.06] px-4 py-1.5 text-xs font-medium text-zinc-100 transition-colors hover:border-rose-500/40 hover:bg-rose-500/15"
              >
                Load live map
              </button>
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 bg-zinc-950 text-xs text-zinc-400">
              <MapPin className="h-6 w-6 text-rose-500" />
              <p>Enable GPS location to view nearby hospitals and emergency units.</p>
            </div>
          )}

          {/* Top-left floating dark legend pill */}
          <div className="pointer-events-auto absolute left-4 top-4 z-20 flex flex-wrap items-center gap-3 rounded-full border border-white/10 bg-[#0b0b0f]/90 px-4 py-1.5 text-[11px] font-medium text-zinc-200 shadow-xl backdrop-blur-md">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-rose-500" />
              Active
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-sky-400" />
              24/7 Emergency
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Verified
            </span>
          </div>

          {/* Bottom floating telemetry bar */}
          <Link
            to={ROUTES.USER.HOSPITALS}
            aria-label="Open nearby hospitals directory from live map summary"
            className="pointer-events-auto absolute bottom-3 left-4 right-4 z-20 flex items-center justify-between rounded-xl border border-white/10 bg-[#0b0b0f]/90 px-4 py-2 text-xs text-zinc-200 shadow-xl backdrop-blur-md transition hover:border-white/20"
          >
            <span className="flex items-center gap-2 truncate">
              <span className="h-2 w-2 shrink-0 rounded-full bg-rose-500" />
              <span className="truncate">
                {hospitals.length} nearby hospitals · {ambulanceMarkers.length} active ambulances in your area
              </span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400" />
          </Link>
        </div>
      </section>

      {/* ─── 4. Recent Emergency & Care Requests ────────────────────────────── */}
      <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#0d0a0d]/95 p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ListChecks className="h-4 w-4 text-rose-500" />
            <h2 className="text-sm font-semibold text-white">Recent Care &amp; Emergency Requests</h2>
          </div>

          <Link
            to={ROUTES.USER.CARE_INQUIRIES}
            aria-label="View all recent care and emergency requests"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.08]"
          >
            <span>View All</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {emergenciesQ.isLoading || careRequestsQ.isLoading || appointmentsQ.isLoading ? (
          <div className="py-8 text-center text-xs text-zinc-400">Loading recent activity…</div>
        ) : recentFeed.length === 0 ? (
          <div className="rounded-xl border border-white/5 bg-white/[0.02] px-4 py-6 text-center text-xs text-zinc-400">
            No recent emergencies, appointments, or care inquiries yet.
          </div>
        ) : (
          <div className="space-y-2.5">
            {recentFeed.map((item) => (
              <Link
                key={item.id}
                to={item.to}
                className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3 transition hover:border-white/15 hover:bg-white/[0.04]"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-rose-500/25 bg-rose-500/10 text-rose-400">
                    {item.isAmbulance ? (
                      <Ambulance className="h-4 w-4" />
                    ) : (
                      <Cross className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-white sm:text-sm">{item.title}</p>
                    <p className="mt-0.5 truncate text-[11px] text-zinc-400">{item.subtitle}</p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-4">
                  <span className="hidden items-center gap-1.5 font-mono text-[11px] text-zinc-400 sm:inline-flex">
                    <Clock className="h-3 w-3 text-zinc-400" />
                    {item.time}
                  </span>
                  <span
                    className={`rounded-full border px-3 py-1 text-[11px] font-medium ${requestStatusPill(
                      item.status,
                    )}`}
                  >
                    {requestStatusLabel(item.status)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* ─── 5. Emergency Help Banner ───────────────────────────────────────── */}
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-rose-500/20 bg-gradient-to-r from-rose-950/25 via-[#0d0a0d] to-[#0d0a0d] p-5 shadow-xl sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-rose-500/30 bg-rose-500/15 text-rose-400">
            <LifeBuoy className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white">Emergency Help</h2>
            <p className="text-xs text-zinc-400">Need immediate assistance? Contact our support team.</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to={ROUTES.USER.EMERGENCY}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-rose-600 to-rose-500 px-5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-rose-950/50 transition hover:from-rose-500 hover:to-rose-400"
          >
            <span>Ask for emergency help</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            to={ROUTES.USER.SUPPORT}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-600/20 px-5 py-2.5 text-xs font-semibold text-rose-100 transition hover:bg-rose-600 hover:text-white"
          >
            <span>Contact Support</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>

      {/* ─── 6. Bottom 2-Column Overview & Quick Actions ────────────────────── */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Left: Care Overview Stats with Progress Bars */}
        <section className="rounded-2xl border border-white/10 bg-[#0d0a0d]/95 p-5 shadow-2xl">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-rose-500" />
              <h2 className="text-sm font-semibold text-white">Care Telemetry</h2>
            </div>
            <Link
              to={ROUTES.USER.PROFILE}
              aria-label="View care telemetry and medical profile details"
              className="inline-flex items-center gap-1 text-xs font-medium text-rose-400 hover:text-rose-300"
            >
              <span>View Details</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>

          <div className="space-y-4">
            {[
              { label: 'Active Ambulances', value: ambulances.length, icon: Ambulance },
              { label: 'Nearby Hospitals', value: hospitals.length, icon: Building2 },
              { label: 'Doctor Appointments', value: allAppointments.length, icon: Calendar },
              { label: 'Care Requests', value: totalCareRequestsCount, icon: HeartPulse },
            ].map((row) => {
              const RowIcon = row.icon;
              const widthPct = Math.max(8, Math.round((row.value / maxOverviewBar) * 100));
              return (
                <div key={row.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2.5 text-zinc-300">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-rose-500/25 bg-rose-500/10 text-rose-400">
                        <RowIcon className="h-3.5 w-3.5" />
                      </span>
                      <span>{row.label}</span>
                    </span>
                    <span className="font-mono font-bold text-white tabular-nums">{row.value}</span>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
                    <div
                      className="h-full w-full origin-left rounded-full bg-gradient-to-r from-rose-600 to-rose-400 transition-transform duration-300"
                      style={{ transform: `scaleX(${(row.value === 0 ? 6 : widthPct) / 100})` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Quick Actions 2x2 Grid */}
        <section className="rounded-2xl border border-white/10 bg-[#0d0a0d]/95 p-5 shadow-2xl">
          <div className="mb-4 flex items-center gap-2">
            <Zap className="h-4 w-4 text-rose-500" />
            <h2 className="text-sm font-semibold text-white">Quick Actions</h2>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <a
              href="tel:108"
              className="flex flex-col items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] p-4 text-center transition hover:border-rose-500/40 hover:bg-white/[0.05]"
            >
              <PhoneCall className="h-5 w-5 text-zinc-200" />
              <span className="text-xs font-medium text-zinc-200">Call 108 Ambulance</span>
            </a>

            <button
              type="button"
              onClick={() => void shareLocation()}
              className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] p-4 text-center transition hover:border-rose-500/40 hover:bg-white/[0.05]"
            >
              <Share2 className="h-5 w-5 text-zinc-200" />
              <span className="text-xs font-medium text-zinc-200">Share GPS Location</span>
            </button>

            <Link
              to={ROUTES.USER.EMERGENCY_CONTACTS}
              className="flex flex-col items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] p-4 text-center transition hover:border-rose-500/40 hover:bg-white/[0.05]"
            >
              <Users className="h-5 w-5 text-zinc-200" />
              <span className="text-xs font-medium text-zinc-200">Emergency Contacts</span>
            </Link>

            <Link
              to={ROUTES.USER.MEDICAL_ID}
              className="flex flex-col items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] p-4 text-center transition hover:border-rose-500/40 hover:bg-white/[0.05]"
            >
              <FileText className="h-5 w-5 text-zinc-200" />
              <span className="text-xs font-medium text-zinc-200">Health &amp; Medical ID</span>
            </Link>
          </div>

          {shareMessage && (
            <p role="status" className="mt-3 text-center text-xs text-emerald-400">
              {shareMessage}
            </p>
          )}
        </section>
      </div>
    </div>
  );
};
