import { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Building2,
  Calendar,
  Clock,
  ChevronRight,
  Navigation,
  MapPin,
  Ambulance,
  Share2,
  FileText,
  Users,
  RefreshCw,
  Zap,
  HeartPulse,
  Activity,
  ArrowUpRight,
  PhoneCall,
  XCircle,
} from 'lucide-react';
import { emergencyApi, emergencyCancellationErrorMessage } from '../../services/emergencyApi';
import { hospitalAppointmentApi, type HospitalAppointment } from '../../services/hospitalAppointmentApi';
import { facilityApi } from '../../services/facilityApi';
import { mapsApi } from '../../services/mapsApi';
import { userApi } from '../../services/userApi';
import type { Facility } from '../../types/facility';
import { ROUTES } from '../../routes/routePaths';
import { StatusBadge } from '../../components/common/StatusBadge';
import { MapView } from '../../components/map/MapView';
import { darkMapStyle } from '../../components/map/darkMapStyle';
import { useLocationState } from '../../hooks/useLocationState';

type TabKey = 'ambulances' | 'hospitals' | 'appointments';

const requestStatusStyle = (status: string): string => {
  if (status === 'RESOLVED' || status === 'CONFIRMED' || status === 'COMPLETED') return 'pill-active';
  if (status === 'CANCELLED') return 'pill-critical';
  if (status === 'PENDING') return 'pill-warning';
  if (['RECEIVED', 'REVIEWING', 'PREPARING', 'AMBULANCE_COORDINATION'].includes(status)) return 'pill-info';
  return 'pill-neutral';
};

const requestStatusLabel = (status: string): string => {
  const map: Record<string, string> = {
    RESOLVED: 'Done',
    CONFIRMED: 'Booked',
    COMPLETED: 'Done',
    CANCELLED: 'Canceled',
    PENDING: 'Waiting',
    RECEIVED: 'In progress',
    REVIEWING: 'In progress',
    PREPARING: 'In progress',
    AMBULANCE_COORDINATION: 'Ambulance request open',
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

// ─── Obsidian Dark Glass Container ──────────────────────────────────────────
const DarkGlassCard = ({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) => (
  <div
    className={`bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-5 hover:border-white/20 transition-all duration-300 shadow-xl ${className}`}
  >
    {children}
  </div>
);

// ─── Main Citizen Dashboard Component ───────────────────────────────────────
export const UserDashboardPage = () => {
  const navigate = useNavigate();
  const { currentLocation, location: geoLocation, refreshLocation, isUpdating } = useLocationState();
  const [activeTab, setActiveTab] = useState<TabKey>('ambulances');
  const [shareMessage, setShareMessage] = useState<string | null>(null);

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
      setShareMessage('Location details copied to the clipboard.');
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

  const nearbyHospitalsQ = useQuery({
    queryKey: ['facilities', 'dashboard-nearby', userLat, userLng],
    queryFn: () =>
      facilityApi.search({
        ...(typeof userLat === 'number' && typeof userLng === 'number'
          ? { latitude: userLat, longitude: userLng, radiusMeters: 15000 }
          : {}),
        limit: 6,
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
  const ambulances = ambulancesQ.data?.items ?? [];

  const allEmergencies = emergenciesQ.data?.items ?? [];
  const activeEmergency = allEmergencies.find((e) =>
    ['RECEIVED', 'REVIEWING', 'PREPARING', 'AMBULANCE_COORDINATION'].includes(e.status)
  );
  const recentRequests = allEmergencies.slice(0, 4);
  const upcomingAppointment = (appointmentsQ.data?.items ?? []).find(
    (item: HospitalAppointment) => item.status === 'CONFIRMED' || item.status === 'PENDING'
  );
  const queryClient = useQueryClient();
  const [isCancellingEmergency, setIsCancellingEmergency] = useState(false);
  const handleCancelEmergency = async () => {
    if (!activeEmergency) return;
    if (!window.confirm(`Cancel this open emergency request (${activeEmergency.requestCode})?`)) return;
    setIsCancellingEmergency(true);
    try {
      await emergencyApi.cancel(activeEmergency.id);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['emergency-requests'] }),
        queryClient.invalidateQueries({ queryKey: ['user', 'emergencies'] }),
        queryClient.invalidateQueries({ queryKey: ['emergency-requests', 'dashboard'] }),
      ]);
    } catch (error) {
      alert(emergencyCancellationErrorMessage(error));
    } finally {
      setIsCancellingEmergency(false);
    }
  };
  const hospitals = useMemo(() => nearbyHospitalsQ.data?.items ?? [], [nearbyHospitalsQ.data?.items]);

  const hospitalMarkers = useMemo(
    () =>
      hospitals
        .filter(
          (h) =>
            typeof (h as Facility & { latitude?: number }).latitude === 'number' &&
            typeof (h as Facility & { longitude?: number }).longitude === 'number'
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
    [hospitals]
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
    [hospitalMarkers, ambulanceMarkers]
  );

  return (
    <div className="mx-auto w-full max-w-[1800px] min-w-0 flex-1 bg-[#08090a] text-zinc-100 font-sans p-4 sm:p-6 lg:p-8 space-y-6">

      {/* ─── Active Emergency Alert (if in progress) ───────────────────────── */}
      {activeEmergency && (
        <div className="rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-rose-500/10 border border-rose-500/30 backdrop-blur-xl shadow-2xl shadow-rose-950/40">
          <div className="flex items-center gap-3.5">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-rose-600 to-rose-700 flex items-center justify-center shrink-0 shadow-lg shadow-rose-950/60 animate-pulse">
              <AlertTriangle className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
                </span>
                <p className="text-[11px] font-bold uppercase tracking-wider text-rose-400">
                  Emergency request is open
                </p>
              </div>
              <p className="text-sm font-bold text-white mt-0.5">{activeEmergency.situationType}</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            {activeEmergency.canCancel !== false && <button
              type="button"
              disabled={isCancellingEmergency}
              onClick={handleCancelEmergency}
              className="flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-rose-300 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 transition-all cursor-pointer disabled:opacity-50"
            >
              <XCircle className="h-4 w-4" />
              <span>{isCancellingEmergency ? 'Canceling…' : 'Cancel request'}</span>
            </button>}
            <Link
              to={ROUTES.USER.TRACKING(activeEmergency.id)}
              className="flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-black text-white bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-rose-600 shadow-lg shadow-rose-950/60 transition-all cursor-pointer active:scale-95 shrink-0"
            >
              <Navigation className="h-4 w-4" />
              <span>Track ambulance request</span>
            </Link>
          </div>
        </div>
      )}

      {/* ─── Hero Overview Banner ─────────────────────────────────────────── */}
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-zinc-950 via-zinc-900/60 to-zinc-950 border border-white/10 p-6 sm:p-10 shadow-2xl">
        {/* Ambient atmospheric glows */}
        <div
          className="absolute -top-20 -right-20 h-72 w-72 rounded-full pointer-events-none opacity-20 blur-3xl"
          style={{ background: 'radial-gradient(circle, #f43f5e 0%, transparent 70%)' }}
        />
        <div
          className="absolute -bottom-20 left-1/3 h-64 w-64 rounded-full pointer-events-none opacity-10 blur-3xl"
          style={{ background: 'radial-gradient(circle, #3b82f6 0%, transparent 70%)' }}
        />

        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.04] border border-white/10 text-xs font-medium text-zinc-300 mb-4 backdrop-blur-md">
            <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
            <span>ResQ · Live care map</span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-light tracking-tight text-white leading-tight mb-3">
            Emergency medical care, <br />
            <span className="font-bold bg-gradient-to-r from-rose-400 via-rose-300 to-amber-300 bg-clip-text text-transparent">
              just a tap away
            </span>
          </h1>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              to={ROUTES.USER.EMERGENCY}
              className="flex items-center gap-2 rounded-xl px-6 py-3.5 text-sm font-black text-white bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-rose-600 shadow-xl shadow-rose-950/60 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
            >
              <AlertTriangle className="h-4 w-4" />
              <span>Emergency help</span>
            </Link>

            <Link
              to={ROUTES.USER.AMBULANCES}
              className="flex items-center gap-2 rounded-xl px-6 py-3.5 text-sm font-bold text-zinc-200 bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 hover:border-white/20 backdrop-blur-md transition-all cursor-pointer"
            >
              <Ambulance className="h-4 w-4 text-rose-400" />
              <span>Find an ambulance</span>
            </Link>
          </div>
        </div>
      </div>

      {/* ─── 4 Quick Service Bento Cards ──────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            icon: Ambulance,
            label: 'Emergency ambulance',
            badge: 'Request help',
            to: ROUTES.USER.EMERGENCY,
          },
          {
            icon: Building2,
            label: 'Nearby hospitals',
            badge: hospitals.length ? `${hospitals.length} found` : 'Search care',
            to: ROUTES.USER.HOSPITALS,
          },
          {
            icon: Calendar,
            label: 'Appointments',
            badge: 'Book a visit',
            to: ROUTES.USER.APPOINTMENTS,
          },
          {
            icon: HeartPulse,
            label: 'Care requests',
            badge: 'Contact hospital',
            to: ROUTES.USER.REQUESTS,
          },
        ].map((svc) => {
          const Icon = svc.icon;
          return (
            <Link
              key={svc.label}
              to={svc.to}
              className="group relative flex flex-col justify-between bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-5 hover:border-white/20 hover:bg-white/[0.05] transition-all duration-300 shadow-xl hover:shadow-rose-950/30"
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  {/* Icon Styling: Translucent glowing badge */}
                  <div className="bg-rose-500/10 text-rose-400 p-2.5 rounded-xl border border-rose-500/20 group-hover:bg-rose-500/20 transition-all duration-300">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/[0.04] text-zinc-400 border border-white/10">
                    {svc.badge}
                  </span>
                </div>
                <h3 className="text-base font-bold text-white group-hover:text-rose-200 transition-colors">
                  {svc.label}
                </h3>
              </div>

              <div className="mt-5 flex items-center gap-1 text-xs font-semibold text-rose-400 group-hover:text-rose-300 pt-3 border-t border-white/[0.06]">
                <span>Open</span>
                <ChevronRight className="h-3.5 w-3.5 group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>
          );
        })}
      </div>

      {/* ─── Main 2-Column Workspace Grid ─────────────────────────────────── */}
      <div className="grid min-w-0 grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(360px,1fr)]">

        {/* LEFT COLUMN: TomTom Map + Segmented Feed (8 Cols) ──────── */}
        <div className="min-w-0 space-y-6">

          {/* Map Container Frame: Encase TomTom map in dark glass frame */}
          <div className="relative border border-white/10 rounded-2xl overflow-hidden shadow-2xl bg-zinc-950/90 h-[430px] w-full">
            {hospitalMarkers.length > 0 || hasGeoLocation ? (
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
                zoom={14}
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
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-xs text-zinc-400 bg-zinc-950">
                <MapPin className="h-6 w-6 text-rose-500" />
                <p>Location unavailable. Enable GPS to view your live map.</p>
              </div>
            )}

            {/* Floating Overlay Badges: Position live count indicators on top of map */}
            <div className="absolute top-4 left-4 z-20 flex flex-wrap items-center gap-2 pointer-events-auto">
              {/* Ambulances Badge */}
              <div className="bg-zinc-950/80 border border-white/10 backdrop-blur-md text-xs text-zinc-300 rounded-xl px-3 py-1.5 shadow-xl flex items-center gap-2">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500"></span>
                </span>
                <span className="font-semibold text-zinc-200">Nearby ambulances</span>
                <span className="font-mono text-[11px] text-blue-400 font-bold bg-blue-500/10 px-1.5 py-0.5 rounded-md border border-blue-500/20">
                  {ambulanceMarkers.length}
                </span>
              </div>

              {/* Hospitals Badge */}
              <div className="bg-zinc-950/80 border border-white/10 backdrop-blur-md text-xs text-zinc-300 rounded-xl px-3 py-1.5 shadow-xl flex items-center gap-2">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
                </span>
                <span className="font-semibold text-zinc-200">Hospitals</span>
                <span className="font-mono text-[11px] text-rose-400 font-bold bg-rose-500/10 px-1.5 py-0.5 rounded-md border border-rose-500/20">
                  {hospitals.length}
                </span>
              </div>
            </div>

            {/* Bottom Floating Telemetry Strip */}
            <div className="absolute bottom-12 left-4 right-4 z-20 flex flex-wrap items-center gap-2 bg-zinc-950/80 border border-white/10 backdrop-blur-md p-1 rounded-xl shadow-xl">
              <span className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-rose-300 bg-rose-500/20 border border-rose-500/30 rounded-lg">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-400 animate-pulse"></span>
                GPS positions · 10s updates
              </span>
              <span className="px-2 py-1 text-[11px] text-zinc-400 font-medium hidden sm:inline">
                {hasGeoLocation ? (currentLocation.label || 'GPS active') : 'Location unavailable'}
              </span>
              <span role="status" aria-live="polite" className="px-2 py-1 text-[11px] text-zinc-300">
                {nearbyAmbulancesQ.isError
                  ? 'Ambulance locations could not refresh.'
                  : !hasGeoLocation
                    ? 'Enable location to find nearby ambulances.'
                    : nearbyAmbulancesQ.isLoading
                      ? 'Finding nearby ambulances…'
                      : ambulanceMarkers.length === 0
                        ? 'No fresh ambulance positions within 15 km.'
                        : `Showing ${ambulanceMarkers.length} nearest ambulance${ambulanceMarkers.length === 1 ? '' : 's'}.`}
              </span>
              {!hasGeoLocation && (
                <button
                  type="button"
                  onClick={refreshLocation}
                  disabled={isUpdating}
                  className="min-h-11 rounded-lg border border-white/15 bg-white/[0.05] px-3 text-[11px] font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 disabled:cursor-wait disabled:opacity-60"
                >
                  {isUpdating ? 'Locating…' : 'Find nearby units'}
                </button>
              )}
              {nearbyAmbulancesQ.isError && (
                <button
                  type="button"
                  onClick={() => void nearbyAmbulancesQ.refetch()}
                  className="min-h-11 rounded-lg border border-white/15 bg-white/[0.05] px-3 text-[11px] font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
                >
                  Retry locations
                </button>
              )}
            </div>
          </div>

          {/* Tab Navigation & Feed */}
          <DarkGlassCard className="p-6">
            {/* Segmented Tab Switcher */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/10">
              <div className="flex items-center gap-1 bg-white/[0.04] border border-white/10 p-1 rounded-xl backdrop-blur-md">
                {(
                  [
                    { key: 'ambulances', label: 'Active ambulances' },
                    { key: 'hospitals', label: 'Nearby hospitals' },
                    { key: 'appointments', label: 'Book a visit' },
                  ] as { key: TabKey; label: string }[]
                ).map((tab) => {
                  const isActive = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveTab(tab.key)}
                      className={`px-4 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                        isActive
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30 shadow-xs'
                          : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <Activity className="h-3.5 w-3.5 text-rose-400 animate-pulse" />
                <span>Live database feed</span>
              </div>
            </div>

            {/* Tab Feed Content */}
            <div className="pt-5">
              {/* 1. Ambulances Tab Feed */}
              {activeTab === 'ambulances' && (
                ambulancesQ.isLoading ? (
                  <div className="py-12 text-center text-zinc-400">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-rose-400" />
                    <p className="text-xs font-semibold">Checking active ambulances…</p>
                  </div>
                ) : ambulances.length === 0 ? (
                  <div className="py-10 text-center space-y-3">
                    <Ambulance className="h-7 w-7 text-zinc-500 mx-auto" />
                    <p className="text-xs text-zinc-400">No verified ambulances are currently active.</p>
                    <Link
                      to={ROUTES.USER.EMERGENCY}
                      className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition"
                    >
                      Request Emergency SOS
                    </Link>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {ambulances.slice(0, 4).map((amb) => (
                      <div
                        key={amb.id}
                        className="rounded-2xl p-4.5 bg-white/[0.02] border border-white/10 hover:border-white/20 hover:bg-white/[0.04] transition-all duration-200 flex flex-col justify-between gap-3 shadow-md"
                      >
                        <div>
                          <div className="flex items-start justify-between">
                            <div className="flex items-center gap-2.5">
                              <div className="h-10 w-10 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center shrink-0">
                                <Ambulance className="h-5 w-5" />
                              </div>
                              <div>
                                <p className="text-sm font-bold text-white">{amb.vehicleNumber}</p>
                                <p className="text-xs text-zinc-400">{amb.ambulanceType}</p>
                              </div>
                            </div>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                amb.isAvailable ? 'pill-active' : 'pill-warning'
                              }`}
                            >
                              {amb.isAvailable ? 'Available' : amb.currentStatus.replaceAll('_', ' ')}
                            </span>
                          </div>

                          <div className="mt-3.5 flex items-center justify-between text-xs text-zinc-300 pt-3 border-t border-white/[0.06]">
                            <span className="font-semibold text-rose-300 flex items-center gap-1.5">
                              <Clock className="h-3.5 w-3.5" />
                              {amb.serviceArea || 'Regional coverage'}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => navigate(ROUTES.USER.EMERGENCY)}
                          className="w-full rounded-xl py-2.5 text-xs font-bold transition-all duration-200 cursor-pointer bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-rose-600 text-white shadow-lg shadow-rose-950/50 active:scale-95"
                        >
                          Request Emergency SOS
                        </button>
                      </div>
                    ))}
                  </div>
                )
              )}

              {/* 2. Hospitals Tab Feed */}
              {activeTab === 'hospitals' && (
                <div className="space-y-3">
                  {nearbyHospitalsQ.isLoading ? (
                    <div className="py-12 text-center text-zinc-400">
                      <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-rose-400" />
                      <p className="text-xs font-semibold">Looking for nearby care…</p>
                    </div>
                  ) : hospitals.length === 0 ? (
                    <p className="py-10 text-center text-xs text-zinc-400">
                      No hospitals found in immediate vicinity. Expand search radius.
                    </p>
                  ) : (
                    hospitals.map((h: Facility) => (
                      <Link
                        key={h.id}
                        to={ROUTES.USER.HOSPITAL_DETAIL(h.id)}
                        className="flex items-center justify-between rounded-xl p-3.5 bg-white/[0.02] border border-white/10 hover:border-white/20 hover:bg-white/[0.04] transition-all group"
                      >
                        <div className="flex items-center gap-3.5">
                          <div className="h-10 w-10 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center shrink-0 group-hover:bg-rose-500/20 transition-colors">
                            <Building2 className="h-5 w-5" />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-white group-hover:text-rose-200 transition-colors">
                              {h.name}
                            </p>
                            <p className="text-[11px] text-zinc-400 mt-0.5">
                              {h.type} · {h.distance || 'Distance unavailable'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          {h.emergencyAvailable && (
                            <span className="hidden sm:inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                              Emergency Available
                            </span>
                          )}
                          <ChevronRight className="h-4 w-4 text-zinc-500 group-hover:text-rose-400 group-hover:translate-x-1 transition-all" />
                        </div>
                      </Link>
                    ))
                  )}

                  <Link
                    to={ROUTES.USER.HOSPITALS}
                    className="flex items-center justify-center gap-1.5 rounded-xl py-3 text-xs font-bold text-rose-300 bg-rose-500/10 border border-rose-500/20 hover:bg-rose-500/20 transition-all mt-4"
                  >
                    <span>View nearby care</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}

              {/* 3. Appointments Tab Feed */}
              {activeTab === 'appointments' && (
                <div className="space-y-4">
                  {upcomingAppointment ? (
                    <div className="rounded-2xl p-4 bg-emerald-500/10 border border-emerald-500/20">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                            <p className="text-xs font-bold text-emerald-300 uppercase tracking-wider">
                              Confirmed visit
                            </p>
                          </div>
                          <p className="text-sm font-bold text-white mt-1">
                            {upcomingAppointment.serviceDepartment}
                          </p>
                          <p className="text-xs text-zinc-300 mt-0.5">
                            {typeof upcomingAppointment.hospitalId === 'object' && upcomingAppointment.hospitalId
                              ? upcomingAppointment.hospitalId.name
                              : 'Hospital Facility'}
                          </p>
                          <div className="flex items-center gap-1.5 mt-2.5 text-xs text-zinc-400">
                            <Clock className="h-3.5 w-3.5 text-emerald-400" />
                            <span>{upcomingAppointment.slotDate} at {upcomingAppointment.startTime}</span>
                          </div>
                        </div>

                        <StatusBadge
                          variant={upcomingAppointment.status === 'CONFIRMED' ? 'verified' : 'waitTime'}
                          label={upcomingAppointment.status === 'CONFIRMED' ? 'Confirmed' : 'Waiting'}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="py-8 text-center text-xs text-zinc-400">
                      <Calendar className="h-8 w-8 text-zinc-600 mx-auto mb-2" />
                      <p>You have no upcoming visits.</p>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-3 pt-2">
                    <Link
                      to={ROUTES.USER.HOSPITALS}
                      className="flex-1 flex items-center justify-center gap-2 rounded-xl py-3 text-xs font-bold text-white bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-rose-600 shadow-lg shadow-rose-950/50 transition-all"
                    >
                      <Calendar className="h-4 w-4" />
                      <span>Book a visit</span>
                    </Link>
                    <Link
                      to={ROUTES.USER.APPOINTMENTS}
                      className="flex items-center justify-center gap-1.5 rounded-xl px-5 py-3 text-xs font-semibold text-zinc-300 bg-white/[0.04] border border-white/10 hover:bg-white/[0.08] transition-all"
                    >
                      <span>Past visits</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </DarkGlassCard>
        </div>

        {/* RIGHT COLUMN: Location, Dedicated SOS, Telemetry & Quick Bento (4 Cols) ─── */}
        <div className="min-w-0 space-y-6">

          {/* Location Telemetry Card */}
          <DarkGlassCard className="p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="bg-rose-500/10 text-rose-400 p-2.5 rounded-xl border border-rose-500/20 shrink-0">
                  <MapPin className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Your location</p>
                  </div>
                  <p className="text-xs font-semibold text-white truncate max-w-[180px] mt-0.5">
                    {hasGeoLocation ? (currentLocation.label || 'GPS location active') : 'Location unavailable'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={refreshLocation}
                disabled={isUpdating}
                className="text-xs font-bold text-rose-400 hover:text-rose-300 transition cursor-pointer shrink-0"
              >
                {isUpdating ? 'Updating…' : 'Update'}
              </button>
            </div>
          </DarkGlassCard>

          {/* Dedicated Dark Glass Emergency SOS Card with Glowing Pulse Action */}
          <div className="relative rounded-2xl p-6 bg-gradient-to-br from-rose-950/60 via-zinc-950 to-zinc-950 border border-rose-500/30 shadow-2xl shadow-rose-950/50 overflow-hidden">
            <div className="flex items-center gap-3.5 mb-3">
              <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-rose-600 to-rose-700 flex items-center justify-center shrink-0 shadow-lg shadow-rose-950/80 animate-pulse">
                <AlertTriangle className="h-6 w-6 text-white" />
              </div>
              <div>
                <p className="text-base font-black text-white">Emergency help</p>
                <p className="text-xs text-rose-300/80">Send a request for emergency help</p>
              </div>
            </div>

            <Link
              to={ROUTES.USER.EMERGENCY}
              className="flex items-center justify-center gap-2 w-full py-3.5 rounded-xl bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-rose-600 text-white font-black text-sm shadow-xl shadow-rose-950/80 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
            >
              <PhoneCall className="h-4 w-4 animate-pulse" />
              <span>Ask for emergency help</span>
            </Link>
          </div>

          {/* Quick Actions Bento Grid */}
          <DarkGlassCard className="p-5">
            <h3 className="text-xs font-bold text-zinc-300 uppercase tracking-wider mb-4">
              Quick actions
            </h3>
            <div className="grid grid-cols-2 gap-3">
              {[
                {
                  icon: PhoneCall,
                  label: 'Call 108 for an ambulance',
                  sub: 'Direct line',
                  action: () => {
                    window.location.href = 'tel:108';
                  },
                },
                {
                  icon: Share2,
                  label: 'Share location',
                  sub: 'Share your location',
                  action: () => void shareLocation(),
                },
                {
                  icon: Users,
                  label: 'Emergency contacts',
                  sub: 'Manage your contacts',
                  to: ROUTES.USER.EMERGENCY_CONTACTS,
                },
                {
                  icon: FileText,
                  label: 'Health details',
                  sub: 'Blood type and allergies',
                  to: ROUTES.USER.MEDICAL_ID,
                },
              ].map((qa) => {
                const Icon = qa.icon;
                const content = (
                  <div className="flex h-full flex-col items-start rounded-xl border border-white/10 bg-white/[0.02] p-3 transition-all hover:border-white/20 hover:bg-white/[0.05]">
                    <div className="bg-rose-500/10 text-rose-400 p-2 rounded-lg border border-rose-500/20 mb-2">
                      <Icon className="h-4 w-4" />
                    </div>
                    <p className="text-xs font-bold text-white leading-tight">{qa.label}</p>
                    <p className="text-[10px] text-zinc-400 mt-0.5">{qa.sub}</p>
                  </div>
                );
                return qa.to ? (
                  <Link key={qa.label} to={qa.to} className="block h-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400">
                    {content}
                  </Link>
                ) : (
                  <button key={qa.label} type="button" onClick={qa.action} className="h-full w-full cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 rounded-xl">
                    {content}
                  </button>
                );
              })}
            </div>
            {shareMessage && (
              <p role="status" className="mt-3 text-xs text-zinc-400">
                {shareMessage}
              </p>
            )}
          </DarkGlassCard>

          {/* Recent Requests Feed */}
          <DarkGlassCard className="p-5">
            <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-3">
              <h3 className="text-xs font-bold text-white flex items-center gap-2">
                <Zap className="h-3.5 w-3.5 text-rose-400" />
                <span>Recent requests</span>
              </h3>
              <Link to={ROUTES.USER.REQUESTS} className="text-[11px] font-semibold text-rose-400 hover:text-rose-300 transition">
                View All
              </Link>
            </div>

            <div className="space-y-2.5">
              {emergenciesQ.isLoading ? (
                <div className="py-6 text-center text-zinc-400 text-xs">
                  <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-1 text-rose-400" />
                  <span>Loading recent updates…</span>
                </div>
              ) : recentRequests.length === 0 ? (
                <div className="py-6 text-center space-y-2">
                  <p className="text-xs text-zinc-400">No recent emergency requests.</p>
                  <Link
                    to={ROUTES.USER.EMERGENCY}
                    className="inline-block text-xs font-semibold text-rose-400 hover:text-rose-300"
                  >
                    Request emergency help →
                  </Link>
                </div>
              ) : (
                recentRequests.map((req) => (
                  <Link
                    key={req.id}
                    to={ROUTES.USER.TRACKING(req.id)}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.02] border border-white/5 hover:border-white/10 hover:bg-white/[0.04] transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="bg-rose-500/10 text-rose-400 p-1.5 rounded-lg border border-rose-500/20 shrink-0">
                        <AlertTriangle className="h-3.5 w-3.5" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-white">{req.situationType}</p>
                        <p className="text-[10px] text-zinc-500 font-mono">
                          {new Date(req.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${requestStatusStyle(req.status)}`}>
                      {requestStatusLabel(req.status)}
                    </span>
                  </Link>
                ))
              )}
            </div>
          </DarkGlassCard>

          {/* National & State Emergency Directory */}
          <DarkGlassCard className="p-5">
            <h3 className="text-xs font-bold text-white mb-3.5 flex items-center gap-2">
              <PhoneCall className="h-3.5 w-3.5 text-rose-400" />
              <span>Emergency phone numbers</span>
            </h3>
            <div className="space-y-1.5">
              {[
                { label: 'Ambulance', no: '108', color: '#f43f5e' },
                { label: 'Emergency services', no: '112', color: '#fb7185' },
                { label: 'Police', no: '100', color: '#60a5fa' },
                { label: 'Fire service', no: '101', color: '#fb923c' },
                { label: 'Women’s helpline', no: '181', color: '#c084fc' },
              ].map((n) => (
                <a
                  key={n.no}
                  href={`tel:${n.no}`}
                  className="flex items-center justify-between rounded-xl px-3 py-2 bg-white/[0.02] border border-white/5 hover:border-white/15 hover:bg-white/[0.05] transition-all cursor-pointer"
                >
                  <span className="text-xs text-zinc-300 font-medium">{n.label}</span>
                  <span className="text-xs font-bold font-mono px-2 py-0.5 rounded-md bg-white/[0.04]" style={{ color: n.color }}>
                    {n.no}
                  </span>
                </a>
              ))}
            </div>
          </DarkGlassCard>

        </div>
      </div>
    </div>
  );
};
