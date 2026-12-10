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
  Bell,
  Phone,
  Flame,
} from 'lucide-react';
import { MapView } from '../../components/map/MapView';
import { Button } from '../../components/common/Button';
import { DEFAULT_JAIPUR_COORDINATES } from '../../types/maps';
import { adminApi } from '../../services/adminApi';
import { useAuth } from '../../context/AuthContext';
import type { AdminOverview } from '../../types/adminManagement';

// ─── helpers ──────────────────────────────────────────────────────────────────
const fmt = (n: number) =>
  n >= 1_000_000
    ? `${(n / 1_000_000).toFixed(1)}M`
    : n >= 1_000
    ? `${(n / 1_000).toFixed(1)}K`
    : String(n);

function useClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

// ─── Donut chart (plain SVG) ──────────────────────────────────────────────────
const DONUT_COLORS = ['#3b82f6', '#10b981', '#f59e0b'];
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
    <svg width={120} height={120} viewBox="0 0 120 120">
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="#f1f5f9" strokeWidth="14" />
      {arcs}
      <text x={cx} y={cy - 6} textAnchor="middle" fontSize="13" fontWeight="700" fill="#0f172a">
        {fmt(total)}
      </text>
      <text x={cx} y={cy + 10} textAnchor="middle" fontSize="9" fill="#64748b">
        Total
      </text>
    </svg>
  );
};

// ─── Bar chart (last 7 days from API) ────────────────────────────────────────
const BarChart7Days = ({ data }: { data: { day: string; total: number }[] }) => {
  const maxVal = Math.max(...data.map((d) => d.total), 1);
  const barH = 80;
  return (
    <div className="flex items-end justify-between gap-2 h-[100px] px-1">
      {data.map((d) => (
        <div key={d.day} className="flex flex-col items-center gap-1 flex-1">
          <div className="relative flex items-end w-full justify-center" style={{ height: barH }}>
            <div
              className="w-4 rounded-t bg-blue-500 transition-all"
              style={{ height: `${d.total > 0 ? Math.max((d.total / maxVal) * barH, 4) : 2}px`, opacity: d.total > 0 ? 1 : 0.25 }}
              title={`${d.day}: ${d.total} requests`}
            />
          </div>
          <span className="text-[9px] text-slate-500 font-medium">{d.day}</span>
        </div>
      ))}
    </div>
  );
};

const plainLabel = (value: string) =>
  value.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());

// ─── Stat Card ────────────────────────────────────────────────────────────────
interface StatCardProps {
  label: string;
  value: string | number;
  detail?: string;
  icon: React.ReactNode;
  iconBg: string;
}
const StatCard = ({ label, value, detail, icon, iconBg }: StatCardProps) => (
  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col gap-3">
    <div className="flex items-start justify-between">
      <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${iconBg}`}>{icon}</div>
    </div>
    <div>
      <p className="text-2xl font-black text-slate-950">{fmt(Number(value))}</p>
      <p className="text-xs font-semibold text-slate-500 mt-0.5">{label}</p>
      {detail && <p className="text-[11px] text-slate-400 mt-0.5">{detail}</p>}
    </div>
  </div>
);

// ─── Main Dashboard ───────────────────────────────────────────────────────────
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
    [hospitalsQ.data]
  );

  const ambulanceMarkers = useMemo(
    () =>
      (ambulancesQ.data?.items ?? [])
        .filter(
          (a) =>
            typeof a.currentLatitude === 'number' &&
            typeof a.currentLongitude === 'number' &&
            Number.isFinite(a.currentLatitude) &&
            Number.isFinite(a.currentLongitude)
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
    [ambulancesQ.data]
  );

  const allMarkers = [...hospitalMarkers, ...ambulanceMarkers];

  const mapCenter = useMemo(() => {
    if (hospitalMarkers.length > 0)
      return { latitude: hospitalMarkers[0].latitude, longitude: hospitalMarkers[0].longitude };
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
    [emergenciesQ.data]
  );

  const hospitalActivity = useMemo(
    () => (reportsEmergenciesQ.data?.hospitals ?? []).slice(0, 5),
    [reportsEmergenciesQ.data]
  );

  const providerList = useMemo(() => (providersQ.data?.items ?? []).slice(0, 5), [providersQ.data]);
  const recentAuditLogs = useMemo(() => (auditLogsQ.data?.items ?? []).slice(0, 7), [auditLogsQ.data]);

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
  const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="min-h-screen bg-slate-50 font-sans">
      {/* ── Hero Banner ── */}
      <div className="relative overflow-hidden bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 px-6 py-7 lg:px-10">
        {/* decorative circles */}
        <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-blue-600/10" />
        <div className="pointer-events-none absolute -right-4 -bottom-12 h-48 w-48 rounded-full bg-teal-500/10" />

        <div className="relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          {/* Greeting */}
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/20 border border-red-400/30 px-2.5 py-1 text-[11px] font-bold text-red-300 animate-pulse">
                <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
                LIVE
              </span>
              <span className="text-[11px] text-slate-400 font-medium">ResQ admin</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white">
              Welcome back, {user?.name?.split(' ')[0] ?? 'Admin'}! 👋
            </h1>
            <p className="text-slate-400 text-sm mt-1">
              Here are the latest numbers.               {activeSOS > 0 && (
                <span className="text-red-400 font-semibold">{activeSOS} emergencies are open.</span>
              )}
            </p>

            {/* Indian emergency numbers */}
            <div className="flex flex-wrap gap-2 mt-3">
              {[
                { label: 'Ambulance: 108', icon: '🚑' },
                { label: 'Emergency: 112', icon: '🚨' },
                { label: 'Maternity: 102', icon: '🏥' },
              ].map((e) => (
                <span
                  key={e.label}
                  className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/20 px-2.5 py-1 text-[11px] font-semibold text-white"
                >
                  {e.icon} {e.label}
                </span>
              ))}
            </div>
          </div>

          {/* Date / time card */}
          <div className="shrink-0 rounded-2xl bg-white/10 backdrop-blur border border-white/20 px-6 py-4 text-center">
            <p className="text-white font-black text-2xl">{timeStr}</p>
            <p className="text-slate-300 text-xs mt-1">{dateStr}</p>
            <div className="mt-3 flex items-center justify-center gap-1.5">
              <Bell className="h-3.5 w-3.5 text-amber-400" />
              <span className="text-amber-300 text-[11px] font-semibold">{activeSOS} open alerts</span>
            </div>
          </div>
        </div>
      </div>

      <div className="p-4 sm:p-6 lg:p-8 space-y-6">
        {/* ── Row 1: Entity stats ── */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">Overview</h2>
            <Button
              size="sm"
              variant="secondary"
              icon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={refreshAll}
              disabled={overviewQ.isFetching}
            >
              {overviewQ.isFetching ? 'Refreshing…' : 'Refresh'}
            </Button>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Users"
              value={d.totalUsers ?? 0}
              detail={`${d.activeUsers ?? 0} active`}
              icon={<Users className="h-5 w-5 text-blue-600" />}
              iconBg="bg-blue-50"
            />
            <StatCard
              label="Hospitals"
              value={d.totalHospitals ?? 0}
              detail={`${d.verifiedHospitals ?? 0} verified`}
              icon={<Building2 className="h-5 w-5 text-emerald-600" />}
              iconBg="bg-emerald-50"
            />
            <StatCard
              label="Ambulance companies"
              value={d.totalAmbulanceProviders ?? 0}
              detail={`${d.verifiedProviders ?? 0} verified`}
              icon={<UserRoundCog className="h-5 w-5 text-violet-600" />}
              iconBg="bg-violet-50"
            />
            <StatCard
              label="Drivers"
              value={d.totalAmbulanceDrivers ?? 0}
              detail={`${d.onlineDrivers ?? 0} on duty`}
              icon={<Ambulance className="h-5 w-5 text-amber-600" />}
              iconBg="bg-amber-50"
            />
          </div>
        </div>

        {/* ── Row 2: SOS stats ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label="Emergency requests"
            value={d.totalEmergencies ?? 0}
            detail="All time"
            icon={<AlertTriangle className="h-5 w-5 text-red-600" />}
            iconBg="bg-red-50"
          />
          <StatCard
            label="Completed"
            value={d.resolvedEmergencies ?? 0}
            detail="Closed"
            icon={<CheckCircle2 className="h-5 w-5 text-emerald-600" />}
            iconBg="bg-emerald-50"
          />
          <StatCard
            label="Cancelled"
            value={d.cancelledEmergencies ?? 0}
            detail="Cancelled"
            icon={<XCircle className="h-5 w-5 text-rose-500" />}
            iconBg="bg-rose-50"
          />
          <StatCard
            label="Open now"
            value={d.activeEmergencies ?? 0}
            detail="Being handled"
            icon={<Clock className="h-5 w-5 text-orange-600" />}
            iconBg="bg-orange-50"
          />
        </div>

        {/* ── Main 3-col grid ── */}
        <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
          {/* LEFT: Map + Charts */}
          <div className="space-y-6">
            {/* Live Map */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Live map</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {ambulanceMarkers.length} ambulances · {hospitalMarkers.length} hospitals
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {[
                    { dot: 'bg-blue-500', label: `Ambulances (${ambulanceMarkers.length})` },
                    { dot: 'bg-red-500', label: `Open requests (${activeSOS})` },
                    { dot: 'bg-emerald-500', label: `Hospitals (${hospitalMarkers.length})` },
                  ].map((leg) => (
                    <span key={leg.label} className="flex items-center gap-1 text-[11px] text-slate-500 font-medium">
                      <span className={`h-2 w-2 rounded-full ${leg.dot}`} />
                      {leg.label}
                    </span>
                  ))}
                </div>
              </div>
              <div className="h-[360px] w-full">
                {allMarkers.length > 0 ? (
                  <MapView
                    center={mapCenter}
                    zoom={12}
                    markers={allMarkers}
                    interactive
                    className="h-full w-full"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-slate-400">
                    <MapPin className="h-5 w-5 mr-2" /> No locations shared yet
                  </div>
                )}
              </div>
            </div>

            {/* Charts row */}
            <div className="grid gap-6 sm:grid-cols-2">
              {/* Bar chart */}
              <div className="rounded-2xl border border-slate-200 bg-white shadow-xs p-5">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Requests</h3>
                    <p className="text-xs text-slate-500">Last 7 days (UTC)</p>
                  </div>
                  <div className="flex gap-3 text-[10px] text-slate-500">
                    <span className="flex items-center gap-1"><span className="h-2 w-2 rounded bg-blue-500" />Total</span>
                  </div>
                </div>
                <BarChart7Days data={last7DaysData} />
              </div>

              {/* Donut chart */}
              <div className="rounded-2xl border border-slate-200 bg-white shadow-xs p-5">
                <h3 className="text-sm font-bold text-slate-900 mb-1">Requests by status</h3>
                <p className="text-xs text-slate-500 mb-4">All requests</p>
                <div className="flex items-center gap-4">
                  <DonutChart
                    segments={donutSegments}
                    total={totalSOS}
                  />
                  <div className="space-y-2 flex-1">
                    {[
                      { label: 'Open requests', val: activeSOS, color: 'bg-blue-500' },
                      { label: 'Resolved', val: completedSOS, color: 'bg-emerald-500' },
                      { label: 'Cancelled', val: cancelledSOS, color: 'bg-amber-500' },
                    ].map((item) => (
                      <div key={item.label} className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 text-slate-600">
                          <span className={`h-2 w-2 rounded-full ${item.color}`} />
                          {item.label}
                        </span>
                        <span className="font-semibold text-slate-800">{item.val}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Fleet readiness */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-xs p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-4">Ambulance and driver status</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  { label: 'Available', val: d.availableAmbulances ?? 0, color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200' },
                  { label: 'On a trip', val: d.busyAmbulances ?? 0, color: 'text-amber-700', bg: 'bg-amber-50 border-amber-200' },
                  { label: 'Offline', val: d.offlineAmbulances ?? 0, color: 'text-slate-600', bg: 'bg-slate-50 border-slate-200' },
                  { label: 'Being fixed', val: d.maintenanceAmbulances ?? 0, color: 'text-rose-700', bg: 'bg-rose-50 border-rose-200' },
                ].map((s) => (
                  <div key={s.label} className={`rounded-xl border p-3 text-center ${s.bg}`}>
                    <p className={`text-xl font-black ${s.color}`}>{s.val}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5 font-medium">{s.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT: SOS feed + activities */}
          <div className="space-y-6">
            {/* Active SOS */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-red-50/60">
                <div className="flex items-center gap-2">
                  <Flame className="h-4 w-4 text-red-500" />
                  <h3 className="text-sm font-bold text-red-900">Open emergency requests</h3>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-red-500 px-2 py-0.5 text-[10px] font-bold text-white animate-pulse">
                  {activeSOS} LIVE
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {openEmergencies.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-slate-400">No open emergency requests right now.</p>
                ) : (
                  openEmergencies.map((sos) => (
                    <div key={sos.id} className="px-4 py-3 hover:bg-slate-50 transition-colors">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">{sos.situationType}</p>
                          <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                            <MapPin className="h-2.5 w-2.5 shrink-0" />
                            {sos.pickup.label ?? 'Location unavailable'}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span className="rounded-full bg-red-100 px-2 py-0.5 text-[9px] font-bold text-red-700">
                            {plainLabel(sos.status)}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {new Date(sos.reportedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/50">
                <p className="text-[11px] text-slate-500 flex items-center gap-1">
                  <Phone className="h-3 w-3" />
                  India Emergency:                   <span className="font-bold text-red-600 ml-1">112</span> for emergencies ·
                  <span className="font-bold text-blue-600 ml-1">108</span> for ambulances
                </p>
              </div>
            </div>

            {/* Pending review */}
            <div className="rounded-2xl border border-amber-200 bg-amber-50/60 shadow-xs p-5">
              <h3 className="text-sm font-bold text-amber-900 mb-3">⏳ Waiting for review</h3>
              <div className="space-y-2">
                {[
                  { label: 'Hospitals', val: d.pendingHospitals ?? 0, icon: '🏥' },
                  { label: 'Providers', val: d.pendingProviders ?? 0, icon: '🚑' },
                  { label: 'Drivers', val: d.pendingDrivers ?? 0, icon: '👨‍✈️' },
                ].map((item) => (
                  <div key={item.label} className="flex items-center justify-between text-xs">
                    <span className="text-amber-800">
                      {item.icon} {item.label}
                    </span>
                    <span className={`font-bold ${item.val > 0 ? 'text-amber-700' : 'text-slate-400'}`}>
                      {item.val > 0 ? `${item.val} waiting` : '—'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Recent Activities */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="flex items-center gap-2 px-5 py-4 border-b border-slate-100">
                <Activity className="h-4 w-4 text-slate-400" />
                <h3 className="text-sm font-bold text-slate-900">Recent changes</h3>
              </div>
              <div className="divide-y divide-slate-100">
                {recentAuditLogs.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-slate-400">No recent changes recorded.</p>
                ) : (
                  recentAuditLogs.map((act) => (
                    <div key={act.id} className="px-4 py-3 hover:bg-slate-50 transition-colors">
                      <div className="flex items-start gap-2">
                        <span className="shrink-0 rounded-lg bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                          {plainLabel(act.actorRole)}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs text-slate-700 font-medium leading-snug">
                            {plainLabel(act.action)} · {plainLabel(act.entityType)}
                          </p>
                          <p className="text-[10px] text-slate-400 mt-0.5">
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

        {/* ── Bottom tables ── */}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Top Performing Hospitals */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Hospital activity</h3>
              <p className="text-xs text-slate-500 mt-0.5">By emergency requests (last 7 days)</p>
            </div>
            <div className="overflow-x-auto">
              {hospitalActivity.length === 0 ? (
                <p className="px-4 py-8 text-center text-xs text-slate-400">No hospital activity recorded yet.</p>
              ) : (
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-500 font-bold uppercase text-[10px] tracking-wider border-b border-slate-100">
                    <tr>
                      <th className="px-4 py-3">#</th>
                      <th className="px-4 py-3">Hospital</th>
                      <th className="px-4 py-3">Requests</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {hospitalActivity.map((h, idx) => (
                      <tr key={h.id ?? h.name} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-black ${
                              idx === 0
                                ? 'bg-amber-100 text-amber-700'
                                : idx === 1
                                ? 'bg-slate-100 text-slate-600'
                                : 'bg-orange-50 text-orange-700'
                            }`}
                          >
                            {idx + 1}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-800">{h.name}</td>
                        <td className="px-4 py-3 text-emerald-700 font-semibold">{h.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Ambulance Providers Performance */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Ambulance companies</h3>
              <p className="text-xs text-slate-500 mt-0.5">Registered fleet providers</p>
            </div>
            <div className="overflow-x-auto">
              {providerList.length === 0 ? (
                <p className="px-4 py-8 text-center text-xs text-slate-400">No ambulance companies registered yet.</p>
              ) : (
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-500 font-bold uppercase text-[10px] tracking-wider border-b border-slate-100">
                    <tr>
                      <th className="px-4 py-3">#</th>
                      <th className="px-4 py-3">Provider</th>
                      <th className="px-4 py-3">City</th>
                      <th className="px-4 py-3">Ambulances</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {providerList.map((p, idx) => (
                      <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-black ${
                              idx === 0
                                ? 'bg-amber-100 text-amber-700'
                                : idx === 1
                                ? 'bg-slate-100 text-slate-600'
                                : 'bg-orange-50 text-orange-700'
                            }`}
                          >
                            {idx + 1}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-800">{p.name}</td>
                        <td className="px-4 py-3 text-slate-600">{p.city ?? '—'}</td>
                        <td className="px-4 py-3 text-blue-700 font-semibold">{p.ambulanceCount}</td>
                        <td className="px-4 py-3 text-slate-600">{plainLabel(p.verificationStatus)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>

        {/* ── Appointments summary ── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: 'Appointments', val: d.totalAppointments ?? 0, color: 'text-blue-700', bg: 'bg-blue-50 border-blue-200' },
            { label: 'Waiting', val: d.pendingAppointments ?? 0, color: 'text-amber-700', bg: 'bg-amber-50 border-amber-200' },
            { label: 'Confirmed', val: d.confirmedAppointments ?? 0, color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200' },
            { label: 'Done', val: d.completedAppointments ?? 0, color: 'text-violet-700', bg: 'bg-violet-50 border-violet-200' },
          ].map((c) => (
            <div key={c.label} className={`rounded-2xl border p-4 flex items-center gap-3 ${c.bg}`}>
              <TrendingUp className={`h-5 w-5 ${c.color} shrink-0`} />
              <div>
                <p className={`text-xl font-black ${c.color}`}>{fmt(c.val)}</p>
                <p className="text-[11px] text-slate-500 font-medium mt-0.5">{c.label}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
