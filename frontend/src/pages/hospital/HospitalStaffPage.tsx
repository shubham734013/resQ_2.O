import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldAlert, Users } from 'lucide-react';
import { hospitalApi } from '../../services/hospitalApi';
import { useAuth } from '../../context/AuthContext';

const STAFF_ROLES = ['DOCTOR', 'TRIAGE_NURSE', 'EMERGENCY_COORDINATOR', 'BED_MANAGER', 'RECEPTIONIST', 'AMBULANCE_COORDINATOR', 'RESOURCE_MANAGER', 'ANALYST', 'HOSPITAL_ADMIN'] as const;

const StaffAccessEditor = ({
  staff,
  roleOptions,
  saving,
  onSave,
}: {
  staff: Record<string, unknown>;
  roleOptions: Record<string, string[]>;
  saving: boolean;
  onSave: (id: string, role: string, permissions: string[]) => void;
}) => {
  const [role, setRole] = useState(String(staff.staffRole));
  const [permissions, setPermissions] = useState(
    Array.isArray(staff.permissions) ? staff.permissions.filter((value): value is string => typeof value === 'string') : [],
  );
  const staffId = String(staff._id ?? staff.id);
  const options = roleOptions[role] ?? [];

  return (
    <details className="mt-3 border-t border-white/10 pt-3">
      <summary className="cursor-pointer text-xs font-semibold text-rose-300">Manage role and permissions</summary>
      <div className="mt-3 space-y-3">
        <label className="block text-xs text-zinc-400">
          Staff role
          <select
            value={role}
            onChange={(event) => {
              const nextRole = event.target.value;
              setRole(nextRole);
              setPermissions(roleOptions[nextRole] ?? []);
            }}
            className="input-dark mt-1 h-10 w-full px-3"
          >
            {STAFF_ROLES.map((value) => <option key={value} value={value}>{value.replace(/_/g, ' ')}</option>)}
          </select>
        </label>
        <fieldset className="max-h-44 space-y-2 overflow-y-auto rounded-lg border border-white/10 p-3">
          <legend className="px-1 text-[11px] text-zinc-400">Allowed actions</legend>
          {options.map((permission) => (
            <label key={permission} className="flex items-start gap-2 text-[11px] text-zinc-300">
              <input
                type="checkbox"
                checked={permissions.includes(permission)}
                onChange={(event) => setPermissions((current) =>
                  event.target.checked
                    ? [...current, permission]
                    : current.filter((value) => value !== permission),
                )}
                className="mt-0.5 accent-rose-500"
              />
              <span className="break-all font-mono">{permission}</span>
            </label>
          ))}
          {options.length === 0 && <p className="text-xs text-zinc-400">No permissions available for this role.</p>}
        </fieldset>
        <button
          type="button"
          disabled={saving}
          onClick={() => onSave(staffId, role, permissions)}
          className="min-h-10 rounded-lg bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-50"
        >
          Save access
        </button>
      </div>
    </details>
  );
};

export const HospitalStaffPage = () => {
  const qc = useQueryClient();
  const { user, refreshUser } = useAuth();
  const isHospitalOwner = !user?.staffMemberId;
  const hasPermission = (permission: string) => isHospitalOwner || Boolean(user?.permissions?.includes(permission));
  const canManageStaff = hasPermission('staff:manage');
  const canManageMci = hasPermission('mci:manage');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [staffRole, setStaffRole] = useState<(typeof STAFF_ROLES)[number]>('TRIAGE_NURSE');
  const [mciTitle, setMciTitle] = useState('');
  const [inviteNotice, setInviteNotice] = useState('');

  const staff = useQuery({ queryKey: ['hospital', 'staff'], queryFn: hospitalApi.listStaff, enabled: canManageStaff });
  const permissionOptions = useQuery({ queryKey: ['hospital', 'staff-permissions'], queryFn: hospitalApi.getStaffPermissionOptions, enabled: canManageStaff });
  const activity = useQuery({ queryKey: ['hospital', 'staff-activity'], queryFn: hospitalApi.listStaffActivity, enabled: canManageStaff });
  const mci = useQuery({ queryKey: ['hospital', 'mci'], queryFn: hospitalApi.listMci, enabled: canManageMci });

  const addStaff = useMutation({
    mutationFn: () => hospitalApi.createStaff({ name: name.trim(), email: email.trim(), staffRole }),
    onSuccess: async () => {
      setName('');
      setEmail('');
      setInviteNotice('Invitation sent. Staff must activate their account before they can sign in.');
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['hospital', 'staff'] }),
        qc.invalidateQueries({ queryKey: ['hospital', 'staff-activity'] }),
      ]);
    },
  });

  const updateStaff = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) => hospitalApi.updateStaff(id, body),
    onSuccess: async (_data, variables) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['hospital', 'staff'] }),
        qc.invalidateQueries({ queryKey: ['hospital', 'staff-activity'] }),
      ]);
      if (variables.id === user?.staffMemberId) await refreshUser();
    },
  });

  const toggleShift = useMutation({
    mutationFn: ({ id, onDuty }: { id: string; onDuty: boolean }) => hospitalApi.toggleStaffShift(id, onDuty),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['hospital', 'staff'] });
    },
  });

  const resendInvitation = useMutation({
    mutationFn: (id: string) => hospitalApi.resendStaffInvitation(id),
    onSuccess: async () => {
      setInviteNotice('A fresh one-time activation link has been sent.');
      await qc.invalidateQueries({ queryKey: ['hospital', 'staff-activity'] });
    },
  });

  const resetMfa = useMutation({
    mutationFn: (id: string) => hospitalApi.resetStaffMfa(id),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['hospital', 'staff'] }),
        qc.invalidateQueries({ queryKey: ['hospital', 'staff-activity'] }),
      ]);
    },
  });

  const createMci = useMutation({
    mutationFn: () => hospitalApi.createMci({ title: mciTitle.trim(), activateNow: true }),
    onSuccess: async () => {
      setMciTitle('');
      await qc.invalidateQueries({ queryKey: ['hospital', 'mci'] });
    },
  });

  const closeMci = useMutation({
    mutationFn: (id: string) => hospitalApi.closeMci(id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['hospital', 'mci'] });
    },
  });

  const saveAccess = (id: string, role: string, permissions: string[]) => {
    updateStaff.mutate({ id, body: { staffRole: role, permissions } });
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8 p-4 font-sans sm:p-6 lg:p-8">
      <div>
        <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-rose-500/20 bg-rose-500/10 px-3 py-1 text-xs font-mono text-rose-300">
          <Users className="h-3.5 w-3.5" />
          <span>Hospital staff access and operations</span>
        </div>
        <h1 className="text-2xl font-light text-zinc-100">Staff, Permissions & Shifts</h1>
      </div>

      {canManageStaff && (
        <>
          <section className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <div>
              <h2 className="text-base font-semibold text-white">Invite a staff member</h2>
            </div>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                setInviteNotice('');
                addStaff.mutate();
              }}
              className="grid gap-3 sm:grid-cols-4"
            >
              <input aria-label="Staff full name" required type="text" placeholder="Staff full name" value={name} onChange={(event) => setName(event.target.value)} className="input-dark h-11 px-3 text-sm" />
              <input aria-label="Staff work email" required type="email" placeholder="Staff work email" value={email} onChange={(event) => setEmail(event.target.value)} className="input-dark h-11 px-3 text-sm" />
              <select aria-label="Staff role" value={staffRole} onChange={(event) => setStaffRole(event.target.value as (typeof STAFF_ROLES)[number])} className="input-dark h-11 px-3 text-sm">
                {STAFF_ROLES.map((role) => <option key={role} value={role}>{role.replace(/_/g, ' ')}</option>)}
              </select>
              <button type="submit" disabled={addStaff.isPending} className="min-h-[44px] rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50">
                {addStaff.isPending ? 'Sending invite…' : 'Send invitation'}
              </button>
            </form>
            {inviteNotice && <p role="status" className="text-sm text-emerald-300">{inviteNotice}</p>}
            {addStaff.isError && <p role="alert" className="text-sm text-rose-300">Invitation could not be sent. Check the email service configuration and try again.</p>}
          </section>

          <section className="space-y-4">
            <h2 className="text-base font-semibold text-white">Staff roster</h2>
            {staff.isLoading && <p className="text-sm text-zinc-400">Loading staff…</p>}
            {staff.isError && <p role="alert" className="text-sm text-rose-300">Staff roster could not be loaded.</p>}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(staff.data?.items ?? []).map((member, index) => {
                const id = String(member._id ?? member.id ?? index);
                const status = String(member.status ?? 'INVITED');
                const isActive = status === 'ACTIVE';
                return (
                  <article key={id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{String(member.name)}</p>
                        <p className="mt-1 truncate text-xs text-zinc-400">{String(member.email)}</p>
                        <p className="mt-1 text-xs text-zinc-400">{String(member.staffRole).replace(/_/g, ' ')}</p>
                        <span className={`mt-2 inline-flex rounded-full px-2 py-1 text-[10px] font-semibold ${isActive ? 'bg-emerald-500/10 text-emerald-300' : status === 'SUSPENDED' ? 'bg-rose-500/10 text-rose-300' : 'bg-amber-500/10 text-amber-300'}`}>
                          {status}
                        </span>
                      </div>
                      {isActive && (
                        <button
                          type="button"
                          disabled={toggleShift.isPending}
                          onClick={() => toggleShift.mutate({ id, onDuty: !member.onDuty })}
                          className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-semibold ${member.onDuty ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-300' : 'border-white/15 bg-white/[0.04] text-zinc-300'}`}
                        >
                          {member.onDuty ? 'On duty' : 'Off duty'}
                        </button>
                      )}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {Boolean(member.mfaEnabled) && (
                        <button
                          type="button"
                          disabled={resetMfa.isPending}
                          onClick={() => {
                            if (window.confirm('Reset MFA for this staff account? The staff member will need to enroll again.')) {
                              resetMfa.mutate(id);
                            }
                          }}
                          className="rounded-lg border border-amber-500/30 px-2.5 py-1.5 text-xs text-amber-200 disabled:opacity-50"
                        >
                          Reset MFA
                        </button>
                      )}
                      {Boolean(member.requiresActivation) && (
                        <button
                          type="button"
                          disabled={resendInvitation.isPending}
                          onClick={() => resendInvitation.mutate(id)}
                          className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-200 disabled:opacity-50"
                        >
                          Resend activation
                        </button>
                      )}
                      {status !== 'INVITED' && !member.requiresActivation && (
                        <button
                          type="button"
                          disabled={updateStaff.isPending}
                          onClick={() => updateStaff.mutate({ id, body: { status: isActive ? 'SUSPENDED' : 'ACTIVE' } })}
                          className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-white/10 disabled:opacity-50"
                        >
                          {isActive ? 'Suspend access' : 'Restore access'}
                        </button>
                      )}
                    </div>
                    <StaffAccessEditor
                      staff={member}
                      roleOptions={permissionOptions.data?.roles ?? {}}
                      saving={updateStaff.isPending}
                      onSave={saveAccess}
                    />
                  </article>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
            <h2 className="text-sm font-semibold text-white">Recent staff activity</h2>
            <div className="mt-3 space-y-2">
              {(activity.data?.items ?? []).slice(0, 10).map((entry, index) => (
                <p key={String(entry._id ?? index)} className="flex justify-between gap-3 text-xs text-zinc-400">
                  <span>{String(entry.action).replace(/_/g, ' ')}</span>
                  <time>{entry.createdAt ? new Date(String(entry.createdAt)).toLocaleString() : ''}</time>
                </p>
              ))}
            </div>
          </section>
        </>
      )}

      {canManageMci && (
        <section className="space-y-4 rounded-2xl border border-rose-500/25 bg-white/[0.03] p-5">
          <div className="flex items-center gap-2 text-rose-300">
            <ShieldAlert className="h-4 w-4" />
            <h2 className="text-base font-semibold">Mass casualty incident mode</h2>
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (mciTitle.trim()) createMci.mutate();
            }}
            className="flex flex-col gap-3 sm:flex-row"
          >
            <input aria-label="Mass casualty incident title" required type="text" placeholder="Incident title" value={mciTitle} onChange={(event) => setMciTitle(event.target.value)} className="input-dark h-11 flex-1 px-3 text-sm" />
            <button type="submit" disabled={createMci.isPending} className="min-h-[44px] rounded-xl bg-rose-600 px-5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50">
              Activate MCI mode
            </button>
          </form>
          <div className="space-y-2">
            {(mci.data?.items ?? []).map((incident, index) => (
              <div key={String(incident._id ?? index)} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs">
                <div>
                  <p className="font-semibold text-white">{String(incident.incidentCode)} — {String(incident.title)}</p>
                  <p className="text-zinc-400">Status: {String(incident.status)}</p>
                </div>
                {incident.status === 'ACTIVE' && (
                  <button type="button" onClick={() => closeMci.mutate(String(incident._id))} className="rounded-lg bg-white/10 px-3 py-1.5 font-semibold text-zinc-100">
                    Close incident
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
