import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  AdminBadge,
  AdminButton,
  AdminErrorBanner,
  AdminInput,
  AdminLoadingState,
  AdminPage,
  AdminSelect,
  Panel,
} from '../components/admin/AdminPrimitives';
import {
  useUpdateAmbulanceStatus,
  useUpdateAmbulanceVerification,
  useAdminAmbulances,
  useAdminDrivers,
  useAdminHospitals,
  useAdminProviders,
  useAdminUsers,
  useUpdateDriverStatus,
  useUpdateDriverVerification,
  useUpdateHospitalStatus,
  useUpdateHospitalVerification,
  useUpdateProviderStatus,
  useUpdateProviderVerification,
  useUpdateUserStatus,
} from '../hooks/useAdminManagement';
import type {
  AdminAccountStatus,
  AdminListParams,
  AdminRole,
  AdminVerificationStatus,
} from '../types/adminManagement';

const OBJECT_ID_RX = /^[0-9a-fA-F]{24}$/;

const Empty = ({ label }: { label: string }) => (
  <div className="p-12 text-center text-sm text-zinc-400">{label}</div>
);

const statusLabel = (value: string) =>
  value.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());

const Pager = ({
  page,
  totalPages,
  onPage,
}: {
  page: number;
  totalPages: number;
  onPage: (page: number) => void;
}) => (
  <div className="flex items-center justify-between border-t border-white/10 px-5 py-4 font-mono text-xs text-zinc-400">
    <span>
      Page {page} of {Math.max(totalPages, 1)}
    </span>
    <div className="flex gap-2">
      <AdminButton
        size="sm"
        variant="secondary"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
        icon={<ChevronLeft className="h-4 w-4" />}
      >
        Back
      </AdminButton>
      <AdminButton
        size="sm"
        variant="secondary"
        disabled={page >= totalPages}
        onClick={() => onPage(page + 1)}
        icon={<ChevronRight className="h-4 w-4" />}
      >
        Next
      </AdminButton>
    </div>
  </div>
);

const useDebounced = (value: string, delay = 350) => {
  const [result, setResult] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setResult(value), delay);
    return () => window.clearTimeout(id);
  }, [value, delay]);
  return result;
};

const useFilters = () => {
  const [searchInput, setSearchInput] = useState('');
  const search = useDebounced(searchInput);
  const [page, setPage] = useState(1);
  const update = (fn: () => void) => {
    fn();
    setPage(1);
  };
  return { searchInput, search, setSearchInput, page, setPage, update };
};

const DetailLink = ({ to }: { to: string }) => (
  <Link
    className="whitespace-nowrap text-xs font-medium text-amber-400 transition-colors hover:text-amber-300"
    to={to}
  >
    View details →
  </Link>
);

const ACTION_PILL_STYLES: Record<'emerald' | 'rose' | 'amber' | 'neutral', string> = {
  emerald:
    'border border-emerald-500/30 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25',
  rose: 'border border-rose-500/30 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25',
  amber: 'border border-amber-500/30 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25',
  neutral: 'border border-white/10 bg-white/[0.04] text-zinc-200 hover:bg-white/[0.08]',
};

const CompactConfirmButton = ({
  label,
  tone,
  disabled,
  onConfirm,
}: {
  label: string;
  tone: 'emerald' | 'rose' | 'amber' | 'neutral';
  disabled?: boolean;
  onConfirm: () => void;
}) => (
  <button
    type="button"
    disabled={disabled}
    onClick={() => {
      if (window.confirm(`Are you sure you want to ${label.toLowerCase()}?`)) onConfirm();
    }}
    className={`cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium transition disabled:pointer-events-none disabled:opacity-45 ${ACTION_PILL_STYLES[tone]}`}
  >
    {label}
  </button>
);

const ApprovalActions = ({
  id,
  verification,
  accountStatus,
  verify,
  changeStatus,
  pending,
}: {
  id: string;
  verification: AdminVerificationStatus;
  accountStatus: AdminAccountStatus;
  verify: (id: string, status: AdminVerificationStatus) => void;
  changeStatus: (
    id: string,
    status: Extract<AdminAccountStatus, 'ACTIVE' | 'SUSPENDED' | 'REJECTED'>,
  ) => void;
  pending: boolean;
}) => (
  <div className="min-w-[210px] space-y-2.5">
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Verification controls">
      <span className="font-mono text-[11px] text-zinc-400">Verification:</span>
      {verification !== 'VERIFIED' && (
        <CompactConfirmButton
          label="Verify"
          tone="emerald"
          disabled={pending}
          onConfirm={() => verify(id, 'VERIFIED')}
        />
      )}
      {verification !== 'REJECTED' && (
        <CompactConfirmButton
          label="Reject"
          tone="rose"
          disabled={pending}
          onConfirm={() => verify(id, 'REJECTED')}
        />
      )}
    </div>
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Account controls">
      <span className="font-mono text-[11px] text-zinc-400">Account:</span>
      {accountStatus !== 'ACTIVE' ? (
        <CompactConfirmButton
          label="Activate"
          tone="emerald"
          disabled={pending}
          onConfirm={() => changeStatus(id, 'ACTIVE')}
        />
      ) : (
        <CompactConfirmButton
          label="Suspend"
          tone="amber"
          disabled={pending}
          onConfirm={() => changeStatus(id, 'SUSPENDED')}
        />
      )}
    </div>
  </div>
);

const ManagementShell = ({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) => (
  <div className="w-full flex-1 min-w-0">
    <AdminPage title={title} description={description}>
      {children}
    </AdminPage>
  </div>
);

export const AdminUsersManagementPage = () => {
  const f = useFilters();
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [city, setCity] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const invalidRange = Boolean(from && to && from > to);

  const params: AdminListParams = {
    page: f.page,
    limit: 20,
    search: f.search,
    role: (role as AdminRole) || undefined,
    status: (status as AdminAccountStatus) || undefined,
    city: city || undefined,
    from: !invalidRange && from ? from : undefined,
    to: !invalidRange && to ? to : undefined,
    sortBy,
    sortOrder,
  };
  const q = useAdminUsers(params);
  const mutation = useUpdateUserStatus();

  const clear = () => {
    f.setSearchInput('');
    setRole('');
    setStatus('');
    setCity('');
    setFrom('');
    setTo('');
    setSortBy('createdAt');
    setSortOrder('desc');
    f.setPage(1);
  };

  return (
    <ManagementShell
      title="Users"
      description="Search, audit, and govern registered citizen and responder accounts."
    >
      <Panel title="User Directory">
        <div className="space-y-3 p-5 pb-0 mb-6">
          <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-12">
            <div className="md:col-span-6">
              <AdminInput
                value={f.searchInput}
                onChange={(e) => f.setSearchInput(e.target.value)}
                placeholder="Name, email, or phone"
              />
            </div>
            <AdminSelect
              className="w-full md:col-span-3"
              value={role}
              onChange={(e) => f.update(() => setRole(e.target.value))}
            >
              <option value="">All roles</option>
              <option value="USER">User</option>
              <option value="HOSPITAL">Hospital</option>
              <option value="AMBULANCE_DRIVER">Ambulance driver</option>
              <option value="ADMIN">Admin</option>
            </AdminSelect>
            <AdminSelect
              className="w-full md:col-span-3"
              value={status}
              onChange={(e) => f.update(() => setStatus(e.target.value))}
            >
              <option value="">All statuses</option>
              <option value="PENDING">Waiting</option>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Paused</option>
              <option value="REJECTED">Declined</option>
            </AdminSelect>
          </div>
          <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-12">
            <div className="md:col-span-3">
              <AdminInput
                value={city}
                onChange={(e) => f.update(() => setCity(e.target.value))}
                placeholder="City"
              />
            </div>
            <div className="md:col-span-3">
              <AdminInput
                aria-label="Start date"
                type="date"
                value={from}
                onChange={(e) => f.update(() => setFrom(e.target.value))}
                className="font-mono"
              />
            </div>
            <div className="md:col-span-3">
              <AdminInput
                aria-label="End date"
                type="date"
                value={to}
                onChange={(e) => f.update(() => setTo(e.target.value))}
                className="font-mono"
              />
            </div>
            <div className="flex items-center gap-2 md:col-span-3">
              <AdminSelect
                className="min-w-0 flex-1"
                value={`${sortBy}:${sortOrder}`}
                onChange={(e) => {
                  const [nextBy, nextOrder] = e.target.value.split(':');
                  f.update(() => {
                    setSortBy(nextBy);
                    setSortOrder((nextOrder as 'asc' | 'desc') || 'desc');
                  });
                }}
              >
                <option value="createdAt:desc">Newest</option>
                <option value="createdAt:asc">Oldest</option>
                <option value="name:asc">Name (A–Z)</option>
                <option value="email:asc">Email</option>
                <option value="role:asc">Role</option>
                <option value="accountStatus:asc">Status</option>
              </AdminSelect>
              <AdminButton size="sm" variant="ghost" onClick={clear}>
                Clear
              </AdminButton>
            </div>
          </div>
        </div>

        {invalidRange && (
          <div className="px-5 pb-4">
            <AdminErrorBanner message="Start date must be on or before end date." />
          </div>
        )}

        {mutation.isError && (
          <div className="px-5 pb-4">
            <AdminErrorBanner
              message={
                mutation.error instanceof Error
                  ? mutation.error.message
                  : 'Could not update user status.'
              }
            />
          </div>
        )}

        {q.isLoading ? (
          <div className="p-5 pt-0">
            <AdminLoadingState label="Loading users…" />
          </div>
        ) : q.isError ? (
          <div className="p-5 pt-0">
            <AdminErrorBanner
              message={q.error instanceof Error ? q.error.message : 'Could not load users.'}
              onRetry={() => void q.refetch()}
            />
          </div>
        ) : !q.data?.items.length ? (
          <Empty label="No users match these filters." />
        ) : (
          <div className="p-5 pt-0">
            <div className="w-full overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.02]">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/10 bg-white/[0.02] font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                  <tr>
                    <th className="px-5 py-4">User</th>
                    <th className="px-5 py-4">Role &amp; Status</th>
                    <th className="px-5 py-4">Location</th>
                    <th className="px-5 py-4">Checks</th>
                    <th className="px-5 py-4">Details</th>
                    <th className="px-5 py-4">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.07]">
                  {q.data.items.map((u) => (
                    <tr key={u.id} className="transition-colors hover:bg-white/[0.03]">
                      <td className="min-w-[200px] max-w-[260px] px-5 py-4">
                        <p className="font-medium text-zinc-100">{u.name}</p>
                        <p className="mt-0.5 truncate font-mono text-xs text-zinc-400">
                          {u.email}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-zinc-400">{u.phone}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-1.5">
                          <AdminBadge label={u.role} mono className="whitespace-nowrap" />
                          <AdminBadge label={u.accountStatus} mono className="whitespace-nowrap" />
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-zinc-300">
                        {[u.city, u.state].filter(Boolean).join(', ') || '—'}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-zinc-300">
                        {u.emailVerified && u.phoneVerified ? 'Verified' : 'Partial'}
                      </td>
                      <td className="px-4 py-3.5">
                        <DetailLink to={`/admin/users/${u.id}`} />
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-2">
                          <CompactConfirmButton
                            disabled={mutation.isPending}
                            tone={u.accountStatus !== 'ACTIVE' ? 'emerald' : 'amber'}
                            label={u.accountStatus !== 'ACTIVE' ? 'Activate' : 'Suspend'}
                            onConfirm={() =>
                              mutation.mutate({
                                id: u.id,
                                status: u.accountStatus !== 'ACTIVE' ? 'ACTIVE' : 'SUSPENDED',
                              })
                            }
                          />
                          {u.accountStatus !== 'REJECTED' && (
                            <CompactConfirmButton
                              disabled={mutation.isPending}
                              tone="rose"
                              label="Decline"
                              onConfirm={() => mutation.mutate({ id: u.id, status: 'REJECTED' })}
                            />
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pager {...q.data.pagination} onPage={f.setPage} />
            </div>
          </div>
        )}
      </Panel>
    </ManagementShell>
  );
};

export const AdminHospitalsManagementPage = () => {
  const f = useFilters();
  const [verification, setVerification] = useState('');
  const [status, setStatus] = useState('');
  const [city, setCity] = useState('');
  const [hospitalType, setHospitalType] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const q = useAdminHospitals({
    page: f.page,
    limit: 20,
    search: f.search,
    verification: (verification as AdminVerificationStatus) || undefined,
    status: (status as AdminAccountStatus) || undefined,
    city: city || undefined,
    hospitalType: hospitalType || undefined,
    sortBy,
  });
  const v = useUpdateHospitalVerification();
  const s = useUpdateHospitalStatus();

  const clear = () => {
    f.setSearchInput('');
    setVerification('');
    setStatus('');
    setCity('');
    setHospitalType('');
    setSortBy('createdAt');
    f.setPage(1);
  };

  return (
    <ManagementShell
      title="Hospitals"
      description="Verify facility credentials, capabilities, and operational status."
    >
      <Panel title="Hospital Network">
        <div className="space-y-3 p-5 pb-0 mb-6">
          <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-12">
            <div className="md:col-span-6">
              <AdminInput
                value={f.searchInput}
                onChange={(e) => f.setSearchInput(e.target.value)}
                placeholder="Name, registration, email, or phone"
              />
            </div>
            <AdminSelect
              className="w-full md:col-span-3"
              aria-label="Filter by verification status"
              value={verification}
              onChange={(e) => f.update(() => setVerification(e.target.value))}
            >
              <option value="">All checks</option>
              <option value="PENDING">Waiting</option>
              <option value="VERIFIED">Verified</option>
              <option value="REJECTED">Declined</option>
            </AdminSelect>
            <AdminSelect
              className="w-full md:col-span-3"
              aria-label="Filter by account status"
              value={status}
              onChange={(e) => f.update(() => setStatus(e.target.value))}
            >
              <option value="">All account statuses</option>
              <option value="PENDING">Waiting</option>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Paused</option>
              <option value="REJECTED">Declined</option>
            </AdminSelect>
          </div>

          <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-12">
            <div className="md:col-span-5">
              <AdminInput
                value={city}
                onChange={(e) => f.update(() => setCity(e.target.value))}
                placeholder="City"
              />
            </div>
            <div className="md:col-span-4">
              <AdminInput
                value={hospitalType}
                onChange={(e) => f.update(() => setHospitalType(e.target.value))}
                placeholder="Hospital type"
              />
            </div>
            <div className="flex items-center gap-2 md:col-span-3">
              <AdminSelect
                className="min-w-0 flex-1"
                aria-label="Sort hospitals"
                value={sortBy}
                onChange={(e) => f.update(() => setSortBy(e.target.value))}
              >
                <option value="createdAt">Newest</option>
                <option value="name">Name</option>
                <option value="city">City</option>
                <option value="verificationStatus">Check</option>
              </AdminSelect>
              <AdminButton size="sm" variant="ghost" onClick={clear}>
                Clear
              </AdminButton>
            </div>
          </div>
        </div>

        {(v.isError || s.isError) && (
          <div className="px-5 pb-4">
            <AdminErrorBanner
              message={
                v.error instanceof Error
                  ? v.error.message
                  : s.error instanceof Error
                    ? s.error.message
                    : 'Could not update the hospital. Try again.'
              }
            />
          </div>
        )}

        {q.isLoading ? (
          <div className="p-5 pt-0">
            <AdminLoadingState label="Loading hospitals…" />
          </div>
        ) : q.isError ? (
          <div className="p-5 pt-0">
            <AdminErrorBanner
              message={q.error instanceof Error ? q.error.message : 'Could not load hospitals.'}
              onRetry={() => void q.refetch()}
            />
          </div>
        ) : !q.data?.items.length ? (
          <Empty label="No hospitals found." />
        ) : (
          <div className="p-5 pt-0">
            <div className="w-full overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.02]">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/10 bg-white/[0.02] font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                  <tr>
                    <th className="px-5 py-4">Hospital</th>
                    <th className="px-5 py-4">Type &amp; City</th>
                    <th className="px-5 py-4">Emergency &amp; Status</th>
                    <th className="px-5 py-4">Details</th>
                    <th className="px-5 py-4">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.07]">
                  {q.data.items.map((h) => (
                    <tr key={h.id} className="align-top transition-colors hover:bg-white/[0.03]">
                      <td className="min-w-[220px] max-w-[260px] px-5 py-4">
                        <p className="text-sm font-medium text-zinc-100">{h.name}</p>
                        <p className="mt-0.5 font-mono text-xs text-zinc-400">
                          {h.registrationNumber}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-zinc-400">{h.email}</p>
                      </td>
                      <td className="min-w-[140px] px-4 py-3.5 text-xs leading-relaxed text-zinc-300">
                        <p className="font-medium text-zinc-200">{h.hospitalType}</p>
                        <p className="text-zinc-400">
                          {[h.city, h.state].filter(Boolean).join(', ') || '—'}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-col items-start gap-1.5">
                          <AdminBadge
                            label={statusLabel(h.emergencyAvailability)}
                            mono
                            className="whitespace-nowrap px-2.5 py-1 text-[11px]"
                          />
                          <div className="flex flex-wrap gap-1.5">
                            <AdminBadge
                              label={h.verificationStatus}
                              mono
                              className="whitespace-nowrap px-2.5 py-1 text-[11px]"
                            />
                            <AdminBadge
                              label={h.accountStatus}
                              mono
                              className="whitespace-nowrap px-2.5 py-1 text-[11px]"
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <DetailLink to={`/admin/hospitals/${h.id}`} />
                      </td>
                      <td className="px-4 py-3.5">
                        <ApprovalActions
                          id={h.id}
                          verification={h.verificationStatus}
                          accountStatus={h.accountStatus}
                          pending={v.isPending || s.isPending}
                          verify={(id, x) => v.mutate({ id, verificationStatus: x })}
                          changeStatus={(id, x) => s.mutate({ id, status: x })}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pager {...q.data.pagination} onPage={f.setPage} />
            </div>
          </div>
        )}
      </Panel>
    </ManagementShell>
  );
};

export const AdminProvidersManagementPage = () => {
  const f = useFilters();
  const [verification, setVerification] = useState('');
  const [status, setStatus] = useState('');
  const [city, setCity] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const q = useAdminProviders({
    page: f.page,
    limit: 20,
    search: f.search,
    verification: (verification as AdminVerificationStatus) || undefined,
    status: (status as AdminAccountStatus) || undefined,
    city: city || undefined,
    sortBy,
  });
  const v = useUpdateProviderVerification();
  const s = useUpdateProviderStatus();
  const clear = () => {
    f.setSearchInput('');
    setVerification('');
    setStatus('');
    setCity('');
    setSortBy('createdAt');
    f.setPage(1);
  };

  return (
    <ManagementShell
      title="Ambulance companies"
      description="Verify fleet providers and govern account status."
    >
      <Panel title="Fleet Companies">
        <div className="space-y-3 p-5 pb-0 mb-6">
          <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-12">
            <div className="md:col-span-6">
              <AdminInput
                value={f.searchInput}
                onChange={(e) => f.setSearchInput(e.target.value)}
                placeholder="Company, registration, email, or phone"
              />
            </div>
            <AdminSelect
              className="w-full md:col-span-3"
              value={verification}
              onChange={(e) => f.update(() => setVerification(e.target.value))}
            >
              <option value="">All checks</option>
              <option value="PENDING">Waiting</option>
              <option value="VERIFIED">Verified</option>
              <option value="REJECTED">Declined</option>
            </AdminSelect>
            <AdminSelect
              className="w-full md:col-span-3"
              value={status}
              onChange={(e) => f.update(() => setStatus(e.target.value))}
            >
              <option value="">All account statuses</option>
              <option value="PENDING">Waiting</option>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Paused</option>
              <option value="REJECTED">Declined</option>
            </AdminSelect>
          </div>
          <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-12">
            <div className="md:col-span-8">
              <AdminInput
                value={city}
                onChange={(e) => f.update(() => setCity(e.target.value))}
                placeholder="City"
              />
            </div>
            <div className="flex items-center gap-2 md:col-span-4">
              <AdminSelect
                className="min-w-0 flex-1"
                value={sortBy}
                onChange={(e) => f.update(() => setSortBy(e.target.value))}
              >
                <option value="createdAt">Newest</option>
                <option value="name">Name</option>
                <option value="city">City</option>
                <option value="verificationStatus">Check</option>
              </AdminSelect>
              <AdminButton size="sm" variant="ghost" onClick={clear}>
                Clear
              </AdminButton>
            </div>
          </div>
        </div>

        {(v.isError || s.isError) && (
          <div className="px-5 pb-4">
            <AdminErrorBanner
              message={
                v.error instanceof Error
                  ? v.error.message
                  : s.error instanceof Error
                    ? s.error.message
                    : 'Could not update provider.'
              }
            />
          </div>
        )}

        {q.isLoading ? (
          <div className="p-5 pt-0">
            <AdminLoadingState label="Loading companies…" />
          </div>
        ) : q.isError ? (
          <div className="p-5 pt-0">
            <AdminErrorBanner
              message={q.error instanceof Error ? q.error.message : 'Could not load companies.'}
              onRetry={() => void q.refetch()}
            />
          </div>
        ) : !q.data?.items.length ? (
          <Empty label="No companies found." />
        ) : (
          <div className="p-5 pt-0">
            <div className="w-full overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.02]">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/10 bg-white/[0.02] font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                  <tr>
                    <th className="px-5 py-4">Company</th>
                    <th className="px-5 py-4">City &amp; Service</th>
                    <th className="px-5 py-4">Ambulances</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4">Details</th>
                    <th className="px-5 py-4">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.07]">
                  {q.data.items.map((p) => (
                    <tr key={p.id} className="align-top transition-colors hover:bg-white/[0.03]">
                      <td className="min-w-[200px] max-w-[260px] px-5 py-4">
                        <p className="text-sm font-medium text-zinc-100">{p.name}</p>
                        <p className="mt-0.5 font-mono text-xs text-zinc-400">
                          {p.registrationNumber}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-zinc-400">{p.email}</p>
                      </td>
                      <td className="min-w-[140px] px-4 py-3.5 text-xs leading-relaxed text-zinc-300">
                        <p className="font-medium text-zinc-200">{p.serviceType}</p>
                        <p className="text-zinc-400">
                          {[p.city, p.state].filter(Boolean).join(', ') || '—'}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 font-mono font-semibold text-sky-400">
                        {p.ambulanceCount}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-col items-start gap-1.5">
                          <AdminBadge label={p.verificationStatus} mono className="whitespace-nowrap" />
                          <AdminBadge label={p.accountStatus} mono className="whitespace-nowrap" />
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <DetailLink to={`/admin/providers/${p.id}`} />
                      </td>
                      <td className="px-4 py-3.5">
                        <ApprovalActions
                          id={p.id}
                          verification={p.verificationStatus}
                          accountStatus={p.accountStatus}
                          pending={v.isPending || s.isPending}
                          verify={(id, x) => v.mutate({ id, verificationStatus: x })}
                          changeStatus={(id, x) => s.mutate({ id, status: x })}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pager {...q.data.pagination} onPage={f.setPage} />
            </div>
          </div>
        )}
      </Panel>
    </ManagementShell>
  );
};

export const AdminAmbulancesManagementPage = () => {
  const f = useFilters();
  const [currentStatus, setCurrentStatus] = useState('');
  const [verification, setVerification] = useState('');
  const [provider, setProvider] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const trimmedProvider = provider.trim();
  const invalidProviderId = Boolean(trimmedProvider && !OBJECT_ID_RX.test(trimmedProvider));

  const q = useAdminAmbulances({
    page: f.page,
    limit: 20,
    search: f.search,
    currentStatus: currentStatus || undefined,
    verification: (verification as AdminVerificationStatus) || undefined,
    provider: !invalidProviderId && trimmedProvider ? trimmedProvider : undefined,
    sortBy,
  });
  const v = useUpdateAmbulanceVerification();
  const s = useUpdateAmbulanceStatus();

  const clear = () => {
    f.setSearchInput('');
    setCurrentStatus('');
    setVerification('');
    setProvider('');
    setSortBy('createdAt');
    f.setPage(1);
  };

  return (
    <ManagementShell
      title="Ambulances"
      description="Inspect registered fleet units, drivers, shared locations, and verification."
    >
      <Panel title="Ambulance Registry">
        <div className="space-y-3 p-5 pb-0 mb-6">
          <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-12">
            <div className="md:col-span-6">
              <AdminInput
                value={f.searchInput}
                onChange={(e) => f.setSearchInput(e.target.value)}
                placeholder="Registration, vehicle number, or type"
              />
            </div>
            <AdminSelect
              className="w-full md:col-span-3"
              value={currentStatus}
              onChange={(e) => f.update(() => setCurrentStatus(e.target.value))}
            >
              <option value="">All statuses</option>
              <option value="AVAILABLE">AVAILABLE</option>
              <option value="BUSY">BUSY</option>
              <option value="ASSIGNED">ASSIGNED</option>
              <option value="OFFER_PENDING">OFFER_PENDING</option>
              <option value="ON_BREAK">ON_BREAK</option>
              <option value="MAINTENANCE">MAINTENANCE</option>
              <option value="OFFLINE">OFFLINE</option>
              <option value="UNAVAILABLE">UNAVAILABLE</option>
            </AdminSelect>
            <AdminSelect
              className="w-full md:col-span-3"
              value={verification}
              onChange={(e) => f.update(() => setVerification(e.target.value))}
            >
              <option value="">All checks</option>
              <option value="PENDING">Waiting</option>
              <option value="VERIFIED">Verified</option>
              <option value="REJECTED">Declined</option>
            </AdminSelect>
          </div>

          <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-12">
            <div className="md:col-span-8">
              <AdminInput
                aria-label="Company ID"
                value={provider}
                onChange={(e) => f.update(() => setProvider(e.target.value))}
                placeholder="Filter by Provider 24-hex ObjectId"
                className="font-mono"
              />
            </div>
            <div className="flex items-center gap-2 md:col-span-4">
              <AdminSelect
                className="min-w-0 flex-1"
                value={sortBy}
                onChange={(e) => f.update(() => setSortBy(e.target.value))}
              >
                <option value="createdAt">Newest</option>
                <option value="registrationNumber">Registration</option>
                <option value="vehicleNumber">Vehicle</option>
                <option value="currentStatus">Status</option>
              </AdminSelect>
              <AdminButton size="sm" variant="ghost" onClick={clear}>
                Clear
              </AdminButton>
            </div>
          </div>
        </div>

        {invalidProviderId && (
          <div className="px-5 pb-4">
            <AdminErrorBanner message="Company ID filter must be a 24-character hexadecimal MongoDB ObjectId." />
          </div>
        )}

        {(v.isError || s.isError) && (
          <div className="px-5 pb-4">
            <AdminErrorBanner
              message={
                v.error instanceof Error
                  ? v.error.message
                  : s.error instanceof Error
                    ? s.error.message
                    : 'Could not update ambulance.'
              }
            />
          </div>
        )}

        {q.isLoading ? (
          <div className="p-5 pt-0">
            <AdminLoadingState label="Loading ambulances…" />
          </div>
        ) : q.isError ? (
          <div className="p-5 pt-0">
            <AdminErrorBanner
              message={q.error instanceof Error ? q.error.message : 'Could not load ambulances.'}
              onRetry={() => void q.refetch()}
            />
          </div>
        ) : !q.data?.items.length ? (
          <Empty label="No ambulances found." />
        ) : (
          <div className="p-5 pt-0">
            <div className="w-full overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.02]">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/10 bg-white/[0.02] font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                  <tr>
                    <th className="px-5 py-4">Ambulance</th>
                    <th className="px-5 py-4">Company &amp; Driver</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4">Location</th>
                    <th className="px-5 py-4">Details</th>
                    <th className="px-5 py-4">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.07]">
                  {q.data.items.map((a) => (
                    <tr key={a.id} className="align-top transition-colors hover:bg-white/[0.03]">
                      <td className="min-w-[180px] px-5 py-4">
                        <p className="font-mono font-semibold text-white">{a.registrationNumber}</p>
                        <p className="mt-0.5 font-mono text-xs text-zinc-400">
                          {a.vehicleNumber} · {a.ambulanceType}
                        </p>
                      </td>
                      <td className="min-w-[140px] px-4 py-3.5 text-xs leading-relaxed text-zinc-300">
                        <p>{a.provider?.name ?? 'No company'}</p>
                        <p className="text-zinc-400">
                          {a.assignedDriver?.name ?? 'No driver'}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-col items-start gap-1.5">
                          <AdminBadge label={a.currentStatus} mono className="whitespace-nowrap" />
                          <AdminBadge label={a.verificationStatus} mono className="whitespace-nowrap" />
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-zinc-400">
                        {a.currentLatitude !== undefined && a.currentLongitude !== undefined
                          ? `${a.currentLatitude.toFixed(4)}, ${a.currentLongitude.toFixed(4)}`
                          : 'Not shared'}
                      </td>
                      <td className="px-4 py-3.5">
                        <DetailLink to={`/admin/ambulances/${a.id}`} />
                      </td>
                      <td className="px-4 py-3.5">
                        <ApprovalActions
                          id={a.id}
                          verification={a.verificationStatus}
                          accountStatus={a.accountStatus}
                          pending={v.isPending || s.isPending}
                          verify={(id, x) => v.mutate({ id, verificationStatus: x })}
                          changeStatus={(id, x) => s.mutate({ id, status: x })}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pager {...q.data.pagination} onPage={f.setPage} />
            </div>
          </div>
        )}
      </Panel>
    </ManagementShell>
  );
};

export const AdminDriversManagementPage = () => {
  const f = useFilters();
  const [verification, setVerification] = useState('');
  const [status, setStatus] = useState('');
  const [availability, setAvailability] = useState('');
  const [provider, setProvider] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const trimmedProvider = provider.trim();
  const invalidProviderId = Boolean(trimmedProvider && !OBJECT_ID_RX.test(trimmedProvider));

  const q = useAdminDrivers({
    page: f.page,
    limit: 20,
    search: f.search,
    verification: (verification as AdminVerificationStatus) || undefined,
    status: (status as AdminAccountStatus) || undefined,
    availability: availability || undefined,
    provider: !invalidProviderId && trimmedProvider ? trimmedProvider : undefined,
    sortBy,
  });
  const v = useUpdateDriverVerification();
  const s = useUpdateDriverStatus();
  const clear = () => {
    f.setSearchInput('');
    setVerification('');
    setStatus('');
    setAvailability('');
    setProvider('');
    setSortBy('createdAt');
    f.setPage(1);
  };

  return (
    <ManagementShell
      title="Drivers"
      description="Review driver identity, fleet assignment, and operational readiness."
    >
      <Panel title="Driver Roster">
        <div className="space-y-3 p-5 pb-0 mb-6">
          <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-12">
            <div className="md:col-span-4">
              <AdminInput
                value={f.searchInput}
                onChange={(e) => f.setSearchInput(e.target.value)}
                placeholder="Name, email, phone, or license"
              />
            </div>
            <AdminSelect
              className="w-full md:col-span-3"
              value={verification}
              onChange={(e) => f.update(() => setVerification(e.target.value))}
            >
              <option value="">All license checks</option>
              <option value="PENDING">Waiting</option>
              <option value="VERIFIED">Verified</option>
              <option value="REJECTED">Declined</option>
            </AdminSelect>
            <AdminSelect
              className="w-full md:col-span-2"
              value={status}
              onChange={(e) => f.update(() => setStatus(e.target.value))}
            >
              <option value="">All account statuses</option>
              <option value="PENDING">Waiting</option>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Paused</option>
              <option value="REJECTED">Declined</option>
            </AdminSelect>
            <AdminSelect
              className="w-full md:col-span-3"
              value={availability}
              onChange={(e) => f.update(() => setAvailability(e.target.value))}
            >
              <option value="">All work statuses</option>
              <option value="ONLINE">ONLINE (On duty)</option>
              <option value="BUSY">BUSY (On a trip)</option>
              <option value="ASSIGNED">ASSIGNED</option>
              <option value="OFFER_PENDING">OFFER_PENDING</option>
              <option value="ON_BREAK">ON_BREAK</option>
              <option value="OFFLINE">OFFLINE (Off duty)</option>
              <option value="UNAVAILABLE">UNAVAILABLE</option>
            </AdminSelect>
          </div>

          <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-12">
            <div className="md:col-span-8">
              <AdminInput
                aria-label="Company ID"
                value={provider}
                onChange={(e) => f.update(() => setProvider(e.target.value))}
                placeholder="Filter by Provider 24-hex ObjectId"
                className="font-mono"
              />
            </div>
            <div className="flex items-center gap-2 md:col-span-4">
              <AdminSelect
                className="min-w-0 flex-1"
                value={sortBy}
                onChange={(e) => f.update(() => setSortBy(e.target.value))}
              >
                <option value="createdAt">Newest</option>
                <option value="fullName">Name</option>
                <option value="email">Email</option>
                <option value="availabilityStatus">Work status</option>
              </AdminSelect>
              <AdminButton size="sm" variant="ghost" onClick={clear}>
                Clear
              </AdminButton>
            </div>
          </div>
        </div>

        {invalidProviderId && (
          <div className="px-5 pb-4">
            <AdminErrorBanner message="Company ID filter must be a 24-character hexadecimal MongoDB ObjectId." />
          </div>
        )}

        {(v.isError || s.isError) && (
          <div className="px-5 pb-4">
            <AdminErrorBanner
              message={
                v.error instanceof Error
                  ? v.error.message
                  : s.error instanceof Error
                    ? s.error.message
                    : 'Could not update this driver. Try again.'
              }
            />
          </div>
        )}

        {q.isLoading ? (
          <div className="p-5 pt-0">
            <AdminLoadingState label="Loading drivers…" />
          </div>
        ) : q.isError ? (
          <div className="p-5 pt-0">
            <AdminErrorBanner
              message={q.error instanceof Error ? q.error.message : 'Could not load drivers.'}
              onRetry={() => void q.refetch()}
            />
          </div>
        ) : !q.data?.items.length ? (
          <Empty label="No drivers found." />
        ) : (
          <>
            <ul aria-label="Drivers matching current filters" className="space-y-4 p-5 pt-0 sm:p-6 sm:pt-0">
              {q.data.items.map((d) => (
                <li key={d.id}>
                  <article className="rounded-2xl border border-white/10 bg-white/[0.02] p-5 sm:p-6">
                    <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <h2 className="break-words text-base font-bold text-white">{d.fullName}</h2>
                        <p className="mt-1 break-words font-mono text-xs text-zinc-300">{d.email}</p>
                        <p className="mt-1 font-mono text-xs text-zinc-400">
                          Phone {d.phone} · License {d.licenseNumber}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                        <AdminBadge label={d.availabilityStatus} mono />
                        <div className="flex gap-1.5">
                          <AdminBadge label={d.licenseVerificationStatus} mono />
                          <AdminBadge label={d.accountStatus} mono />
                        </div>
                      </div>
                    </header>

                    <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 border-t border-white/[0.08] pt-4 sm:grid-cols-2 lg:grid-cols-3">
                      <div className="min-w-0">
                        <dt className="font-mono text-[11px] font-semibold uppercase text-zinc-400">
                          Company
                        </dt>
                        <dd className="mt-1 break-words text-sm text-zinc-100">
                          {d.provider?.name ?? 'Not assigned'}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="font-mono text-[11px] font-semibold uppercase text-zinc-400">
                          Assigned ambulance
                        </dt>
                        <dd className="mt-1 break-words font-mono text-sm text-zinc-100">
                          {d.assignedAmbulance?.registrationNumber ?? 'Not assigned'}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="font-mono text-[11px] font-semibold uppercase text-zinc-400">
                          Base location
                        </dt>
                        <dd className="mt-1 break-words text-sm text-zinc-100">
                          {[d.city, d.state].filter(Boolean).join(', ') || 'Not provided'}
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-4 border-t border-white/[0.08] pt-4">
                      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
                        <Link
                          to={`/admin/drivers/${d.id}`}
                          aria-label={`View full details for ${d.fullName}`}
                          className="inline-flex min-h-9 w-fit items-center rounded-xl border border-white/10 bg-white/[0.04] px-3.5 text-xs font-medium text-amber-400 transition hover:bg-white/[0.08] hover:text-amber-300"
                        >
                          View full details →
                        </Link>
                        <ApprovalActions
                          id={d.id}
                          verification={d.licenseVerificationStatus}
                          accountStatus={d.accountStatus}
                          pending={v.isPending || s.isPending}
                          verify={(id, x) => v.mutate({ id, verificationStatus: x })}
                          changeStatus={(id, x) => s.mutate({ id, status: x })}
                        />
                      </div>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
            <Pager {...q.data.pagination} onPage={f.setPage} />
          </>
        )}
      </Panel>
    </ManagementShell>
  );
};
