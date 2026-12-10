import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ambulance, CheckCircle2, MapPin, ShieldAlert, ShieldCheck } from 'lucide-react';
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

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div>
        <div className="mb-1 inline-flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
          <ShieldAlert className="h-3.5 w-3.5" />
          <span>Central Incident Command</span>
        </div>
        <h1 className="text-2xl font-bold text-slate-950">Incident &amp; Escalation Management</h1>
      </div>

      {q.isLoading ? (
        <div className="h-40 animate-pulse rounded-2xl bg-slate-200" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-bold text-slate-950">Driver SOS &amp; Breakdowns ({data?.driverIncidents.length ?? 0})</h2>
            {(data?.driverIncidents ?? []).length === 0 ? (
              <p className="text-xs text-slate-500">No driver incidents reported.</p>
            ) : (
              (data?.driverIncidents ?? []).map((inc) => {
                const id = String(inc.id);
                const status = String(inc.status);
                return (
                  <div key={id} className="space-y-2 rounded-xl border border-slate-200 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">{String(inc.category)}</span>
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">{status}</span>
                    </div>
                    <p className="text-slate-600">{String(inc.description)}</p>
                    {status === 'OPEN' && (
                      <button
                        type="button"
                        onClick={() => ackMutation.mutate(id)}
                        className="min-h-10 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white"
                      >
                        Acknowledge
                      </button>
                    )}
                    {status !== 'RESOLVED' && status !== 'CLOSED' && (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="Resolution notes…"
                          value={notesById[id] ?? ''}
                          onChange={(e) => setNotesById((p) => ({ ...p, [id]: e.target.value }))}
                          className="h-10 flex-1 rounded-lg border border-slate-200 px-2.5 text-xs"
                        />
                        <button
                          type="button"
                          disabled={(notesById[id] ?? '').trim().length < 3}
                          onClick={() => resolveMutation.mutate({ id, notes: (notesById[id] ?? '').trim() })}
                          className="min-h-10 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          Resolve
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </section>

          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-bold text-slate-950">Hospital Diversions ({data?.diversions.length ?? 0})</h2>
            {(data?.diversions ?? []).length === 0 ? (
              <p className="text-xs text-slate-500">No active hospital diversions.</p>
            ) : (
              (data?.diversions ?? []).map((div) => (
                <div key={String(div.id)} className="rounded-xl border border-slate-200 p-3 text-xs space-y-1">
                  <p className="font-bold text-slate-900">{String(div.status)}</p>
                  <p className="text-slate-600">{String(div.reason)}</p>
                  {Boolean(div.unavailableDepartment) && <p className="text-slate-500">Dept: {String(div.unavailableDepartment)}</p>}
                </div>
              ))
            )}
          </section>

          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-bold text-slate-950">Escalated Dispatches ({data?.escalatedDispatches.length ?? 0})</h2>
            {(data?.escalatedDispatches ?? []).length === 0 ? (
              <p className="text-xs text-slate-500">No escalated dispatch jobs.</p>
            ) : (
              (data?.escalatedDispatches ?? []).map((esc) => (
                <div key={String(esc.id)} className="rounded-xl border border-slate-200 p-3 text-xs space-y-1">
                  <p className="font-mono font-bold text-slate-900">{String(esc.emergencyRequestId)}</p>
                  <p className="text-amber-700 font-semibold">{String(esc.status)}</p>
                  {Boolean(esc.escalationReason) && <p className="text-slate-600">{String(esc.escalationReason)}</p>}
                </div>
              ))
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export const AdminFleetPage = () => {
  const fleetQ = useQuery({ queryKey: ['admin', 'fleet-overview'], queryFn: adminApi.fleetOverview, refetchInterval: 20_000 });
  const driversQ = useQuery({ queryKey: ['admin', 'fleet-drivers'], queryFn: () => adminApi.drivers({ limit: 50 }) });
  const overview = (fleetQ.data ?? {}) as Record<string, unknown>;
  const drivers = driversQ.data?.items ?? [];

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div>
        <div className="mb-1 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700">
          <Ambulance className="h-3.5 w-3.5 text-rose-600" />
          <span>Live Fleet Operations</span>
        </div>
        <h1 className="text-2xl font-bold text-slate-950">Fleet Management Centre</h1>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          { label: 'Active Trips', value: Number(overview.activeTripsCount ?? 0) },
          { label: 'On-Duty Drivers', value: Number(overview.activeDriversCount ?? 0) },
          { label: 'Open Incidents', value: Number(overview.openIncidentsCount ?? 0) },
          { label: 'Tracked Fleet', value: drivers.length },
        ].map((m) => (
          <div key={m.label} className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">{m.label}</p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-950">{m.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {drivers.map((d) => (
          <div key={d.id} className="rounded-2xl border border-slate-200 bg-white p-4 text-xs space-y-1.5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-slate-950">{d.fullName}</p>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">
                {d.availabilityStatus}
              </span>
            </div>
            <p className="text-slate-600">{d.email} • {d.phone}</p>
            <p className="text-slate-500">License: {d.licenseNumber} ({d.licenseVerificationStatus})</p>
          </div>
        ))}
      </div>
    </div>
  );
};

export const AdminVerificationPage = () => {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'verification-queue'], queryFn: adminApi.verificationQueue });

  const verifyHospital = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'VERIFIED' | 'REJECTED' }) => adminApi.hospitalVerification(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'verification-queue'] }),
  });
  const verifyProvider = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'VERIFIED' | 'REJECTED' }) => adminApi.providerVerification(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'verification-queue'] }),
  });
  const verifyAmbulance = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'VERIFIED' | 'REJECTED' }) => adminApi.ambulanceVerification(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'verification-queue'] }),
  });
  const verifyDriver = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'VERIFIED' | 'REJECTED' }) => adminApi.driverVerification(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'verification-queue'] }),
  });

  const queue = q.data;

  const renderSection = (
    title: string,
    items: Array<Record<string, unknown>>,
    onVerify: (id: string, status: 'VERIFIED' | 'REJECTED') => void,
  ) => (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-sm font-bold text-slate-950">{title} ({items.length})</h2>
      {items.length === 0 ? (
        <p className="text-xs text-slate-500">No pending verifications.</p>
      ) : (
        <div className="space-y-2">
          {items.map((item) => {
            const id = String(item.id);
            const label = String(item.name || item.fullName || item.registrationNumber || id);
            return (
              <div key={id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs">
                <div>
                  <p className="font-semibold text-slate-950">{label}</p>
                  <p className="text-slate-500">{String(item.email || item.vehicleNumber || '')} • {String(item.verificationStatus)}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onVerify(id, 'VERIFIED')}
                    className="inline-flex min-h-10 items-center gap-1 rounded-lg bg-emerald-600 px-3 font-semibold text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => onVerify(id, 'REJECTED')}
                    className="min-h-10 rounded-lg border border-rose-300 bg-rose-50 px-3 font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    Reject
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div>
        <div className="mb-1 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>Document &amp; Entity Verification</span>
        </div>
        <h1 className="text-2xl font-bold text-slate-950">Verification Centre</h1>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {renderSection('Hospitals', queue?.hospitals ?? [], (id, status) => verifyHospital.mutate({ id, status }))}
        {renderSection('Ambulance Drivers', queue?.drivers ?? [], (id, status) => verifyDriver.mutate({ id, status }))}
        {renderSection('Ambulances', queue?.ambulances ?? [], (id, status) => verifyAmbulance.mutate({ id, status }))}
        {renderSection('Ambulance Providers', queue?.providers ?? [], (id, status) => verifyProvider.mutate({ id, status }))}
      </div>
    </div>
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
        // Default bounding polygon around Jaipur operational grid; editable via PATCH
        coordinates: [[[75.70, 26.80], [75.90, 26.80], [75.90, 26.98], [75.70, 26.98], [75.70, 26.80]]],
      }),
    onSuccess: async () => {
      setName('');
      setCode('');
      setCity('');
      await qc.invalidateQueries({ queryKey: ['admin', 'service-zones'] });
    },
  });

  const toggleZone = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => adminApi.updateServiceZone(id, { isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'service-zones'] }),
  });

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div>
        <div className="mb-1 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700">
          <MapPin className="h-3.5 w-3.5 text-rose-600" />
          <span>GeoJSON Operational Coverage</span>
        </div>
        <h1 className="text-2xl font-bold text-slate-950">Regional Service Zones</h1>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          createZone.mutate();
        }}
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-5"
      >
        <input required placeholder="Zone Name" value={name} onChange={(e) => setName(e.target.value)} className="h-11 rounded-xl border border-slate-200 px-3 text-sm" />
        <input required placeholder="Code (e.g. JPR-NORTH)" value={code} onChange={(e) => setCode(e.target.value)} className="h-11 rounded-xl border border-slate-200 px-3 text-sm" />
        <input placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} className="h-11 rounded-xl border border-slate-200 px-3 text-sm" />
        <select value={zoneType} onChange={(e) => setZoneType(e.target.value)} className="h-11 rounded-xl border border-slate-200 px-3 text-sm">
          <option value="CITY">CITY</option>
          <option value="DISTRICT">DISTRICT</option>
          <option value="HOSPITAL_COVERAGE">HOSPITAL_COVERAGE</option>
          <option value="CUSTOM">CUSTOM</option>
        </select>
        <button type="submit" disabled={createZone.isPending} className="min-h-11 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700">
          Add Zone
        </button>
      </form>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(zonesQ.data ?? []).map((z) => {
          const id = String(z.id ?? z._id);
          const active = Boolean(z.isActive);
          return (
            <div key={id} className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 text-xs">
              <div>
                <p className="font-mono font-bold text-slate-950">{String(z.code)}</p>
                <p className="text-slate-700">{String(z.name)} • {String(z.zoneType)}</p>
                {Boolean(z.city) && <p className="text-slate-500">{String(z.city)}</p>}
              </div>
              <button
                type="button"
                onClick={() => toggleZone.mutate({ id, isActive: !active })}
                className={`min-h-10 rounded-xl px-3 font-semibold ${active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}
              >
                {active ? 'Active' : 'Paused'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
