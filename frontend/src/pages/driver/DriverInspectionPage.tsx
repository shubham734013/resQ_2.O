import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ClipboardCheck, ShieldAlert } from 'lucide-react';
import { ambulanceDriverApi } from '../../services/ambulanceDriverApi';

const DEFAULT_CHECKLIST = [
  { key: 'fuelAvailability', label: 'Fuel availability', safetyCritical: true },
  { key: 'tyresAndBrakes', label: 'Tyres and brakes', safetyCritical: true },
  { key: 'vehicleCondition', label: 'Overall vehicle condition', safetyCritical: true },
  { key: 'lightsAndSiren', label: 'Emergency lights and siren', safetyCritical: true },
  { key: 'communicationEquipment', label: 'Communication equipment', safetyCritical: true },
  { key: 'oxygenAvailability', label: 'Oxygen cylinder availability & pressure', safetyCritical: true },
  { key: 'equipmentReadiness', label: 'Medical equipment readiness', safetyCritical: true },
  { key: 'crewAvailability', label: 'Required crew availability', safetyCritical: false },
  { key: 'ambulanceCleanliness', label: 'Ambulance cleanliness & sanitization', safetyCritical: false },
  { key: 'vehicleDocuments', label: 'Vehicle documents & insurance valid', safetyCritical: false },
];

export const DriverInspectionPage = () => {
  const qc = useQueryClient();
  const [inspectionType, setInspectionType] = useState<'PRE_DUTY' | 'POST_TRIP' | 'PERIODIC'>('PRE_DUTY');
  const [checks, setChecks] = useState<Record<string, { passed: boolean; notes: string }>>(() =>
    Object.fromEntries(DEFAULT_CHECKLIST.map((item) => [item.key, { passed: true, notes: '' }])),
  );
  const [fuelLevelPercent, setFuelLevelPercent] = useState('85');
  const [odometerKm, setOdometerKm] = useState('');
  const [issueSummary, setIssueSummary] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const inspections = useQuery({
    queryKey: ['ambulance-driver', 'inspections'],
    queryFn: ambulanceDriverApi.getInspections,
  });

  const submit = useMutation({
    mutationFn: () =>
      ambulanceDriverApi.submitInspection({
        inspectionType,
        items: DEFAULT_CHECKLIST.map((item) => ({
          key: item.key,
          label: item.label,
          passed: checks[item.key]?.passed ?? true,
          safetyCritical: item.safetyCritical,
          ...(checks[item.key]?.notes?.trim() ? { notes: checks[item.key].notes.trim() } : {}),
        })),
        ...(fuelLevelPercent ? { fuelLevelPercent: Number(fuelLevelPercent) } : {}),
        ...(odometerKm ? { odometerKm: Number(odometerKm) } : {}),
        ...(issueSummary.trim() ? { issueSummary: issueSummary.trim() } : {}),
        ...(photoUrl.trim() ? { photoUrls: [photoUrl.trim()] } : {}),
      }),
    onSuccess: async (data) => {
      await qc.invalidateQueries({ queryKey: ['ambulance-driver'] });
      const blocked = Boolean((data as { blocksDispatch?: boolean }).blocksDispatch);
      setFeedback({
        type: blocked ? 'error' : 'success',
        text: blocked
          ? 'Safety-critical defect reported. Dispatch is blocked and administrators have been notified.'
          : 'Vehicle inspection submitted and ambulance marked ready.',
      });
    },
    onError: (err) => {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to submit inspection.' });
    },
  });

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full space-y-6 font-sans">
      <div>
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs font-mono mb-2">
          <ClipboardCheck className="h-3.5 w-3.5" />
          <span>Vehicle Readiness</span>
        </div>
        <h1 className="text-2xl md:text-3xl font-light text-zinc-100 tracking-tight">Pre-Duty & Post-Trip Inspection</h1>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl border p-4 flex items-center gap-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
              : 'border-rose-500/25 bg-rose-500/10 text-rose-300'
          }`}
        >
          {feedback.type === 'success' ? <CheckCircle2 className="h-5 w-5 shrink-0" /> : <ShieldAlert className="h-5 w-5 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit.mutate();
        }}
        className="bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-6 space-y-6"
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="driver-inspection-type" className="block text-xs text-zinc-400 uppercase tracking-wider mb-2">Inspection Type</label>
            <select
              id="driver-inspection-type"
              value={inspectionType}
              onChange={(e) => setInspectionType(e.target.value as 'PRE_DUTY' | 'POST_TRIP' | 'PERIODIC')}
              className="input-dark h-11 w-full px-3 text-sm"
            >
              <option value="PRE_DUTY">Pre-Duty Check</option>
              <option value="POST_TRIP">Post-Trip Turnover</option>
              <option value="PERIODIC">Periodic Audit</option>
            </select>
          </div>
          <div>
            <label htmlFor="driver-fuel-level" className="block text-xs text-zinc-400 uppercase tracking-wider mb-2">Fuel Level (%)</label>
            <input
              id="driver-fuel-level"
              type="number"
              min={0}
              max={100}
              value={fuelLevelPercent}
              onChange={(e) => setFuelLevelPercent(e.target.value)}
              className="input-dark h-11 w-full px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="driver-odometer" className="block text-xs text-zinc-400 uppercase tracking-wider mb-2">Odometer (km)</label>
            <input
              id="driver-odometer"
              type="number"
              min={0}
              placeholder="Optional"
              value={odometerKm}
              onChange={(e) => setOdometerKm(e.target.value)}
              className="input-dark h-11 w-full px-3 text-sm"
            />
          </div>
        </div>

        <div className="space-y-3">
          {DEFAULT_CHECKLIST.map((item) => {
            const state = checks[item.key] ?? { passed: true, notes: '' };
            return (
              <div key={item.key} className="rounded-xl border border-white/10 bg-white/[0.02] p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-zinc-100">{item.label}</span>
                    {item.safetyCritical && (
                      <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/20">
                        Safety Critical
                      </span>
                    )}
                  </div>
                  {!state.passed && (
                    <input
                      aria-label={`Defect details for ${item.label}`}
                      type="text"
                      placeholder="Describe defect or issue..."
                      value={state.notes}
                      onChange={(e) =>
                        setChecks((prev) => ({
                          ...prev,
                          [item.key]: { ...state, notes: e.target.value },
                        }))
                      }
                      className="input-dark h-9 w-full sm:w-80 px-3 text-xs mt-1"
                    />
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setChecks((prev) => ({ ...prev, [item.key]: { ...state, passed: true } }))}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                      state.passed
                        ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                        : 'bg-white/[0.02] border-white/10 text-zinc-400'
                    }`}
                  >
                    Pass
                  </button>
                  <button
                    type="button"
                    onClick={() => setChecks((prev) => ({ ...prev, [item.key]: { ...state, passed: false } }))}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                      !state.passed
                        ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                        : 'bg-white/[0.02] border-white/10 text-zinc-400'
                    }`}
                  >
                    Issue
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="driver-issue-summary" className="block text-xs text-zinc-400 uppercase tracking-wider mb-2">Issue Summary</label>
            <input
              id="driver-issue-summary"
              type="text"
              placeholder="Optional summary if any defect is found"
              value={issueSummary}
              onChange={(e) => setIssueSummary(e.target.value)}
              className="input-dark h-11 w-full px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="driver-photo-url" className="block text-xs text-zinc-400 uppercase tracking-wider mb-2">Defect Photo URL</label>
            <input
              id="driver-photo-url"
              type="text"
              placeholder="Optional evidence photo URL"
              value={photoUrl}
              onChange={(e) => setPhotoUrl(e.target.value)}
              className="input-dark h-11 w-full px-3 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submit.isPending}
          className="h-12 px-6 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-rose-500 to-rose-600 hover:from-rose-600 hover:to-rose-700 disabled:opacity-50"
        >
          {submit.isPending ? 'Submitting Inspection…' : 'Submit Vehicle Inspection'}
        </button>
      </form>

      <div className="bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-zinc-100">Recent Inspection History</h2>
        {inspections.isLoading ? (
          <p className="text-xs text-zinc-400">Loading inspections…</p>
        ) : (inspections.data?.items ?? []).length === 0 ? (
          <p className="text-xs text-zinc-400">No inspections recorded yet.</p>
        ) : (
          <div className="space-y-2.5">
            {(inspections.data?.items ?? []).map((item, idx) => (
              <div key={String(item._id ?? idx)} className="rounded-xl border border-white/10 bg-white/[0.02] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-zinc-100">
                    {String(item.inspectionType ?? 'PRE_DUTY').replace('_', ' ')}
                  </p>
                  <p className="text-xs text-zinc-400">
                    {item.createdAt ? new Date(String(item.createdAt)).toLocaleString() : ''}
                    {item.issueSummary ? ` • ${String(item.issueSummary)}` : ''}
                  </p>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-mono border ${
                    item.blocksDispatch
                      ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                      : item.overallPassed
                        ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                        : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                  }`}
                >
                  {item.blocksDispatch ? 'DISPATCH BLOCKED' : item.overallPassed ? 'PASSED' : 'MINOR ISSUE'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
