import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Navigation, Radio, RefreshCw, ShieldAlert, UserCheck } from 'lucide-react';
import { adminApi, type AdminDispatchCandidate, type AdminDispatchJob } from '../../services/adminApi';

export const AdminDispatchPage = () => {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [selectedJob, setSelectedJob] = useState<AdminDispatchJob | null>(null);
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [reason, setReason] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  const jobsQuery = useQuery({
    queryKey: ['admin', 'dispatch-jobs', statusFilter],
    queryFn: () => adminApi.dispatchJobs(statusFilter ? { status: statusFilter as AdminDispatchJob['status'], limit: 50 } : { limit: 50 }),
    refetchInterval: 15_000,
  });

  const candidatesQuery = useQuery({
    queryKey: ['admin', 'dispatch-candidates', selectedJob?.id],
    queryFn: () => adminApi.dispatchCandidates(selectedJob!.id),
    enabled: Boolean(selectedJob?.id),
  });

  const refreshAll = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['admin', 'dispatch-jobs'] }),
      qc.invalidateQueries({ queryKey: ['admin', 'dispatch-candidates'] }),
    ]);
  };

  const retryMutation = useMutation({
    mutationFn: (id: string) => adminApi.retryDispatchJob(id),
    onSuccess: async () => {
      setActionNotice('Dispatch job re-queued for eligible drivers.');
      await refreshAll();
    },
  });

  const escalateMutation = useMutation({
    mutationFn: ({ id, escReason }: { id: string; escReason: string }) => adminApi.escalateDispatchJob(id, escReason),
    onSuccess: async () => {
      setReason('');
      setActionNotice('Dispatch job escalated to operations command.');
      await refreshAll();
    },
  });

  const assignMutation = useMutation({
    mutationFn: ({ id, driverId, assignReason }: { id: string; driverId: string; assignReason: string }) =>
      adminApi.manualAssignDispatchJob(id, driverId, assignReason),
    onSuccess: async () => {
      setReason('');
      setSelectedDriverId('');
      setActionNotice('Driver manually assigned to dispatch job.');
      await refreshAll();
    },
  });

  const jobs = jobsQuery.data ?? [];
  const candidates: AdminDispatchCandidate[] = candidatesQuery.data?.candidates ?? [];

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="mb-1 inline-flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
            <Radio className="h-3.5 w-3.5" />
            <span>Central Emergency Dispatch</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-950">Emergency Dispatch Centre</h1>
          <p className="text-xs text-slate-600">Select eligible verified drivers by GPS freshness, ETA, and inspection readiness.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter dispatch jobs"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800"
          >
            <option value="">All Dispatch Jobs</option>
            <option value="PENDING">PENDING</option>
            <option value="SEARCHING">SEARCHING</option>
            <option value="OFFERED">OFFERED</option>
            <option value="EXHAUSTED">EXHAUSTED</option>
            <option value="ESCALATED">ESCALATED</option>
            <option value="ACCEPTED">ACCEPTED</option>
          </select>
          <button
            type="button"
            onClick={() => void jobsQuery.refetch()}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        </div>
      </div>

      {actionNotice && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {actionNotice}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          {jobsQuery.isLoading ? (
            <div className="h-40 animate-pulse rounded-2xl bg-slate-200" />
          ) : jobs.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No dispatch jobs match the current filter.
            </div>
          ) : (
            jobs.map((job) => (
              <article
                key={job.id}
                className={`rounded-2xl border bg-white p-4 shadow-xs transition ${
                  selectedJob?.id === job.id ? 'border-rose-500 ring-2 ring-rose-500/20' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-sm font-bold text-slate-950">{job.requestCode || job.emergencyRequestId}</p>
                    <p className="text-xs text-slate-600">{job.situationType || job.category} • Gen {job.generation}</p>
                  </div>
                  <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-800">
                    {job.status}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedJob(job);
                      setSelectedDriverId('');
                    }}
                    className="min-h-11 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Inspect Candidates
                  </button>
                  <button
                    type="button"
                    disabled={retryMutation.isPending}
                    onClick={() => retryMutation.mutate(job.id)}
                    className="min-h-11 rounded-xl border border-slate-200 px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    Retry Dispatch
                  </button>
                </div>
              </article>
            ))
          )}
        </div>

        <div className="lg:col-span-5">
          {selectedJob ? (
            <div className="sticky top-6 space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div>
                <h2 className="text-base font-bold text-slate-950">Eligible Drivers for {selectedJob.requestCode || selectedJob.id}</h2>
                <p className="text-xs text-slate-500">Ranked by driving ETA, GPS freshness, and vehicle inspection readiness.</p>
              </div>

              {candidatesQuery.isLoading ? (
                <div className="h-32 animate-pulse rounded-xl bg-slate-100" />
              ) : candidates.length === 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                  No eligible verified drivers currently available. You can escalate this dispatch job below.
                </div>
              ) : (
                <div className="max-h-64 space-y-2 overflow-y-auto">
                  {candidates.map((c) => (
                    <label
                      key={c.driverId}
                      className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-xs ${
                        selectedDriverId === c.driverId ? 'border-rose-500 bg-rose-50/50' : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="candidateDriver"
                        checked={selectedDriverId === c.driverId}
                        onChange={() => setSelectedDriverId(c.driverId)}
                        className="mt-1 accent-rose-600"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-slate-950">{c.fullName}</p>
                        <p className="text-slate-600">
                          {c.ambulance.registrationNumber} ({c.ambulance.ambulanceType}) • Inspection: {c.ambulance.inspectionStatus}
                        </p>
                        <p className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
                          <Navigation className="h-3 w-3" />
                          {Math.round(c.distanceMeters / 100) / 10} km
                          {c.etaSeconds ? ` • ~${Math.ceil(c.etaSeconds / 60)} min` : ''}
                          {c.gpsAgeSeconds !== null ? ` • GPS ${c.gpsAgeSeconds}s ago` : ''}
                        </p>
                      </div>
                    </label>
                  ))}
                </div>
              )}

              <div className="space-y-2 border-t border-slate-100 pt-3">
                <label className="block text-xs font-medium text-slate-700">
                  Mandatory Reason for Manual Assignment / Escalation
                  <input
                    type="text"
                    placeholder="e.g. Closest ALS unit confirmed via radio"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="mt-1 h-11 w-full rounded-xl border border-slate-200 px-3 text-xs"
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!selectedDriverId || reason.trim().length < 3 || assignMutation.isPending}
                    onClick={() => assignMutation.mutate({ id: selectedJob.id, driverId: selectedDriverId, assignReason: reason.trim() })}
                    className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    <UserCheck className="h-4 w-4" />
                    Manual Assign
                  </button>
                  <button
                    type="button"
                    disabled={reason.trim().length < 3 || escalateMutation.isPending}
                    onClick={() => escalateMutation.mutate({ id: selectedJob.id, escReason: reason.trim() })}
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                  >
                    <AlertTriangle className="h-4 w-4" />
                    Escalate
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
              <ShieldAlert className="mx-auto mb-2 h-8 w-8 text-slate-400" />
              Select a dispatch job to inspect eligible drivers or escalate.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
