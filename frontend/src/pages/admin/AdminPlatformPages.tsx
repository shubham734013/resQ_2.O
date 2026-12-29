import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, RefreshCw, Send } from 'lucide-react';
import {
  AdminBadge,
  AdminButton,
  AdminErrorBanner,
  AdminInput,
  AdminLoadingState,
  AdminPage,
  AdminSelect,
  AdminTextarea,
  Panel,
  SparkWave,
  type MetricSparkTone,
} from '../../components/admin/AdminPrimitives';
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
    <AdminPage
      eyebrow="Support & DPDP Grievances"
      title="Support Ticket Centre"
      description="Triage citizen, responder, and privacy grievance tickets with audit-logged resolution notes."
      action={
        <div className="flex flex-wrap items-center gap-3">
          <AdminSelect
            aria-label="Filter tickets by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Statuses</option>
            <option value="OPEN">OPEN</option>
            <option value="IN_REVIEW">IN_REVIEW</option>
            <option value="RESOLVED">RESOLVED</option>
          </AdminSelect>
          <AdminButton
            size="sm"
            variant="secondary"
            onClick={() => void q.refetch()}
            disabled={q.isFetching}
            icon={<RefreshCw className={`h-3.5 w-3.5 ${q.isFetching ? 'animate-spin' : ''}`} />}
          >
            Refresh
          </AdminButton>
        </div>
      }
    >
      <div className="space-y-4">
        {updateMut.isError && (
          <AdminErrorBanner
            message={
              updateMut.error instanceof Error
                ? updateMut.error.message
                : 'Could not update support ticket.'
            }
          />
        )}

        {q.isLoading ? (
          <AdminLoadingState label="Loading support tickets…" />
        ) : q.isError ? (
          <AdminErrorBanner
            message={q.error instanceof Error ? q.error.message : 'Could not load support tickets.'}
            onRetry={() => void q.refetch()}
          />
        ) : tickets.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-12 text-center text-xs text-zinc-400 backdrop-blur-xl">
            No support tickets found.
          </div>
        ) : (
          tickets.map((t) => {
            const id = String(t.id ?? t._id);
            const status = String(t.status);
            const requester = (t.user ?? null) as { name?: string; email?: string } | null;
            return (
              <div
                key={id}
                className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-xs backdrop-blur-xl"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-white">{String(t.subject)}</p>
                    {requester && (
                      <p className="mt-0.5 font-mono text-[11px] text-zinc-400">
                        {requester.name ?? 'User'} ({requester.email ?? '—'})
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <AdminBadge label={String(t.category)} mono />
                    <AdminBadge label={status} mono />
                  </div>
                </div>
                <p className="leading-relaxed text-zinc-300">{String(t.description)}</p>
                {Boolean(t.resolutionNotes) && (
                  <p className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-zinc-300">
                    <span className="font-mono font-semibold text-emerald-300">Notes: </span>
                    {String(t.resolutionNotes)}
                  </p>
                )}
                <div className="flex flex-wrap gap-2 pt-1">
                  <AdminInput
                    type="text"
                    placeholder="Resolution notes…"
                    value={notesById[id] ?? ''}
                    onChange={(e) => setNotesById((p) => ({ ...p, [id]: e.target.value }))}
                    className="h-10 min-w-[220px] flex-1 text-xs"
                  />
                  {status === 'OPEN' && (
                    <AdminButton
                      size="sm"
                      variant="amber"
                      disabled={updateMut.isPending}
                      onClick={() =>
                        updateMut.mutate({ id, status: 'IN_REVIEW', notes: notesById[id] })
                      }
                    >
                      In Review
                    </AdminButton>
                  )}
                  {status !== 'RESOLVED' && (
                    <AdminButton
                      size="sm"
                      variant="emerald"
                      disabled={updateMut.isPending}
                      onClick={() =>
                        updateMut.mutate({ id, status: 'RESOLVED', notes: notesById[id] })
                      }
                    >
                      Mark Resolved
                    </AdminButton>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </AdminPage>
  );
};

export const AdminSystemHealthPage = () => {
  const q = useQuery({
    queryKey: ['admin', 'system-health'],
    queryFn: adminApi.systemHealth,
    refetchInterval: 15_000,
  });
  const data = (q.data ?? {}) as Record<string, unknown>;
  const services = (Array.isArray(data.services) ? data.services : []) as Array<Record<string, unknown>>;
  const mongo = services.find((s) => s.key === 'mongodb');
  const integrations = (
    Array.isArray(data.integrations) ? data.integrations : []
  ) as Array<Record<string, unknown>>;
  const signals = (data.operationalSignals ?? {}) as Record<string, unknown>;
  const memory = (data.memoryMb ?? {}) as Record<string, unknown>;

  return (
    <AdminPage
      eyebrow="Live Infrastructure Telemetry"
      title="System Health, Integrations & Backups"
      description="Real-time API health, database latency, operational queue signals, and external integration status."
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
        {q.isLoading ? (
          <AdminLoadingState label="Probing infrastructure health…" />
        ) : q.isError ? (
          <AdminErrorBanner
            message={q.error instanceof Error ? q.error.message : 'Could not fetch system health.'}
            onRetry={() => void q.refetch()}
          />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-3 sm:gap-6">
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur-xl">
                <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                  Environment &amp; Uptime
                </p>
                <p className="mt-2 font-mono text-xl font-bold text-white">
                  {String(data.environment ?? 'unknown').toUpperCase()}
                </p>
                <p className="mt-1 font-mono text-xs text-zinc-400">
                  Uptime: {Number(data.uptimeSeconds ?? 0)}s • RSS {Number(memory.rss ?? 0)} MB
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur-xl">
                <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                  MongoDB
                </p>
                <div className="mt-2 flex items-center gap-3">
                  <AdminBadge label={String(mongo?.status ?? 'UNKNOWN')} mono />
                  {mongo?.latencyMs !== null && mongo?.latencyMs !== undefined && (
                    <span className="font-mono text-xs text-zinc-300">
                      {String(mongo.latencyMs)} ms
                    </span>
                  )}
                </div>
                <p className="mt-2 font-mono text-xs text-zinc-400">
                  Open incidents: {Number(signals.openIncidents ?? 0)} • Exhausted jobs:{' '}
                  {Number(signals.exhaustedJobs ?? 0)}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur-xl">
                <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                  Backup Policy
                </p>
                <p className="mt-2 text-sm font-semibold text-white">
                  Managed externally via MongoDB Atlas / mongodump
                </p>
                <p className="mt-1 text-xs text-zinc-400">
                  Verify snapshots directly in the database host console.
                </p>
              </div>
            </div>

            <Panel title="External Integrations" description="Live configuration & availability status">
              <div className="grid gap-4 p-6 sm:grid-cols-2">
                {integrations.length === 0 ? (
                  <p className="text-xs text-zinc-400">No external integrations reported.</p>
                ) : (
                  integrations.map((item) => {
                    const status = String(item.status ?? 'UNKNOWN');
                    return (
                      <div
                        key={String(item.key ?? item.name)}
                        className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-white/[0.02] p-4 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-white">{String(item.name ?? item.key)}</p>
                          <p className="mt-0.5 font-mono text-[11px] text-zinc-400">
                            {String(item.category ?? '')}
                            {item.details ? ` · ${String(item.details)}` : ''}
                          </p>
                        </div>
                        <AdminBadge label={status} mono />
                      </div>
                    );
                  })
                )}
              </div>
            </Panel>
          </>
        )}
      </div>
    </AdminPage>
  );
};

export const AdminNotificationsPage = () => {
  const qc = useQueryClient();
  const [audience, setAudience] = useState<'ALL' | 'HOSPITALS' | 'DRIVERS' | 'USERS'>('DRIVERS');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [sentNotice, setSentNotice] = useState(false);
  const q = useQuery({ queryKey: ['admin', 'notifications'], queryFn: adminApi.notifications });

  const broadcastMut = useMutation({
    mutationFn: () =>
      adminApi.sendBroadcast({ audience, title: title.trim(), message: message.trim() }),
    onSuccess: async () => {
      setTitle('');
      setMessage('');
      setSentNotice(true);
      setTimeout(() => setSentNotice(false), 3500);
      await qc.invalidateQueries({ queryKey: ['admin', 'notifications'] });
    },
  });

  const channels = q.data?.channels ?? {};
  const broadcasts = q.data?.broadcasts ?? [];

  return (
    <AdminPage
      eyebrow="Notification Delivery Centre"
      title="Channels & Authorized Broadcasts"
      description="Inspect delivery transport readiness and dispatch audit-logged operational alerts to fleet or network audiences."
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
        {q.isLoading ? (
          <AdminLoadingState label="Loading notification channels…" />
        ) : q.isError ? (
          <AdminErrorBanner
            message={q.error instanceof Error ? q.error.message : 'Could not load notifications.'}
            onRetry={() => void q.refetch()}
          />
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {Object.entries(channels).map(([name, status]) => (
                <div
                  key={name}
                  className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-xs backdrop-blur-xl"
                >
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    {name}
                  </p>
                  <div className="mt-2">
                    <AdminBadge label={status} mono />
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                broadcastMut.mutate();
              }}
              className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur-xl"
            >
              <h2 className="text-sm font-semibold text-white">Send Audit-Logged Operational Broadcast</h2>

              {broadcastMut.isError && (
                <AdminErrorBanner
                  message={
                    broadcastMut.error instanceof Error
                      ? broadcastMut.error.message
                      : 'Broadcast failed to send.'
                  }
                />
              )}

              {sentNotice && (
                <p
                  role="status"
                  className="flex items-center gap-2 font-mono text-xs font-semibold text-emerald-300"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Operational broadcast recorded and dispatched.
                </p>
              )}

              <div className="grid gap-3 sm:grid-cols-3">
                <AdminSelect
                  value={audience}
                  onChange={(e) => setAudience(e.target.value as typeof audience)}
                >
                  <option value="DRIVERS">Drivers</option>
                  <option value="HOSPITALS">Hospitals</option>
                  <option value="USERS">Users</option>
                  <option value="ALL">All</option>
                </AdminSelect>
                <AdminInput
                  required
                  minLength={3}
                  placeholder="Alert Title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="sm:col-span-2"
                />
              </div>
              <AdminTextarea
                required
                minLength={5}
                rows={3}
                placeholder="Operational notice message…"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
              <AdminButton
                type="submit"
                variant="primary"
                disabled={broadcastMut.isPending}
                icon={<Send className="h-4 w-4" />}
              >
                {broadcastMut.isPending ? 'Sending…' : 'Send Broadcast'}
              </AdminButton>
            </form>

            <Panel
              title={`Recent Broadcast History (${broadcasts.length})`}
              description="Audit-logged operational announcements"
            >
              <div className="divide-y divide-white/[0.07]">
                {broadcasts.length === 0 ? (
                  <p className="p-8 text-center text-xs text-zinc-400">
                    No broadcasts have been dispatched yet.
                  </p>
                ) : (
                  broadcasts.map((b) => {
                    const details = (b.details ?? {}) as Record<string, unknown>;
                    return (
                      <div key={String(b.id)} className="flex flex-wrap items-start justify-between gap-3 px-6 py-4 text-xs">
                        <div>
                          <p className="font-semibold text-white">
                            {String(details.title || b.reason || b.action)}
                          </p>
                          {Boolean(details.message) && (
                            <p className="mt-1 text-zinc-300">{String(details.message)}</p>
                          )}
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          {Boolean(details.audience) && (
                            <AdminBadge label={String(details.audience)} mono />
                          )}
                          {Boolean(b.createdAt) && (
                            <span className="font-mono text-[10px] text-zinc-400">
                              {new Date(String(b.createdAt)).toLocaleString()}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </Panel>
          </>
        )}
      </div>
    </AdminPage>
  );
};

export const AdminForecastingPage = () => {
  const q = useQuery({ queryKey: ['admin', 'forecasting'], queryFn: adminApi.forecasting });
  const data = (q.data ?? {}) as Record<string, unknown>;
  const metrics = (data.metrics ?? {}) as Record<string, unknown>;
  const dailyVolume = (
    Array.isArray(data.dailyVolume) ? data.dailyVolume : []
  ) as Array<{ date: string; count: number }>;
  const anomalies = (
    Array.isArray(data.anomalies) ? data.anomalies : []
  ) as Array<{ date: string; observed: number; baselineMean: number; zScore: number }>;

  return (
    <AdminPage
      eyebrow="Statistical Decision Support"
      title="Demand & Capacity Forecasting"
      description={
        data.advisoryNotice
          ? String(data.advisoryNotice)
          : '30-day trailing emergency demand baseline, moving average, and spike anomaly indicators.'
      }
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
        {q.isLoading ? (
          <AdminLoadingState label="Computing demand baseline…" />
        ) : q.isError ? (
          <AdminErrorBanner
            message={q.error instanceof Error ? q.error.message : 'Could not load forecasting data.'}
            onRetry={() => void q.refetch()}
          />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 sm:gap-6">
              {(
                [
                  {
                    label: '30-Day Daily Mean',
                    value: String(metrics.trailing30DayMean ?? 0),
                    tone: 'sky',
                  },
                  {
                    label: '7-Day Moving Avg',
                    value: String(metrics.sevenDayMovingAvg ?? 0),
                    tone: 'rose',
                  },
                  {
                    label: 'Verified Hospitals',
                    value: String(metrics.activeVerifiedHospitals ?? 0),
                    tone: 'emerald',
                  },
                  {
                    label: 'Hospitals Limited/Full',
                    value: String(metrics.hospitalsNotAvailable ?? 0),
                    tone: 'amber',
                  },
                ] as Array<{ label: string; value: string; tone: MetricSparkTone }>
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
                    <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                      {m.label}
                    </p>
                    <p className="mt-2 font-sans text-[28px] font-bold leading-none tabular-nums text-white">
                      {m.value}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Panel
                title={`Trailing 30-Day Volume (${dailyVolume.length} days)`}
                description={String(data.methodology ?? 'Historical daily emergency volume')}
              >
                <div className="max-h-72 divide-y divide-white/[0.07] overflow-y-auto">
                  {dailyVolume.length === 0 ? (
                    <p className="p-8 text-center text-xs text-zinc-400">
                      Not enough emergency volume recorded in the last 30 days.
                    </p>
                  ) : (
                    dailyVolume.slice(-14).reverse().map((row) => (
                      <div key={row.date} className="flex items-center justify-between px-6 py-3 text-xs">
                        <span className="font-mono text-zinc-300">{row.date}</span>
                        <span className="font-mono font-bold text-white">{row.count} requests</span>
                      </div>
                    ))
                  )}
                </div>
              </Panel>

              <Panel
                title={`Detected Volume Anomalies (${anomalies.length})`}
                description="Days exceeding baseline mean + 1.5 standard deviations"
              >
                <div className="max-h-72 divide-y divide-white/[0.07] overflow-y-auto">
                  {anomalies.length === 0 ? (
                    <p className="p-8 text-center text-xs text-zinc-400">
                      No statistically significant demand spikes detected.
                    </p>
                  ) : (
                    anomalies.map((a) => (
                      <div key={a.date} className="flex items-center justify-between px-6 py-3 text-xs">
                        <div>
                          <p className="font-mono font-semibold text-white">{a.date}</p>
                          <p className="font-mono text-[11px] text-zinc-400">
                            Baseline: {a.baselineMean} · z={a.zScore}
                          </p>
                        </div>
                        <AdminBadge label={`${a.observed} cases`} tone="amber" mono />
                      </div>
                    ))
                  )}
                </div>
              </Panel>
            </div>
          </>
        )}
      </div>
    </AdminPage>
  );
};
