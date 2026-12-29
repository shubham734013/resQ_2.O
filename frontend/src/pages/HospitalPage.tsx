/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Ambulance,
  Building2,
  CircleAlert,
  MapPinned,
  RefreshCw,
  Save,
  Search,
  UserRound,
  Loader2,
  Layers,
  Activity,
  BedDouble,
  Minus,
  Plus,
} from 'lucide-react';
import type { HospitalProfileUpdate } from '../services/hospitalApi';
import { StatusBadge } from '../components/common/StatusBadge';
import {
  useHospitalAmbulances,
  useHospitalAvailability,
  useHospitalAvailabilityMutation,
  useHospitalCapabilities,
  useHospitalCapabilitiesMutation,
  useHospitalEmergencyStatusMutation,
  useHospitalEmergencies,
  useHospitalEmergency,
  useHospitalEmergencySummary,
  useHospitalPatients,
  useHospitalPatient,
  useHospitalProfile,
  useHospitalProfileMutation,
  useHospitalResources,
  useHospitalResourcesMutation,
  useHospitalServices,
  useHospitalServicesMutation,
  useHospitalAmbulance,
} from '../hooks/useHospitalManagement';
import type { HospitalEmergencyStatus } from '../types/hospitalManagement';
import { MapView } from '../components/map/MapView';
import { darkMapStyle } from '../components/map/darkMapStyle';
import { LiveAmbulanceTracking } from '../components/LiveAmbulanceTracking';
import { IncomingAmbulanceAlertPanel } from '../components/hospital/IncomingAmbulanceAlertPanel';
import { HospitalCoordinationInbox } from '../components/hospital/HospitalCoordinationInbox';

const wrap = 'mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8';
const box = 'rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl shadow-xl';
const formatResourceLabel = (key: string) => key
  .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
  .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
  .replace(/[_-]+/g, ' ')
  .replace(/\bicu\b/gi, 'ICU')
  .replace(/\b\w/g, (letter) => letter.toUpperCase());

const ErrorState = ({ retry }: { retry: () => void }) => (
  <div className="flex items-center justify-between gap-4 rounded-xl border border-rose-500/20 bg-rose-500/10 p-4 text-xs text-rose-300">
    <span>Could not load hospital data.</span>
    <button
      type="button"
      onClick={retry}
      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-medium transition flex items-center gap-1.5 cursor-pointer"
    >
      <RefreshCw className="h-3.5 w-3.5" />
      <span>Retry</span>
    </button>
  </div>
);

const Loading = () => (
  <div className="p-12 text-center text-xs font-mono text-zinc-400 flex items-center justify-center gap-2">
    <Loader2 className="h-4 w-4 animate-spin text-rose-500" />
    <span>Loading hospital data…</span>
  </div>
);

const Freshness = ({ value }: { value?: string }) => (
  <p className="text-[11px] font-mono text-zinc-400">
    {value ? `Updated ${new Date(value).toLocaleTimeString()}` : 'Live updates'}
  </p>
);

const PageShell = ({ children }: { children: ReactNode }) => (
  <div className="relative min-h-screen bg-[#070709] text-zinc-100 font-sans selection:bg-rose-500/20 selection:text-rose-200 overflow-hidden">
    {/* Ambient radial background glows */}
    <div className="pointer-events-none absolute inset-0 overflow-hidden z-0">
      <div
        className="absolute -top-32 left-1/3 h-[500px] w-[500px] rounded-full opacity-[0.07] blur-[150px]"
        style={{ background: 'radial-gradient(circle, #f43f5e 0%, #f59e0b 50%, transparent 70%)' }}
      />
      <div
        className="absolute -bottom-32 right-1/4 h-[500px] w-[500px] rounded-full opacity-[0.05] blur-[160px]"
        style={{ background: 'radial-gradient(circle, #f43f5e 0%, transparent 70%)' }}
      />
    </div>
    <div className={`relative z-10 ${wrap}`}>{children}</div>
  </div>
);

const availabilityLabel: Record<string, string> = {
  AVAILABLE: 'Available',
  LIMITED: 'Some beds open',
  UNAVAILABLE: 'Unavailable',
  UNKNOWN: 'Waiting',
};

const statusVariant = (value: string): 'verified' | 'waitTime' | 'neutral' =>
  value === 'AVAILABLE' || value === 'VERIFIED' || value === 'RESOLVED' || value === 'CONFIRMED'
    ? 'verified'
    : value === 'UNAVAILABLE' || value === 'CANCELLED' || value === 'REJECTED'
    ? 'neutral'
    : 'waitTime';
const statusLabel = (value: string) => value.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());

export const HospitalPage = ({
  tab,
}: {
  tab?: 'overview' | 'requests' | 'patients' | 'ambulances' | 'profile' | 'emergency' | 'availability';
} = {}) => {
  const location = useLocation();
  const path = location.pathname;

  if (tab === 'emergency' || path === '/hospital/emergency') {
    return (
      <PageShell>
        <div className="space-y-6">
          <HospitalCoordinationInbox />
        </div>
      </PageShell>
    );
  }
  if (tab === 'requests' || path === '/hospital/requests' || path === '/hospital/emergencies') return <HospitalEmergenciesPage />;
  if (tab === 'patients' || path === '/hospital/patients') return <HospitalPatientsPage />;
  if (tab === 'ambulances' || path === '/hospital/ambulances') return <HospitalAmbulancesPage />;
  if (tab === 'availability' || path === '/hospital/resources' || path === '/hospital/availability') return <HospitalResourcesPage />;
  if (tab === 'profile' || path === '/hospital/profile') return <HospitalProfilePage />;
  return <HospitalOverviewPage />;
};

/* ─── OVERVIEW PAGE ──────────────────────────────────────────────────────── */
const HospitalOverviewPage = () => {
  const profile = useHospitalProfile();
  const emergencies = useHospitalEmergencies({ page: 1, limit: 10 });
  const patients = useHospitalPatients({ page: 1, limit: 5 });
  const ambulances = useHospitalAmbulances({ page: 1, limit: 5 });
  const statusMutation = useHospitalEmergencyStatusMutation();

  if (profile.isLoading || emergencies.isLoading) return <PageShell><Loading /></PageShell>;
  if (profile.isError) return <PageShell><ErrorState retry={() => void profile.refetch()} /></PageShell>;
  const p = profile.data;
  if (!p) return <PageShell><ErrorState retry={() => void profile.refetch()} /></PageShell>;

  const metrics = [
    { label: 'Emergency care', value: availabilityLabel[p.emergencyAvailability] ?? p.emergencyAvailability, icon: CircleAlert, color: 'text-emerald-400' },
    { label: 'Open requests', value: emergencies.data?.pagination.total ?? 0, icon: Activity, color: 'text-rose-400' },
    { label: 'Patients', value: patients.data?.pagination.total ?? 0, icon: UserRound, color: 'text-blue-400' },
    { label: 'Ambulances', value: ambulances.data?.pagination.total ?? 0, icon: Ambulance, color: 'text-purple-400' },
  ];

  return (
    <PageShell>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-white/10 pb-6">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-500/10 border border-rose-500/20 text-[10px] font-mono font-bold text-rose-300 uppercase tracking-wider mb-1">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
            <span>Hospital home</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-light text-zinc-100 tracking-tight">{p.name}</h1>
          <p className="mt-1 text-xs text-zinc-400 font-light">
            {[p.address, p.city].filter(Boolean).join(', ') || 'Location unavailable'}
          </p>
        </div>
        <StatusBadge variant={statusVariant(p.verificationStatus)} label={statusLabel(p.verificationStatus)} />
      </div>

      <div className="mt-6"><HospitalCoordinationInbox /></div>

      <div className="mt-6">
        <IncomingAmbulanceAlertPanel
          emergencies={emergencies.data?.items ?? []}
          onUpdateStatus={(id, status) => statusMutation.mutate({ id, status })}
          isUpdating={statusMutation.isPending}
          updatingId={statusMutation.variables?.id}
          onRefresh={() => void emergencies.refetch()}
        />
      </div>

      {/* 4 Spacious Bento Metric Cards */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map((m) => (
          <div key={m.label} className={`${box} p-5 space-y-2`}>
            <div className="flex justify-between items-center text-xs font-mono text-zinc-400">
              <span>{m.label}</span>
              <m.icon className={`h-4 w-4 ${m.color}`} />
            </div>
            <p className="text-3xl font-light font-mono text-zinc-100 tracking-tight">{m.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className={box}>
          <header className="border-b border-white/10 p-5 flex items-center justify-between">
            <h2 className="font-medium text-sm text-zinc-100">New emergency requests</h2>
            <Freshness value={p.updatedAt} />
          </header>
          {emergencies.isError ? (
            <div className="p-4"><ErrorState retry={() => void emergencies.refetch()} /></div>
          ) : emergencies.data?.items.length ? (
            <div className="divide-y divide-white/[0.06]">
              {emergencies.data.items.map((e) => (
                <div key={e.id} className="p-4 hover:bg-white/[0.02] transition">
                  <div className="flex justify-between gap-3">
                    <div>
                      <p className="font-medium text-sm text-zinc-200">
                        <span className="font-mono text-zinc-400 mr-2">{e.requestCode}</span>
                        {e.situationType}
                      </p>
                      <p className="mt-1 text-xs text-zinc-400 font-light">{e.location ?? 'Pickup location shared'}</p>
                    </div>
                    <StatusBadge variant={statusVariant(e.status)} label={statusLabel(e.status)} />
                  </div>
                  <p className="mt-2 text-[11px] font-mono text-zinc-400">
                    Received {new Date(e.reportedAt).toLocaleTimeString()}{e.etaMinutes !== undefined ? ` · About ${e.etaMinutes} min away` : ''}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="p-8 text-center text-xs font-mono text-zinc-400">No new emergency requests.</p>
          )}
        </section>

        <section className={box}>
          <header className="border-b border-white/10 p-5 flex items-center justify-between">
            <h2 className="font-medium text-sm text-zinc-100">Available resources</h2>
            <Freshness value={p.updatedAt} />
          </header>
          {Object.keys(p.resourceSummary).length ? (
            <div className="divide-y divide-white/[0.06]">
              {Object.entries(p.resourceSummary).map(([key, value]) => (
                <div key={key} className="flex items-center justify-between p-4 hover:bg-white/[0.02] transition text-xs">
                  <span className="font-medium text-zinc-300">{formatResourceLabel(key)}</span>
                  <span className="font-mono font-bold text-zinc-100 bg-white/[0.04] border border-white/10 px-2.5 py-1 rounded-lg">
                    {value}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="p-8 text-center text-xs font-mono text-zinc-400">No resources listed.</p>
          )}
        </section>
      </div>
    </PageShell>
  );
};

const formatElapsed = (value: string): string => {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ${minutes % 60} min ago`;
  return `${Math.floor(hours / 24)} d ago`;
};

/* ─── SECTION 2.A: EMERGENCY REQUESTS & COORDINATION ─────────────────────── */
const HospitalEmergenciesPage = () => {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [situationType, setSituationType] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [selected, setSelected] = useState<string | null>(null);

  const q = useHospitalEmergencies({
    page,
    limit: 10,
    status: status || undefined,
    situationType: situationType.trim() || undefined,
    search: search.trim() || undefined,
    from: from ? new Date(`${from}T00:00:00`).toISOString() : undefined,
    to: to ? new Date(`${to}T23:59:59.999`).toISOString() : undefined,
  });

  const summary = useHospitalEmergencySummary();
  const mutation = useHospitalEmergencyStatusMutation();
  const selectedDetail = useHospitalEmergency(selected ?? '');
  const items = q.data?.items ?? [];
  const summaryData = summary.data ?? { RECEIVED: 0, REVIEWING: 0, PREPARING: 0, AMBULANCE_COORDINATION: 0, RESOLVED: 0, CANCELLED: 0, patientsEnRouteByAmbulance: 0 };
  const liveEmergencyCount = summaryData.RECEIVED + summaryData.REVIEWING + summaryData.PREPARING + summaryData.AMBULANCE_COORDINATION;

  const resetFilters = () => {
    setStatus('');
    setSituationType('');
    setSearch('');
    setFrom('');
    setTo('');
    setPage(1);
  };

  return (
    <PageShell>
      <div className="space-y-6">
        <HospitalCoordinationInbox />
        <section className="grid gap-4 sm:grid-cols-2" aria-label="Live emergency totals">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 shadow-xl">
            <p className="text-xs font-mono uppercase tracking-wider text-zinc-400">Live emergency patients</p>
            <p className="mt-2 text-3xl font-semibold text-zinc-100">
              {summary.isLoading ? '…' : summary.isError ? '—' : liveEmergencyCount}
            </p>
          </div>
          <div className="rounded-2xl border border-rose-500/20 bg-rose-500/[0.04] p-5 shadow-xl">
            <p className="text-xs font-mono uppercase tracking-wider text-rose-300">Patients in an ambulance</p>
            <p className="mt-2 text-3xl font-semibold text-zinc-100">
              {summary.isLoading ? '…' : summary.isError ? '—' : summaryData.patientsEnRouteByAmbulance}
            </p>
          </div>
          {summary.isError && (
            <div role="alert" className="sm:col-span-2 flex items-center justify-between gap-3 rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
              <span>Could not load live patient counts.</span>
              <button type="button" onClick={() => void summary.refetch()} className="font-semibold underline underline-offset-2">
                Try again
              </button>
            </div>
          )}
        </section>
        <IncomingAmbulanceAlertPanel
          emergencies={items}
          onUpdateStatus={(id, status) => mutation.mutate({ id, status })}
          isUpdating={mutation.isPending}
          updatingId={mutation.variables?.id}
          onRefresh={() => void q.refetch()}
        />

        {/* Filter Controls & List Table Container */}
        <section className={box}>
          <header className="border-b border-white/10 p-6 space-y-4">
            <div className="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <h1 className="text-lg font-light text-zinc-100 tracking-tight">Emergency requests</h1>
              </div>
              <span className="text-xs font-mono text-zinc-400">
                {q.data ? `Updated ${formatElapsed(q.data.items[0]?.updatedAt ?? new Date().toISOString())}` : 'Synchronizing…'}
              </span>
            </div>

            {/* Dark glass search & filters */}
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
              <div className="relative xl:col-span-2">
                <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-zinc-400" />
                <input
                  aria-label="Search by request code or patient"
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                  placeholder="Search by request code or patient"
                  className="w-full bg-white/[0.04] border border-white/10 text-zinc-100 placeholder:text-zinc-400 rounded-xl py-2.5 pl-10 pr-4 text-xs outline-none focus:border-rose-500/40 transition"
                />
              </div>

              <select
                aria-label="Filter by status"
                value={status}
                onChange={(e) => { setStatus(e.target.value); setPage(1); }}
                className="rounded-xl border border-white/10 bg-zinc-900/90 text-zinc-300 px-3 py-2.5 text-xs outline-none focus:border-rose-500/40"
              >
                <option value="">All statuses</option>
                <option value="RECEIVED">Received</option>
                <option value="REVIEWING">Reviewing</option>
                <option value="PREPARING">Preparing</option>
                <option value="AMBULANCE_COORDINATION">Ambulance on the way</option>
                <option value="RESOLVED">Resolved</option>
                <option value="CANCELLED">Cancelled</option>
              </select>

              <input
                aria-label="Filter by emergency type"
                value={situationType}
                onChange={(e) => { setSituationType(e.target.value); setPage(1); }}
                placeholder="Emergency type, like injury or heart problem"
                className="rounded-xl bg-white/[0.04] border border-white/10 px-3.5 py-2.5 text-xs text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-rose-500/40"
              />

              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-xs font-medium text-zinc-300 hover:text-white hover:bg-white/[0.08] transition cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5 text-rose-400" />
                <span>Clear filters</span>
              </button>
            </div>
          </header>

          {mutation.isError && (
            <div className="border-b border-rose-500/20 bg-rose-500/10 px-5 py-3 text-xs text-rose-300" role="alert">
              Could not save the change. Try again.
            </div>
          )}

          {q.isLoading ? (
            <Loading />
          ) : q.isError ? (
            <div className="p-6"><ErrorState retry={() => void q.refetch()} /></div>
          ) : items.length ? (
            <>
              <div className="space-y-3 p-4 sm:p-5">
                {items.map((e) => (
                  <EmergencyRow
                    key={e.id}
                    emergency={e}
                    selected={selected === e.id}
                    onSelect={() => setSelected((current) => current === e.id ? null : e.id)}
                    onStatus={(next) => mutation.mutate({ id: e.id, status: next })}
                    busy={mutation.isPending && mutation.variables?.id === e.id}
                  />
                ))}
              </div>
              <Pagination page={q.data?.pagination.page ?? 1} totalPages={q.data?.pagination.totalPages ?? 0} onPage={setPage} />
            </>
          ) : (
            <p className="p-12 text-center text-xs font-mono text-zinc-400">No requests found. Try changing the filters.</p>
          )}

          {selected && (
            <EmergencyDetail
              emergency={selectedDetail.data}
              isLoading={selectedDetail.isLoading}
              isError={selectedDetail.isError}
              retry={() => void selectedDetail.refetch()}
              onStatus={(next) => mutation.mutate({ id: selected, status: next })}
              busy={mutation.isPending && mutation.variables?.id === selected}
            />
          )}
        </section>
      </div>
    </PageShell>
  );
};

const EmergencyDetail = ({
  emergency,
  isLoading,
  isError,
  retry,
  onStatus,
  busy,
}: {
  emergency?: import('../types/hospitalManagement').HospitalEmergency;
  isLoading: boolean;
  isError: boolean;
  retry: () => void;
  onStatus: (status: HospitalEmergencyStatus) => void;
  busy: boolean;
}) => {
  if (isLoading) return <div className="border-t border-white/10"><Loading /></div>;
  if (isError || !emergency) return <div className="border-t border-white/10 p-6"><ErrorState retry={retry} /></div>;

  const next: Record<string, HospitalEmergencyStatus | undefined> = {
    RECEIVED: 'REVIEWING',
    REVIEWING: 'PREPARING',
    PREPARING: 'AMBULANCE_COORDINATION',
    AMBULANCE_COORDINATION: 'RESOLVED',
  };
  const nextStatus = next[emergency.status];
  const hasCoordinates = emergency.latitude !== undefined && emergency.longitude !== undefined;

  return (
    <div className="border-t border-white/10 p-6 space-y-6 bg-zinc-950/60 backdrop-blur-xl">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">Request details</p>
          <h2 className="mt-1 text-xl font-light text-zinc-100 font-mono">{emergency.requestCode}</h2>
        </div>
        <StatusBadge variant={statusVariant(emergency.status)} label={statusLabel(emergency.status)} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 bg-white/[0.02] border border-white/5 p-5 rounded-xl text-xs">
        <div className="space-y-2 font-light">
          <h3 className="font-semibold text-zinc-200">Emergency details</h3>
          <p><span className="text-zinc-400">Type:</span> <strong className="text-zinc-200">{emergency.situationType}</strong></p>
          <p><span className="text-zinc-400">Reported:</span> {new Date(emergency.reportedAt).toLocaleString()}</p>
          <p><span className="text-zinc-400">Time ago:</span> {formatElapsed(emergency.reportedAt)}</p>
        </div>

        <div className="space-y-2 font-light">
          <h3 className="font-semibold text-zinc-200">Patient details</h3>
          <p className="text-zinc-200">{emergency.patientName || 'Patient details not available'}</p>
          {emergency.patientPhone ? (
            <a href={`tel:${emergency.patientPhone.replace(/[^0-9+]/g, '')}`} className="text-rose-300 hover:text-rose-200">
              Call {emergency.patientPhone}
            </a>
          ) : (
            <p className="text-zinc-400">Phone number not shared</p>
          )}
          {(emergency.patientAge !== undefined || emergency.patientGender) && (
            <p className="text-zinc-400">
              {[emergency.patientAge !== undefined ? `${emergency.patientAge} years` : null, emergency.patientGender || null]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
        </div>

        <div className="space-y-2 font-light">
          <h3 className="font-semibold text-zinc-200">Location</h3>
          <p className="truncate">{emergency.location ?? 'Location unavailable'}</p>
          {hasCoordinates && (
            <p className="font-mono text-zinc-400">{emergency.latitude}, {emergency.longitude}</p>
          )}
        </div>

        <div className="space-y-2 font-light">
          <h3 className="font-semibold text-zinc-200">Ambulance</h3>
          <p>{emergency.ambulanceRegistration ?? (emergency.ambulanceId ? 'Assigned, details not available' : 'Not assigned')}</p>
          {emergency.ambulanceVehicleNumber && <p className="text-zinc-400">{emergency.ambulanceVehicleNumber}</p>}
          {emergency.ambulanceType && <p className="text-zinc-400">{emergency.ambulanceType}</p>}
          <p><span className="text-zinc-400">Driver:</span> {emergency.driverName ?? 'Not assigned'}</p>
          {emergency.driverPhone && (
            <a href={`tel:${emergency.driverPhone.replace(/[^0-9+]/g, '')}`} className="block text-rose-300 hover:text-rose-200">
              Call driver: {emergency.driverPhone}
            </a>
          )}
          {emergency.tripStatus && <p><span className="text-zinc-400">Trip:</span> {emergency.tripStatus.replace(/_/g, ' ')}</p>}
          <p><span className="text-zinc-400">Arrival time:</span> {emergency.etaMinutes !== undefined ? `${emergency.etaMinutes} min` : 'Not known'}</p>
          {nextStatus && (
            <div className="pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (window.confirm(`Move request to ${statusLabel(nextStatus)}?`)) onStatus(nextStatus);
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white shadow-md transition cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Saving…' : `Set to ${statusLabel(nextStatus)}`}
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl overflow-hidden border border-white/10">
        <LiveAmbulanceTracking emergencyRequestId={emergency.id} subscribeHospitalOperations />
      </div>

      {hasCoordinates && !emergency.driverId && (
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-zinc-950/80">
          <div className="flex items-center gap-2 border-b border-white/10 bg-zinc-900/60 px-4 py-2.5 text-xs font-mono text-zinc-300">
            <MapPinned className="h-4 w-4 text-rose-500" />
            <span>Emergency location</span>
          </div>
          <div className="h-64">
            <MapView
              center={{ latitude: emergency.latitude!, longitude: emergency.longitude! }}
              destination={{ latitude: emergency.latitude!, longitude: emergency.longitude!, name: emergency.requestCode, address: emergency.location, isEmergency: true }}
              interactive={false}
              options={{ styles: darkMapStyle }}
              styles={darkMapStyle}
              className="h-full"
            />
          </div>
        </div>
      )}
    </div>
  );
};

const EmergencyRow = ({
  emergency,
  selected,
  onSelect,
  onStatus,
  busy,
}: {
  emergency: import('../types/hospitalManagement').HospitalEmergency;
  selected: boolean;
  onSelect: () => void;
  onStatus: (status: HospitalEmergencyStatus) => void;
  busy: boolean;
}) => {
  const next: Record<string, HospitalEmergencyStatus | undefined> = {
    RECEIVED: 'REVIEWING',
    REVIEWING: 'PREPARING',
    PREPARING: 'AMBULANCE_COORDINATION',
    AMBULANCE_COORDINATION: 'RESOLVED',
  };
  const nextStatus = next[emergency.status];

  return (
    <article
      className={`rounded-2xl border p-4 transition-all sm:p-5 ${
        selected
          ? 'border-rose-500/30 bg-rose-500/[0.04] shadow-lg shadow-rose-950/20'
          : 'border-white/10 bg-white/[0.03] hover:border-white/20 hover:bg-white/[0.05]'
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <button
          type="button"
          className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 rounded-lg"
          onClick={onSelect}
          aria-expanded={selected}
          aria-label={`${selected ? 'Hide' : 'Show'} details for request ${emergency.requestCode}`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-white/10 bg-white/[0.06] px-2.5 py-1 font-mono text-xs font-bold text-zinc-200">
              {emergency.requestCode}
            </span>
            <span className="text-sm font-semibold text-zinc-100">{emergency.situationType}</span>
          </div>
          <p className="mt-2 truncate text-xs text-zinc-400">{emergency.location ?? 'Location unavailable'}</p>
          <p className="mt-1 truncate text-xs text-zinc-300">
            {emergency.patientName || 'Patient details not available'}
            {emergency.patientPhone ? ` · ${emergency.patientPhone}` : ''}
            {emergency.ambulanceRegistration ? ` · Ambulance ${emergency.ambulanceRegistration}` : ''}
          </p>
          <span className="mt-3 inline-flex text-xs font-semibold text-rose-300">
            {selected ? 'Hide details' : 'View details'}
          </span>
        </button>
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
          <span className="text-xs font-mono text-zinc-400">{formatElapsed(emergency.reportedAt)}</span>
          <StatusBadge variant={statusVariant(emergency.status)} label={statusLabel(emergency.status)} />
        </div>
      </div>

      {selected && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4 text-xs">
          <div className="text-zinc-400 font-mono text-[11px]">
            <span>Reported {new Date(emergency.reportedAt).toLocaleTimeString()}</span>
            {emergency.etaMinutes !== undefined && <span className="ml-2 text-rose-300">· ETA {emergency.etaMinutes} min</span>}
          </div>
          {nextStatus && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (window.confirm(`Set status to ${statusLabel(nextStatus)}?`)) onStatus(nextStatus);
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white shadow-xs transition cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Saving…' : `Set to ${statusLabel(nextStatus)}`}
            </button>
          )}
        </div>
      )}
    </article>
  );
};

/* ─── SECTION 2.B: PATIENT RECORDS ────────────────────────────────────────── */
const HospitalPatientsPage = () => {
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const q = useHospitalPatients({ page, limit: 10 });
  const detail = useHospitalPatient(selected ?? '');
  const emergencyDetail = useHospitalEmergency(detail.data?.emergencyId ?? '');
  const cancelRequest = useHospitalEmergencyStatusMutation();

  return (
    <PageShell>
      <section className={box}>
        <header className="border-b border-white/10 p-6">
          <h1 className="text-xl font-light text-zinc-100 tracking-tight">Patients</h1>
        </header>

        {q.isLoading ? (
          <Loading />
        ) : q.isError ? (
          <div className="p-6"><ErrorState retry={() => void q.refetch()} /></div>
        ) : q.data?.items.length ? (
          <div className="space-y-3 p-4 sm:p-5">
            {q.data.items.map((p) => {
              const isSelected = selected === p.id;
              return (
                <article
                  key={p.id}
                  className={`overflow-hidden rounded-xl border transition-colors ${
                    isSelected
                      ? 'border-rose-500/30 bg-rose-500/[0.04]'
                      : 'border-white/10 bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04]'
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={isSelected}
                    aria-controls={isSelected ? `patient-details-${p.id}` : undefined}
                    onClick={() => setSelected(isSelected ? null : p.id)}
                    className="w-full p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-rose-400 sm:p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono text-sm font-bold text-zinc-100">{p.caseId}</p>
                        <p className="mt-1 text-sm font-medium text-zinc-300">{p.emergencyType}</p>
                      </div>
                      <StatusBadge variant={statusVariant(p.coordinationStatus)} label={statusLabel(p.coordinationStatus)} />
                    </div>
                    <div className="mt-4 grid gap-3 border-t border-white/[0.08] pt-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
                      <div>
                        <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">ETA</p>
                        <p className="mt-1 font-mono text-zinc-200">{p.etaMinutes !== undefined ? `${p.etaMinutes} min` : 'Not available'}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">Received</p>
                        <p className="mt-1 font-mono text-zinc-300">{new Date(p.receivedAt).toLocaleString()}</p>
                      </div>
                      <div className="flex items-end text-[11px] font-semibold text-rose-300 sm:col-span-2 lg:col-span-1 lg:justify-end">
                        {isSelected ? 'Hide patient details' : 'View complete patient record'}
                      </div>
                    </div>
                  </button>

                  {isSelected && (
                    <div id={`patient-details-${p.id}`} className="space-y-5 border-t border-white/10 bg-zinc-950/60 p-4 sm:p-6">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">Complete patient record</p>
                          <h2 className="mt-1 font-mono text-sm font-semibold text-zinc-100">
                            {detail.data ? `Case ${detail.data.caseId}` : 'Patient details'}
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelected(null)}
                          className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-zinc-300 transition hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                        >
                          Close
                        </button>
                      </div>
                      {detail.isLoading ? (
                        <Loading />
                      ) : detail.isError ? (
                        <ErrorState retry={() => void detail.refetch()} />
                      ) : detail.data ? (
                        <>
                          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            {[
                              ['Patient name', emergencyDetail.data?.patientIdentityUnknown ? 'Identity unknown' : emergencyDetail.data?.patientName ?? 'Not provided'],
                              ['Phone', emergencyDetail.data?.patientPhone ?? 'Not provided'],
                              ['Age', emergencyDetail.data?.patientAge !== undefined ? `${emergencyDetail.data.patientAge} years` : 'Not provided'],
                              ['Gender', emergencyDetail.data?.patientGender ?? 'Not provided'],
                              ['Emergency type', detail.data.emergencyType],
                              ['Patient status', statusLabel(detail.data.coordinationStatus)],
                              ['Received', new Date(detail.data.receivedAt).toLocaleString()],
                              ['ETA', detail.data.etaMinutes !== undefined ? `${detail.data.etaMinutes} min` : 'Not available'],
                            ].map(([label, value]) => (
                              <div key={label} className="min-w-0 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                                <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">{label}</p>
                                <p className="mt-1 break-words text-xs text-zinc-200">{value}</p>
                              </div>
                            ))}
                          </div>
                          {emergencyDetail.isLoading ? (
                            <Loading />
                          ) : emergencyDetail.isError ? (
                            <ErrorState retry={() => void emergencyDetail.refetch()} />
                          ) : emergencyDetail.data ? (
                            <div className="grid gap-4 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4 sm:grid-cols-2">
                              <div className="space-y-2 text-xs">
                                <h3 className="font-semibold text-zinc-200">Emergency information</h3>
                                <p className="text-zinc-300">{emergencyDetail.data.situationType}</p>
                                {emergencyDetail.data.symptomsSummary && (
                                  <p className="text-zinc-400"><span className="text-zinc-400">Symptoms: </span>{emergencyDetail.data.symptomsSummary}</p>
                                )}
                                {emergencyDetail.data.accessibilityNeeds && (
                                  <p className="text-zinc-400"><span className="text-zinc-400">Accessibility needs: </span>{emergencyDetail.data.accessibilityNeeds}</p>
                                )}
                                <p className="text-zinc-400">
                                  <span className="text-zinc-400">Severity: </span>
                                  {emergencyDetail.data.severity ?? 'Not specified'}
                                </p>
                                {emergencyDetail.data.category && (
                                  <p className="text-zinc-400">
                                    <span className="text-zinc-400">Category: </span>
                                    {emergencyDetail.data.category.replaceAll('_', ' ')}
                                  </p>
                                )}
                                {emergencyDetail.data.isForSomeoneElse && (
                                  <p className="text-zinc-400">Request submitted on behalf of the patient.</p>
                                )}
                              </div>
                              <div className="space-y-2 text-xs">
                                <h3 className="font-semibold text-zinc-200">Pickup and transport</h3>
                                <p className="text-zinc-300">{emergencyDetail.data.location ?? 'Pickup location not provided'}</p>
                                {emergencyDetail.data.landmark && <p className="text-zinc-400">Landmark: {emergencyDetail.data.landmark}</p>}
                                {(emergencyDetail.data.latitude !== undefined && emergencyDetail.data.longitude !== undefined) && (
                                  <p className="font-mono text-zinc-400">
                                    {emergencyDetail.data.latitude}, {emergencyDetail.data.longitude}
                                  </p>
                                )}
                                <p className="text-zinc-400">
                                  <span className="text-zinc-400">Ambulance: </span>
                                  {emergencyDetail.data.ambulanceRegistration ?? 'Not assigned'}
                                </p>
                                {emergencyDetail.data.driverName && (
                                  <p className="text-zinc-400"><span className="text-zinc-400">Driver: </span>{emergencyDetail.data.driverName}</p>
                                )}
                              </div>
                              {emergencyDetail.data.status !== 'CANCELLED' && emergencyDetail.data.status !== 'RESOLVED' && (
                                <div className="sm:col-span-2 flex flex-col gap-3 border-t border-white/[0.08] pt-4 sm:flex-row sm:items-center sm:justify-between">
                                  {cancelRequest.isError && cancelRequest.variables?.id === emergencyDetail.data.id && (
                                    <p role="alert" className="text-xs text-rose-300">
                                      {cancelRequest.error instanceof Error
                                        ? cancelRequest.error.message
                                        : 'Could not cancel this request. Try again.'}
                                    </p>
                                  )}
                                  <button
                                    type="button"
                                    disabled={cancelRequest.isPending}
                                    onClick={() => {
                                      if (window.confirm('Cancel this emergency request? This action cannot be undone.')) {
                                        cancelRequest.mutate({ id: emergencyDetail.data.id, status: 'CANCELLED' });
                                      }
                                    }}
                                    className="inline-flex min-h-10 items-center justify-center self-start rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 text-xs font-semibold text-rose-300 transition hover:border-rose-500/50 hover:bg-rose-500/20 hover:text-rose-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    {cancelRequest.isPending && cancelRequest.variables?.id === emergencyDetail.data.id
                                      ? 'Cancelling…'
                                      : 'Cancel request'}
                                  </button>
                                </div>
                              )}
                            </div>
                          ) : (
                            <p className="text-xs text-zinc-400">Linked emergency details are not available for this record.</p>
                          )}
                        </>
                      ) : null}
                    </div>
                  )}
                </article>
              );
            })}
            <Pagination
              page={q.data.pagination.page}
              totalPages={q.data.pagination.totalPages}
              onPage={(nextPage) => {
                setSelected(null);
                setPage(nextPage);
              }}
            />
          </div>
        ) : (
          <div className="p-12 text-center text-xs font-mono text-zinc-400">
            No patient records yet.
          </div>
        )}

      </section>
    </PageShell>
  );
};

/* ─── SECTION 2.B: AMBULANCE OPERATIONS ───────────────────────────────────── */
const HospitalAmbulancesPage = () => {
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const q = useHospitalAmbulances({ page, limit: 10, status: status || undefined });
  const detail = useHospitalAmbulance(selected ?? '');

  return (
    <PageShell>
      <section className={box}>
        <header className="flex flex-col gap-3 border-b border-white/10 p-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-xl font-light text-zinc-100 tracking-tight">Ambulances</h1>
            <p className="mt-1 text-xs text-zinc-400 font-light">
              Ambulances linked to this hospital.
            </p>
          </div>
          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => { setStatus(e.target.value); setPage(1); }}
            className="rounded-xl border border-white/10 bg-zinc-900/90 text-zinc-300 px-3.5 py-2 text-xs outline-none focus:border-rose-500/40"
          >
            <option value="">All ambulance statuses</option>
            <option value="AVAILABLE">Available</option>
            <option value="BUSY">Busy</option>
            <option value="OFFLINE">Offline</option>
            <option value="MAINTENANCE">Maintenance</option>
          </select>
        </header>

        {q.isLoading ? (
          <Loading />
        ) : q.isError ? (
          <div className="p-6"><ErrorState retry={() => void q.refetch()} /></div>
        ) : q.data?.items.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-xs">
                <thead className="bg-white/[0.02] border-b border-white/[0.08] text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                  <tr>
                    <th className="px-6 py-3.5">Ambulance</th>
                    <th>Provider</th>
                    <th>Driver</th>
                    <th>Status</th>
                    <th>Live location</th>
                    <th>Arrival time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {q.data.items.map((a) => (
                    <tr
                      key={a.id}
                      onClick={() => setSelected(a.id)}
                      className={`cursor-pointer transition-all ${
                        selected === a.id ? 'bg-white/[0.05]' : 'hover:bg-white/[0.02]'
                      }`}
                    >
                      <td className="px-6 py-4 font-mono font-bold text-zinc-200">
                        {a.registrationNumber}
                        <span className="block text-[10px] font-normal text-zinc-400">{a.vehicleNumber}</span>
                      </td>
                      <td className="text-zinc-300">{a.provider?.name ?? '—'}</td>
                      <td className="text-zinc-300">{a.driver?.name ?? '—'}</td>
                      <td><StatusBadge variant={statusVariant(a.currentStatus)} label={statusLabel(a.currentStatus)} /></td>
                      <td className="font-mono text-zinc-400">
                        {a.currentLatitude !== undefined && a.currentLongitude !== undefined
                          ? `${a.currentLatitude.toFixed(4)}, ${a.currentLongitude.toFixed(4)}`
                          : 'No location yet'}
                      </td>
                      <td className="font-mono text-zinc-300">{a.etaMinutes !== undefined ? `${a.etaMinutes} min` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={q.data.pagination.page} totalPages={q.data.pagination.totalPages} onPage={setPage} />
          </>
        ) : (
          <p className="p-12 text-center text-xs font-mono text-zinc-400">
            No ambulances linked to this hospital.
          </p>
        )}

        {selected && (
          <div className="border-t border-white/10 p-6 bg-zinc-950/60">
            {detail.isLoading ? (
              <Loading />
            ) : detail.isError ? (
              <ErrorState retry={() => void detail.refetch()} />
            ) : detail.data ? (
              <div className="space-y-1.5">
                <h2 className="font-medium text-sm text-zinc-200 font-mono">Ambulance {detail.data.registrationNumber}</h2>
                <p className="text-xs text-zinc-400 font-light">
                  {detail.data.ambulanceType} · Company: {detail.data.provider?.name ?? 'Not assigned'}
                </p>
              </div>
            ) : null}
          </div>
        )}
      </section>
    </PageShell>
  );
};

/* ─── SECTION 2.C: BED MANAGEMENT, AVAILABILITY & SERVICES ────────────────── */
const HospitalResourcesPage = () => {
  const q = useHospitalResources();
  const mutation = useHospitalResourcesMutation();
  const profile = useHospitalProfile();
  const [values, setValues] = useState<Record<string, number>>({});

  useEffect(() => {
    if (q.data) setValues(q.data.resourceSummary);
  }, [q.data]);

  const entries = Object.entries(values);

  return (
    <PageShell>
      <div className="space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-500/10 border border-teal-500/20 text-xs font-mono font-medium text-teal-300 mb-2">
              <BedDouble className="w-3.5 h-3.5 text-teal-400" />
              <span>Bed and resource list</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-light text-zinc-100 tracking-tight">
              Hospital beds and services
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/hospital/beds"
              className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white shadow-lg shadow-rose-950/30 transition hover:bg-rose-500"
            >
              <Plus className="h-4 w-4" />
              <span>+ Add Bed &amp; Manage QR</span>
            </Link>
            {q.data && <Freshness value={q.data.updatedAt} />}
          </div>
        </div>

        {q.isLoading ? (
          <Loading />
        ) : q.isError ? (
          <div className={`${box} p-6`}><ErrorState retry={() => void q.refetch()} /></div>
        ) : entries.length > 0 ? (
          <section aria-labelledby="hospital-resource-capacity" className={`${box} p-6 sm:p-8 space-y-6`}>
            <header className="border-b border-white/10 pb-4">
              <h2 id="hospital-resource-capacity" className="text-lg font-semibold tracking-tight text-zinc-100">
                Open bed and resource capacity
              </h2>
            </header>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {entries.map(([key, value]) => (
                <article
                  key={key}
                  className="rounded-xl border border-white/10 bg-white/[0.02] p-4 sm:p-5 transition-colors hover:border-white/20"
                >
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-sm font-semibold tracking-wide text-zinc-200">
                      {formatResourceLabel(key)}
                    </h3>
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-500/20 bg-rose-500/10">
                      <BedDouble className="h-4 w-4 text-rose-300" />
                    </div>
                  </div>

                  <div className="mt-4 flex items-end justify-between gap-4">
                    <div>
                      <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">Available</p>
                      <p className="mt-1 text-3xl font-mono font-semibold leading-none text-zinc-100">{value}</p>
                    </div>
                    <div className="flex flex-col gap-1.5 text-[11px] font-medium text-zinc-400">
                      <span>Update count</span>
                      <div
                        role="group"
                        aria-label={`Update ${formatResourceLabel(key)} count`}
                        className="flex items-center rounded-lg border border-white/10 bg-zinc-950/60"
                      >
                        <button
                          type="button"
                          aria-label={`Decrease ${formatResourceLabel(key)}`}
                          title={`Decrease ${formatResourceLabel(key)}`}
                          disabled={value <= 0}
                          onClick={() => setValues((current) => ({ ...current, [key]: Math.max(0, (current[key] ?? 0) - 1) }))}
                          className="inline-flex h-10 w-9 items-center justify-center rounded-l-lg text-zinc-400 transition hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-rose-400 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          aria-label={`Set ${formatResourceLabel(key)} count`}
                          value={value}
                          onChange={(e) => setValues((current) => ({ ...current, [key]: Number(e.target.value) }))}
                          className="h-10 w-14 border-x border-white/10 bg-transparent px-1 text-center text-sm font-mono text-zinc-100 outline-none transition focus:border-rose-500/50"
                        />
                        <button
                          type="button"
                          aria-label={`Increase ${formatResourceLabel(key)}`}
                          title={`Increase ${formatResourceLabel(key)}`}
                          onClick={() => setValues((current) => ({ ...current, [key]: (current[key] ?? 0) + 1 }))}
                          className="inline-flex h-10 w-9 items-center justify-center rounded-r-lg text-zinc-400 transition hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-rose-400"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {mutation.isError && (
              <p role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
                {mutation.error instanceof Error ? mutation.error.message : 'Could not save resources. Try again.'}
              </p>
            )}

            <div className="flex justify-end border-t border-white/10 pt-4">
              <button
                type="button"
                disabled={mutation.isPending}
                onClick={() => mutation.mutate(values)}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-rose-600 px-5 text-xs font-semibold text-white shadow-lg shadow-rose-950/30 transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                <span>{mutation.isPending ? 'Saving…' : 'Save resources'}</span>
              </button>
            </div>
          </section>
        ) : (
          <div className={`${box} bg-white/[0.02] p-12 text-center text-sm text-zinc-400 space-y-3`}>
            <Layers className="mx-auto h-8 w-8 text-zinc-400" />
            <p className="font-medium text-zinc-300">No resources listed</p>
            <p className="mx-auto max-w-md text-xs font-light text-zinc-400">
              Add beds, emergency rooms, or breathing machines so others can see what is open.
            </p>
          </div>
        )}

        {/* Operations Settings Sub-component */}
        {profile.data && <OperationsSettings profile={profile.data} />}
      </div>
    </PageShell>
  );
};

/* ─── SECTION 2.C: OPERATIONS SETTINGS & DEPARTMENTS ──────────────────────── */
const OperationsSettings = ({
  profile,
}: {
  profile: import('../types/hospitalManagement').HospitalProfile;
}) => {
  const services = useHospitalServices();
  const capabilities = useHospitalCapabilities();
  const availability = useHospitalAvailability();
  const serviceMutation = useHospitalServicesMutation();
  const capabilityMutation = useHospitalCapabilitiesMutation();
  const availabilityMutation = useHospitalAvailabilityMutation();

  const [serviceText, setServiceText] = useState('');
  const [capabilityText, setCapabilityText] = useState('');

  useEffect(() => {
    if (services.data) setServiceText(services.data.services.join(', '));
  }, [services.data]);
  useEffect(() => {
    if (capabilities.data) setCapabilityText(capabilities.data.capabilities.join(', '));
  }, [capabilities.data]);

  return (
    <section className={`${box} p-6 sm:p-8 space-y-6`}>
      <div className="border-b border-white/10 pb-4">
        <h1 className="text-lg font-light text-zinc-100 tracking-tight">Hospital services and status</h1>
      </div>

      <div className="space-y-6 max-w-3xl">
        <div className="space-y-2">
          <label htmlFor="hosp-services-input" className="text-xs font-mono uppercase tracking-wider text-zinc-400 block">
            Hospital services (separate with commas)
          </label>
          <input
            id="hosp-services-input"
            value={serviceText}
            onChange={(e) => setServiceText(e.target.value)}
            className="w-full rounded-xl bg-white/[0.04] border border-white/10 px-4 py-3 text-xs text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-rose-500/40"
            placeholder="Emergency room, heart care, X-rays"
          />
          <button
            type="button"
            disabled={serviceMutation.isPending}
            onClick={() =>
              serviceMutation.mutate(
                serviceText.split(',').map((x) => x.trim()).filter(Boolean)
              )
            }
            className="mt-1 px-4 py-2 rounded-xl text-xs font-semibold bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10 transition cursor-pointer"
          >
            {serviceMutation.isPending ? 'Saving…' : 'Save services'}
          </button>
        </div>

        <div className="space-y-2">
          <label htmlFor="hosp-capabilities-input" className="text-xs font-mono uppercase tracking-wider text-zinc-400 block">
            Special care you offer
          </label>
          <input
            id="hosp-capabilities-input"
            value={capabilityText}
            onChange={(e) => setCapabilityText(e.target.value)}
            className="w-full rounded-xl bg-white/[0.04] border border-white/10 px-4 py-3 text-xs text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-rose-500/40"
            placeholder="Injury care, child emergency care, stroke care, burn care"
          />
          <button
            type="button"
            disabled={capabilityMutation.isPending}
            onClick={() =>
              capabilityMutation.mutate(
                capabilityText.split(',').map((x) => x.trim()).filter(Boolean)
              )
            }
            className="mt-1 px-4 py-2 rounded-xl text-xs font-semibold bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10 transition cursor-pointer"
          >
            {capabilityMutation.isPending ? 'Saving…' : 'Save care types'}
          </button>
        </div>

        <div className="space-y-2">
          <label htmlFor="hosp-emergency-status" className="text-xs font-mono uppercase tracking-wider text-zinc-400 block">
            Emergency care status
          </label>
          <select
            id="hosp-emergency-status"
            value={availability.data?.emergencyAvailability ?? profile.emergencyAvailability}
            onChange={(e) => availabilityMutation.mutate(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-zinc-900/90 text-zinc-200 px-4 py-3 text-xs outline-none focus:border-rose-500/40"
          >
            <option value="AVAILABLE">Open for emergency patients</option>
            <option value="LIMITED">Limited emergency care</option>
            <option value="UNAVAILABLE">Not taking emergency patients</option>
            <option value="UNKNOWN">Not set</option>
          </select>
          <Freshness value={availability.data?.updatedAt ?? profile.updatedAt} />
        </div>
      </div>
    </section>
  );
};

/* ─── SECTION 2.B: HOSPITAL PROFILE ───────────────────────────────────────── */
const HospitalProfilePage = () => {
  const q = useHospitalProfile();
  const mutation = useHospitalProfileMutation();
  const [form, setForm] = useState<HospitalProfileUpdate>({});

  useEffect(() => {
    if (q.data) {
      setForm({
        name: q.data.name,
        phone: q.data.phone,
        address: q.data.address ?? '',
        city: q.data.city ?? '',
        state: q.data.state ?? '',
        country: q.data.country ?? '',
        hospitalType: q.data.hospitalType,
        publicContactInformation: q.data.publicContactInformation ?? '',
        operationalDescription: q.data.operationalDescription ?? '',
      });
    }
  }, [q.data]);

  if (q.isLoading) return <PageShell><Loading /></PageShell>;
  if (q.isError || !q.data) return <PageShell><ErrorState retry={() => void q.refetch()} /></PageShell>;
  const p = q.data;

  const field = (label: string, key: string) => (
    <label className="space-y-1.5 text-xs">
      <span className="font-mono uppercase tracking-wider text-zinc-400 block">{label}</span>
      <input
        value={String(form[key as keyof HospitalProfileUpdate] ?? '')}
        onChange={(e) => setForm((current) => ({ ...current, [key]: e.target.value }))}
        className="w-full rounded-xl bg-white/[0.04] border border-white/10 px-3.5 py-2.5 text-xs text-zinc-100 outline-none focus:border-rose-500/40"
      />
    </label>
  );

  return (
    <PageShell>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className={`${box} p-6 sm:p-8 space-y-6`}>
          <div className="flex items-center gap-4 border-b border-white/10 pb-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400">
              <Building2 className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-light text-zinc-100 tracking-tight">{p.name}</h1>
              <p className="text-xs font-mono text-zinc-400">{p.registrationNumber}</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {field('Hospital name', 'name')}
            {field('Phone', 'phone')}
            {field('Address', 'address')}
            {field('City', 'city')}
            {field('State', 'state')}
            {field('Country', 'country')}
            {field('Hospital type', 'hospitalType')}
            {field('Public contact', 'publicContactInformation')}
          </div>

          <label className="block space-y-1.5 text-xs">
            <span className="font-mono uppercase tracking-wider text-zinc-400 block">About this hospital</span>
            <textarea
              value={form.operationalDescription ?? ''}
              onChange={(e) => setForm((current) => ({ ...current, operationalDescription: e.target.value }))}
              rows={4}
              className="w-full rounded-xl bg-white/[0.04] border border-white/10 px-3.5 py-2.5 text-xs text-zinc-100 outline-none focus:border-rose-500/40"
            />
          </label>

          <div className="pt-4 border-t border-white/10 flex items-center justify-between">
            <StatusBadge variant={statusVariant(p.verificationStatus)} label={`Check: ${statusLabel(p.verificationStatus)}`} />
            <button
              type="button"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate(form)}
              className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 text-white shadow-lg shadow-rose-950/40 transition flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              <span>{mutation.isPending ? 'Saving…' : 'Save profile'}</span>
            </button>
          </div>
        </section>

        <OperationsSettings profile={p} />
      </div>
    </PageShell>
  );
};

const Pagination = ({
  page,
  totalPages,
  onPage,
}: {
  page: number;
  totalPages: number;
  onPage: (page: number) => void;
}) => (
  <div className="flex items-center justify-between border-t border-white/10 p-5 text-xs font-mono text-zinc-400">
    <span>Page {page} of {Math.max(totalPages, 1)}</span>
    <div className="flex gap-2">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
        className="px-3.5 py-1.5 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-zinc-200 disabled:opacity-40 transition cursor-pointer"
      >
        Previous
      </button>
      <button
        type="button"
        disabled={page >= totalPages || totalPages === 0}
        onClick={() => onPage(page + 1)}
        className="px-3.5 py-1.5 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-zinc-200 disabled:opacity-40 transition cursor-pointer"
      >
        Next
      </button>
    </div>
  </div>
);
