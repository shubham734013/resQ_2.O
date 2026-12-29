import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Navigation, Radio, RefreshCw, ShieldAlert, UserCheck } from 'lucide-react';
import {
  AdminBadge,
  AdminButton,
  AdminErrorBanner,
  AdminInput,
  AdminLoadingState,
  AdminPage,
  AdminSelect,
} from '../../components/admin/AdminPrimitives';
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
    queryFn: () =>
      adminApi.dispatchJobs(
        statusFilter ? { status: statusFilter as AdminDispatchJob['status'], limit: 50 } : { limit: 50 },
      ),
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
    mutationFn: ({ id, escReason }: { id: string; escReason: string }) =>
      adminApi.escalateDispatchJob(id, escReason),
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
  const activeError =
    retryMutation.error || assignMutation.error || escalateMutation.error;
  const trimmedReason = reason.trim();

  return (
    <AdminPage
      eyebrow="Central Emergency Dispatch"
      title="Emergency Dispatch Centre"
      description="Inspect active dispatch rounds, rank eligible drivers by driving ETA and GPS freshness, and apply manual override or escalation."
      action={
        <div className="flex flex-wrap items-center gap-3">
          <AdminSelect
            aria-label="Filter dispatch jobs"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Dispatch Jobs</option>
            <option value="PENDING">PENDING</option>
            <option value="SEARCHING">SEARCHING</option>
            <option value="OFFERED">OFFERED</option>
            <option value="EXHAUSTED">EXHAUSTED</option>
            <option value="ESCALATED">ESCALATED</option>
            <option value="ACCEPTED">ACCEPTED</option>
            <option value="CANCELLED">CANCELLED</option>
          </AdminSelect>
          <AdminButton
            variant="secondary"
            onClick={() => void jobsQuery.refetch()}
            disabled={jobsQuery.isFetching}
            icon={<RefreshCw className={`h-4 w-4 ${jobsQuery.isFetching ? 'animate-spin' : ''}`} />}
          >
            Refresh
          </AdminButton>
        </div>
      }
    >
      <div className="space-y-6">
        {actionNotice && (
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-5 py-3.5 text-xs font-medium text-emerald-200 backdrop-blur-xl"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            {actionNotice}
          </div>
        )}

        {activeError && (
          <AdminErrorBanner
            message={activeError instanceof Error ? activeError.message : 'Dispatch operation failed.'}
          />
        )}

        {jobsQuery.isError && (
          <AdminErrorBanner
            message={jobsQuery.error instanceof Error ? jobsQuery.error.message : 'Could not load dispatch jobs.'}
            onRetry={() => void jobsQuery.refetch()}
          />
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            {jobsQuery.isLoading ? (
              <AdminLoadingState label="Loading dispatch queue…" />
            ) : jobs.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-10 text-center text-sm text-zinc-400 backdrop-blur-xl">
                <Radio className="mx-auto mb-3 h-7 w-7 text-zinc-400" />
                No dispatch jobs match the current filter.
              </div>
            ) : (
              jobs.map((job) => {
                const isSelected = selectedJob?.id === job.id;
                const canRetry = ['EXHAUSTED', 'ESCALATED'].includes(job.status);
                return (
                  <article
                    key={job.id}
                    className={`rounded-2xl border p-5 backdrop-blur-xl transition-all ${
                      isSelected
                        ? 'border-rose-500/60 bg-rose-500/[0.06] ring-1 ring-rose-500/30'
                        : 'border-white/10 bg-white/[0.03] hover:border-white/20'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-mono text-sm font-bold text-white">
                          {job.requestCode || job.emergencyRequestId}
                        </p>
                        <p className="mt-1 font-mono text-xs text-zinc-400">
                          {job.situationType || job.category} • Gen {job.generation} •{' '}
                          {job.attempts.length} offer{job.attempts.length === 1 ? '' : 's'}
                        </p>
                      </div>
                      <AdminBadge label={job.status} mono />
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2.5">
                      <AdminButton
                        size="sm"
                        variant={isSelected ? 'primary' : 'secondary'}
                        onClick={() => {
                          setSelectedJob(job);
                          setSelectedDriverId('');
                        }}
                      >
                        Inspect Candidates
                      </AdminButton>
                      <AdminButton
                        size="sm"
                        variant="secondary"
                        disabled={retryMutation.isPending || !canRetry}
                        title={canRetry ? 'Re-queue dispatch attempts' : 'Retry is only allowed for EXHAUSTED or ESCALATED jobs'}
                        onClick={() => retryMutation.mutate(job.id)}
                      >
                        Retry Dispatch
                      </AdminButton>
                    </div>
                  </article>
                );
              })
            )}
          </div>

          <div className="lg:col-span-5">
            {selectedJob ? (
              <div className="sticky top-20 space-y-5 rounded-2xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur-xl shadow-2xl">
                <div>
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-rose-400">
                    Dispatch Assignment
                  </p>
                  <h2 className="mt-1 font-mono text-base font-bold text-white">
                    {selectedJob.requestCode || selectedJob.id}
                  </h2>
                  <p className="mt-1 text-xs text-zinc-400">
                    Ranked by driving ETA, GPS freshness, and vehicle inspection readiness.
                  </p>
                </div>

                {candidatesQuery.isLoading ? (
                  <AdminLoadingState label="Ranking candidates…" />
                ) : candidatesQuery.isError ? (
                  <AdminErrorBanner
                    message={
                      candidatesQuery.error instanceof Error
                        ? candidatesQuery.error.message
                        : 'Could not load dispatch candidates.'
                    }
                    onRetry={() => void candidatesQuery.refetch()}
                  />
                ) : candidates.length === 0 ? (
                  <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.07] p-4 text-xs leading-relaxed text-amber-200">
                    No eligible verified drivers currently available. Enter a reason below to escalate this dispatch job.
                  </div>
                ) : (
                  <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
                    {candidates.map((c) => (
                      <label
                        key={c.driverId}
                        className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-xs transition ${
                          selectedDriverId === c.driverId
                            ? 'border-rose-500/70 bg-rose-500/15'
                            : 'border-white/10 bg-white/[0.02] hover:border-white/25 hover:bg-white/[0.05]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="candidateDriver"
                          checked={selectedDriverId === c.driverId}
                          onChange={() => setSelectedDriverId(c.driverId)}
                          className="mt-1 accent-rose-500"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-white">{c.fullName}</p>
                          <p className="mt-0.5 font-mono text-[11px] text-zinc-300">
                            {c.ambulance.registrationNumber} ({c.ambulance.ambulanceType}) • Inspection:{' '}
                            {c.ambulance.inspectionStatus}
                          </p>
                          <p className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-zinc-400">
                            <Navigation className="h-3 w-3 text-rose-400" />
                            {Math.round(c.distanceMeters / 100) / 10} km
                            {c.etaSeconds ? ` • ~${Math.ceil(c.etaSeconds / 60)} min` : ''}
                            {c.gpsAgeSeconds !== null ? ` • GPS ${c.gpsAgeSeconds}s ago` : ''}
                          </p>
                        </div>
                      </label>
                    ))}
                  </div>
                )}

                <div className="space-y-3 border-t border-white/10 pt-4">
                  <label className="block font-mono text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                    Audit Reason (min 5 chars for manual assign, 3 for escalate)
                    <AdminInput
                      type="text"
                      placeholder="e.g. Closest ALS unit confirmed via radio"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      className="mt-2 font-sans"
                    />
                  </label>
                  <div className="flex flex-wrap gap-3">
                    <AdminButton
                      variant="primary"
                      className="flex-1"
                      disabled={!selectedDriverId || trimmedReason.length < 5 || assignMutation.isPending}
                      onClick={() =>
                        assignMutation.mutate({
                          id: selectedJob.id,
                          driverId: selectedDriverId,
                          assignReason: trimmedReason,
                        })
                      }
                      icon={<UserCheck className="h-4 w-4" />}
                    >
                      Manual Assign
                    </AdminButton>
                    <AdminButton
                      variant="amber"
                      disabled={trimmedReason.length < 3 || escalateMutation.isPending}
                      onClick={() =>
                        escalateMutation.mutate({ id: selectedJob.id, escReason: trimmedReason })
                      }
                      icon={<AlertTriangle className="h-4 w-4" />}
                    >
                      Escalate
                    </AdminButton>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-10 text-center text-xs text-zinc-400 backdrop-blur-xl">
                <ShieldAlert className="mx-auto mb-3 h-8 w-8 text-zinc-400" />
                Select a dispatch job to inspect eligible drivers or escalate.
              </div>
            )}
          </div>
        </div>
      </div>
    </AdminPage>
  );
};
