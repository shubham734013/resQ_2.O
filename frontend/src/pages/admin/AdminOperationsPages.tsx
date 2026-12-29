import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, MapPin, RefreshCw } from 'lucide-react';
import {
  AdminBadge,
  AdminButton,
  AdminErrorBanner,
  AdminInput,
  AdminLoadingState,
  AdminPage,
  AdminSelect,
  Panel,
  SparkWave,
  type MetricSparkTone,
} from '../../components/admin/AdminPrimitives';
import { adminApi } from '../../services/adminApi';

export const AdminIncidentsPage = () => {
  const qc = useQueryClient();
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const q = useQuery({ queryKey: ['admin', 'incidents'], queryFn: adminApi.incidents });

  const ackMutation = useMutation({
    mutationFn: (id: string) => adminApi.acknowledgeIncident(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'incidents'] }),
  });

  const resolveMutation = useMutation({
    mutationFn: ({ id, notes }: { id: string; notes: string }) => adminApi.resolveIncident(id, notes),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'incidents'] }),
  });

  const data = q.data;
  const mutError = ackMutation.error || resolveMutation.error;

  return (
    <AdminPage
      eyebrow="Central Incident Command"
      title="Incident & Escalation Management"
      description="Monitor driver SOS breakdowns, hospital diversions, and escalated dispatches requiring administrative resolution."
      action={
        <AdminButton
          size="sm"
          variant="secondary"
          onClick={() => void q.refetch()}
          disabled={q.isFetching}
          icon={<RefreshCw className={`h-3.5 w-3.5 ${q.isFetching ? 'animate-spin' : ''}`} />}
        >
          Refresh
        </AdminButton>
      }
    >
      <div className="space-y-6">
        {mutError && (
          <AdminErrorBanner
            message={mutError instanceof Error ? mutError.message : 'Could not update incident status.'}
          />
        )}

        {q.isLoading ? (
          <AdminLoadingState label="Loading incidents and diversions…" />
        ) : q.isError ? (
          <AdminErrorBanner
            message={q.error instanceof Error ? q.error.message : 'Could not load operational incidents.'}
            onRetry={() => void q.refetch()}
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-3">
            <Panel
              title={`Driver SOS & Breakdowns (${data?.driverIncidents.length ?? 0})`}
              description="Field incident reports submitted by ambulance drivers"
            >
              <div className="space-y-3 p-5">
                {(data?.driverIncidents ?? []).length === 0 ? (
                  <p className="py-6 text-center text-xs text-zinc-400">No driver incidents reported.</p>
                ) : (
                  (data?.driverIncidents ?? []).map((inc) => {
                    const id = String(inc.id);
                    const status = String(inc.status);
                    return (
                      <div
                        key={id}
                        className="space-y-2.5 rounded-xl border border-white/10 bg-white/[0.02] p-4 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-white">{String(inc.category)}</span>
                          <AdminBadge label={status} mono />
                        </div>
                        <p className="text-zinc-300">{String(inc.description || 'No description provided.')}</p>
                        {Boolean(inc.createdAt) && (
                          <p className="font-mono text-[10px] text-zinc-400">
                            {new Date(String(inc.createdAt)).toLocaleString()}
                          </p>
                        )}
                        {status === 'OPEN' && (
                          <AdminButton
                            size="sm"
                            variant="secondary"
                            disabled={ackMutation.isPending}
                            onClick={() => ackMutation.mutate(id)}
                          >
                            Acknowledge
                          </AdminButton>
                        )}
                        {status !== 'RESOLVED' && status !== 'CLOSED' && (
                          <div className="flex gap-2 pt-1">
                            <AdminInput
                              type="text"
                              placeholder="Resolution notes…"
                              value={notesById[id] ?? ''}
                              onChange={(e) => setNotesById((p) => ({ ...p, [id]: e.target.value }))}
                              className="h-9 text-xs"
                            />
                            <AdminButton
                              size="sm"
                              variant="emerald"
                              disabled={(notesById[id] ?? '').trim().length < 3 || resolveMutation.isPending}
                              onClick={() =>
                                resolveMutation.mutate({ id, notes: (notesById[id] ?? '').trim() })
                              }
                            >
                              Resolve
                            </AdminButton>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </Panel>

            <Panel
              title={`Hospital Diversions (${data?.diversions.length ?? 0})`}
              description="Inbound patient diversions declared by hospitals"
            >
              <div className="space-y-3 p-5">
                {(data?.diversions ?? []).length === 0 ? (
                  <p className="py-6 text-center text-xs text-zinc-400">No active hospital diversions.</p>
                ) : (
                  (data?.diversions ?? []).map((div) => (
                    <div
                      key={String(div.id)}
                      className="space-y-1.5 rounded-xl border border-white/10 bg-white/[0.02] p-4 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <AdminBadge label={String(div.status)} mono />
                        {Boolean(div.createdAt) && (
                          <span className="font-mono text-[10px] text-zinc-400">
                            {new Date(String(div.createdAt)).toLocaleString()}
                          </span>
                        )}
                      </div>
                      <p className="text-zinc-200">{String(div.reason)}</p>
                      {Boolean(div.unavailableDepartment) && (
                        <p className="font-mono text-[11px] text-amber-300">
                          Dept: {String(div.unavailableDepartment)}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </Panel>

            <Panel
              title={`Escalated Dispatches (${data?.escalatedDispatches.length ?? 0})`}
              description="Dispatch jobs escalated after candidate exhaustion"
            >
              <div className="space-y-3 p-5">
                {(data?.escalatedDispatches ?? []).length === 0 ? (
                  <p className="py-6 text-center text-xs text-zinc-400">No escalated dispatch jobs.</p>
                ) : (
                  (data?.escalatedDispatches ?? []).map((esc) => (
                    <div
                      key={String(esc.id)}
                      className="space-y-1.5 rounded-xl border border-white/10 bg-white/[0.02] p-4 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-mono font-bold text-white">{String(esc.emergencyRequestId)}</p>
                        <AdminBadge label={String(esc.status)} mono />
                      </div>
                      {Boolean(esc.escalationReason) && (
                        <p className="text-zinc-300">{String(esc.escalationReason)}</p>
                      )}
                      {Boolean(esc.updatedAt) && (
                        <p className="font-mono text-[10px] text-zinc-400">
                          Updated {new Date(String(esc.updatedAt)).toLocaleString()}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </Panel>
          </div>
        )}
      </div>
    </AdminPage>
  );
};

export const AdminFleetPage = () => {
  const fleetQ = useQuery({
    queryKey: ['admin', 'fleet-overview'],
    queryFn: adminApi.fleetOverview,
    refetchInterval: 20_000,
  });
  const driversQ = useQuery({
    queryKey: ['admin', 'fleet-drivers'],
    queryFn: () => adminApi.drivers({ limit: 50 }),
  });

  const overview = (fleetQ.data ?? {}) as Record<string, unknown>;
  const overviewDrivers = Array.isArray(overview.drivers)
    ? (overview.drivers as Array<Record<string, unknown>>)
    : [];
  const overviewAmbulances = Array.isArray(overview.ambulances)
    ? (overview.ambulances as Array<Record<string, unknown>>)
    : [];
  const activeTrips = Array.isArray(overview.activeTrips)
    ? (overview.activeTrips as Array<Record<string, unknown>>)
    : [];
  const openIncidents = Array.isArray(overview.openIncidents)
    ? (overview.openIncidents as Array<Record<string, unknown>>)
    : [];
  const blockingInspections = Array.isArray(overview.blockingInspections)
    ? (overview.blockingInspections as Array<Record<string, unknown>>)
    : [];

  const onDutyDriversCount = overviewDrivers.filter(
    (d) => Boolean(d.isOnDuty) || d.availabilityStatus === 'ONLINE' || d.availabilityStatus === 'BUSY',
  ).length;
  const drivers = driversQ.data?.items ?? [];

  return (
    <AdminPage
      eyebrow="Live Fleet Operations"
      title="Fleet Management Centre"
      description="Real-time overview of active trips, on-duty drivers, dispatch-blocking inspections, and registered fleet units."
      action={
        <AdminButton
          size="sm"
          variant="secondary"
          onClick={() => {
            void fleetQ.refetch();
            void driversQ.refetch();
          }}
          disabled={fleetQ.isFetching || driversQ.isFetching}
          icon={
            <RefreshCw
              className={`h-3.5 w-3.5 ${fleetQ.isFetching || driversQ.isFetching ? 'animate-spin' : ''}`}
            />
          }
        >
          Refresh
        </AdminButton>
      }
    >
      <div className="space-y-6">
        {(fleetQ.isError || driversQ.isError) && (
          <AdminErrorBanner
            message="Could not load live fleet telemetry."
            onRetry={() => {
              void fleetQ.refetch();
              void driversQ.refetch();
            }}
          />
        )}

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 sm:gap-6">
          {(
            [
              { label: 'Active Trips', value: activeTrips.length, accent: 'text-sky-300', tone: 'sky' },
              {
                label: 'On-Duty Drivers',
                value: onDutyDriversCount,
                accent: 'text-emerald-300',
                tone: 'emerald',
              },
              {
                label: 'Open Incidents',
                value: openIncidents.length,
                accent: 'text-rose-300',
                tone: 'rose',
              },
              {
                label: 'Fleet Units / Blocked',
                value: `${overviewAmbulances.length} / ${blockingInspections.length}`,
                accent: blockingInspections.length > 0 ? 'text-amber-300' : 'text-white',
                tone: blockingInspections.length > 0 ? 'amber' : 'zinc',
              },
            ] as Array<{ label: string; value: number | string; accent: string; tone: MetricSparkTone }>
          ).map((m) => (
            <div
              key={m.label}
              className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0d0e12]/90 p-5 backdrop-blur-xl transition-all hover:border-white/20"
            >
              <SparkWave
                tone={m.tone}
                className="pointer-events-none absolute bottom-0 right-0 h-20 w-[60%] opacity-90"
              />
              <div className="relative z-10">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  {m.label}
                </p>
                <p className={`mt-2 font-sans text-[28px] font-bold leading-none tabular-nums ${m.accent}`}>
                  {m.value}
                </p>
              </div>
            </div>
          ))}
        </div>

        {blockingInspections.length > 0 && (
          <Panel
            title={`Dispatch-Blocking Inspections (${blockingInspections.length})`}
            description="Vehicles flagged with unresolved critical safety inspection failures"
          >
            <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-3">
              {blockingInspections.map((insp, idx) => (
                <div
                  key={String(insp._id ?? idx)}
                  className="rounded-xl border border-rose-500/30 bg-rose-500/[0.07] p-4 text-xs"
                >
                  <p className="font-mono font-bold text-rose-200">
                    Ambulance #{String(insp.ambulanceId ?? '—').slice(-8)}
                  </p>
                  <p className="mt-1 text-zinc-300">
                    {String(insp.issueSummary || 'Safety-critical inspection issue requires clearance')}
                  </p>
                </div>
              ))}
            </div>
          </Panel>
        )}

        {fleetQ.isLoading || driversQ.isLoading ? (
          <AdminLoadingState label="Loading fleet roster…" />
        ) : (
          <Panel
            title={`Driver Fleet Roster (${drivers.length})`}
            description="Availability and license verification across registered drivers"
          >
            {drivers.length === 0 ? (
              <p className="p-10 text-center text-xs text-zinc-400">No drivers registered yet.</p>
            ) : (
              <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
                {drivers.map((d) => (
                  <div
                    key={d.id}
                    className="space-y-2 rounded-xl border border-white/10 bg-white/[0.02] p-4 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-bold text-white">{d.fullName}</p>
                      <AdminBadge label={d.availabilityStatus} mono />
                    </div>
                    <p className="truncate text-zinc-300">
                      {d.email} • <span className="font-mono">{d.phone}</span>
                    </p>
                    <p className="font-mono text-[11px] text-zinc-400">
                      License: {d.licenseNumber} ({d.licenseVerificationStatus})
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        )}
      </div>
    </AdminPage>
  );
};

export const AdminVerificationPage = () => {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'verification-queue'], queryFn: adminApi.verificationQueue });

  const invalidateAll = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['admin', 'verification-queue'] }),
      qc.invalidateQueries({ queryKey: ['admin-overview'] }),
      qc.invalidateQueries({ queryKey: ['admin', 'overview'] }),
    ]);
  };

  const verifyHospital = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'VERIFIED' | 'REJECTED' }) =>
      adminApi.hospitalVerification(id, status),
    onSuccess: invalidateAll,
  });
  const verifyProvider = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'VERIFIED' | 'REJECTED' }) =>
      adminApi.providerVerification(id, status),
    onSuccess: invalidateAll,
  });
  const verifyAmbulance = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'VERIFIED' | 'REJECTED' }) =>
      adminApi.ambulanceVerification(id, status),
    onSuccess: invalidateAll,
  });
  const verifyDriver = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'VERIFIED' | 'REJECTED' }) =>
      adminApi.driverVerification(id, status),
    onSuccess: invalidateAll,
  });

  const queue = q.data;
  const mutError =
    verifyHospital.error || verifyProvider.error || verifyAmbulance.error || verifyDriver.error;
  const isBusy =
    verifyHospital.isPending ||
    verifyProvider.isPending ||
    verifyAmbulance.isPending ||
    verifyDriver.isPending;

  const renderSection = (
    title: string,
    items: Array<Record<string, unknown>>,
    onVerify: (id: string, status: 'VERIFIED' | 'REJECTED') => void,
  ) => (
    <Panel title={`${title} (${items.length})`}>
      <div className="p-5">
        {items.length === 0 ? (
          <p className="py-6 text-center text-xs text-zinc-400">No pending verifications.</p>
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const id = String(item.id);
              const label = String(item.name || item.fullName || item.registrationNumber || id);
              return (
                <div
                  key={id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-4 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{label}</p>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-zinc-400">
                      {String(item.email || item.vehicleNumber || '')} • {String(item.verificationStatus)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <AdminButton
                      size="sm"
                      variant="emerald"
                      disabled={isBusy}
                      onClick={() => onVerify(id, 'VERIFIED')}
                      icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                    >
                      Approve
                    </AdminButton>
                    <AdminButton
                      size="sm"
                      variant="danger"
                      disabled={isBusy}
                      onClick={() => onVerify(id, 'REJECTED')}
                    >
                      Reject
                    </AdminButton>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Panel>
  );

  return (
    <AdminPage
      eyebrow="Document & Entity Verification"
      title="Verification Centre"
      description="Approve or reject newly registered hospitals, drivers, ambulances, and fleet companies."
      action={
        <AdminButton
          size="sm"
          variant="secondary"
          onClick={() => void q.refetch()}
          disabled={q.isFetching}
          icon={<RefreshCw className={`h-3.5 w-3.5 ${q.isFetching ? 'animate-spin' : ''}`} />}
        >
          Refresh
        </AdminButton>
      }
    >
      <div className="space-y-6">
        {mutError && (
          <AdminErrorBanner
            message={mutError instanceof Error ? mutError.message : 'Verification update failed.'}
          />
        )}

        {q.isLoading ? (
          <AdminLoadingState label="Loading verification queue…" />
        ) : q.isError ? (
          <AdminErrorBanner
            message={q.error instanceof Error ? q.error.message : 'Could not load verification queue.'}
            onRetry={() => void q.refetch()}
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            {renderSection('Hospitals', queue?.hospitals ?? [], (id, status) =>
              verifyHospital.mutate({ id, status }),
            )}
            {renderSection('Ambulance Drivers', queue?.drivers ?? [], (id, status) =>
              verifyDriver.mutate({ id, status }),
            )}
            {renderSection('Ambulances', queue?.ambulances ?? [], (id, status) =>
              verifyAmbulance.mutate({ id, status }),
            )}
            {renderSection('Ambulance Providers', queue?.providers ?? [], (id, status) =>
              verifyProvider.mutate({ id, status }),
            )}
          </div>
        )}
      </div>
    </AdminPage>
  );
};

export const AdminServiceZonesPage = () => {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [city, setCity] = useState('');
  const [zoneType, setZoneType] = useState('CITY');
  const zonesQ = useQuery({ queryKey: ['admin', 'service-zones'], queryFn: adminApi.serviceZones });

  const createZone = useMutation({
    mutationFn: () =>
      adminApi.createServiceZone({
        name: name.trim(),
        code: code.trim().toUpperCase(),
        city: city.trim() || undefined,
        zoneType,
        coordinates: [[[75.7, 26.8], [75.9, 26.8], [75.9, 26.98], [75.7, 26.98], [75.7, 26.8]]],
      }),
    onSuccess: async () => {
      setName('');
      setCode('');
      setCity('');
      await qc.invalidateQueries({ queryKey: ['admin', 'service-zones'] });
    },
  });

  const toggleZone = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      adminApi.updateServiceZone(id, { isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'service-zones'] }),
  });

  const mutError = createZone.error || toggleZone.error;
  const zones = zonesQ.data ?? [];

  return (
    <AdminPage
      eyebrow="GeoJSON Operational Coverage"
      title="Regional Service Zones"
      description="Configure active response boundaries and toggle zone coverage for emergency dispatch."
      action={
        <AdminButton
          size="sm"
          variant="secondary"
          onClick={() => void zonesQ.refetch()}
          disabled={zonesQ.isFetching}
          icon={<RefreshCw className={`h-3.5 w-3.5 ${zonesQ.isFetching ? 'animate-spin' : ''}`} />}
        >
          Refresh
        </AdminButton>
      }
    >
      <div className="space-y-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createZone.mutate();
          }}
          className="grid gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur-xl sm:grid-cols-5"
        >
          <AdminInput
            required
            placeholder="Zone Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <AdminInput
            required
            placeholder="Code (e.g. JPR-NORTH)"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="font-mono uppercase"
          />
          <AdminInput placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} />
          <AdminSelect value={zoneType} onChange={(e) => setZoneType(e.target.value)}>
            <option value="CITY">CITY</option>
            <option value="DISTRICT">DISTRICT</option>
            <option value="HOSPITAL_COVERAGE">HOSPITAL_COVERAGE</option>
            <option value="CUSTOM">CUSTOM</option>
          </AdminSelect>
          <AdminButton type="submit" variant="primary" disabled={createZone.isPending}>
            {createZone.isPending ? 'Adding…' : 'Add Zone'}
          </AdminButton>
        </form>

        {mutError && (
          <AdminErrorBanner
            message={mutError instanceof Error ? mutError.message : 'Service zone update failed.'}
          />
        )}

        {zonesQ.isLoading ? (
          <AdminLoadingState label="Loading regional service zones…" />
        ) : zonesQ.isError ? (
          <AdminErrorBanner
            message={zonesQ.error instanceof Error ? zonesQ.error.message : 'Could not load service zones.'}
            onRetry={() => void zonesQ.refetch()}
          />
        ) : zones.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-12 text-center text-sm text-zinc-400 backdrop-blur-xl">
            <MapPin className="mx-auto mb-3 h-7 w-7 text-zinc-400" />
            No regional service zones configured yet.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {zones.map((z) => {
              const id = String(z.id ?? z._id);
              const active = Boolean(z.isActive);
              return (
                <div
                  key={id}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-xs backdrop-blur-xl"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-bold text-white">{String(z.code)}</p>
                    <p className="mt-1 truncate text-zinc-300">
                      {String(z.name)} • <span className="font-mono text-zinc-400">{String(z.zoneType)}</span>
                    </p>
                    {Boolean(z.city) && <p className="mt-0.5 text-zinc-400">{String(z.city)}</p>}
                  </div>
                  <AdminButton
                    size="sm"
                    variant={active ? 'emerald' : 'secondary'}
                    disabled={toggleZone.isPending}
                    onClick={() => toggleZone.mutate({ id, isActive: !active })}
                  >
                    {active ? 'Active' : 'Paused'}
                  </AdminButton>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AdminPage>
  );
};
