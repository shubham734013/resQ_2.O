import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  AlertTriangle,
  Users,
  BedDouble,
  Calendar,
  MapPin,
  Clock,
  CheckCircle2,
  Phone,
  Ambulance,
  FileText,
  Megaphone,
  Stethoscope,
  Activity,
  Zap,
} from 'lucide-react';
import { MapView } from '../../components/map/MapView';
import { hospitalApi } from '../../services/hospitalApi';
import { formatBedCategory, type BedRecord } from '../../components/hospital/beds/bedTypes';
import { useHospitalAppointments } from '../../hooks/useHospitalAppointments';
import {
  useHospitalAvailability,
  useHospitalAvailabilityMutation,
  useHospitalEmergencyStatusMutation,
  useHospitalProfile,
} from '../../hooks/useHospitalManagement';
import { useAuth } from '../../context/AuthContext';
import { ROUTES } from '../../routes/routePaths';

/* ─── Priority helpers ──────────────────────────────────────────────── */
const priorityFor = (situationType: string) => {
  const s = situationType.toLowerCase();
  if (/accident|chest|stroke|unconscious|severe|critical/.test(s))
    return {
      label: 'Critical',
      bg: 'rgba(244,63,94,0.12)',
      border: 'rgba(244,63,94,0.25)',
      text: '#fb7185',
      dot: '#f43f5e',
      iconBg: 'rgba(244,63,94,0.15)',
    };
  if (/breathing|burn|high/.test(s))
    return {
      label: 'High',
      bg: 'rgba(245,158,11,0.10)',
      border: 'rgba(245,158,11,0.22)',
      text: '#fbbf24',
      dot: '#f59e0b',
      iconBg: 'rgba(245,158,11,0.14)',
    };
  if (/maternity|medium/.test(s))
    return {
      label: 'Medium',
      bg: 'rgba(59,130,246,0.10)',
      border: 'rgba(59,130,246,0.22)',
      text: '#60a5fa',
      dot: '#3b82f6',
      iconBg: 'rgba(59,130,246,0.14)',
    };
  return {
    label: 'Low',
    bg: 'rgba(255,255,255,0.05)',
    border: 'rgba(255,255,255,0.10)',
    text: '#a1a1aa',
    dot: '#71717a',
    iconBg: 'rgba(255,255,255,0.08)',
  };
};

const timeAgo = (dateStr: string) => {
  const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 60000);
  if (diff < 1) return 'Just now';
  if (diff === 1) return '1 min ago';
  return `${diff} min ago`;
};

const initialsFor = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

/* ─── Shared glass card style ────────────────────────────────────────── */
const glassCard: React.CSSProperties = {
  background: 'rgba(255,255,255,0.025)',
  backdropFilter: 'blur(20px)',
  WebkitBackdropFilter: 'blur(20px)',
  border: '1px solid rgba(255,255,255,0.08)',
  boxShadow: '0 0 0 1px rgba(255,255,255,0.04), 0 4px 24px rgba(0,0,0,0.5)',
};

/* ═══════════════════════════════════════════════════════════════════════ */
export const HospitalDashboardPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'All' | 'Emergency' | 'Transfer' | 'Appointment'>('All');
  const [mapType, setMapType] = useState<'Map' | 'Satellite'>('Map');
  const [, setTick] = useState(0);

  // live clock tick
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);

  /* API queries */
  const profile = useHospitalProfile();
  const availability = useHospitalAvailability();
  const availabilityMutation = useHospitalAvailabilityMutation();
  const emergencyStatusMutation = useHospitalEmergencyStatusMutation();
  const emergencies = useQuery({
    queryKey: ['hospital', 'emergencies', { limit: 20 }],
    queryFn: () => hospitalApi.getEmergencies({ limit: 20 }),
    refetchInterval: 15000,
  });
  const patients = useQuery({
    queryKey: ['hospital', 'patients', { limit: 5 }],
    queryFn: () => hospitalApi.getPatients({ limit: 5 }),
  });
  const ambulances = useQuery({
    queryKey: ['hospital', 'ambulances', { limit: 10 }],
    queryFn: () => hospitalApi.getAmbulances({ limit: 10 }),
  });
  const bedsQuery = useQuery({
    queryKey: ['hospital', 'beds'],
    queryFn: () => hospitalApi.listBeds(),
    refetchInterval: 30_000,
  });
  const departmentsQuery = useQuery({
    queryKey: ['hospital', 'departments'],
    queryFn: hospitalApi.listDepartments,
  });
  const staffQuery = useQuery({
    queryKey: ['hospital', 'staff'],
    queryFn: hospitalApi.listStaff,
  });
  const transfersQuery = useQuery({
    queryKey: ['hospital', 'transfers'],
    queryFn: hospitalApi.listTransfers,
  });
  const appointmentsQuery = useHospitalAppointments({ limit: 50 });

  /* Derived */
  const hospitalName   = profile.data?.name || user?.name || 'Hospital Command';
  const city           = profile.data?.city || '';
  const state          = profile.data?.state || '';
  const locationLabel  = [city, state].filter(Boolean).join(', ') || 'Location unavailable';
  const emergencyAvailability = availability.data?.emergencyAvailability ?? profile.data?.emergencyAvailability;
  const isOnline       = emergencyAvailability === 'AVAILABLE' || emergencyAvailability === 'LIMITED';
  const hospitalLat    = profile.data?.latitude;
  const hospitalLng    = profile.data?.longitude;

  const allEmergencies    = useMemo(() => emergencies.data?.items ?? [], [emergencies.data?.items]);
  const activeEmergencies = useMemo(() => allEmergencies.filter((e) => !['RESOLVED', 'CANCELLED'].includes(e.status)), [allEmergencies]);
  const totalPatients     = patients.data?.pagination.total ?? 0;

  const allBeds = useMemo(
    () => (bedsQuery.data?.items ?? []) as unknown as BedRecord[],
    [bedsQuery.data?.items],
  );
  const bedStats = useMemo(() => {
    const s = bedsQuery.data?.summary as Record<string, unknown> | undefined;
    if (s && typeof s.total === 'number') {
      const total = Number(s.total ?? 0);
      const available = Number(s.available ?? 0);
      const occupied = Number(s.occupied ?? 0) + Number(s.reserved ?? 0);
      const maintenance = Number(s.maintenance ?? 0);
      return {
        total,
        available,
        occupied,
        maintenance,
        occupancyPct: total > 0 ? Math.round((occupied / total) * 100) : 0,
      };
    }
    const total = allBeds.length;
    const available = allBeds.filter((b) => b.status === 'AVAILABLE').length;
    const occupied = allBeds.filter((b) => b.status === 'OCCUPIED' || b.status === 'RESERVED').length;
    const maintenance = allBeds.filter((b) => b.status === 'MAINTENANCE').length;
    return {
      total,
      available,
      occupied,
      maintenance,
      occupancyPct: total > 0 ? Math.round((occupied / total) * 100) : 0,
    };
  }, [allBeds, bedsQuery.data?.summary]);

  const departmentBedBreakdown = useMemo(() => {
    const groups = new Map<string, { total: number; occupied: number }>();
    for (const bed of allBeds) {
      const key = bed.departmentName || formatBedCategory(bed.bedType, bed.customCategory);
      const entry = groups.get(key) ?? { total: 0, occupied: 0 };
      entry.total += 1;
      if (bed.status === 'OCCUPIED' || bed.status === 'RESERVED') entry.occupied += 1;
      groups.set(key, entry);
    }
    return Array.from(groups.entries()).map(([label, counts]) => ({
      label,
      total: counts.total,
      occupied: counts.occupied,
      pct: counts.total > 0 ? Math.round((counts.occupied / counts.total) * 100) : 0,
    }));
  }, [allBeds]);

  const transferItems = useMemo(() => transfersQuery.data?.items ?? [], [transfersQuery.data?.items]);
  const appointmentItems = useMemo(() => appointmentsQuery.data?.items ?? [], [appointmentsQuery.data?.items]);
  const onDutyStaff = useMemo(
    () => (staffQuery.data?.items ?? []).filter((s) => Boolean(s.onDuty)),
    [staffQuery.data?.items],
  );
  const departmentItems = useMemo(() => departmentsQuery.data?.items ?? [], [departmentsQuery.data?.items]);

  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const todaysAppointments = useMemo(
    () => appointmentItems.filter((a) => a.slotDate === todayIso),
    [appointmentItems, todayIso],
  );
  const upcomingTodaysAppointments = useMemo(
    () => todaysAppointments.filter((a) => a.status === 'PENDING' || a.status === 'CONFIRMED').length,
    [todaysAppointments],
  );

  const filteredRequests = useMemo(() => {
    if (activeTab === 'All')       return allEmergencies.slice(0, 8);
    if (activeTab === 'Emergency') return activeEmergencies.slice(0, 5);
    return [];
  }, [activeTab, allEmergencies, activeEmergencies]);

  const ambulanceMarkers = useMemo(() =>
    (ambulances.data?.items ?? [])
      .filter((a) => typeof a.currentLatitude === 'number' && typeof a.currentLongitude === 'number')
      .slice(0, 5)
      .map((a) => ({
        id: a.id,
        latitude: a.currentLatitude!,
        longitude: a.currentLongitude!,
        title: a.vehicleNumber,
        subtitle: a.ambulanceType,
        isEmergency: false,
      })),
  [ambulances.data]);

  const hospitalMarker = hospitalLat && hospitalLng
    ? [{ id: 'hospital', type: 'HOSPITAL' as const, latitude: hospitalLat, longitude: hospitalLng, title: hospitalName, subtitle: 'Your Hospital', isEmergency: false }]
    : [];

  const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }).toUpperCase();
  const dateStr = now.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

  /* ── Tab counts ── */
  const tabCounts = {
    All:         allEmergencies.length,
    Emergency:   activeEmergencies.length,
    Transfer:    transferItems.length,
    Appointment: appointmentItems.length,
  };

  return (
    <div
      className="flex flex-1 flex-col min-h-screen"
      style={{
        background: 'radial-gradient(ellipse 70% 40% at 15% 0%, rgba(244,63,94,0.06) 0%, transparent 55%), radial-gradient(ellipse 50% 35% at 90% 100%, rgba(245,158,11,0.04) 0%, transparent 55%), #08090a',
      }}
    >
      <div className="w-full space-y-5 px-4 py-6 sm:px-6 lg:px-8">

        {/* ─── Hero Banner ─────────────────────────────────────────────── */}
        <div
          className="relative overflow-hidden rounded-2xl"
          style={{
            background: 'linear-gradient(135deg, rgba(120,10,30,0.25) 0%, rgba(24,24,27,0.65) 50%, rgba(9,9,11,0.85) 100%)',
            border: '1px solid rgba(255,255,255,0.08)',
            boxShadow: '0 8px 40px rgba(0,0,0,0.6)',
          }}
        >
          {/* Subtle gradient mesh decoration */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background: 'radial-gradient(ellipse 60% 80% at 80% 50%, rgba(244,63,94,0.06) 0%, transparent 70%), radial-gradient(ellipse 40% 60% at 10% 90%, rgba(245,158,11,0.04) 0%, transparent 60%)',
            }}
          />
          <div className="relative z-10 flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span
                  className="text-[10px] font-bold tracking-widest uppercase font-mono"
                  style={{ color: '#fb7185', letterSpacing: '0.15em' }}
                >
                  Hospital home
                </span>
                <span className="h-px flex-1 max-w-[40px]" style={{ background: 'rgba(244,63,94,0.3)' }} />
                <span
                  className="flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                  style={isOnline
                    ? { background: 'rgba(16,185,129,0.12)', color: '#34d399', border: '1px solid rgba(16,185,129,0.20)' }
                    : { background: 'rgba(255,255,255,0.06)', color: '#71717a', border: '1px solid rgba(255,255,255,0.10)' }
                  }
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-500'}`} />
                  {isOnline ? 'Open for emergencies' : 'Closed to emergencies'}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-100">
                Welcome, {hospitalName}
              </h1>
            </div>

            {/* Live clock */}
            <div
              className="shrink-0 rounded-2xl px-5 py-4 text-right"
              style={{
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid rgba(255,255,255,0.10)',
                backdropFilter: 'blur(12px)',
                WebkitBackdropFilter: 'blur(12px)',
                minWidth: '180px',
              }}
            >
              <p className="text-[10px] font-mono tracking-widest mb-1" style={{ color: 'rgba(255,255,255,0.35)' }}>{dateStr}</p>
              <p className="text-2xl font-bold tracking-tight font-mono text-zinc-100">{timeStr.replace(/:\d{2} /, ' ')}</p>
              <p className="text-[10px] mt-1 font-mono" style={{ color: 'rgba(255,255,255,0.35)' }}>
                {locationLabel}
              </p>
            </div>
          </div>

          {/* Decorative watermark */}
          <div className="absolute right-6 top-1/2 -translate-y-1/2 opacity-[0.04] pointer-events-none select-none">
            <Building2 className="h-36 w-36 text-white" />
          </div>
        </div>

        {/* ─── Emergency Care Status ───────────────────────────────────── */}
        <div className="rounded-2xl p-5" style={glassCard}>
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-zinc-200">Emergency care status</h3>
              <p
                className="text-xs font-semibold mt-1.5 flex items-center gap-1.5"
                style={{ color: isOnline ? '#34d399' : 'rgba(255,255,255,0.40)' }}
              >
                <span
                  className={`h-2 w-2 rounded-full ${isOnline ? 'animate-pulse' : ''}`}
                  style={{ background: isOnline ? '#10b981' : 'rgba(255,255,255,0.30)' }}
                />
                {isOnline ? 'Taking emergency requests' : 'Not taking emergency requests'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-label="Accept emergency requests"
              aria-checked={isOnline}
              disabled={availabilityMutation.isPending}
              onClick={() => availabilityMutation.mutate(isOnline ? 'UNAVAILABLE' : 'AVAILABLE')}
              className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-all duration-300 disabled:cursor-wait disabled:opacity-60"
              style={{ background: isOnline ? '#10b981' : 'rgba(255,255,255,0.15)' }}
            >
              <span
                className="absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-300"
                style={{ transform: isOnline ? 'translateX(20px)' : 'translateX(0)' }}
              />
            </button>
          </div>
          {availabilityMutation.isPending && (
            <p className="mt-3 text-xs text-zinc-400" role="status">Saving emergency care status…</p>
          )}
          {availabilityMutation.isError && (
            <p className="mt-3 text-xs text-rose-300" role="alert">
              {availabilityMutation.error instanceof Error
                ? availabilityMutation.error.message
                : 'Could not update emergency care status. Try again.'}
            </p>
          )}
        </div>

        {/* ─── 4 Stat Cards ────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">

          {/* Emergency Requests */}
          <div
            className="rounded-2xl p-5 transition-all duration-300 hover:border-white/[0.14] group cursor-default"
            style={{
              ...glassCard,
              background: 'rgba(244,63,94,0.05)',
              borderColor: 'rgba(244,63,94,0.15)',
            }}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] font-bold tracking-widest uppercase" style={{ color: 'rgba(251,113,133,0.7)' }}>Open requests</p>
                <p className="mt-2 text-3xl font-light text-zinc-100 tracking-tight">
                  {emergencies.isLoading ? '…' : activeEmergencies.length}
                </p>
                <p className="text-[10px] mt-1" style={{ color: 'rgba(255,255,255,0.35)' }}>
                  {allEmergencies.length} total requests
                </p>
              </div>
              <div
                className="flex h-11 w-11 items-center justify-center rounded-xl"
                style={{ background: 'rgba(244,63,94,0.12)', border: '1px solid rgba(244,63,94,0.22)' }}
              >
                <AlertTriangle className="h-5 w-5 text-rose-400 animate-pulse" />
              </div>
            </div>
          </div>

          {/* Total Patients */}
          <div
            className="rounded-2xl p-5 transition-all duration-300 hover:border-white/[0.14] cursor-default"
            style={glassCard}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] font-bold tracking-widest uppercase" style={{ color: 'rgba(96,165,250,0.7)' }}>Patients</p>
                <p className="mt-2 text-3xl font-light text-zinc-100 tracking-tight">
                  {patients.isLoading ? '…' : totalPatients}
                </p>
                <p className="text-[10px] mt-1" style={{ color: 'rgba(255,255,255,0.35)' }}>
                  Listed in ResQ
                </p>
              </div>
              <div
                className="flex h-11 w-11 items-center justify-center rounded-xl"
                style={{ background: 'rgba(59,130,246,0.10)', border: '1px solid rgba(59,130,246,0.20)' }}
              >
                <Users className="h-5 w-5 text-blue-400" />
              </div>
            </div>
          </div>

          {/* Available Beds */}
          <div
            className="rounded-2xl p-5 transition-all duration-300 hover:border-white/[0.14] cursor-default"
            style={glassCard}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] font-bold tracking-widest uppercase" style={{ color: 'rgba(52,211,153,0.7)' }}>Open beds</p>
                <p className="mt-2 text-3xl font-light text-zinc-100 tracking-tight">
                  {bedsQuery.isLoading ? '…' : bedStats.available} <span className="text-lg font-light" style={{ color: 'rgba(255,255,255,0.30)' }}>/ {bedStats.total}</span>
                </p>
                <p className="text-[10px] mt-1" style={{ color: 'rgba(255,255,255,0.35)' }}>{bedStats.occupancyPct}% in use</p>
              </div>
              <div
                className="flex h-11 w-11 items-center justify-center rounded-xl"
                style={{ background: 'rgba(16,185,129,0.10)', border: '1px solid rgba(16,185,129,0.20)' }}
              >
                <BedDouble className="h-5 w-5 text-emerald-400" />
              </div>
            </div>
          </div>

          {/* Today's Appointments */}
          <div
            className="rounded-2xl p-5 transition-all duration-300 hover:border-white/[0.14] cursor-default"
            style={glassCard}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] font-bold tracking-widest uppercase" style={{ color: 'rgba(167,139,250,0.7)' }}>Today's Appointments</p>
                <p className="mt-2 text-3xl font-light text-zinc-100 tracking-tight">
                  {appointmentsQuery.isLoading ? '…' : todaysAppointments.length}
                </p>
                <p className="text-[10px] mt-1" style={{ color: 'rgba(255,255,255,0.35)' }}>
                  {upcomingTodaysAppointments} coming up
                </p>
              </div>
              <div
                className="flex h-11 w-11 items-center justify-center rounded-xl"
                style={{ background: 'rgba(139,92,246,0.10)', border: '1px solid rgba(139,92,246,0.20)' }}
              >
                <Calendar className="h-5 w-5 text-violet-400" />
              </div>
            </div>
          </div>
        </div>

        {/* ─── Main Content Grid ─────────────────────────────────────────── */}
        <div className="grid gap-5 xl:grid-cols-5">

          {/* ─── Left: Live Requests + Beds + Staff ──────────────────── */}
          <div className="xl:col-span-3 space-y-5">

            {/* Live Incoming Requests */}
            <div className="rounded-2xl overflow-hidden" style={glassCard}>
              <div
                className="flex items-center justify-between px-5 pt-4 pb-3"
                style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}
              >
                <div className="flex items-center gap-2">
                  <span
                    className="flex h-7 w-7 items-center justify-center rounded-lg"
                    style={{ background: 'rgba(244,63,94,0.12)', border: '1px solid rgba(244,63,94,0.20)' }}
                  >
                    <Activity className="h-3.5 w-3.5 text-rose-400" />
                  </span>
                  <h2 className="text-sm font-semibold text-zinc-100">New requests</h2>
                  {activeEmergencies.length > 0 && (
                    <span
                      className="flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-bold text-white animate-pulse"
                      style={{ background: '#f43f5e' }}
                    >
                      {activeEmergencies.length}
                    </span>
                  )}
                </div>
                <button
                  className="text-[11px] font-semibold text-rose-400 hover:text-rose-300 transition"
                  onClick={() => navigate(
                    activeTab === 'Transfer'
                      ? ROUTES.HOSPITAL.TRANSFERS
                      : activeTab === 'Appointment'
                      ? ROUTES.HOSPITAL.APPOINTMENTS
                      : ROUTES.HOSPITAL.REQUESTS,
                  )}
                >
                  View all →
                </button>
              </div>

              {/* Tabs */}
              <div className="px-5 pt-3 pb-2">
                <div
                  className="inline-flex gap-1 p-1 rounded-xl"
                  style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)' }}
                >
                  {(['All', 'Emergency', 'Transfer', 'Appointment'] as const).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setActiveTab(tab)}
                      className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-200"
                      style={activeTab === tab
                        ? {
                            background: 'rgba(244,63,94,0.18)',
                            color: '#fb7185',
                            border: '1px solid rgba(244,63,94,0.28)',
                          }
                        : {
                            color: 'rgba(255,255,255,0.40)',
                            border: '1px solid transparent',
                          }
                      }
                    >
                      {tab === 'Transfer' ? 'Patient move' : tab === 'Appointment' ? 'Visit' : tab}
                      <span
                        className="text-[10px] font-bold"
                        style={{ color: activeTab === tab ? 'rgba(251,113,133,0.6)' : 'rgba(255,255,255,0.25)' }}
                      >
                        ({tabCounts[tab]})
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Request rows */}
              <div className="px-5 pb-3 space-y-1">
                {activeTab === 'Transfer' ? (
                  transfersQuery.isLoading ? (
                    <div className="py-10 text-center">
                      <p className="text-xs" style={{ color: 'rgba(255,255,255,0.30)' }}>Loading transfers…</p>
                    </div>
                  ) : transferItems.length === 0 ? (
                    <div className="py-10 text-center">
                      <CheckCircle2 className="mx-auto h-8 w-8 mb-2" style={{ color: 'rgba(255,255,255,0.15)' }} />
                      <p className="text-sm font-medium" style={{ color: 'rgba(255,255,255,0.35)' }}>No transfer requests</p>
                    </div>
                  ) : (
                    transferItems.slice(0, 5).map((t, idx) => (
                      <div
                        key={String(t._id ?? idx)}
                        className="flex items-center justify-between gap-3 py-3 rounded-xl px-2 transition-all duration-200 hover:bg-white/[0.04] cursor-pointer"
                        onClick={() => navigate(ROUTES.HOSPITAL.TRANSFERS)}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-zinc-200 truncate">{String(t.patientName || 'Patient transfer')}</p>
                          <p className="text-[10px] truncate mt-0.5" style={{ color: 'rgba(255,255,255,0.35)' }}>{String(t.reason || 'Inter-hospital transfer')}</p>
                        </div>
                        <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[10px] font-bold text-zinc-300">
                          {String(t.status ?? 'REQUESTED').replace(/_/g, ' ')}
                        </span>
                      </div>
                    ))
                  )
                ) : activeTab === 'Appointment' ? (
                  appointmentsQuery.isLoading ? (
                    <div className="py-10 text-center">
                      <p className="text-xs" style={{ color: 'rgba(255,255,255,0.30)' }}>Loading appointments…</p>
                    </div>
                  ) : appointmentItems.length === 0 ? (
                    <div className="py-10 text-center">
                      <CheckCircle2 className="mx-auto h-8 w-8 mb-2" style={{ color: 'rgba(255,255,255,0.15)' }} />
                      <p className="text-sm font-medium" style={{ color: 'rgba(255,255,255,0.35)' }}>No appointments</p>
                    </div>
                  ) : (
                    appointmentItems.slice(0, 5).map((appt) => {
                      const apptPatient = typeof appt.userId === 'object' ? appt.userId.name : 'Patient';
                      return (
                        <div
                          key={appt._id}
                          className="flex items-center justify-between gap-3 py-3 rounded-xl px-2 transition-all duration-200 hover:bg-white/[0.04] cursor-pointer"
                          onClick={() => navigate(ROUTES.HOSPITAL.APPOINTMENTS)}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-zinc-200 truncate">{appt.serviceDepartment} — {apptPatient}</p>
                            <p className="text-[10px] mt-0.5 font-mono" style={{ color: 'rgba(255,255,255,0.35)' }}>
                              {appt.slotDate} · {appt.startTime}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[10px] font-bold text-zinc-300">
                            {appt.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                      );
                    })
                  )
                ) : emergencies.isLoading ? (
                  <div className="py-10 text-center">
                    <div
                      className="mx-auto mb-3 h-6 w-6 animate-spin rounded-full"
                      style={{ border: '2px solid rgba(244,63,94,0.3)', borderTopColor: '#f43f5e' }}
                    />
                    <p className="text-xs" style={{ color: 'rgba(255,255,255,0.30)' }}>Loading requests…</p>
                  </div>
                ) : filteredRequests.length === 0 ? (
                  <div className="py-10 text-center">
                    <CheckCircle2 className="mx-auto h-8 w-8 mb-2" style={{ color: 'rgba(255,255,255,0.15)' }} />
                    <p className="text-sm font-medium" style={{ color: 'rgba(255,255,255,0.35)' }}>No open requests</p>
                    <p className="text-xs mt-0.5" style={{ color: 'rgba(255,255,255,0.20)' }}>No emergencies need help right now.</p>
                  </div>
                ) : (
                  filteredRequests.map((req) => {
                    const priority = priorityFor(req.situationType);
                    const isAccepting = emergencyStatusMutation.isPending &&
                      emergencyStatusMutation.variables?.id === req.id &&
                      emergencyStatusMutation.variables.status === 'REVIEWING';
                    const isRejecting = emergencyStatusMutation.isPending &&
                      emergencyStatusMutation.variables?.id === req.id &&
                      emergencyStatusMutation.variables.status === 'CANCELLED';
                    const actionError = emergencyStatusMutation.isError &&
                      emergencyStatusMutation.variables?.id === req.id
                      ? emergencyStatusMutation.error
                      : null;
                    return (
                      <div
                        key={req.id}
                        className="flex flex-wrap items-center gap-3 py-3 rounded-xl px-2 transition-all duration-200 hover:bg-white/[0.04] cursor-pointer"
                        onClick={() => navigate(`${ROUTES.HOSPITAL.REQUESTS}/${req.id}`)}
                      >
                        {/* Priority icon */}
                        <div
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                          style={{ background: priority.iconBg, border: `1px solid ${priority.border}` }}
                        >
                          <AlertTriangle className="h-4 w-4" style={{ color: priority.text }} />
                        </div>

                        {/* Priority badge */}
                        <span
                          className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold"
                          style={{ background: priority.bg, color: priority.text, border: `1px solid ${priority.border}` }}
                        >
                          {priority.label}
                        </span>

                        {/* Details */}
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-zinc-200 truncate">{req.situationType}</p>
                          <p className="text-[10px] flex items-center gap-1 mt-0.5" style={{ color: 'rgba(255,255,255,0.35)' }}>
                            <MapPin className="h-2.5 w-2.5" />
                            {req.location || locationLabel}
                          </p>
                        </div>

                        {/* Time */}
                        <div className="shrink-0 flex items-center gap-1 text-[10px] font-mono" style={{ color: 'rgba(255,255,255,0.30)' }}>
                          <Clock className="h-3 w-3" />
                          {timeAgo(req.reportedAt)}
                        </div>

                        {req.status === 'RECEIVED' ? (
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              disabled={emergencyStatusMutation.isPending}
                              className="rounded-xl px-3 py-1.5 text-[11px] font-bold text-white transition-all hover:scale-105 active:scale-95 disabled:cursor-wait disabled:opacity-60"
                              style={{
                                background: 'linear-gradient(135deg, #f43f5e 0%, #e11d48 100%)',
                                boxShadow: '0 4px 16px rgba(244,63,94,0.30)',
                              }}
                              onClick={(event) => {
                                event.stopPropagation();
                                emergencyStatusMutation.mutate({ id: req.id, status: 'REVIEWING' });
                              }}
                            >
                              {isAccepting ? 'Accepting…' : 'Accept'}
                            </button>
                            <button
                              type="button"
                              disabled={emergencyStatusMutation.isPending}
                              className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[11px] font-bold text-zinc-300 transition-all hover:border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-300 disabled:cursor-wait disabled:opacity-60"
                              onClick={(event) => {
                                event.stopPropagation();
                                if (window.confirm(`Reject emergency request ${req.requestCode ?? ''}?`)) {
                                  emergencyStatusMutation.mutate({ id: req.id, status: 'CANCELLED' });
                                }
                              }}
                            >
                              {isRejecting ? 'Rejecting…' : 'Reject'}
                            </button>
                          </div>
                        ) : (
                          <span
                            className="shrink-0 rounded-xl border px-3 py-1.5 text-[11px] font-bold"
                            style={req.status === 'CANCELLED'
                              ? { color: '#fda4af', background: 'rgba(244,63,94,0.08)', borderColor: 'rgba(244,63,94,0.20)' }
                              : req.status === 'RESOLVED'
                              ? { color: '#a1a1aa', background: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.10)' }
                              : { color: '#34d399', background: 'rgba(16,185,129,0.08)', borderColor: 'rgba(16,185,129,0.20)' }
                            }
                          >
                            {req.status === 'CANCELLED' ? 'Cancelled' : req.status === 'RESOLVED' ? 'Resolved' : 'Accepted'}
                          </span>
                        )}
                        {actionError && (
                          <span role="alert" className="basis-full text-right text-[10px] text-rose-300">
                            {actionError instanceof Error ? actionError.message : 'Could not update this request.'}
                          </span>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Bed Occupancy + Department Beds + On-Duty Staff */}
            <div className="grid gap-4 sm:grid-cols-3">

              {/* Bed Occupancy Donut */}
              <div className="rounded-2xl p-5" style={glassCard}>
                <div className="mb-4 flex min-h-10 items-center justify-between gap-2">
                  <h3 className="min-w-0 text-sm font-semibold leading-5 text-zinc-200">Beds in use</h3>
                  <button
                    type="button"
                    className="inline-flex min-h-8 shrink-0 items-center justify-center rounded-lg border border-rose-400/20 bg-rose-500/[0.08] px-2.5 text-[11px] font-semibold text-rose-300 transition hover:border-rose-400/40 hover:bg-rose-500/[0.14] hover:text-rose-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                    onClick={() => navigate(ROUTES.HOSPITAL.AVAILABILITY)}
                  >
                    Change →
                  </button>
                </div>

                <p className="text-[10px] font-mono" style={{ color: 'rgba(255,255,255,0.35)' }}>ALL BEDS</p>
                <p className="text-2xl font-light text-zinc-100 mb-4">{bedStats.total}</p>

                {/* Donut ring */}
                <div className="flex items-center justify-center my-2">
                  <div className="relative h-24 w-24">
                    <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
                      <circle cx="18" cy="18" r="15.9" fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="3" />
                      {bedStats.total > 0 && (
                        <>
                          <circle
                            cx="18" cy="18" r="15.9" fill="none"
                            stroke="#f43f5e" strokeWidth="3"
                            strokeDasharray={`${bedStats.occupancyPct} 100`}
                            strokeLinecap="round"
                          />
                          <circle
                            cx="18" cy="18" r="15.9" fill="none"
                            stroke="#10b981" strokeWidth="3"
                            strokeDasharray={`${100 - bedStats.occupancyPct} 100`}
                            strokeDashoffset={`${-bedStats.occupancyPct}`}
                            strokeLinecap="round"
                          />
                        </>
                      )}
                    </svg>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <p className="text-lg font-bold text-zinc-100">{bedStats.occupancyPct}%</p>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 mt-3 text-[11px]">
                  {[
                    { label: 'Occupied',  count: bedStats.occupied,  color: '#f43f5e' },
                    { label: 'Available', count: bedStats.available, color: '#10b981' },
                    { label: 'Maintenance', count: bedStats.maintenance, color: 'rgba(255,255,255,0.20)' },
                  ].map(({ label, count, color }) => (
                    <div key={label} className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5" style={{ color: 'rgba(255,255,255,0.45)' }}>
                        <span className="h-2 w-2 rounded-full" style={{ background: color }} />
                        {label}
                      </span>
                      <span className="font-semibold text-zinc-300">{count}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Department Beds */}
              <div className="rounded-2xl p-5" style={glassCard}>
                <div className="mb-4 flex min-h-10 items-center justify-between gap-2">
                  <h3 className="min-w-0 text-sm font-semibold leading-5 text-zinc-200">Beds by department</h3>
                  <button
                    type="button"
                    className="inline-flex min-h-8 shrink-0 items-center justify-center rounded-lg border border-rose-400/20 bg-rose-500/[0.08] px-2.5 text-[11px] font-semibold text-rose-300 transition hover:border-rose-400/40 hover:bg-rose-500/[0.14] hover:text-rose-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                    onClick={() => navigate('/hospital/beds')}
                  >
                    View all →
                  </button>
                </div>
                <div className="space-y-3">
                  {bedsQuery.isLoading ? (
                    <p className="text-xs text-zinc-500">Loading beds…</p>
                  ) : departmentBedBreakdown.length === 0 ? (
                    <p className="text-xs text-zinc-500">No physical beds configured yet.</p>
                  ) : (
                    departmentBedBreakdown.slice(0, 5).map((dept) => {
                      const barColor = dept.pct >= 80 ? '#f43f5e' : dept.pct >= 60 ? '#f59e0b' : '#3b82f6';
                      return (
                        <div key={dept.label}>
                          <div className="flex items-center justify-between text-[10px] mb-1">
                            <span style={{ color: 'rgba(255,255,255,0.55)' }}>{dept.label}</span>
                            <span style={{ color: 'rgba(255,255,255,0.30)' }}>{dept.occupied}/{dept.total}</span>
                            <span className="font-bold" style={{ color: barColor }}>{dept.pct}%</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full" style={{ background: 'rgba(255,255,255,0.07)' }}>
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{ width: `${dept.pct}%`, background: barColor }}
                            />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* On-Duty Staff */}
              <div className="rounded-2xl p-5" style={glassCard}>
                <div className="mb-4 flex min-h-10 items-center justify-between gap-2">
                  <h3 className="min-w-0 text-sm font-semibold leading-5 text-zinc-200">Staff at work</h3>
                  <button
                    type="button"
                    className="inline-flex min-h-8 shrink-0 items-center justify-center rounded-lg border border-rose-400/20 bg-rose-500/[0.08] px-2.5 text-[11px] font-semibold text-rose-300 transition hover:border-rose-400/40 hover:bg-rose-500/[0.14] hover:text-rose-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                    onClick={() => navigate('/hospital/staff')}
                  >
                    View All →
                  </button>
                </div>
                <div className="space-y-3">
                  {staffQuery.isLoading ? (
                    <p className="text-xs text-zinc-500">Loading staff…</p>
                  ) : staffQuery.isError ? (
                    <p className="text-xs text-zinc-500">Staff roster unavailable.</p>
                  ) : onDutyStaff.length === 0 ? (
                    <p className="text-xs text-zinc-500">No staff currently on duty.</p>
                  ) : (
                    onDutyStaff.slice(0, 4).map((staff, idx) => {
                      const staffName = String(staff.name ?? 'Staff');
                      const staffRole = String(staff.staffRole ?? '').replace(/_/g, ' ');
                      return (
                        <div key={String(staff._id ?? staff.id ?? idx)} className="flex items-center gap-2.5">
                          <div
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-zinc-200"
                            style={{ background: 'rgba(244,63,94,0.15)', border: '1px solid rgba(255,255,255,0.10)' }}
                          >
                            {initialsFor(staffName)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold text-zinc-200 truncate">{staffName}</p>
                            <p className="text-[10px]" style={{ color: 'rgba(255,255,255,0.35)' }}>{staffRole || 'Hospital staff'}</p>
                          </div>
                          <span
                            className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold"
                            style={{ background: 'rgba(16,185,129,0.12)', color: '#34d399', border: '1px solid rgba(16,185,129,0.20)' }}
                          >
                            On duty
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* ─── Right: Map + Quick Actions + Appts + Dept ───────────────── */}
          <div className="xl:col-span-2 space-y-5">
            {/* Nearby Ambulances Map */}
            <div className="rounded-2xl overflow-hidden" style={glassCard}>
              <div
                className="flex items-center justify-between px-4 pt-3 pb-2"
                style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}
              >
                <h3 className="text-sm font-semibold text-zinc-200">Nearby ambulances</h3>
                <button
                  className="text-[10px] font-semibold text-rose-400 hover:text-rose-300 transition"
                  onClick={() => navigate(ROUTES.HOSPITAL.EMERGENCY)}
                >
                  View all →
                </button>
              </div>
              {/* Map / Satellite toggle */}
              <div className="px-4 py-2">
                <div
                  className="inline-flex gap-1 p-1 rounded-lg"
                  style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)' }}
                >
                  {(['Map', 'Satellite'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={mapType === t}
                      onClick={() => setMapType(t)}
                      className="rounded-md px-3 py-1 text-xs font-semibold transition"
                      style={mapType === t
                        ? { background: 'rgba(255,255,255,0.10)', color: '#e4e4e7' }
                        : { color: 'rgba(255,255,255,0.35)' }
                      }
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              <div className="h-[240px]">
                <MapView
                  markers={[...ambulanceMarkers, ...hospitalMarker]}
                  center={hospitalLat && hospitalLng ? { latitude: hospitalLat, longitude: hospitalLng } : undefined}
                  mapLayer={mapType === 'Satellite' ? 'satellite' : 'street'}
                  interactive
                  className="h-full w-full"
                />
              </div>
              <div
                className="flex items-center gap-4 px-4 py-2 text-[10px]"
                style={{ borderTop: '1px solid rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.35)' }}
              >
                <span className="flex items-center gap-1"><MapPin className="h-3 w-3 text-rose-500" />Hospitals</span>
                <span className="flex items-center gap-1"><Ambulance className="h-3 w-3 text-amber-500" />Ambulances</span>
                <span className="flex items-center gap-1"><MapPin className="h-3 w-3 text-blue-400" />Your hospital</span>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="rounded-2xl p-5" style={glassCard}>
              <div className="flex items-center gap-2 mb-4">
                <Zap className="h-4 w-4 text-amber-400" />
                <h3 className="text-sm font-semibold text-zinc-200">Quick actions</h3>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { icon: BedDouble,  label: 'Set\nbeds',        color: 'rgba(59,130,246,0.12)', tc: '#60a5fa', path: ROUTES.HOSPITAL.AVAILABILITY    },
                  { icon: Calendar,   label: 'Appointments',        color: 'rgba(139,92,246,0.12)', tc: '#a78bfa', path: ROUTES.HOSPITAL.APPOINTMENTS     },
                  { icon: BedDouble,  label: 'Manage\nbeds',        color: 'rgba(16,185,129,0.12)', tc: '#34d399', path: ROUTES.HOSPITAL.BEDS              },
                  { icon: FileText,   label: 'Patient\nlist',     color: 'rgba(244,63,94,0.12)',  tc: '#fb7185', path: ROUTES.HOSPITAL.PATIENTS           },
                  { icon: Ambulance,  label: 'Ambulance\nhelp',   color: 'rgba(245,158,11,0.12)', tc: '#fbbf24', path: ROUTES.HOSPITAL.EMERGENCY          },
                  { icon: Megaphone,  label: 'Send an\nalert',     color: 'rgba(20,184,166,0.12)', tc: '#2dd4bf', path: ROUTES.HOSPITAL.NOTIFICATIONS      },
                ].map((action) => (
                  <button
                    key={action.label}
                    onClick={() => navigate(action.path)}
                    className="flex flex-col items-center gap-2 rounded-xl p-3 transition-all duration-200 hover:bg-white/[0.05] hover:scale-105 active:scale-95"
                  >
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-xl"
                      style={{ background: action.color, border: `1px solid ${action.tc}22` }}
                    >
                      <action.icon className="h-4.5 w-4.5" style={{ color: action.tc }} />
                    </div>
                    <span
                      className="text-[10px] font-semibold text-center leading-tight whitespace-pre-line"
                      style={{ color: 'rgba(255,255,255,0.50)' }}
                    >
                      {action.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Today's Appointments */}
            <div className="rounded-2xl p-5" style={glassCard}>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-zinc-200">Today's visits</h3>
                <button
                  className="text-[10px] font-semibold text-rose-400 hover:text-rose-300 transition"
                  onClick={() => navigate(ROUTES.HOSPITAL.APPOINTMENTS)}
                >
                  View all →
                </button>
              </div>
              <div className="space-y-3">
                {appointmentsQuery.isLoading ? (
                  <p className="text-xs text-zinc-500">Loading visits…</p>
                ) : todaysAppointments.length === 0 ? (
                  <p className="text-xs text-zinc-500">No appointments scheduled for today.</p>
                ) : (
                  todaysAppointments.slice(0, 4).map((appt) => {
                    const patientName = typeof appt.userId === 'object' ? appt.userId.name : 'Patient';
                    return (
                      <div
                        key={appt._id}
                        className="flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-white/[0.04]"
                      >
                        <div className="shrink-0 text-right min-w-[60px]">
                          <p className="text-[10px] font-bold font-mono text-zinc-300">{appt.startTime}</p>
                        </div>
                        <div
                          className="h-8 w-px shrink-0 rounded-full"
                          style={{ background: 'rgba(255,255,255,0.07)' }}
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-zinc-200 truncate">{appt.serviceDepartment}</p>
                          <p className="text-[10px]" style={{ color: 'rgba(255,255,255,0.35)' }}>{patientName}</p>
                        </div>
                        <span
                          className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold"
                          style={appt.status === 'CONFIRMED' || appt.status === 'COMPLETED'
                            ? { background: 'rgba(16,185,129,0.12)', color: '#34d399', border: '1px solid rgba(16,185,129,0.20)' }
                            : { background: 'rgba(59,130,246,0.10)', color: '#60a5fa', border: '1px solid rgba(59,130,246,0.18)' }
                          }
                        >
                          {appt.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Department Status */}
            <div className="rounded-2xl p-5" style={glassCard}>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-zinc-200">Department status</h3>
                <button
                  type="button"
                  onClick={() => navigate(ROUTES.HOSPITAL.DEPARTMENTS)}
                  className="text-[10px] font-semibold text-rose-400 hover:text-rose-300 transition"
                >
                  View all →
                </button>
              </div>
              <div className="space-y-3">
                {departmentsQuery.isLoading ? (
                  <p className="text-xs text-zinc-500">Loading departments…</p>
                ) : departmentItems.length === 0 ? (
                  <p className="text-xs text-zinc-500">No departments configured yet.</p>
                ) : (
                  departmentItems.slice(0, 5).map((dept, idx) => {
                    const avail = String(dept.operationalAvailability ?? 'AVAILABLE');
                    const deptStyle = avail === 'UNAVAILABLE'
                      ? { bg: 'rgba(244,63,94,0.10)', color: '#fb7185' }
                      : avail === 'LIMITED'
                      ? { bg: 'rgba(245,158,11,0.10)', color: '#fbbf24' }
                      : { bg: 'rgba(16,185,129,0.10)', color: '#34d399' };
                    return (
                      <div key={String(dept._id ?? idx)} className="flex items-center gap-3">
                        <div
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                          style={{ background: deptStyle.bg, border: `1px solid ${deptStyle.color}22` }}
                        >
                          <Stethoscope className="h-4 w-4" style={{ color: deptStyle.color }} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-zinc-200 truncate">{String(dept.name ?? dept.code ?? 'Department')}</p>
                          <p className="text-[10px]" style={{ color: 'rgba(255,255,255,0.35)' }}>
                            Staff: {Number(dept.staffOnDutyCount ?? 0)} · Beds: {Number(dept.bedCapacity ?? 0)}
                          </p>
                        </div>
                        <span
                          className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold"
                          style={{ background: deptStyle.bg, color: deptStyle.color, border: `1px solid ${deptStyle.color}33` }}
                        >
                          {avail}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Need Help card */}
            <div
              className="rounded-2xl p-4"
              style={{
                background: 'rgba(244,63,94,0.06)',
                border: '1px solid rgba(244,63,94,0.18)',
              }}
            >
              <div className="flex items-center gap-3">
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-xl shrink-0"
                  style={{ background: 'rgba(244,63,94,0.15)', border: '1px solid rgba(244,63,94,0.25)' }}
                >
                  <Phone className="h-5 w-5 text-rose-400" />
                </div>
                <div className="flex-1">
                  <p className="text-xs font-bold text-zinc-200">Need help?</p>
                  <p className="text-[10px]" style={{ color: 'rgba(255,255,255,0.40)' }}>Get help from ResQ</p>
                </div>
                <a
                  href="tel:112"
                  className="rounded-xl px-4 py-2 text-xs font-bold text-white transition-all hover:scale-105 hover:shadow-lg shrink-0"
                  style={{
                    background: 'linear-gradient(135deg, #f43f5e 0%, #e11d48 100%)',
                    boxShadow: '0 4px 16px rgba(244,63,94,0.25)',
                  }}
                >
                  Get help
                </a>
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
};
