import { useMemo, useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Users,
  Building2,
  Ambulance,
  UserRoundCog,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  TrendingUp,
  RefreshCw,
  MapPin,
  Activity,
  Phone,
  Flame,
  Zap,
} from 'lucide-react';
import { MapView } from '../../components/map/MapView';
import { darkMapStyle } from '../../components/map/darkMapStyle';
import {
  AdminBadge,
  AdminButton,
  AdminErrorBanner,
  SparkWave,
  type MetricSparkTone,
} from '../../components/admin/AdminPrimitives';
import { DEFAULT_JAIPUR_COORDINATES } from '../../types/maps';
import { adminApi } from '../../services/adminApi';
import { useAuth } from '../../context/AuthContext';
import type { AdminOverview } from '../../types/adminManagement';

const fmt = (n: number) =>
  n >= 1_000_000
    ? `${(n / 1_000_000).toFixed(1)}M`
    : n >= 1_000
      ? `${(n / 1_000).toFixed(1)}K`
      : String(n);

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

const DONUT_COLORS = ['#38bdf8', '#10b981', '#f59e0b'];
const DonutChart = ({
  segments,
  total,
}: {
  segments: { label: string; pct: number; color: string }[];
  total: number;
}) => {
  const r = 46;
  const cx = 60;
  const cy = 60;
  const circumference = 2 * Math.PI * r;
  const dashes = segments.map((seg) => (seg.pct / 100) * circumference);
  const arcs = segments.map((seg, i) => {
    const dash = dashes[i] ?? 0;
    const gap = circumference - dash;
    const offset = dashes.slice(0, i).reduce((acc, d) => acc + d, 0);
    return (
      <circle
        key={seg.label}
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke={seg.color}
        strokeWidth="14"
        strokeDasharray={`${dash} ${gap}`}
        strokeDashoffset={-offset}
        style={{ transform: 'rotate(-90deg)', transformOrigin: `${cx}px ${cy}px` }}
      />
    );
  });
  return (
    <svg width={120} height={120} viewBox="0 0 120 120" className="shrink-0">
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="14" />
      {arcs}
      <text x={cx} y={cy - 5} textAnchor="middle" fontSize="14" fontWeight="700" fill="#fafafa" fontFamily="monospace">
        {fmt(total)}
      </text>
      <text x={cx} y={cy + 11} textAnchor="middle" fontSize="9" fill="#a1a1aa">
        Total
      </text>
    </svg>
  );
};

const BarChart7Days = ({ data }: { data: { day: string; total: number }[] }) => {
  const maxVal = Math.max(...data.map((d) => d.total), 1);
  const barH = 84;
  return (
    <div className="flex h-[108px] items-end justify-between gap-2 px-1">
      {data.map((d) => (
        <div key={d.day} className="flex flex-1 flex-col items-center gap-1.5">
          <div className="relative flex w-full items-end justify-center" style={{ height: barH }}>
            <div
              className="w-4 rounded-t bg-gradient-to-t from-rose-600 to-rose-400 transition-all"
              style={{
                height: `${d.total > 0 ? Math.max((d.total / maxVal) * barH, 4) : 2}px`,
                opacity: d.total > 0 ? 1 : 0.2,
              }}
              title={`${d.day}: ${d.total} requests`}
            />
          </div>
          <span className="font-mono text-[10px] font-medium text-zinc-400">{d.day}</span>
        </div>
      ))}
    </div>
  );
};

const plainLabel = (value: string) =>
  value.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());

interface StatCardProps {
  label: string;
  value: string | number;
  detail: string;
  icon: React.ReactNode;
  iconBg: string;
  sparkTone: MetricSparkTone;
  detailClass?: string;
  cardGlow?: string;
}

const SPARK_GLOWS: Record<MetricSparkTone, string> = {
  sky: 'bg-sky-500/20',
  emerald: 'bg-emerald-500/20',
  amber: 'bg-amber-500/22',
  rose: 'bg-rose-500/20',
  zinc: 'bg-zinc-400/12',
};

const ICON_BORDERS: Record<MetricSparkTone, string> = {
  sky: 'border-sky-500/25',
  emerald: 'border-emerald-500/25',
  amber: 'border-amber-500/25',
  rose: 'border-rose-500/25',
  zinc: 'border-white/10',
};

const StatCard = ({
  label,
  value,
  detail,
  icon,
  iconBg,
  sparkTone,
  detailClass = 'text-emerald-400',
  cardGlow = '',
}: StatCardProps) => (
  <div
    className={`relative overflow-hidden rounded-2xl border border-white/10 bg-[#0d0e12]/90 p-5 backdrop-blur-xl transition-all hover:border-white/20 hover:bg-white/[0.04] ${cardGlow}`}
  >
    {/* Bottom-right color-matched atmospheric glow & glowing sparkline */}
    <div
      className={`pointer-events-none absolute -bottom-10 -right-8 h-32 w-32 rounded-full blur-2xl ${SPARK_GLOWS[sparkTone]}`}
    />
    <SparkWave
      tone={sparkTone}
      className="pointer-events-none absolute bottom-1 right-0 h-20 w-[64%] opacity-95"
    />

    <div className="relative z-10">
      <div
        className={`flex h-10 w-10 items-center justify-center rounded-xl border ${ICON_BORDERS[sparkTone]} ${iconBg}`}
      >
        {icon}
      </div>
      <div className="mt-4">
        <p className="font-sans text-[32px] font-bold leading-none tracking-tight text-white tabular-nums">
          {fmt(Number(value))}
        </p>
        <p className="mt-1.5 text-xs font-medium text-zinc-400">{label}</p>
      </div>
      <p className={`mt-2.5 truncate text-[11px] font-medium ${detailClass}`}>{detail}</p>
    </div>
  </div>
);

export const AdminDashboardPage = () => {
  const { user } = useAuth();
  const now = useClock();

  const overviewQ = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () => adminApi.overview(),
    refetchInterval: 30_000,
  });

  const hospitalsQ = useQuery({
    queryKey: ['admin-hospitals-map', 1],
    queryFn: () => adminApi.hospitals({ page: 1, limit: 50 }),
  });

  const ambulancesQ = useQuery({
    queryKey: ['admin-ambulances-map', 1],
    queryFn: () => adminApi.ambulances({ page: 1, limit: 50 }),
  });

  const emergenciesQ = useQuery({
    queryKey: ['admin-dashboard-emergencies'],
    queryFn: () => adminApi.emergencies({ page: 1, limit: 25 }),
    refetchInterval: 30_000,
  });

  const sevenDayRange = useMemo(() => {
    const end = new Date();
    const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - 6);
    return {
      from: `${start.toISOString().slice(0, 10)}T00:00:00.000Z`,
      to: `${end.toISOString().slice(0, 10)}T23:59:59.999Z`,
    };
  }, []);

  const reportsEmergenciesQ = useQuery({
    queryKey: ['admin-dashboard-reports-emergencies', sevenDayRange.from],
    queryFn: () => adminApi.reportsEmergencies(sevenDayRange),
    staleTime: 60_000,
  });

  const providersQ = useQuery({
    queryKey: ['admin-dashboard-providers'],
    queryFn: () => adminApi.providers({ page: 1, limit: 5 }),
  });

  const auditLogsQ = useQuery({
    queryKey: ['admin-dashboard-audit-logs'],
    queryFn: () => adminApi.auditLogs({ page: 1, limit: 7 }),
    refetchInterval: 30_000,
  });

  const d: Partial<AdminOverview> = overviewQ.data ?? {};

  const hospitalMarkers = useMemo(
    () =>
      (hospitalsQ.data?.items ?? [])
        .filter((h) => typeof h.latitude === 'number' && typeof h.longitude === 'number')
        .map((h) => ({
          id: h.id,
          latitude: h.latitude!,
          longitude: h.longitude!,
          title: h.name,
          type: 'HOSPITAL' as const,
          subtitle: h.hospitalType,
          isEmergency: h.emergencyAvailability === 'AVAILABLE',
        })),
    [hospitalsQ.data],
  );

  const ambulanceMarkers = useMemo(
    () =>
      (ambulancesQ.data?.items ?? [])
        .filter(
          (a) =>
            typeof a.currentLatitude === 'number' &&
            typeof a.currentLongitude === 'number' &&
            Number.isFinite(a.currentLatitude) &&
            Number.isFinite(a.currentLongitude),
        )
        .map((a) => ({
          id: a.id,
          latitude: a.currentLatitude!,
          longitude: a.currentLongitude!,
          title: a.registrationNumber || 'Ambulance',
          type: 'AMBULANCE' as const,
          subtitle: a.currentStatus,
          metadata: {
            vehiclePlate: a.vehicleNumber,
            badgeText: a.currentStatus,
            isAvailable: a.currentStatus === 'AVAILABLE',
          },
        })),
    [ambulancesQ.data],
  );

  const allMarkers = [...hospitalMarkers, ...ambulanceMarkers];

  const mapCenter = useMemo(() => {
    if (hospitalMarkers.length > 0) {
      return { latitude: hospitalMarkers[0].latitude, longitude: hospitalMarkers[0].longitude };
    }
    return DEFAULT_JAIPUR_COORDINATES;
  }, [hospitalMarkers]);

  const totalSOS = d.totalEmergencies ?? 0;
  const completedSOS = d.resolvedEmergencies ?? 0;
  const cancelledSOS = d.cancelledEmergencies ?? 0;
  const activeSOS = d.activeEmergencies ?? 0;

  const donutSegments =
    totalSOS > 0
      ? [
          { label: 'Open requests', pct: Math.round((activeSOS / totalSOS) * 100), color: DONUT_COLORS[0] },
          { label: 'Resolved', pct: Math.round((completedSOS / totalSOS) * 100), color: DONUT_COLORS[1] },
          { label: 'Cancelled', pct: Math.round((cancelledSOS / totalSOS) * 100), color: DONUT_COLORS[2] },
        ].filter((s) => s.pct > 0)
      : [];

  const last7DaysData = useMemo(() => {
    const counts = new Map((reportsEmergenciesQ.data?.trend ?? []).map((t) => [t._id, t.value]));
    const days: { day: string; total: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const dt = new Date();
      dt.setUTCDate(dt.getUTCDate() - i);
      const isoDate = dt.toISOString().slice(0, 10);
      const label = dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
      days.push({ day: label, total: counts.get(isoDate) ?? 0 });
    }
    return days;
  }, [reportsEmergenciesQ.data]);

  const openEmergencies = useMemo(
    () =>
      (emergenciesQ.data?.items ?? [])
        .filter((e) => ['RECEIVED', 'REVIEWING', 'PREPARING', 'AMBULANCE_COORDINATION'].includes(e.status))
        .slice(0, 5),
    [emergenciesQ.data],
  );

  const hospitalActivity = useMemo(
    () => (reportsEmergenciesQ.data?.hospitals ?? []).slice(0, 5),
    [reportsEmergenciesQ.data],
  );

  const providerList = useMemo(() => (providersQ.data?.items ?? []).slice(0, 5), [providersQ.data]);
  const recentAuditLogs = useMemo(() => (auditLogsQ.data?.items ?? []).slice(0, 7), [auditLogsQ]);

  const refreshAll = () => {
    void overviewQ.refetch();
    void hospitalsQ.refetch();
    void ambulancesQ.refetch();
    void emergenciesQ.refetch();
    void reportsEmergenciesQ.refetch();
    void providersQ.refetch();
    void auditLogsQ.refetch();
  };

  const dateStr = now.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timeParts = now
    .toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    })
    .split(' ');
  const mainTimeStr = timeParts[0] ?? '00:00:00';
  const periodStr = (timeParts[1] ?? '').toLowerCase();
  const firstName = user?.name?.split(' ')[0] ?? 'Admin';

  return (
    <div className="min-h-screen font-sans text-zinc-100">
      <div className="mx-auto max-w-[1600px] space-y-6 px-4 pt-2 pb-8 sm:px-6 lg:px-8">
        {/* Hero Glass Card Banner */}
        <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0d0e13]/90 p-6 shadow-2xl backdrop-blur-xl sm:p-7">
          {/* Crimson & amber atmospheric glows */}
          <div className="pointer-events-none absolute -left-16 top-1/2 h-64 w-64 -translate-y-1/2 rounded-full bg-rose-600/18 blur-[80px]" />
          <div className="pointer-events-none absolute -bottom-20 right-16 h-52 w-52 rounded-full bg-amber-500/10 blur-[80px]" />

          {/* Dotted command world-map background silhouette */}
          <svg
            aria-hidden="true"
            viewBox="0 0 360 160"
            className="pointer-events-none absolute right-12 top-2 bottom-2 hidden h-[calc(100%-16px)] w-80 opacity-[0.14] lg:block"
          >
            <pattern id="heroMapDots" width="8" height="8" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1.1" fill="#e4e4e7" />
            </pattern>
            <path
              d="M38 35 Q70 20 110 38 T170 42 Q215 24 255 42 T325 56 Q340 85 310 115 T245 128 Q205 140 165 118 T95 125 Q55 120 35 88 Z"
              fill="url(#heroMapDots)"
            />
          </svg>

          <div className="relative flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div className="flex min-w-0 items-start gap-5">
              {/* Concentric Crimson Medical Shield Emblem */}
              <div className="hidden h-20 w-20 shrink-0 items-center justify-center rounded-full border border-rose-500/20 bg-rose-500/[0.08] shadow-[0_0_48px_rgba(244,63,94,0.28)] sm:flex">
                <div className="flex h-14 w-14 items-center justify-center rounded-full border border-rose-500/35 bg-gradient-to-br from-rose-500/25 to-rose-950/50">
                  <svg viewBox="0 0 32 32" className="h-8 w-8 drop-shadow-[0_0_12px_rgba(244,63,94,0.65)]" aria-hidden="true">
                    <defs>
                      <linearGradient id="resqHeroShield" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#fb7185" />
                        <stop offset="100%" stopColor="#be123c" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M16 3 L27 7.2 V15.4 C27 22 22.4 27 16 29.2 C9.6 27 5 22 5 15.4 V7.2 Z"
                      fill="url(#resqHeroShield)"
                    />
                    <path
                      d="M14.2 10.5 H17.8 V14.2 H21.5 V17.8 H17.8 V21.5 H14.2 V17.8 H10.5 V14.2 H14.2 Z"
                      fill="#ffffff"
                    />
                  </svg>
                </div>
              </div>

              <div className="min-w-0">
                <div className="mb-2 flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/35 bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
                    LIVE
                  </span>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-400">
                    ResQ Command Centre
                  </span>
                </div>
                <h2 className="text-2xl font-bold tracking-tight text-white sm:text-[32px] sm:leading-tight">
                  Welcome back, <span className="text-rose-400">{firstName}</span>
                </h2>
                
                <div className="mt-4 flex flex-wrap gap-2.5">
                  <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-[11px] font-medium text-zinc-200">
                    <Phone className="h-3 w-3 text-zinc-400" />
                    Ambulance: 108
                  </span>
                  <span className="inline-flex items-center gap-2 rounded-full border border-rose-500/35 bg-gradient-to-r from-rose-500/20 to-rose-950/30 px-3.5 py-1.5 text-[11px] font-semibold text-rose-100">
                    <AlertTriangle className="h-3 w-3 text-rose-400" />
                    Emergency: 112
                  </span>
                  <span className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-gradient-to-r from-amber-500/15 to-amber-950/30 px-3.5 py-1.5 text-[11px] font-semibold text-amber-100">
                    <Phone className="h-3 w-3 text-amber-400" />
                    Maternity: 102
                  </span>
                </div>
              </div>
            </div>

            <div className="w-full shrink-0 rounded-2xl border border-white/10 bg-black/45 px-7 py-5 text-center shadow-inner backdrop-blur-xl sm:w-auto sm:min-w-[205px]">
              <p className="font-sans text-[26px] font-bold tracking-tight text-white tabular-nums">
                {mainTimeStr}{' '}
                {periodStr && <span className="text-sm font-medium text-zinc-300">{periodStr}</span>}
              </p>
              <p className="mt-1 text-xs text-zinc-400">{dateStr}</p>
              <div className="mt-2.5 inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-200">
                <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#10b981]" />
                Live
              </div>
            </div>
          </div>
        </section>

        {(overviewQ.isError || emergenciesQ.isError) && (
          <AdminErrorBanner
            message="Some command centre metrics could not be loaded."
            onRetry={refreshAll}
          />
        )}

        {/* Section Header + Network Overview */}
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex items-end gap-0.5" aria-hidden="true">
                <span className="h-2.5 w-1 rounded-full bg-rose-500" />
                <span className="h-4 w-1 rounded-full bg-rose-500" />
                <span className="h-3 w-1 rounded-full bg-rose-400" />
              </span>
              <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-zinc-200">
                Network Overview
              </h3>
            </div>
            <AdminButton
              size="sm"
              variant="secondary"
              icon={<RefreshCw className={`h-3.5 w-3.5 ${overviewQ.isFetching ? 'animate-spin' : ''}`} />}
              onClick={refreshAll}
              disabled={overviewQ.isFetching}
            >
              {overviewQ.isFetching ? 'Refreshing…' : 'Refresh'}
            </AdminButton>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
            <StatCard
              label="Users"
              value={d.totalUsers ?? 0}
              detail={`↑ ${d.activeUsers ?? 0} active`}
              icon={<Users className="h-5 w-5 text-sky-400" />}
              iconBg="bg-sky-500/10"
              sparkTone="sky"
            />
            <StatCard
              label="Hospitals"
              value={d.totalHospitals ?? 0}
              detail={`↑ ${d.verifiedHospitals ?? 0} verified`}
              icon={<Building2 className="h-5 w-5 text-emerald-400" />}
              iconBg="bg-emerald-500/10"
              sparkTone="emerald"
            />
            <StatCard
              label="Ambulance companies"
              value={d.totalAmbulanceProviders ?? 0}
              detail={`↑ ${d.verifiedProviders ?? 0} verified`}
              icon={<UserRoundCog className="h-5 w-5 text-amber-400" />}
              iconBg="bg-amber-500/10"
              sparkTone="amber"
            />
            <StatCard
              label="Drivers"
              value={d.totalAmbulanceDrivers ?? 0}
              detail={`↑ ${d.onlineDrivers ?? 0} on duty`}
              icon={<Ambulance className="h-5 w-5 text-rose-400" />}
              iconBg="bg-rose-500/10"
              sparkTone="rose"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
            <StatCard
              label="Emergency requests"
              value={d.totalEmergencies ?? 0}
              detail={`${activeSOS} open · ${completedSOS} resolved`}
              icon={<AlertTriangle className="h-5 w-5 text-rose-400" />}
              iconBg="bg-rose-500/10"
              sparkTone="rose"
              detailClass="text-rose-300"
            />
            <StatCard
              label="Completed"
              value={d.resolvedEmergencies ?? 0}
              detail="Closed incidents"
              icon={<CheckCircle2 className="h-5 w-5 text-emerald-400" />}
              iconBg="bg-emerald-500/10"
              sparkTone="emerald"
            />
            <StatCard
              label="Cancelled"
              value={d.cancelledEmergencies ?? 0}
              detail="Cancelled dispatches"
              icon={<XCircle className="h-5 w-5 text-zinc-400" />}
              iconBg="bg-white/[0.05]"
              sparkTone="zinc"
              detailClass="text-zinc-400"
            />
            <StatCard
              label="Open now"
              value={d.activeEmergencies ?? 0}
              detail={activeSOS > 0 ? '⚡ Requires attention' : 'All clear'}
              icon={<Clock className="h-5 w-5 text-amber-400" />}
              iconBg="bg-amber-500/10"
              sparkTone="amber"
              detailClass={activeSOS > 0 ? 'text-amber-300' : 'text-zinc-400'}
              cardGlow={
                activeSOS > 0
                  ? 'border-amber-500/25 bg-gradient-to-br from-[#0d0e12]/90 via-[#0d0e12]/90 to-amber-500/[0.12]'
                  : ''
              }
            />
          </div>
        </div>

        {/* Main 2-col workspace: Map/Charts vs Feeds */}
        <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
          <div className="space-y-6">
            {/* Live Map */}
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025] backdrop-blur-xl shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-6 py-4">
                <div>
                  <h3 className="text-sm font-semibold text-white">Live map</h3>
                  <p className="mt-0.5 font-mono text-xs text-zinc-400">
                    {ambulanceMarkers.length} ambulances · {hospitalMarkers.length} hospitals
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {[
                    { dot: 'bg-sky-400', label: `Ambulances (${ambulanceMarkers.length})` },
                    { dot: 'bg-rose-500', label: `Open requests (${activeSOS})` },
                    { dot: 'bg-emerald-400', label: `Hospitals (${hospitalMarkers.length})` },
                  ].map((leg) => (
                    <span key={leg.label} className="flex items-center gap-1.5 font-mono text-[11px] text-zinc-300">
                      <span className={`h-2 w-2 rounded-full ${leg.dot}`} />
                      {leg.label}
                    </span>
                  ))}
                </div>
              </div>
              <div className="h-[360px] w-full bg-zinc-950">
                {allMarkers.length > 0 ? (
                  <MapView
                    deferInteractive
                    center={mapCenter}
                    zoom={12}
                    markers={allMarkers}
                    styles={darkMapStyle}
                    interactive
                    className="h-full w-full"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-zinc-400">
                    <MapPin className="mr-2 h-5 w-5 text-rose-400" />
                    No locations shared yet
                  </div>
                )}
              </div>
            </div>

            {/* Charts Row */}
            <div className="grid gap-6 sm:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-6 backdrop-blur-xl">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-white">Requests</h3>
                    <p className="font-mono text-xs text-zinc-400">Last 7 days (UTC)</p>
                  </div>
                  <span className="flex items-center gap-1.5 font-mono text-[10px] text-zinc-400">
                    <span className="h-2 w-2 rounded bg-rose-500" />
                    Total
                  </span>
                </div>
                <BarChart7Days data={last7DaysData} />
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-6 backdrop-blur-xl">
                <h3 className="text-sm font-semibold text-white">Requests by status</h3>
                <p className="mb-4 font-mono text-xs text-zinc-400">All requests</p>
                <div className="flex items-center gap-5">
                  <DonutChart segments={donutSegments} total={totalSOS} />
                  <div className="flex-1 space-y-2.5">
                    {[
                      { label: 'Open requests', val: activeSOS, color: 'bg-sky-400' },
                      { label: 'Resolved', val: completedSOS, color: 'bg-emerald-400' },
                      { label: 'Cancelled', val: cancelledSOS, color: 'bg-amber-400' },
                    ].map((item) => (
                      <div key={item.label} className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 text-zinc-300">
                          <span className={`h-2 w-2 rounded-full ${item.color}`} />
                          {item.label}
                        </span>
                        <span className="font-mono font-semibold text-white tabular-nums">{item.val}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Fleet readiness */}
            <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-6 backdrop-blur-xl">
              <h3 className="mb-4 text-sm font-semibold text-white">Ambulance and driver status</h3>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {[
                  { label: 'Available', val: d.availableAmbulances ?? 0, color: 'text-emerald-300', bg: 'border-emerald-500/25 bg-emerald-500/[0.07]' },
                  { label: 'On a trip', val: d.busyAmbulances ?? 0, color: 'text-amber-300', bg: 'border-amber-500/25 bg-amber-500/[0.07]' },
                  { label: 'Offline', val: d.offlineAmbulances ?? 0, color: 'text-zinc-300', bg: 'border-white/10 bg-white/[0.03]' },
                  { label: 'Maintenance', val: d.maintenanceAmbulances ?? 0, color: 'text-rose-300', bg: 'border-rose-500/25 bg-rose-500/[0.07]' },
                ].map((s) => (
                  <div key={s.label} className={`rounded-xl border p-4 text-center ${s.bg}`}>
                    <p className={`font-mono text-2xl font-bold tabular-nums ${s.color}`}>{s.val}</p>
                    <p className="mt-1 text-[11px] font-medium text-zinc-400">{s.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Feed Column */}
          <div className="space-y-6">
            {/* Active SOS */}
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025] backdrop-blur-xl">
              <div className="flex items-center justify-between border-b border-white/[0.08] bg-rose-500/[0.07] px-5 py-4">
                <div className="flex items-center gap-2">
                  <Flame className="h-4 w-4 text-rose-400" />
                  <h3 className="text-sm font-semibold text-white">Open emergency requests</h3>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/20 px-2.5 py-0.5 font-mono text-[10px] font-bold text-rose-200">
                  {activeSOS} LIVE
                </span>
              </div>
              <div className="divide-y divide-white/[0.07]">
                {openEmergencies.length === 0 ? (
                  <p className="px-5 py-8 text-center text-xs text-zinc-400">
                    No open emergency requests right now.
                  </p>
                ) : (
                  openEmergencies.map((sos) => (
                    <div key={sos.id} className="px-5 py-3.5 transition-colors hover:bg-white/[0.03]">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-white">{sos.situationType}</p>
                          <p className="mt-1 flex items-center gap-1 text-[11px] text-zinc-400">
                            <MapPin className="h-3 w-3 shrink-0 text-rose-400" />
                            <span className="truncate">{sos.pickup.label ?? 'Location unavailable'}</span>
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <AdminBadge label={plainLabel(sos.status)} />
                          <span className="font-mono text-[10px] text-zinc-400">
                            {new Date(sos.reportedAt).toLocaleTimeString('en-IN', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <div className="border-t border-white/[0.08] bg-white/[0.02] px-5 py-3">
                <p className="flex items-center gap-1.5 font-mono text-[11px] text-zinc-400">
                  <Zap className="h-3 w-3 text-rose-400" />
                  Emergency: <span className="font-bold text-rose-300">112</span> · Ambulance:{' '}
                  <span className="font-bold text-sky-300">108</span>
                </p>
              </div>
            </div>

            {/* Waiting for review */}
            <div className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.06] p-5 backdrop-blur-xl">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-amber-200">
                <Clock className="h-4 w-4 text-amber-400" />
                Waiting for review
              </h3>
              <div className="space-y-2.5">
                {[
                  { label: 'Hospitals', val: d.pendingHospitals ?? 0 },
                  { label: 'Providers', val: d.pendingProviders ?? 0 },
                  { label: 'Drivers', val: d.pendingDrivers ?? 0 },
                ].map((item) => (
                  <div key={item.label} className="flex items-center justify-between text-xs">
                    <span className="text-amber-100/80">{item.label}</span>
                    <span className={`font-mono font-bold ${item.val > 0 ? 'text-amber-300' : 'text-zinc-400'}`}>
                      {item.val > 0 ? `${item.val} waiting` : '0'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Recent changes */}
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025] backdrop-blur-xl">
              <div className="flex items-center gap-2 border-b border-white/[0.08] px-5 py-4">
                <Activity className="h-4 w-4 text-rose-400" />
                <h3 className="text-sm font-semibold text-white">Recent changes</h3>
              </div>
              <div className="divide-y divide-white/[0.07]">
                {recentAuditLogs.length === 0 ? (
                  <p className="px-5 py-8 text-center text-xs text-zinc-400">
                    No recent changes recorded.
                  </p>
                ) : (
                  recentAuditLogs.map((act) => (
                    <div key={act.id} className="px-5 py-3 transition-colors hover:bg-white/[0.03]">
                      <div className="flex items-start gap-2.5">
                        <span className="shrink-0 rounded-md border border-white/10 bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-300">
                          {plainLabel(act.actorRole)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium leading-snug text-zinc-200">
                            {plainLabel(act.action)} · {plainLabel(act.entityType)}
                          </p>
                          <p className="mt-0.5 font-mono text-[10px] text-zinc-400">
                            {new Date(act.createdAt).toLocaleString()}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom tables */}
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025] backdrop-blur-xl">
            <div className="border-b border-white/[0.08] px-6 py-4">
              <h3 className="text-sm font-semibold text-white">Hospital activity</h3>
              <p className="mt-0.5 text-xs text-zinc-400">By emergency requests (last 7 days)</p>
            </div>
            <div className="overflow-x-auto">
              {hospitalActivity.length === 0 ? (
                <p className="px-6 py-10 text-center text-xs text-zinc-400">
                  No hospital activity recorded yet.
                </p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 bg-white/[0.02] font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    <tr>
                      <th className="px-5 py-3.5">#</th>
                      <th className="px-5 py-3.5">Hospital</th>
                      <th className="px-5 py-3.5 text-right">Requests</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.07]">
                    {hospitalActivity.map((h, idx) => (
                      <tr key={h.id ?? h.name} className="transition-colors hover:bg-white/[0.03]">
                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex h-5 w-5 items-center justify-center rounded-full font-mono text-[10px] font-bold ${
                              idx === 0
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-white/[0.06] text-zinc-300'
                            }`}
                          >
                            {idx + 1}
                          </span>
                        </td>
                        <td className="px-5 py-4 font-semibold text-zinc-100">{h.name}</td>
                        <td className="px-5 py-4 text-right font-mono font-semibold text-emerald-400">
                          {h.value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025] backdrop-blur-xl">
            <div className="border-b border-white/[0.08] px-6 py-4">
              <h3 className="text-sm font-semibold text-white">Ambulance companies</h3>
              <p className="mt-0.5 text-xs text-zinc-400">Registered fleet providers</p>
            </div>
            <div className="overflow-x-auto">
              {providerList.length === 0 ? (
                <p className="px-6 py-10 text-center text-xs text-zinc-400">
                  No ambulance companies registered yet.
                </p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 bg-white/[0.02] font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    <tr>
                      <th className="px-5 py-3.5">#</th>
                      <th className="px-5 py-3.5">Provider</th>
                      <th className="px-5 py-3.5">City</th>
                      <th className="px-5 py-3.5">Ambulances</th>
                      <th className="px-5 py-3.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.07]">
                    {providerList.map((p, idx) => (
                      <tr key={p.id} className="transition-colors hover:bg-white/[0.03]">
                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex h-5 w-5 items-center justify-center rounded-full font-mono text-[10px] font-bold ${
                              idx === 0
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-white/[0.06] text-zinc-300'
                            }`}
                          >
                            {idx + 1}
                          </span>
                        </td>
                        <td className="px-5 py-4 font-semibold text-zinc-100">{p.name}</td>
                        <td className="px-5 py-4 text-zinc-400">{p.city ?? '—'}</td>
                        <td className="px-5 py-4 font-mono font-semibold text-sky-400">{p.ambulanceCount}</td>
                        <td className="px-5 py-4">
                          <AdminBadge label={plainLabel(p.verificationStatus)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>

        {/* Appointments summary */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 sm:gap-6">
          {[
            { label: 'Appointments', val: d.totalAppointments ?? 0, color: 'text-sky-300', bg: 'border-sky-500/25 bg-sky-500/[0.06]' },
            { label: 'Waiting', val: d.pendingAppointments ?? 0, color: 'text-amber-300', bg: 'border-amber-500/25 bg-amber-500/[0.06]' },
            { label: 'Confirmed', val: d.confirmedAppointments ?? 0, color: 'text-emerald-300', bg: 'border-emerald-500/25 bg-emerald-500/[0.06]' },
            { label: 'Done', val: d.completedAppointments ?? 0, color: 'text-zinc-200', bg: 'border-white/10 bg-white/[0.025]' },
          ].map((c) => (
            <div key={c.label} className={`flex items-center gap-3.5 rounded-2xl border p-5 backdrop-blur-xl ${c.bg}`}>
              <TrendingUp className={`h-5 w-5 shrink-0 ${c.color}`} />
              <div>
                <p className={`font-mono text-2xl font-bold tabular-nums ${c.color}`}>{fmt(c.val)}</p>
                <p className="mt-0.5 text-[11px] font-medium text-zinc-400">{c.label}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
