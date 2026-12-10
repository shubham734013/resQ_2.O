import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, Bell, LifeBuoy, Send, TrendingUp } from 'lucide-react';
import { adminApi } from '../../services/adminApi';

export const AdminSupportPage = () => {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const q = useQuery({
    queryKey: ['admin', 'support-tickets', statusFilter],
    queryFn: () => adminApi.supportTickets(statusFilter ? { status: statusFilter } : {}),
  });
  const tickets = q.data?.items ?? [];

  const updateMut = useMutation({
    mutationFn: ({ id, status, notes }: { id: string; status: string; notes?: string }) =>
      adminApi.updateSupportTicket(id, { status, ...(notes ? { resolutionNotes: notes } : {}) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'support-tickets'] }),
  });

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="mb-1 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700">
            <LifeBuoy className="h-3.5 w-3.5 text-rose-600" />
            <span>Support &amp; DPDP Grievances</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-950">Support Ticket Centre</h1>
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-xs">
          <option value="">All Statuses</option>
          <option value="OPEN">OPEN</option>
          <option value="IN_REVIEW">IN_REVIEW</option>
          <option value="RESOLVED">RESOLVED</option>
        </select>
      </div>

      <div className="space-y-3">
        {tickets.map((t) => {
          const id = String(t.id ?? t._id);
          const status = String(t.status);
          return (
            <div key={id} className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold text-slate-950">{String(t.subject)}</p>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-bold text-slate-700">
                  {String(t.category)} • {status}
                </span>
              </div>
              <p className="text-slate-600">{String(t.description)}</p>
              <div className="flex flex-wrap gap-2 pt-1">
                <input
                  type="text"
                  placeholder="Resolution notes…"
                  value={notesById[id] ?? ''}
                  onChange={(e) => setNotesById((p) => ({ ...p, [id]: e.target.value }))}
                  className="h-10 flex-1 rounded-lg border border-slate-200 px-3 text-xs"
                />
                {status !== 'RESOLVED' && (
                  <button
                    type="button"
                    onClick={() => updateMut.mutate({ id, status: 'RESOLVED', notes: notesById[id] })}
                    className="min-h-10 rounded-lg bg-emerald-600 px-3 font-semibold text-white"
                  >
                    Mark Resolved
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {tickets.length === 0 && !q.isLoading && (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
            No support tickets found.
          </div>
        )}
      </div>
    </div>
  );
};

export const AdminSystemHealthPage = () => {
  const q = useQuery({ queryKey: ['admin', 'system-health'], queryFn: adminApi.systemHealth, refetchInterval: 15_000 });
  const data = (q.data ?? {}) as Record<string, unknown>;
  const services = (Array.isArray(data.services) ? data.services : []) as Array<Record<string, unknown>>;
  const mongo = services.find((s) => s.key === 'mongodb');
  const integrations = (data.integrations ?? {}) as Record<string, Record<string, unknown>>;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div>
        <div className="mb-1 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700">
          <Activity className="h-3.5 w-3.5 text-emerald-600" />
          <span>Live Infrastructure Telemetry</span>
        </div>
        <h1 className="text-2xl font-bold text-slate-950">System Health, Integrations &amp; Backups</h1>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">Environment &amp; Uptime</p>
          <p className="mt-1 text-xl font-bold text-slate-950">{String(data.environment ?? 'unknown').toUpperCase()}</p>
          <p className="mt-1 text-xs text-slate-500">Uptime: {Number(data.uptimeSeconds ?? 0)}s</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">MongoDB</p>
          <p className="mt-1 text-xl font-bold text-slate-950">{String(mongo?.status ?? 'UNKNOWN')}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">Backup Policy</p>
          <p className="mt-1 text-sm font-semibold text-slate-900">Managed externally via MongoDB Atlas / mongodump</p>
          <p className="mt-1 text-xs text-slate-500">Status is never simulated; verify snapshots in DB host.</p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="mb-3 text-sm font-bold text-slate-950">External Integrations</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {Object.entries(integrations).map(([k, val]) => {
            const status = typeof val === 'string' ? val : String(val?.status ?? 'UNKNOWN');
            return (
              <div key={k} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs">
                <span className="font-semibold uppercase text-slate-700">{k}</span>
                <span className={`rounded-full px-2.5 py-0.5 font-bold ${status === 'OPERATIONAL' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                  {status}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const AdminNotificationsPage = () => {
  const qc = useQueryClient();
  const [audience, setAudience] = useState<'ALL' | 'HOSPITALS' | 'DRIVERS' | 'USERS'>('DRIVERS');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const q = useQuery({ queryKey: ['admin', 'notifications'], queryFn: adminApi.notifications });

  const broadcastMut = useMutation({
    mutationFn: () => adminApi.sendBroadcast({ audience, title: title.trim(), message: message.trim() }),
    onSuccess: async () => {
      setTitle('');
      setMessage('');
      await qc.invalidateQueries({ queryKey: ['admin', 'notifications'] });
    },
  });

  const channels = q.data?.channels ?? {};

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div>
        <div className="mb-1 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700">
          <Bell className="h-3.5 w-3.5 text-rose-600" />
          <span>Notification Delivery Centre</span>
        </div>
        <h1 className="text-2xl font-bold text-slate-950">Channels &amp; Authorized Broadcasts</h1>
      </div>

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {Object.entries(channels).map(([name, status]) => (
          <div key={name} className="rounded-2xl border border-slate-200 bg-white p-3.5 text-xs">
            <p className="font-semibold uppercase text-slate-500">{name}</p>
            <p className="mt-1 font-bold text-slate-900">{status}</p>
          </div>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          broadcastMut.mutate();
        }}
        className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5"
      >
        <h2 className="text-sm font-bold text-slate-950">Send Audit-Logged Operational Broadcast</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <select value={audience} onChange={(e) => setAudience(e.target.value as typeof audience)} className="h-11 rounded-xl border border-slate-200 px-3 text-sm">
            <option value="DRIVERS">Drivers</option>
            <option value="HOSPITALS">Hospitals</option>
            <option value="USERS">Users</option>
            <option value="ALL">All</option>
          </select>
          <input required placeholder="Alert Title" value={title} onChange={(e) => setTitle(e.target.value)} className="h-11 rounded-xl border border-slate-200 px-3 text-sm sm:col-span-2" />
        </div>
        <textarea required rows={3} placeholder="Operational notice message…" value={message} onChange={(e) => setMessage(e.target.value)} className="w-full rounded-xl border border-slate-200 p-3 text-sm" />
        <button type="submit" disabled={broadcastMut.isPending} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-rose-600 px-5 text-sm font-semibold text-white">
          <Send className="h-4 w-4" />
          Send Broadcast
        </button>
      </form>
    </div>
  );
};

export const AdminForecastingPage = () => {
  const q = useQuery({ queryKey: ['admin', 'forecasting'], queryFn: adminApi.forecasting });
  const data = (q.data ?? {}) as Record<string, unknown>;
  const metrics = (data.metrics ?? {}) as Record<string, unknown>;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div>
        <div className="mb-1 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700">
          <TrendingUp className="h-3.5 w-3.5 text-rose-600" />
          <span>Statistical Decision Support</span>
        </div>
        <h1 className="text-2xl font-bold text-slate-950">Demand &amp; Capacity Forecasting</h1>
        {Boolean(data.advisoryNotice) && <p className="mt-1 text-xs text-slate-600">{String(data.advisoryNotice)}</p>}
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          { label: '30-Day Daily Mean', value: String(metrics.trailing30DayMean ?? 0) },
          { label: '7-Day Moving Avg', value: String(metrics.sevenDayMovingAvg ?? 0) },
          { label: 'Verified Hospitals', value: String(metrics.activeVerifiedHospitals ?? 0) },
          { label: 'Hospitals Limited/Full', value: String(metrics.hospitalsNotAvailable ?? 0) },
        ].map((m) => (
          <div key={m.label} className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">{m.label}</p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-950">{m.value}</p>
          </div>
        ))}
      </div>
    </div>
  );
};
