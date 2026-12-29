import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Flag, KeyRound, Lock, RefreshCw, Save, Shield, UserPlus } from 'lucide-react';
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

const ADMIN_ROLES = [
  'SUPER_ADMIN',
  'OPERATIONS_ADMIN',
  'DISPATCHER',
  'FLEET_MANAGER',
  'VERIFICATION_OFFICER',
  'SUPPORT_EXECUTIVE',
  'SECURITY_ADMIN',
  'ANALYST',
  'AUDITOR',
] as const;

export const AdminAdminsPage = () => {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [adminRole, setAdminRole] = useState<(typeof ADMIN_ROLES)[number]>('DISPATCHER');
  const [regions, setRegions] = useState('');

  const adminsQ = useQuery({ queryKey: ['admin', 'admins'], queryFn: adminApi.admins });

  const createMut = useMutation({
    mutationFn: () =>
      adminApi.createAdmin({
        name: name.trim(),
        email: email.trim(),
        password,
        adminRole,
        assignedRegions: regions
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      }),
    onSuccess: async () => {
      setName('');
      setEmail('');
      setPassword('');
      setRegions('');
      await qc.invalidateQueries({ queryKey: ['admin', 'admins'] });
    },
  });

  const updateMut = useMutation({
    mutationFn: ({
      id,
      body,
    }: {
      id: string;
      body: { adminRole?: string; accountStatus?: 'ACTIVE' | 'SUSPENDED' };
    }) => adminApi.updateAdmin(id, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'admins'] }),
  });

  const admins = adminsQ.data ?? [];
  const mutError = createMut.error || updateMut.error;

  return (
    <AdminPage
      eyebrow="Granular RBAC"
      title="Administrators & Permissions"
      description="Provision scoped administrator accounts, manage assigned regions, and enforce least-privilege role boundaries."
      action={
        <AdminButton
          size="sm"
          variant="secondary"
          onClick={() => void adminsQ.refetch()}
          disabled={adminsQ.isFetching}
          icon={<RefreshCw className={`h-3.5 w-3.5 ${adminsQ.isFetching ? 'animate-spin' : ''}`} />}
        >
          Refresh
        </AdminButton>
      }
    >
      <div className="space-y-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMut.mutate();
          }}
          className="grid gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur-xl sm:grid-cols-2 lg:grid-cols-6"
        >
          <AdminInput
            required
            placeholder="Full Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <AdminInput
            required
            type="email"
            placeholder="Work Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <AdminInput
            required
            type="password"
            minLength={12}
            placeholder="Password (12+ chars)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <AdminSelect
            aria-label="Admin role"
            value={adminRole}
            onChange={(e) => setAdminRole(e.target.value as (typeof ADMIN_ROLES)[number])}
          >
            {ADMIN_ROLES.map((r) => (
              <option key={r} value={r}>
                {r.replace(/_/g, ' ')}
              </option>
            ))}
          </AdminSelect>
          <AdminInput
            placeholder="Regions (e.g. Jaipur, Delhi)"
            value={regions}
            onChange={(e) => setRegions(e.target.value)}
          />
          <AdminButton type="submit" variant="primary" disabled={createMut.isPending} icon={<UserPlus className="h-4 w-4" />}>
            {createMut.isPending ? 'Creating…' : 'Add Admin'}
          </AdminButton>
        </form>

        {mutError && (
          <AdminErrorBanner
            message={mutError instanceof Error ? mutError.message : 'Administrator update failed.'}
          />
        )}

        {adminsQ.isLoading ? (
          <AdminLoadingState label="Loading administrator accounts…" />
        ) : adminsQ.isError ? (
          <AdminErrorBanner
            message={adminsQ.error instanceof Error ? adminsQ.error.message : 'Could not load admin accounts.'}
            onRetry={() => void adminsQ.refetch()}
          />
        ) : admins.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-12 text-center text-sm text-zinc-400 backdrop-blur-xl">
            <KeyRound className="mx-auto mb-3 h-7 w-7 text-zinc-400" />
            No administrator accounts found.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {admins.map((adm) => {
              const id = String(adm.id);
              const status = String(adm.accountStatus ?? 'ACTIVE');
              const profile = (adm.adminProfile ?? {}) as Record<string, unknown>;
              const role = String(profile.adminRole ?? adm.adminRole ?? 'SUPER_ADMIN');
              const assignedRegions = Array.isArray(profile.assignedRegions)
                ? (profile.assignedRegions as string[])
                : [];

              return (
                <div
                  key={id}
                  className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-xs backdrop-blur-xl"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">{String(adm.name)}</p>
                      <p className="truncate font-mono text-[11px] text-zinc-400">{String(adm.email)}</p>
                    </div>
                    <AdminBadge label={status} mono />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-zinc-400">
                    <span>MFA: {adm.mfaEnabled ? 'Enabled' : 'Not enrolled'}</span>
                    {assignedRegions.length > 0 && (
                      <span className="truncate text-amber-300">
                        Regions: {assignedRegions.join(', ')}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 border-t border-white/[0.08] pt-3">
                    <AdminSelect
                      aria-label={`Role for ${String(adm.name)}`}
                      value={role}
                      disabled={updateMut.isPending}
                      onChange={(e) => updateMut.mutate({ id, body: { adminRole: e.target.value } })}
                      className="h-9 flex-1 text-xs"
                    >
                      {ADMIN_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </AdminSelect>
                    <AdminButton
                      size="sm"
                      variant={status === 'ACTIVE' ? 'danger' : 'emerald'}
                      disabled={updateMut.isPending}
                      onClick={() =>
                        updateMut.mutate({
                          id,
                          body: { accountStatus: status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' },
                        })
                      }
                    >
                      {status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                    </AdminButton>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AdminPage>
  );
};

export const AdminSecurityPage = () => {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'security-overview'], queryFn: adminApi.securityOverview });
  const revokeMut = useMutation({
    mutationFn: (id: string) => adminApi.revokeSession(id, 'Revoked via Security Operations Centre'),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'security-overview'] }),
  });

  const data = (q.data ?? {}) as Record<string, unknown>;
  const summary = (data.summary ?? {}) as Record<string, unknown>;
  const sessions = (Array.isArray(data.sessions) ? data.sessions : []) as Array<Record<string, unknown>>;
  const events = (
    Array.isArray(data.recentSecurityLogs) ? data.recentSecurityLogs : []
  ) as Array<Record<string, unknown>>;

  return (
    <AdminPage
      eyebrow="Security Operations Centre"
      title="Sessions, MFA & Security Events"
      description="Inspect active administrative sessions, MFA coverage, and high-sensitivity authentication audit events."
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
        {revokeMut.isError && (
          <AdminErrorBanner
            message={
              revokeMut.error instanceof Error
                ? revokeMut.error.message
                : 'Could not revoke session.'
            }
          />
        )}

        {q.isLoading ? (
          <AdminLoadingState label="Loading security telemetry…" />
        ) : q.isError ? (
          <AdminErrorBanner
            message={q.error instanceof Error ? q.error.message : 'Could not load security overview.'}
            onRetry={() => void q.refetch()}
          />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 sm:gap-6">
              {(
                [
                  {
                    label: 'Active Sessions',
                    value: Number(summary.activeSessions ?? sessions.length),
                    tone: 'sky',
                  },
                  {
                    label: 'Admin Accounts',
                    value: Number(summary.adminAccounts ?? 0),
                    tone: 'zinc',
                  },
                  {
                    label: 'MFA Enrolled',
                    value: Number(summary.mfaEnrolledCount ?? 0),
                    tone: 'emerald',
                  },
                  {
                    label: 'Locked Accounts',
                    value: Number(summary.lockedAccounts ?? 0),
                    tone: Number(summary.lockedAccounts ?? 0) > 0 ? 'rose' : 'amber',
                  },
                ] as Array<{ label: string; value: number; tone: MetricSparkTone }>
              ).map((stat) => (
                <div
                  key={stat.label}
                  className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0d0e12]/90 p-5 backdrop-blur-xl transition-all hover:border-white/20"
                >
                  <SparkWave
                    tone={stat.tone}
                    className="pointer-events-none absolute bottom-0 right-0 h-20 w-[60%] opacity-90"
                  />
                  <div className="relative z-10">
                    <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                      {stat.label}
                    </p>
                    <p className="mt-2 font-sans text-[28px] font-bold leading-none tabular-nums text-white">
                      {stat.value}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Panel title={`Active Sessions (${sessions.length})`}>
                <div className="max-h-96 space-y-2.5 overflow-y-auto p-5">
                  {sessions.length === 0 ? (
                    <p className="py-8 text-center text-xs text-zinc-400">No active admin sessions found.</p>
                  ) : (
                    sessions.map((s) => (
                      <div
                        key={String(s.id)}
                        className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-4 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-mono font-semibold text-white">
                            {String(s.role)} • {String(s.accountId)}
                          </p>
                          <p className="mt-1 font-mono text-[11px] text-zinc-400">
                            Expires:{' '}
                            {s.expiresAt ? new Date(String(s.expiresAt)).toLocaleString() : '—'}
                            {s.ipAddress ? ` • ${String(s.ipAddress)}` : ''}
                          </p>
                        </div>
                        <AdminButton
                          size="sm"
                          variant="danger"
                          disabled={revokeMut.isPending}
                          onClick={() => revokeMut.mutate(String(s.id))}
                        >
                          Revoke
                        </AdminButton>
                      </div>
                    ))
                  )}
                </div>
              </Panel>

              <Panel title={`Recent Security Events (${events.length})`}>
                <div className="max-h-96 space-y-2.5 overflow-y-auto p-5">
                  {events.length === 0 ? (
                    <p className="py-8 text-center text-xs text-zinc-400">No recent security events.</p>
                  ) : (
                    events.map((ev, i) => (
                      <div
                        key={String(ev.id ?? i)}
                        className="rounded-xl border border-white/10 bg-white/[0.02] p-4 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-white">
                            {String(ev.action)}
                          </span>
                          <time className="font-mono text-[11px] text-zinc-400">
                            {ev.createdAt ? new Date(String(ev.createdAt)).toLocaleString() : ''}
                          </time>
                        </div>
                        {Boolean(ev.reason) && (
                          <p className="mt-1.5 text-zinc-300">{String(ev.reason)}</p>
                        )}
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

export const AdminPlatformSettingsPage = () => {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'settings'], queryFn: adminApi.getSettings });
  const [draft, setDraft] = useState<Record<string, unknown>>({});
  const [reason, setReason] = useState('');
  const [saved, setSaved] = useState(false);

  const form: Record<string, unknown> = { ...(q.data ?? {}), ...draft };
  const setForm = (updater: (prev: Record<string, unknown>) => Record<string, unknown>) => {
    setDraft((prev) => updater({ ...(q.data ?? {}), ...prev }));
  };

  const saveMut = useMutation({
    mutationFn: () =>
      adminApi.updateSettings({
        dispatchOfferExpirySeconds: Number(form.dispatchOfferExpirySeconds ?? 45),
        dispatchMaxRetries: Number(form.dispatchMaxRetries ?? 5),
        escalationThresholdMinutes: Number(form.escalationThresholdMinutes ?? 5),
        gpsFreshnessThresholdSeconds: Number(form.gpsFreshnessThresholdSeconds ?? 120),
        hospitalCapacityFreshnessMinutes: Number(form.hospitalCapacityFreshnessMinutes ?? 30),
        sessionIdleTimeoutMinutes: Number(form.sessionIdleTimeoutMinutes ?? 60),
        requireMfaForAdmins: Boolean(form.requireMfaForAdmins ?? true),
        maintenanceMode: Boolean(form.maintenanceMode ?? false),
        auditRetentionDays: Number(form.auditRetentionDays ?? 365),
        backupRetentionDays: Number(form.backupRetentionDays ?? 30),
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      }),
    onSuccess: async () => {
      setDraft({});
      setSaved(true);
      setReason('');
      await qc.invalidateQueries({ queryKey: ['admin', 'settings'] });
      setTimeout(() => setSaved(false), 3000);
    },
  });

  return (
    <AdminPage
      eyebrow="Persistent Configuration"
      title="Platform Settings & Policies"
      description="Tune dispatch timers, telemetry freshness thresholds, security rules, and data retention policies."
    >
      <div className="max-w-4xl space-y-6">
        {q.isLoading ? (
          <AdminLoadingState label="Loading platform settings…" />
        ) : q.isError ? (
          <AdminErrorBanner
            message={q.error instanceof Error ? q.error.message : 'Could not load platform settings.'}
            onRetry={() => void q.refetch()}
          />
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMut.mutate();
            }}
            className="space-y-6 rounded-2xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur-xl shadow-2xl"
          >
            {saveMut.isError && (
              <AdminErrorBanner
                message={
                  saveMut.error instanceof Error
                    ? saveMut.error.message
                    : 'Could not save platform settings.'
                }
              />
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              {[
                { key: 'dispatchOfferExpirySeconds', label: 'Dispatch Offer Expiry (sec)', min: 15, max: 300 },
                { key: 'dispatchMaxRetries', label: 'Dispatch Max Retries', min: 1, max: 15 },
                { key: 'escalationThresholdMinutes', label: 'Escalation Threshold (min)', min: 1, max: 60 },
                { key: 'gpsFreshnessThresholdSeconds', label: 'GPS Freshness Threshold (sec)', min: 15, max: 900 },
                { key: 'hospitalCapacityFreshnessMinutes', label: 'Hospital Capacity Freshness (min)', min: 5, max: 240 },
                { key: 'sessionIdleTimeoutMinutes', label: 'Session Idle Timeout (min)', min: 10, max: 1440 },
                { key: 'auditRetentionDays', label: 'Audit Retention (days)', min: 30, max: 3650 },
                { key: 'backupRetentionDays', label: 'Backup Retention (days)', min: 7, max: 365 },
              ].map((field) => (
                <label
                  key={field.key}
                  className="block font-mono text-[11px] font-medium uppercase tracking-wider text-zinc-400"
                >
                  {field.label}
                  <AdminInput
                    type="number"
                    min={field.min}
                    max={field.max}
                    value={Number(form[field.key] ?? field.min)}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, [field.key]: Number(e.target.value) }))
                    }
                    className="mt-2 font-mono"
                  />
                </label>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-4 text-xs font-medium text-zinc-200 hover:bg-white/[0.05]">
                <input
                  type="checkbox"
                  checked={Boolean(form.requireMfaForAdmins ?? true)}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, requireMfaForAdmins: e.target.checked }))
                  }
                  className="h-4 w-4 accent-rose-500"
                />
                <Lock className="h-4 w-4 text-rose-400" />
                <span>Require MFA for Admin Sessions</span>
              </label>
              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-4 text-xs font-medium text-zinc-200 hover:bg-white/[0.05]">
                <input
                  type="checkbox"
                  checked={Boolean(form.maintenanceMode ?? false)}
                  onChange={(e) => setForm((p) => ({ ...p, maintenanceMode: e.target.checked }))}
                  className="h-4 w-4 accent-rose-500"
                />
                <Shield className="h-4 w-4 text-amber-400" />
                <span>Maintenance Mode Banner</span>
              </label>
            </div>

            <AdminInput
              type="text"
              placeholder="Audit reason for configuration change (optional)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />

            {saved && (
              <p
                role="status"
                className="flex items-center gap-2 font-mono text-xs font-semibold text-emerald-300"
              >
                <CheckCircle2 className="h-4 w-4" />
                Platform settings saved (v{String(form.version ?? 1)}).
              </p>
            )}

            <AdminButton
              type="submit"
              variant="primary"
              size="lg"
              disabled={saveMut.isPending}
              icon={<Save className="h-4 w-4" />}
            >
              {saveMut.isPending ? 'Saving…' : 'Save Platform Settings'}
            </AdminButton>
          </form>
        )}
      </div>
    </AdminPage>
  );
};

export const AdminFeatureFlagsPage = () => {
  const qc = useQueryClient();
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const q = useQuery({ queryKey: ['admin', 'feature-flags'], queryFn: adminApi.featureFlags });

  const upsertMut = useMutation({
    mutationFn: (body: {
      key: string;
      name: string;
      description?: string;
      enabled: boolean;
      reason?: string;
    }) => adminApi.upsertFeatureFlag(body),
    onSuccess: async () => {
      setKey('');
      setName('');
      setDescription('');
      await qc.invalidateQueries({ queryKey: ['admin', 'feature-flags'] });
    },
  });

  const flags = q.data ?? [];

  return (
    <AdminPage
      eyebrow="Controlled Rollouts"
      title="Feature Flags"
      description="Safely gate and toggle operational platform capabilities in real time."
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
        <form
          onSubmit={(e) => {
            e.preventDefault();
            upsertMut.mutate({
              key: key.trim().toLowerCase(),
              name: name.trim(),
              description: description.trim() || undefined,
              enabled: true,
              reason: 'Created via Admin Feature Flags',
            });
          }}
          className="grid gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur-xl sm:grid-cols-4"
        >
          <AdminInput
            required
            placeholder="Flag key (e.g. live_traffic_reroute)"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            className="font-mono"
          />
          <AdminInput
            required
            placeholder="Display Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <AdminInput
            placeholder="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <AdminButton type="submit" variant="primary" disabled={upsertMut.isPending} icon={<Flag className="h-4 w-4" />}>
            {upsertMut.isPending ? 'Adding…' : 'Add Flag'}
          </AdminButton>
        </form>

        {upsertMut.isError && (
          <AdminErrorBanner
            message={
              upsertMut.error instanceof Error
                ? upsertMut.error.message
                : 'Could not update feature flag.'
            }
          />
        )}

        {q.isLoading ? (
          <AdminLoadingState label="Loading feature flags…" />
        ) : q.isError ? (
          <AdminErrorBanner
            message={q.error instanceof Error ? q.error.message : 'Could not load feature flags.'}
            onRetry={() => void q.refetch()}
          />
        ) : flags.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-12 text-center text-sm text-zinc-400 backdrop-blur-xl">
            No feature flags configured yet.
          </div>
        ) : (
          <div className="space-y-3">
            {flags.map((f) => {
              const enabled = Boolean(f.enabled);
              return (
                <div
                  key={String(f.key)}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-xs backdrop-blur-xl"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-sm font-bold text-white">{String(f.key)}</p>
                    <p className="mt-1 text-zinc-300">
                      {String(f.name)}
                      {f.description ? ` — ${String(f.description)}` : ''}
                    </p>
                  </div>
                  <AdminButton
                    size="sm"
                    variant={enabled ? 'emerald' : 'secondary'}
                    disabled={upsertMut.isPending}
                    onClick={() =>
                      upsertMut.mutate({
                        key: String(f.key),
                        name: String(f.name),
                        enabled: !enabled,
                        reason: 'Toggled in Admin UI',
                      })
                    }
                  >
                    {enabled ? 'Enabled' : 'Disabled'}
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
