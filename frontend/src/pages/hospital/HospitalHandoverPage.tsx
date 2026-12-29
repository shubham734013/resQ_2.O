import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardCheck, ShieldAlert } from 'lucide-react';
import { hospitalApi } from '../../services/hospitalApi';

const DIVERSION_REASONS = [
  'Capacity exceeded',
  'Required specialty unavailable',
  'Required equipment unavailable',
  'Staffing shortage',
  'Temporary closure or operational issue',
  'Other',
] as const;

export const HospitalHandoverPage = () => {
  const qc = useQueryClient();
  const [emergencyRequestId, setEmergencyRequestId] = useState('');
  const [urgency, setUrgency] = useState('ORANGE_VERY_URGENT');
  const [priority, setPriority] = useState<'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'>('HIGH');
  const [protocol, setProtocol] = useState('WHO_IITT_ADULT');
  const [assessedByName, setAssessedByName] = useState('');
  const [assessedByRole, setAssessedByRole] = useState<'DOCTOR' | 'TRIAGE_NURSE' | 'EMERGENCY_COORDINATOR' | 'HOSPITAL_ADMIN'>('TRIAGE_NURSE');
  const [notes, setNotes] = useState('');

  const [diversionReason, setDiversionReason] = useState('');
  const [customDiversionReason, setCustomDiversionReason] = useState('');
  const [diversionDept, setDiversionDept] = useState('');
  const [customDiversionDept, setCustomDiversionDept] = useState('');

  const emergencies = useQuery({
    queryKey: ['hospital', 'emergencies', 'active'],
    queryFn: () => hospitalApi.getEmergencies({ page: 1, limit: 30 }),
  });

  const triageList = useQuery({
    queryKey: ['hospital', 'triage'],
    queryFn: () => hospitalApi.listTriage(),
  });

  const departments = useQuery({
    queryKey: ['hospital', 'departments'],
    queryFn: hospitalApi.listDepartments,
  });

  const resolvedDiversionReason = diversionReason === 'Other'
    ? customDiversionReason.trim()
    : diversionReason;
  const resolvedDiversionDepartment = diversionDept === '__OTHER__'
    ? customDiversionDept.trim()
    : diversionDept;

  const submitTriage = useMutation({
    mutationFn: () =>
      hospitalApi.submitTriage({
        emergencyRequestId,
        clinicianAssignedUrgency: urgency,
        operationalPriority: priority,
        protocol,
        assessedByName: assessedByName.trim(),
        assessedByRole,
        notes: notes.trim() || undefined,
      }),
    onSuccess: async () => {
      setNotes('');
      await qc.invalidateQueries({ queryKey: ['hospital', 'triage'] });
    },
  });

  const submitDiversion = useMutation({
    mutationFn: () =>
      hospitalApi.requestDiversion({
        emergencyRequestId,
        reason: resolvedDiversionReason,
        unavailableDepartment: resolvedDiversionDepartment.trim() || undefined,
      }),
    onSuccess: async () => {
      setDiversionReason('');
      setCustomDiversionReason('');
      setDiversionDept('');
      setCustomDiversionDept('');
      await qc.invalidateQueries({ queryKey: ['hospital', 'diversions'] });
    },
  });

  return (
    <div className="mx-auto w-full max-w-5xl p-4 sm:p-6 lg:p-8 space-y-8 font-sans">
      <div>
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs font-mono mb-2">
          <ClipboardCheck className="h-3.5 w-3.5" />
          <span>Authorized Clinical Triage & Diversion</span>
        </div>
        <h1 className="text-2xl font-light text-zinc-100">Triage, SBAR Handover & Diversion Control</h1>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!emergencyRequestId || !assessedByName.trim()) return;
          submitTriage.mutate();
        }}
        className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 space-y-4"
      >
        <h2 className="text-base font-semibold text-white">Authorized Clinical Triage Assessment</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="triage-emergency" className="text-xs font-medium text-zinc-400">Emergency case</label>
            <select id="triage-emergency" required value={emergencyRequestId} onChange={(e) => setEmergencyRequestId(e.target.value)} className="input-dark h-11 w-full px-3 text-sm">
              <option value="">Select emergency case</option>
              {(emergencies.data?.items ?? []).map((e) => (
                <option key={e.id} value={e.id}>
                  {e.requestCode} — {e.situationType} ({e.status})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="triage-urgency" className="text-xs font-medium text-zinc-400">Clinical urgency</label>
            <select id="triage-urgency" value={urgency} onChange={(e) => setUrgency(e.target.value)} className="input-dark h-11 w-full px-3 text-sm">
              <option value="RED_IMMEDIATE">RED — Immediate</option>
              <option value="ORANGE_VERY_URGENT">ORANGE — Very Urgent</option>
              <option value="YELLOW_URGENT">YELLOW — Urgent</option>
              <option value="GREEN_STANDARD">GREEN — Standard</option>
              <option value="BLUE_NON_URGENT">BLUE — Non-Urgent</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="triage-protocol" className="text-xs font-medium text-zinc-400">Triage protocol</label>
            <select id="triage-protocol" value={protocol} onChange={(e) => setProtocol(e.target.value)} className="input-dark h-11 w-full px-3 text-sm">
              <option value="WHO_IITT_ADULT">WHO IITT Adult Reference</option>
              <option value="PEDIATRIC">Pediatric Protocol</option>
              <option value="MASS_CASUALTY">Mass Casualty Protocol</option>
              <option value="STANDARD">Standard Protocol</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="triage-priority" className="text-xs font-medium text-zinc-400">Operational priority</label>
            <select id="triage-priority" value={priority} onChange={(e) => setPriority(e.target.value as 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW')} className="input-dark h-11 w-full px-3 text-sm">
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="triage-assessed-by" className="text-xs font-medium text-zinc-400">Clinician / staff name</label>
            <input id="triage-assessed-by" required type="text" value={assessedByName} onChange={(e) => setAssessedByName(e.target.value)} className="input-dark h-11 w-full px-3 text-sm" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="triage-role" className="text-xs font-medium text-zinc-400">Staff role</label>
            <select id="triage-role" value={assessedByRole} onChange={(e) => setAssessedByRole(e.target.value as 'DOCTOR' | 'TRIAGE_NURSE' | 'EMERGENCY_COORDINATOR' | 'HOSPITAL_ADMIN')} className="input-dark h-11 w-full px-3 text-sm">
              <option value="DOCTOR">Doctor</option>
              <option value="TRIAGE_NURSE">Triage Nurse</option>
              <option value="EMERGENCY_COORDINATOR">Emergency Coordinator</option>
              <option value="HOSPITAL_ADMIN">Hospital Administrator</option>
            </select>
          </div>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="triage-notes" className="text-xs font-medium text-zinc-400">SBAR notes (Situation, Background, Assessment, Recommendation)</label>
          <textarea id="triage-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className="input-dark w-full p-3 text-sm" />
        </div>
        <button type="submit" disabled={submitTriage.isPending} className="min-h-[44px] px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold">
          Record Triage Assessment
        </button>
      </form>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (
            !emergencyRequestId
            || resolvedDiversionReason.length < 3
            || (diversionDept === '__OTHER__' && !customDiversionDept.trim())
          ) return;
          submitDiversion.mutate();
        }}
        className="bg-white/[0.03] border border-amber-500/25 rounded-2xl p-6 space-y-4"
      >
        <div className="flex items-center gap-2 text-amber-300">
          <ShieldAlert className="h-4 w-4" />
          <h2 className="text-base font-semibold">Controlled Hospital Diversion Request</h2>
        </div>
        {departments.isLoading && <p className="text-xs text-zinc-400">Loading configured departments…</p>}
        {departments.isError && (
          <p role="alert" className="text-xs text-rose-300">
            {departments.error instanceof Error ? departments.error.message : 'Could not load configured departments. You can enter one manually.'}
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="diversion-reason" className="text-xs font-medium text-zinc-400">Reason for diversion</label>
            <select id="diversion-reason" required value={diversionReason} onChange={(e) => setDiversionReason(e.target.value)} className="input-dark h-11 w-full px-3 text-sm">
              <option value="">Select a reason</option>
              {DIVERSION_REASONS.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
            {diversionReason === 'Other' && (
              <div className="mt-2 space-y-1.5">
                <label htmlFor="custom-diversion-reason" className="text-xs font-medium text-zinc-400">Specify reason</label>
                <input
                  id="custom-diversion-reason"
                  required
                  type="text"
                  value={customDiversionReason}
                  onChange={(e) => setCustomDiversionReason(e.target.value)}
                  className="input-dark h-11 w-full px-3 text-sm"
                />
              </div>
            )}
          </div>
          <div className="space-y-1.5">
            <label htmlFor="diversion-department" className="text-xs font-medium text-zinc-400">Unavailable department (optional)</label>
            <select id="diversion-department" value={diversionDept} onChange={(e) => setDiversionDept(e.target.value)} className="input-dark h-11 w-full px-3 text-sm">
              <option value="">Select a department</option>
              {(departments.data?.items ?? []).map((department) => {
                const name = String(department.name ?? department.code ?? '').trim();
                if (!name) return null;
                const code = String(department.code ?? '').trim();
                return (
                  <option key={String(department._id ?? name)} value={name}>
                    {code && code !== name ? `${name} (${code})` : name}
                  </option>
                );
              })}
              <option value="__OTHER__">Other (specify)</option>
            </select>
            {diversionDept === '__OTHER__' && (
              <div className="mt-2 space-y-1.5">
                <label htmlFor="custom-diversion-department" className="text-xs font-medium text-zinc-400">Specify department</label>
                <input
                  id="custom-diversion-department"
                  required
                  type="text"
                  value={customDiversionDept}
                  onChange={(e) => setCustomDiversionDept(e.target.value)}
                  className="input-dark h-11 w-full px-3 text-sm"
                />
              </div>
            )}
          </div>
        </div>
        {submitDiversion.isError && (
          <p role="alert" className="text-xs text-rose-300">
            {submitDiversion.error instanceof Error ? submitDiversion.error.message : 'Could not submit the diversion request.'}
          </p>
        )}
        <button type="submit" disabled={submitDiversion.isPending || !emergencyRequestId} className="min-h-[44px] px-5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold disabled:opacity-50">
          Notify Dispatch & Request Diversion
        </button>
      </form>

      <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 space-y-3">
        <h2 className="text-base font-semibold text-white">Recent Clinical Triage Records</h2>
        {(triageList.data?.items ?? []).map((t, idx) => (
          <div key={String(t._id ?? idx)} className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <p className="font-semibold text-white">{String(t.clinicianAssignedUrgency)} ({String(t.protocol)})</p>
              <p className="text-zinc-400">By {String(t.assessedByName)} ({String(t.assessedByRole)})</p>
            </div>
            <span className="font-mono text-zinc-400">{t.assessedAt ? new Date(String(t.assessedAt)).toLocaleString() : ''}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
