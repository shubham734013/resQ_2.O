import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Shield, RefreshCw, ChevronLeft, ChevronRight, Clock, FileText, ChevronRight as ArrowRight } from 'lucide-react';
import {
  AdminBadge,
  AdminButton,
  AdminDetailModal,
  AdminErrorBanner,
  AdminLoadingState,
  AdminPage,
  AdminSelect,
  DetailRow,
} from '../../components/admin/AdminPrimitives';
import { adminApi, type AdminAuditLogItem } from '../../services/adminApi';

const plainLabel = (value: string) =>
  value.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());

export const AdminAuditLogsPage = () => {
  const [page, setPage] = useState(1);
  const [entityType, setEntityType] = useState('');
  const [actorRole, setActorRole] = useState('');
  const [selectedLog, setSelectedLog] = useState<AdminAuditLogItem | null>(null);

  const query = useQuery({
    queryKey: ['admin-audit-logs', page, entityType, actorRole],
    queryFn: () =>
      adminApi.auditLogs({
        page,
        limit: 25,
        entityType: entityType || undefined,
        actorRole: actorRole || undefined,
      }),
  });

  const items = query.data?.items ?? [];
  const pagination = query.data?.pagination;

  return (
    <AdminPage
      eyebrow="Governance Ledger"
      title="System Audit Log"
      description="Immutable record of governance actions and change history across ResQ. Select any card to inspect complete details."
      action={
        <AdminButton
          variant="secondary"
          size="sm"
          icon={<RefreshCw className={`h-3.5 w-3.5 ${query.isFetching ? 'animate-spin' : ''}`} />}
          onClick={() => void query.refetch()}
          disabled={query.isFetching}
        >
          Refresh
        </AdminButton>
      }
    >
      <div className="space-y-6">
        {/* Filters */}
        <div className="flex flex-wrap gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-xl">
          <AdminSelect
            aria-label="Filter by entity type"
            value={entityType}
            onChange={(e) => {
              setEntityType(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All entity kinds</option>
            <option value="USER">User</option>
            <option value="HOSPITAL">Hospital</option>
            <option value="AMBULANCE_PROVIDER">Ambulance provider</option>
            <option value="AMBULANCE_DRIVER">Ambulance driver</option>
            <option value="AMBULANCE">Ambulance</option>
            <option value="EMERGENCY_REQUEST">Emergency request</option>
            <option value="EMERGENCY">Emergency intervention</option>
            <option value="ADMIN_ACCOUNT">Admin account</option>
            <option value="PLATFORM_SETTINGS">Platform settings</option>
            <option value="FEATURE_FLAG">Feature flag</option>
            <option value="SERVICE_ZONE">Service zone</option>
            <option value="SUPPORT_TICKET">Support ticket</option>
            <option value="NOTIFICATION_BROADCAST">Notification broadcast</option>
          </AdminSelect>
          <AdminSelect
            aria-label="Filter by actor role"
            value={actorRole}
            onChange={(e) => {
              setActorRole(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All roles</option>
            <option value="ADMIN">Admin</option>
            <option value="SYSTEM">System</option>
            <option value="HOSPITAL">Hospital</option>
            <option value="AMBULANCE_DRIVER">Ambulance driver</option>
          </AdminSelect>
        </div>

        {query.isError && (
          <AdminErrorBanner
            message={query.error instanceof Error ? query.error.message : 'Could not load audit logs.'}
            onRetry={() => void query.refetch()}
          />
        )}

        {query.isLoading ? (
          <AdminLoadingState label="Loading audit history…" />
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-12 text-center backdrop-blur-xl">
            <Shield className="mx-auto mb-3 h-8 w-8 text-zinc-400" />
            <p className="text-sm font-semibold text-zinc-200">No audit records match these filters.</p>
            <p className="mt-1 text-xs text-zinc-400">Governance and status changes will appear here.</p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {items.map((log) => (
              <button
                key={log.id}
                type="button"
                onClick={() => setSelectedLog(log)}
                className="group flex w-full cursor-pointer flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-left backdrop-blur-xl transition-all duration-150 hover:border-rose-500/40 hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/50"
              >
                <div className="flex w-full items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <AdminBadge label={plainLabel(log.actorRole)} tone="amber" />
                      <span className="rounded-md border border-white/10 bg-white/[0.05] px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-300">
                        {plainLabel(log.entityType)}
                      </span>
                    </div>
                    <h2 className="mt-3 truncate text-sm font-semibold text-white group-hover:text-rose-200">
                      {plainLabel(log.action)}
                    </h2>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-rose-400" />
                </div>

                <div className="w-full space-y-1.5 border-t border-white/[0.08] pt-3 text-xs text-zinc-400">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px]">
                      <Clock className="h-3.5 w-3.5 text-zinc-400" />
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-amber-300/90">
                      #{log.entityId.slice(-8)}
                    </span>
                  </div>
                  {log.reason && (
                    <p className="truncate text-xs text-zinc-300">
                      <span className="font-semibold text-zinc-400">Reason:</span> {log.reason}
                    </p>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}

        {pagination && pagination.totalPages > 1 && (
          <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-3.5 backdrop-blur-xl">
            <p className="font-mono text-xs font-medium text-zinc-400">
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} items)
            </p>
            <div className="flex gap-2">
              <AdminButton
                size="sm"
                variant="secondary"
                disabled={page <= 1}
                icon={<ChevronLeft className="h-3.5 w-3.5" />}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Back
              </AdminButton>
              <AdminButton
                size="sm"
                variant="secondary"
                disabled={page >= pagination.totalPages}
                icon={<ChevronRight className="h-3.5 w-3.5" />}
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
              >
                Next
              </AdminButton>
            </div>
          </div>
        )}

        <AdminDetailModal
          open={Boolean(selectedLog)}
          title={selectedLog ? plainLabel(selectedLog.action) : 'Audit log details'}
          subtitle={selectedLog ? `Log ID: ${selectedLog.id}` : undefined}
          onClose={() => setSelectedLog(null)}
          footer={
            <AdminButton size="sm" variant="secondary" onClick={() => setSelectedLog(null)}>
              Close
            </AdminButton>
          }
        >
          {selectedLog && (
            <div className="space-y-4">
              <dl className="grid gap-3 sm:grid-cols-2">
                <DetailRow
                  label="Timestamp"
                  value={<span className="font-mono text-xs">{new Date(selectedLog.createdAt).toLocaleString()}</span>}
                />
                <DetailRow label="Actor Role" value={plainLabel(selectedLog.actorRole)} />
                <DetailRow
                  label="Actor ID"
                  value={<span className="font-mono text-xs">{selectedLog.actorId ?? '—'}</span>}
                />
                <DetailRow label="Action" value={plainLabel(selectedLog.action)} />
                <DetailRow label="Entity Type" value={plainLabel(selectedLog.entityType)} />
                <DetailRow
                  label="Full Entity ID"
                  value={<span className="font-mono text-xs">{selectedLog.entityId}</span>}
                />
              </dl>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <p className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  <FileText className="h-3.5 w-3.5 text-rose-400" />
                  Reason / Notes
                </p>
                <p className="mt-1.5 text-sm text-zinc-200">{selectedLog.reason || 'No reason provided.'}</p>
              </div>
              {selectedLog.metadata && Object.keys(selectedLog.metadata).length > 0 && (
                <div className="rounded-xl border border-white/10 bg-zinc-950/90 p-4 text-xs text-zinc-100">
                  <p className="mb-2 font-mono text-[10px] font-bold uppercase tracking-wider text-rose-400">
                    Metadata Snapshot
                  </p>
                  <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-zinc-300">
                    {JSON.stringify(selectedLog.metadata, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}
        </AdminDetailModal>
      </div>
    </AdminPage>
  );
};
