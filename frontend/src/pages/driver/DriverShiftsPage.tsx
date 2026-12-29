import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, Coffee, PlayCircle } from 'lucide-react';
import { ambulanceDriverApi } from '../../services/ambulanceDriverApi';

export const DriverShiftsPage = () => {
  const qc = useQueryClient();
  const [reason, setReason] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const statusQuery = useQuery({
    queryKey: ['ambulance-driver', 'status'],
    queryFn: ambulanceDriverApi.getStatus,
  });

  const shiftsQuery = useQuery({
    queryKey: ['ambulance-driver', 'shifts'],
    queryFn: ambulanceDriverApi.getShifts,
  });

  const breakMutation = useMutation({
    mutationFn: (onBreak: boolean) => ambulanceDriverApi.toggleBreak({ onBreak, ...(reason.trim() ? { reason: reason.trim() } : {}) }),
    onSuccess: async () => {
      setErrorMsg(null);
      setReason('');
      await qc.invalidateQueries({ queryKey: ['ambulance-driver'] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update break status.');
    },
  });

  const isOnBreak = (statusQuery.data?.status as string) === 'ON_BREAK';
  const isOnline = statusQuery.data?.status === 'ONLINE';

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full space-y-6 font-sans">
      <div>
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs font-mono mb-2">
          <Clock className="h-3.5 w-3.5" />
          <span>Duty & Breaks</span>
        </div>
        <h1 className="text-2xl md:text-3xl font-light text-zinc-100 tracking-tight">Shift & Break Management</h1>
      </div>

      {errorMsg && (
        <div className="rounded-2xl border border-rose-500/20 bg-rose-500/10 p-4 text-xs text-rose-300">{errorMsg}</div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5">
          <p className="text-xs text-zinc-400">Current Status</p>
          <p className="text-xl font-semibold text-zinc-100 mt-1">{statusQuery.data?.status ?? 'OFFLINE'}</p>
        </div>
        <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5">
          <p className="text-xs text-zinc-400">Active Shift</p>
          <p className="text-xl font-semibold text-zinc-100 mt-1">
            {shiftsQuery.data?.activeShift ? 'In Progress' : 'No Active Shift'}
          </p>
        </div>
        <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5">
          <p className="text-xs text-zinc-400">Completed Duty Hours</p>
          <p className="text-xl font-semibold text-zinc-100 mt-1">{shiftsQuery.data?.totalCompletedHours ?? 0} hrs</p>
        </div>
      </div>

      {(isOnline || isOnBreak) && (
        <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-zinc-100">Break Controls</h2>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              aria-label="Break reason"
              type="text"
              placeholder="Break reason (optional, e.g. Meal break)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="input-dark h-11 flex-1 px-3 text-sm"
            />
            {isOnBreak ? (
              <button
                type="button"
                disabled={breakMutation.isPending}
                onClick={() => breakMutation.mutate(false)}
                className="h-11 px-5 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 inline-flex items-center gap-2"
              >
                <PlayCircle className="h-4 w-4" />
                Resume Duty
              </button>
            ) : (
              <button
                type="button"
                disabled={breakMutation.isPending}
                onClick={() => breakMutation.mutate(true)}
                className="h-11 px-5 rounded-xl text-sm font-semibold text-white bg-amber-600 hover:bg-amber-700 inline-flex items-center gap-2"
              >
                <Coffee className="h-4 w-4" />
                Start Break
              </button>
            )}
          </div>
        </div>
      )}

      <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 space-y-3">
        <h2 className="text-base font-semibold text-zinc-100">Shift History</h2>
        {(shiftsQuery.data?.shifts ?? []).length === 0 ? (
          <p className="text-xs text-zinc-400">No shift history recorded yet. Start duty from the dashboard to begin a shift.</p>
        ) : (
          <div className="space-y-2.5">
            {(shiftsQuery.data?.shifts ?? []).map((shift, idx) => (
              <div key={String(shift._id ?? idx)} className="rounded-xl border border-white/10 bg-white/[0.02] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-zinc-100">
                    Started {shift.startedAt ? new Date(String(shift.startedAt)).toLocaleString() : ''}
                  </p>
                  <p className="text-xs text-zinc-400">
                    {shift.endedAt ? `Ended ${new Date(String(shift.endedAt)).toLocaleString()}` : 'Currently Active'}
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-mono border border-white/15 text-zinc-200">
                  {typeof shift.durationSeconds === 'number'
                    ? `${(shift.durationSeconds / 3600).toFixed(2)} hrs`
                    : String(shift.status ?? 'ACTIVE')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
