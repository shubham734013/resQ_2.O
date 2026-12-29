import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertOctagon, CheckCircle2, PhoneCall, ShieldAlert } from 'lucide-react';
import { ambulanceDriverApi } from '../../services/ambulanceDriverApi';

const INCIDENT_CATEGORIES = [
  { value: 'VEHICLE_BREAKDOWN', label: 'Vehicle Breakdown' },
  { value: 'ROAD_ACCIDENT', label: 'Road Accident' },
  { value: 'SAFETY_THREAT', label: 'Driver Safety Threat' },
  { value: 'BACKUP_AMBULANCE', label: 'Additional Ambulance Required' },
  { value: 'ADDITIONAL_CREW', label: 'Additional Crew Required' },
  { value: 'POLICE_ASSISTANCE', label: 'Authorized Police Assistance' },
] as const;

export const DriverIncidentsPage = () => {
  const qc = useQueryClient();
  const [category, setCategory] = useState<string>('VEHICLE_BREAKDOWN');
  const [description, setDescription] = useState('');
  const [requestReassignment, setRequestReassignment] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const incidents = useQuery({
    queryKey: ['ambulance-driver', 'incidents'],
    queryFn: ambulanceDriverApi.getIncidents,
    refetchInterval: 10000,
  });

  const submit = useMutation({
    mutationFn: () =>
      ambulanceDriverApi.reportIncident({
        category,
        severity: 'CRITICAL',
        description: description.trim() || undefined,
        requestReassignment,
      }),
    onSuccess: async () => {
      setErrorMsg(null);
      setFeedback('Emergency SOS / incident alert sent to dispatch control and administrators.');
      setDescription('');
      await qc.invalidateQueries({ queryKey: ['ambulance-driver'] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Could not submit SOS alert.');
    },
  });

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full space-y-6 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs font-mono mb-2">
            <AlertOctagon className="h-3.5 w-3.5" />
            <span>Driver SOS & Breakdown</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-light text-zinc-100 tracking-tight">Emergency Assistance & Incidents</h1>
        </div>
        <a
          href="tel:108"
          className="h-11 px-4 rounded-xl bg-white/[0.06] border border-white/15 text-zinc-100 text-xs font-semibold inline-flex items-center gap-2 hover:bg-white/[0.1]"
        >
          <PhoneCall className="h-4 w-4 text-rose-400" />
          Call Dispatch Control (108)
        </a>
      </div>

      {feedback && (
        <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-2xl border border-rose-500/25 bg-rose-500/10 p-4 text-xs text-rose-300">{errorMsg}</div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit.mutate();
        }}
        className="bg-white/[0.03] backdrop-blur-xl border border-rose-500/25 rounded-2xl p-6 space-y-4"
      >
        <div className="flex items-center gap-2 text-rose-300">
          <ShieldAlert className="h-5 w-5" />
          <h2 className="text-base font-semibold">Trigger Driver SOS / Breakdown Alert</h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="incident-category" className="block text-xs text-zinc-400 uppercase tracking-wider mb-2">Incident Category</label>
            <select id="incident-category" value={category} onChange={(e) => setCategory(e.target.value)} className="input-dark h-11 w-full px-3 text-sm">
              {INCIDENT_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-3 pt-6 text-sm text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={requestReassignment}
              onChange={(e) => setRequestReassignment(e.target.checked)}
              className="h-4 w-4 accent-rose-600"
            />
            Request immediate trip reassignment / backup ambulance
          </label>
        </div>

        <textarea
          aria-label="Incident description"
          rows={3}
          placeholder="Describe location hazards, mechanical issue, or required support..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="input-dark w-full p-3 text-sm"
        />

        <button
          type="submit"
          disabled={submit.isPending}
          className="h-12 px-6 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-rose-600 to-red-700 hover:from-rose-700 hover:to-red-800 disabled:opacity-50"
        >
          {submit.isPending ? 'Broadcasting SOS…' : 'Send SOS Alert to Dispatch'}
        </button>
      </form>

      <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 space-y-3">
        <h2 className="text-base font-semibold text-zinc-100">Reported Incidents</h2>
        {(incidents.data?.items ?? []).length === 0 ? (
          <p className="text-xs text-zinc-400">No incidents reported.</p>
        ) : (
          <div className="space-y-2.5">
            {(incidents.data?.items ?? []).map((inc, idx) => (
              <div key={String(inc._id ?? idx)} className="rounded-xl border border-white/10 bg-white/[0.02] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-zinc-100">{String(inc.category).replace(/_/g, ' ')}</p>
                  {inc.description ? <p className="text-xs text-zinc-400 mt-0.5">{String(inc.description)}</p> : null}
                  <p className="text-[11px] text-zinc-400 mt-1">
                    GPS: {String(inc.locationFreshness ?? 'UNAVAILABLE')} • {inc.createdAt ? new Date(String(inc.createdAt)).toLocaleString() : ''}
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-mono border border-white/15 text-zinc-200">
                  {String(inc.status ?? 'OPEN')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
