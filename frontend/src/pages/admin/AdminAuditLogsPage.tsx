import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Shield, RefreshCw, ChevronLeft, ChevronRight, Clock, FileText, ChevronRight as ArrowRight } from 'lucide-react';
import { Button } from '../../components/common/Button';
import { StatusBadge } from '../../components/common/StatusBadge';
import { AdminDetailModal, DetailRow } from '../../components/admin/AdminPrimitives';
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
    <div className="mx-auto max-w-[1600px] space-y-6 p-4 font-sans sm:p-6 lg:p-8">
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.16em] text-teal-700">
            ResQ Admin
          </p>
          <h1 className="text-2xl font-black text-slate-950 sm:text-3xl">Change history</h1>
          <p className="mt-1 text-sm text-slate-600">
            A record of changes made in ResQ. Click any log card to inspect complete details.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          icon={<RefreshCw className="h-3.5 w-3.5" />}
          onClick={() => void query.refetch()}
          disabled={query.isFetching}
        >
          Refresh
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <select
          aria-label="Filter by entity type"
          value={entityType}
          onChange={(e) => {
            setEntityType(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:border-teal-600 focus:outline-none"
        >
          <option value="">All kinds</option>
          <option value="USER">User</option>
          <option value="HOSPITAL">Hospital</option>
          <option value="AMBULANCE_PROVIDER">Ambulance provider</option>
          <option value="AMBULANCE_DRIVER">Ambulance driver</option>
          <option value="AMBULANCE">Ambulance</option>
          <option value="EMERGENCY_REQUEST">Emergency request</option>
        </select>
        <select
          aria-label="Filter by actor role"
          value={actorRole}
          onChange={(e) => {
            setActorRole(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:border-teal-600 focus:outline-none"
        >
          <option value="">All roles</option>
          <option value="ADMIN">Admin</option>
          <option value="SYSTEM">System</option>
          <option value="HOSPITAL">Hospital</option>
          <option value="AMBULANCE_DRIVER">Ambulance driver</option>
        </select>
      </div>

      {query.isLoading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-500 shadow-xs">
          <div className="mx-auto mb-2 h-5 w-5 animate-spin rounded-full border-2 border-teal-600 border-t-transparent" />
          Loading changes…
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-xs">
          <Shield className="mx-auto mb-2 h-8 w-8 text-slate-300" />
          <p className="text-sm font-semibold text-slate-700">No activity yet.</p>
          <p className="mt-1 text-xs text-slate-400">Changes will show here.</p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {items.map((log) => (
            <button
              key={log.id}
              type="button"
              onClick={() => setSelectedLog(log)}
              className="group flex w-full flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition-all duration-150 hover:border-teal-500/50 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
            >
              <div className="flex w-full items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge variant="neutral" label={plainLabel(log.actorRole)} />
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                      {plainLabel(log.entityType)}
                    </span>
                  </div>
                  <h3 className="mt-2.5 truncate text-sm font-bold text-slate-950 group-hover:text-teal-800">
                    {plainLabel(log.action)}
                  </h3>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-teal-600" />
              </div>

              <div className="w-full space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-slate-500">
                    <Clock className="h-3.5 w-3.5" />
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-slate-500">
                    #{log.entityId.slice(-8)}
                  </span>
                </div>
                {log.reason && (
                  <p className="truncate text-xs text-slate-600">
                    <span className="font-semibold text-slate-700">Reason:</span> {log.reason}
                  </p>
                )}
              </div>
            </button>
          ))}
        </div>
      )}

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
          <p className="text-xs font-medium text-slate-500">
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} items)
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={page <= 1}
              icon={<ChevronLeft className="h-3.5 w-3.5" />}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Back
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={page >= pagination.totalPages}
              icon={<ChevronRight className="h-3.5 w-3.5" />}
              onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      <AdminDetailModal
        open={Boolean(selectedLog)}
        title={selectedLog ? plainLabel(selectedLog.action) : 'Audit log details'}
        subtitle={selectedLog ? `Log ID: ${selectedLog.id}` : undefined}
        onClose={() => setSelectedLog(null)}
        footer={
          <Button size="sm" variant="secondary" onClick={() => setSelectedLog(null)}>
            Close
          </Button>
        }
      >
        {selectedLog && (
          <div className="space-y-4">
            <dl className="grid gap-3 sm:grid-cols-2">
              <DetailRow label="Timestamp" value={new Date(selectedLog.createdAt).toLocaleString()} />
              <DetailRow label="Actor Role" value={plainLabel(selectedLog.actorRole)} />
              <DetailRow label="Actor ID" value={<span className="font-mono text-xs">{selectedLog.actorId ?? '—'}</span>} />
              <DetailRow label="Action" value={plainLabel(selectedLog.action)} />
              <DetailRow label="Entity Type" value={plainLabel(selectedLog.entityType)} />
              <DetailRow label="Full Entity ID" value={<span className="font-mono text-xs">{selectedLog.entityId}</span>} />
            </dl>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <FileText className="h-3.5 w-3.5" />
                Reason / Notes
              </p>
              <p className="mt-1.5 text-sm text-slate-800">{selectedLog.reason || 'No reason provided.'}</p>
            </div>
            {selectedLog.metadata && Object.keys(selectedLog.metadata).length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-slate-900 p-4 text-xs text-slate-100">
                <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-teal-300">
                  Metadata Snapshot
                </p>
                <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed">
                  {JSON.stringify(selectedLog.metadata, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}
      </AdminDetailModal>
    </div>
  );
};
