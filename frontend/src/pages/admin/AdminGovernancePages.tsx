import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Flag, KeyRound, Lock, Save, Settings, Shield, UserPlus } from 'lucide-react';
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
        assignedRegions: regions.split(',').map((s) => s.trim()).filter(Boolean),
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
    mutationFn: ({ id, body }: { id: string; body: { adminRole?: string; accountStatus?: 'ACTIVE' | 'SUSPENDED' } }) =>
      adminApi.updateAdmin(id, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'admins'] }),
  });

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div>
        <div className="mb-1 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700">
          <KeyRound className="h-3.5 w-3.5 text-rose-600" />
          <span>Granular RBAC</span>
        </div>
        <h1 className="text-2xl font-bold text-slate-950">Administrators &amp; Permissions</h1>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          createMut.mutate();
        }}
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-5"
      >
        <input required placeholder="Full Name" value={name} onChange={(e) => setName(e.target.value)} className="h-11 rounded-xl border border-slate-200 px-3 text-sm" />
        <input required type="email" placeholder="Work Email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-11 rounded-xl border border-slate-200 px-3 text-sm" />
        <input required type="password" minLength={12} placeholder="Password (12+ chars)" value={password} onChange={(e) => setPassword(e.target.value)} className="h-11 rounded-xl border border-slate-200 px-3 text-sm" />
        <select value={adminRole} onChange={(e) => setAdminRole(e.target.value as (typeof ADMIN_ROLES)[number])} className="h-11 rounded-xl border border-slate-200 px-3 text-sm">
          {ADMIN_ROLES.map((r) => <option key={r} value={r}>{r.replace(/_/g, ' ')}</option>)}
        </select>
        <button type="submit" disabled={createMut.isPending} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700">
          <UserPlus className="h-4 w-4" />
          Add Admin
        </button>
      </form>

      {createMut.isError && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {createMut.error instanceof Error ? createMut.error.message : 'Failed to create admin account.'}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(adminsQ.data ?? []).map((adm) => {
          const id = String(adm.id);
          const status = String(adm.accountStatus);
          const role = String(adm.adminRole);
          return (
            <div key={id} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-slate-950">{String(adm.name)}</p>
                  <p className="text-slate-500">{String(adm.email)}</p>
                </div>
                <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                  {status}
                </span>
              </div>
              <p className="text-slate-600">MFA: {adm.mfaEnabled ? 'Enabled' : 'Not enrolled'}</p>
              <div className="flex items-center gap-2">
                <select
                  aria-label={`Role for ${String(adm.name)}`}
                  value={role}
                  onChange={(e) => updateMut.mutate({ id, body: { adminRole: e.target.value } })}
                  className="h-10 flex-1 rounded-lg border border-slate-200 px-2 text-xs"
                >
                  {ADMIN_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
                <button
                  type="button"
                  onClick={() => updateMut.mutate({ id, body: { accountStatus: status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' } })}
                  className="min-h-10 rounded-lg border border-slate-200 px-3 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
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
  const sessions = (Array.isArray(data.activeSessions) ? data.activeSessions : []) as Array<Record<string, unknown>>;
  const events = (Array.isArray(data.recentSecurityEvents) ? data.recentSecurityEvents : []) as Array<Record<string, unknown>>;

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div>
        <div className="mb-1 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700">
          <Shield className="h-3.5 w-3.5 text-rose-600" />
          <span>Security Operations Centre</span>
        </div>
        <h1 className="text-2xl font-bold text-slate-950">Sessions, MFA &amp; Security Events</h1>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-slate-950">Active Sessions ({sessions.length})</h2>
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {sessions.map((s) => (
              <div key={String(s.id)} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs">
                <div className="min-w-0">
                  <p className="font-mono font-semibold text-slate-900">{String(s.role)} • {String(s.accountId)}</p>
                  <p className="text-slate-500">Expires: {s.expiresAt ? new Date(String(s.expiresAt)).toLocaleString() : '—'}</p>
                </div>
                <button
                  type="button"
                  onClick={() => revokeMut.mutate(String(s.id))}
                  className="min-h-10 rounded-lg border border-rose-300 bg-rose-50 px-3 font-semibold text-rose-700 hover:bg-rose-100"
                >
                  Revoke
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-slate-950">Recent Security Events ({events.length})</h2>
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {events.map((ev, i) => (
              <div key={String(ev.id ?? i)} className="rounded-xl border border-slate-200 p-3 text-xs">
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-900">{String(ev.action)}</span>
                  <time className="text-slate-400">{ev.createdAt ? new Date(String(ev.createdAt)).toLocaleString() : ''}</time>
                </div>
                {Boolean(ev.reason) && <p className="mt-1 text-slate-600">{String(ev.reason)}</p>}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

export const AdminPlatformSettingsPage = () => {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'settings'], queryFn: adminApi.getSettings });
  const [form, setForm] = useState<Record<string, unknown>>({});
  const [reason, setReason] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (q.data) setForm(q.data);
  }, [q.data]);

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
      setSaved(true);
      setReason('');
      await qc.invalidateQueries({ queryKey: ['admin', 'settings'] });
      setTimeout(() => setSaved(false), 3000);
    },
  });

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div>
        <div className="mb-1 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700">
          <Settings className="h-3.5 w-3.5 text-rose-600" />
          <span>Persistent MongoDB Configuration</span>
        </div>
        <h1 className="text-2xl font-bold text-slate-950">Platform Settings &amp; Policies</h1>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveMut.mutate();
        }}
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6"
      >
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
            <label key={field.key} className="block text-xs font-medium text-slate-700">
              {field.label}
              <input
                type="number"
                min={field.min}
                max={field.max}
                value={Number(form[field.key] ?? field.min)}
                onChange={(e) => setForm((p) => ({ ...p, [field.key]: Number(e.target.value) }))}
                className="mt-1 h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
              />
            </label>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 p-3 text-xs font-medium text-slate-800">
            <input
              type="checkbox"
              checked={Boolean(form.requireMfaForAdmins ?? true)}
              onChange={(e) => setForm((p) => ({ ...p, requireMfaForAdmins: e.target.checked }))}
              className="h-4 w-4 accent-rose-600"
            />
            <Lock className="h-4 w-4 text-slate-500" />
            <span>Require MFA for Admin Sessions</span>
          </label>
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 p-3 text-xs font-medium text-slate-800">
            <input
              type="checkbox"
              checked={Boolean(form.maintenanceMode ?? false)}
              onChange={(e) => setForm((p) => ({ ...p, maintenanceMode: e.target.checked }))}
              className="h-4 w-4 accent-rose-600"
            />
            <span>Maintenance Mode Banner</span>
          </label>
        </div>

        <input
          type="text"
          placeholder="Audit reason for configuration change (optional)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
        />

        {saved && <p role="status" className="text-xs font-semibold text-emerald-700">Platform settings saved (v{String(form.version ?? 1)}).</p>}

        <button type="submit" disabled={saveMut.isPending} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-rose-600 px-5 text-sm font-semibold text-white hover:bg-rose-700">
          <Save className="h-4 w-4" />
          {saveMut.isPending ? 'Saving…' : 'Save Platform Settings'}
        </button>
      </form>
    </div>
  );
};

export const AdminFeatureFlagsPage = () => {
  const qc = useQueryClient();
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const q = useQuery({ queryKey: ['admin', 'feature-flags'], queryFn: adminApi.featureFlags });

  const upsertMut = useMutation({
    mutationFn: (body: { key: string; name: string; description?: string; enabled: boolean; reason?: string }) =>
      adminApi.upsertFeatureFlag(body),
    onSuccess: async () => {
      setKey('');
      setName('');
      setDescription('');
      await qc.invalidateQueries({ queryKey: ['admin', 'feature-flags'] });
    },
  });

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div>
        <div className="mb-1 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700">
          <Flag className="h-3.5 w-3.5 text-rose-600" />
          <span>Controlled Rollouts</span>
        </div>
        <h1 className="text-2xl font-bold text-slate-950">Feature Flags</h1>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          upsertMut.mutate({ key: key.trim().toLowerCase(), name: name.trim(), description: description.trim() || undefined, enabled: true, reason: 'Created via Admin Feature Flags' });
        }}
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-4"
      >
        <input required placeholder="Flag key (e.g. ai_demand_forecast)" value={key} onChange={(e) => setKey(e.target.value)} className="h-11 rounded-xl border border-slate-200 px-3 text-sm" />
        <input required placeholder="Display Name" value={name} onChange={(e) => setName(e.target.value)} className="h-11 rounded-xl border border-slate-200 px-3 text-sm" />
        <input placeholder="Description" value={description} onChange={(e) => setDescription(e.target.value)} className="h-11 rounded-xl border border-slate-200 px-3 text-sm" />
        <button type="submit" disabled={upsertMut.isPending} className="min-h-11 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white">
          Add Flag
        </button>
      </form>

      <div className="space-y-2">
        {(q.data ?? []).map((f) => {
          const enabled = Boolean(f.enabled);
          return (
            <div key={String(f.key)} className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-xs">
              <div>
                <p className="font-mono font-bold text-slate-950">{String(f.key)}</p>
                <p className="text-slate-700">{String(f.name)} {f.description ? `— ${String(f.description)}` : ''}</p>
              </div>
              <button
                type="button"
                onClick={() => upsertMut.mutate({ key: String(f.key), name: String(f.name), enabled: !enabled, reason: 'Toggled in Admin UI' })}
                className={`min-h-10 rounded-xl px-4 font-semibold ${enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}
              >
                {enabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
