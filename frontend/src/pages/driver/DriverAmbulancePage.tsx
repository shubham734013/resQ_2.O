import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ShieldCheck, Truck, Wrench } from 'lucide-react';
import { ambulanceDriverApi } from '../../services/ambulanceDriverApi';

const READINESS_OPTIONS = ['AVAILABLE', 'CLEANING', 'RESTOCKING', 'REFUELING', 'MAINTENANCE', 'UNAVAILABLE'] as const;
const LOG_TYPES = ['FUEL', 'CLEANING', 'RESTOCKING', 'MAINTENANCE', 'DEFECT', 'EQUIPMENT'] as const;

export const DriverAmbulancePage = () => {
  const qc = useQueryClient();
  const [logType, setLogType] = useState<(typeof LOG_TYPES)[number]>('FUEL');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [fuelLevel, setFuelLevel] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const overview = useQuery({
    queryKey: ['ambulance-driver', 'ambulance-overview'],
    queryFn: ambulanceDriverApi.getAmbulanceOverview,
  });

  const readinessMutation = useMutation({
    mutationFn: (status: string) => ambulanceDriverApi.updateReadiness({ status }),
    onSuccess: async (res) => {
      setErrorMsg(null);
      setFeedback(`Vehicle readiness updated to ${res.ambulanceStatus}.`);
      await qc.invalidateQueries({ queryKey: ['ambulance-driver'] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update vehicle readiness.');
    },
  });

  const logMutation = useMutation({
    mutationFn: () =>
      ambulanceDriverApi.createAmbulanceLog({
        logType,
        title: title.trim(),
        ...(details.trim() ? { details: details.trim() } : {}),
        ...(fuelLevel ? { fuelLevelPercent: Number(fuelLevel) } : {}),
      }),
    onSuccess: async () => {
      setErrorMsg(null);
      setFeedback('Ambulance log recorded.');
      setTitle('');
      setDetails('');
      await qc.invalidateQueries({ queryKey: ['ambulance-driver'] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save ambulance log.');
    },
  });

  const amb = overview.data?.ambulance;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full space-y-6 font-sans">
      <div>
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs font-mono mb-2">
          <Truck className="h-3.5 w-3.5" />
          <span>Fleet & Equipment</span>
        </div>
        <h1 className="text-2xl md:text-3xl font-light text-zinc-100 tracking-tight">Assigned Ambulance & Equipment</h1>
      </div>

      {feedback && (
        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-2xl border border-rose-500/20 bg-rose-500/10 p-4 text-xs text-rose-300">
          {errorMsg}
        </div>
      )}

      <div className="bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-6 space-y-5">
        {amb ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-zinc-100">{String(amb.vehicleNumber ?? 'Ambulance')}</h2>
                <p className="text-xs font-mono text-zinc-400">
                  Reg: {String(amb.registrationNumber ?? 'N/A')} • Type: {String(amb.ambulanceType ?? 'ALS')}
                </p>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-mono bg-white/[0.06] border border-white/15 text-zinc-100">
                Status: {String(amb.currentStatus ?? 'OFFLINE')}
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-3 text-xs">
              <div className="rounded-xl bg-white/[0.02] border border-white/10 p-3">
                <p className="text-zinc-400">Fuel Level</p>
                <p className="text-sm font-semibold text-zinc-100 mt-1">
                  {typeof amb.fuelLevelPercent === 'number' ? `${amb.fuelLevelPercent}%` : 'Not logged'}
                </p>
              </div>
              <div className="rounded-xl bg-white/[0.02] border border-white/10 p-3">
                <p className="text-zinc-400">Last Inspection</p>
                <p className="text-sm font-semibold text-zinc-100 mt-1">
                  {amb.lastInspectionPassed === false ? 'Defect Blocking' : amb.lastInspectionAt ? 'Passed' : 'Pending'}
                </p>
              </div>
              <div className="rounded-xl bg-white/[0.02] border border-white/10 p-3">
                <p className="text-zinc-400">Capabilities</p>
                <p className="text-sm font-semibold text-zinc-100 mt-1">
                  {Array.isArray(amb.capabilities) && amb.capabilities.length > 0 ? amb.capabilities.join(', ') : 'Standard Emergency'}
                </p>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2.5">Update Vehicle Readiness</p>
              <div className="flex flex-wrap gap-2">
                {READINESS_OPTIONS.map((status) => (
                  <button
                    key={status}
                    type="button"
                    disabled={readinessMutation.isPending}
                    onClick={() => readinessMutation.mutate(status)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold border transition ${
                      amb.currentStatus === status
                        ? 'bg-rose-500/20 border-rose-500/40 text-rose-200'
                        : 'bg-white/[0.03] border-white/10 text-zinc-300 hover:bg-white/[0.06]'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : (
          <p className="text-sm text-zinc-400">No ambulance is currently assigned to your account.</p>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          logMutation.mutate();
        }}
        className="bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-6 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Wrench className="h-4 w-4 text-rose-400" />
          <h2 className="text-base font-semibold text-zinc-100">Log Fuel, Cleaning, Restocking or Equipment Check</h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <select aria-label="Log entry type" value={logType} onChange={(e) => setLogType(e.target.value as (typeof LOG_TYPES)[number])} className="input-dark h-11 px-3 text-sm">
            {LOG_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <input
            required
            aria-label="Log entry title"
            type="text"
            placeholder="Title (e.g., Full diesel refill / Oxygen restocked)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="input-dark h-11 px-3 text-sm"
          />
          <input
            aria-label="Fuel level percentage"
            type="number"
            min={0}
            max={100}
            placeholder="Fuel % (optional)"
            value={fuelLevel}
            onChange={(e) => setFuelLevel(e.target.value)}
            className="input-dark h-11 px-3 text-sm"
          />
        </div>
        <input
          aria-label="Log entry details or defect notes"
          type="text"
          placeholder="Notes / batch expiry / defect details"
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          className="input-dark h-11 w-full px-3 text-sm"
        />
        <button
          type="submit"
          disabled={logMutation.isPending || !title.trim()}
          className="h-11 px-5 rounded-xl text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50"
        >
          {logMutation.isPending ? 'Saving…' : 'Record Log Entry'}
        </button>
      </form>

      <div className="bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-6 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          <h2 className="text-base font-semibold text-zinc-100">Equipment, Fuel & Maintenance History</h2>
        </div>
        {(overview.data?.logs ?? []).length === 0 ? (
          <p className="text-xs text-zinc-400">No vehicle logs recorded yet.</p>
        ) : (
          <div className="space-y-2">
            {(overview.data?.logs ?? []).map((log, idx) => (
              <div key={String(log._id ?? idx)} className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-zinc-100">
                    <span className="text-xs font-mono text-rose-300 mr-2">[{String(log.logType)}]</span>
                    {String(log.title)}
                  </p>
                  {log.details ? <p className="text-xs text-zinc-400 mt-0.5">{String(log.details)}</p> : null}
                </div>
                <span className="text-xs text-zinc-400 font-mono">
                  {log.createdAt ? new Date(String(log.createdAt)).toLocaleDateString() : ''}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
