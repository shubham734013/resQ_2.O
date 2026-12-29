import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Download, RefreshCw } from 'lucide-react';
import {
  AdminBadge,
  AdminButton,
  AdminDetailModal,
  AdminErrorBanner,
  AdminInput,
  AdminLoadingState,
  AdminPage,
  AdminSelect,
  AdminTextarea,
  MetricGrid,
  Panel,
} from '../components/admin/AdminPrimitives';
import { CategoryChart, TrendChart } from '../components/admin/AdminCharts';
import { EmergencyTable } from '../components/admin/AdminTables';
import { MapView } from '../components/map/MapView';
import { darkMapStyle } from '../components/map/darkMapStyle';
import { DEFAULT_JAIPUR_COORDINATES } from '../types/maps';
import {
  useAdminAmbulances,
  useAdminDrivers,
  useAdminEmergencies,
  useAdminHospitals,
  useAdminOverview,
  useAdminProviders,
  useAdminReportOverview,
  useAdminEmergencyReports,
  useAdminAnalytics,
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
  AdminAmbulance,
  AdminAmbulanceDriver,
  AdminAmbulanceProvider,
  AdminHospital,
  AdminUser,
  AdminVerificationStatus,
} from '../types/adminManagement';
import { adminApi, type AdminDispatchCandidate, type AdminEmergencyListItem } from '../services/adminApi';

const Section = ({ children }: { children: ReactNode }) => <div className="w-full">{children}</div>;

const ErrorBox = ({ message: msg, retry }: { message: string; retry: () => void }) => (
  <div className="p-4">
    <AdminErrorBanner message={msg} onRetry={retry} />
  </div>
);

const Loading = () => <AdminLoadingState label="Loading admin data…" />;
const Empty = ({ label }: { label: string }) => (
  <div className="p-12 text-center text-sm text-zinc-400">{label}</div>
);

const statusLabel = (value: string) =>
  value.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());

const Status = ({ value }: { value: string }) => <AdminBadge label={statusLabel(value)} mono />;

const Pager = ({
  page,
  totalPages,
  onPage,
}: {
  page: number;
  totalPages: number;
  onPage: (page: number) => void;
}) => (
  <div className="flex items-center justify-between border-t border-white/10 px-6 py-4 font-mono text-xs text-zinc-400">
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

const ConfirmAction = ({
  label,
  onConfirm,
  disabled = false,
  variant = 'secondary',
}: {
  label: string;
  onConfirm: () => void;
  disabled?: boolean;
  variant?: 'secondary' | 'emerald' | 'danger' | 'amber';
}) => (
  <AdminButton
    size="sm"
    variant={variant}
    disabled={disabled}
    onClick={() => {
      if (window.confirm(`Are you sure you want to ${label.toLowerCase()}?`)) onConfirm();
    }}
  >
    {label}
  </AdminButton>
);

const message = (error: unknown): string => {
  if (error instanceof Error && error.message === 'Failed to fetch') {
    return 'Cannot connect. Check your internet and try again.';
  }
  return error instanceof Error && error.message ? error.message : 'Something went wrong. Try again.';
};

export const AdminOverviewPage = () => {
  const q = useAdminOverview();
  if (q.isLoading)
    return (
      <Section>
        <AdminPage title="Overview" description="Current ResQ totals.">
          <Loading />
        </AdminPage>
      </Section>
    );
  if (q.isError || !q.data)
    return (
      <Section>
        <AdminPage title="Overview">
          <ErrorBox message={message(q.error)} retry={() => void q.refetch()} />
        </AdminPage>
      </Section>
    );
  const d = q.data;
  const metrics = [
    { label: 'Users', value: String(d.totalUsers), detail: `${d.activeUsers} active` },
    { label: 'Hospitals', value: String(d.totalHospitals), detail: `${d.verifiedHospitals} verified` },
    { label: 'Providers', value: String(d.totalAmbulanceProviders), detail: `${d.verifiedProviders} verified` },
    { label: 'Ambulances', value: String(d.totalAmbulances), detail: `${d.availableAmbulances ?? 0} available` },
    { label: 'Drivers', value: String(d.totalAmbulanceDrivers), detail: `${d.onlineDrivers ?? 0} online` },
    {
      label: 'Emergency requests',
      value: String(d.totalEmergencies ?? 0),
      detail: `${d.activeEmergencies ?? 0} open · ${d.resolvedEmergencies ?? 0} closed`,
    },
    {
      label: 'Appointments',
      value: String(d.totalAppointments ?? 0),
      detail: `${d.pendingAppointments ?? 0} pending · ${d.confirmedAppointments ?? 0} confirmed`,
    },
    {
      label: 'Waiting for review',
      value: String(d.pendingHospitals + d.pendingProviders + d.pendingDrivers),
      detail: 'New accounts to check',
    },
  ];
  return (
    <Section>
      <AdminPage title="Overview" description="Current totals across ResQ.">
        <MetricGrid metrics={metrics} />
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <Panel title="Accounts to check">
            <div className="space-y-3 p-6 text-sm">
              <div className="flex justify-between text-zinc-300">
                <span>Hospitals</span>
                <b className="font-mono text-white">{d.pendingHospitals}</b>
              </div>
              <div className="flex justify-between text-zinc-300">
                <span>Providers</span>
                <b className="font-mono text-white">{d.pendingProviders}</b>
              </div>
              <div className="flex justify-between text-zinc-300">
                <span>Drivers</span>
                <b className="font-mono text-white">{d.pendingDrivers}</b>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-3 text-xs text-zinc-400">
                <span>Total waiting</span>
                <span className="font-mono font-semibold text-amber-300">
                  {d.pendingHospitals + d.pendingProviders + d.pendingDrivers}
                </span>
              </div>
            </div>
          </Panel>
          <Panel title="Emergency requests">
            <div className="space-y-3 p-6 text-sm">
              <div className="flex justify-between text-zinc-300">
                <span>Open requests</span>
                <b className="font-mono text-rose-400">{d.activeEmergencies ?? 0}</b>
              </div>
              <div className="flex justify-between text-zinc-300">
                <span>Closed emergencies</span>
                <b className="font-mono text-emerald-400">{d.resolvedEmergencies ?? 0}</b>
              </div>
              <div className="flex justify-between text-zinc-300">
                <span>Cancelled requests</span>
                <b className="font-mono text-zinc-400">{d.cancelledEmergencies ?? 0}</b>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-3 text-xs text-zinc-400">
                <span>All emergency requests</span>
                <span className="font-mono font-semibold text-white">{d.totalEmergencies ?? 0}</span>
              </div>
            </div>
          </Panel>
          <Panel title="Care and appointments">
            <div className="space-y-3 p-6 text-sm">
              <div className="flex justify-between text-zinc-300">
                <span>Pending Appointments</span>
                <b className="font-mono text-amber-300">{d.pendingAppointments ?? 0}</b>
              </div>
              <div className="flex justify-between text-zinc-300">
                <span>Confirmed Appointments</span>
                <b className="font-mono text-sky-300">{d.confirmedAppointments ?? 0}</b>
              </div>
              <div className="flex justify-between text-zinc-300">
                <span>Done visits</span>
                <b className="font-mono text-emerald-400">{d.completedAppointments ?? 0}</b>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-3 text-xs text-zinc-400">
                <span>Hospital care requests</span>
                <span className="font-mono font-semibold text-white">{d.totalCareRequests ?? 0}</span>
              </div>
            </div>
          </Panel>
        </div>
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Panel title="Ambulances and drivers">
            <div className="grid grid-cols-2 gap-6 p-6 text-sm">
              <div className="space-y-2.5">
                <p className="font-mono text-xs font-semibold uppercase text-zinc-400">Ambulances</p>
                <div className="flex justify-between text-zinc-300">
                  <span>Available</span>
                  <b className="font-mono text-emerald-400">{d.availableAmbulances ?? 0}</b>
                </div>
                <div className="flex justify-between text-zinc-300">
                  <span>On a trip</span>
                  <b className="font-mono text-amber-300">{d.busyAmbulances ?? 0}</b>
                </div>
                <div className="flex justify-between text-zinc-300">
                  <span>Offline</span>
                  <b className="font-mono text-white">{d.offlineAmbulances ?? 0}</b>
                </div>
                <div className="flex justify-between text-zinc-300">
                  <span>Maintenance</span>
                  <b className="font-mono text-rose-400">{d.maintenanceAmbulances ?? 0}</b>
                </div>
              </div>
              <div className="space-y-2.5">
                <p className="font-mono text-xs font-semibold uppercase text-zinc-400">Drivers</p>
                <div className="flex justify-between text-zinc-300">
                  <span>On duty</span>
                  <b className="font-mono text-emerald-400">{d.onlineDrivers ?? 0}</b>
                </div>
                <div className="flex justify-between text-zinc-300">
                  <span>On a trip</span>
                  <b className="font-mono text-amber-300">{d.busyDrivers ?? 0}</b>
                </div>
                <div className="flex justify-between text-zinc-300">
                  <span>Off duty</span>
                  <b className="font-mono text-white">{d.offlineDrivers ?? 0}</b>
                </div>
              </div>
            </div>
          </Panel>
          <Panel title="Accounts">
            <div className="space-y-3 p-6 text-sm">
              <div className="flex justify-between text-zinc-300">
                <span>Active User Accounts</span>
                <b className="font-mono text-emerald-400">{d.activeUsers}</b>
              </div>
              <div className="flex justify-between text-zinc-300">
                <span>Paused accounts</span>
                <b className="font-mono text-rose-400">{d.suspendedUsers}</b>
              </div>
              <div className="flex justify-between text-zinc-300">
                <span>Verified Hospitals</span>
                <b className="font-mono text-white">
                  {d.verifiedHospitals} / {d.totalHospitals}
                </b>
              </div>
              <div className="flex justify-between text-zinc-300">
                <span>Verified Providers</span>
                <b className="font-mono text-white">
                  {d.verifiedProviders} / {d.totalAmbulanceProviders}
                </b>
              </div>
              <div className="flex justify-between text-zinc-300">
                <span>Verified Drivers</span>
                <b className="font-mono text-white">
                  {d.verifiedDrivers} / {d.totalAmbulanceDrivers}
                </b>
              </div>
            </div>
          </Panel>
        </div>
      </AdminPage>
    </Section>
  );
};

export const AdminUsersPage = () => {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [role, setRole] = useState('');
  const [page, setPage] = useState(1);
  const q = useAdminUsers({
    page,
    limit: 20,
    search,
    status: (status as AdminAccountStatus) || undefined,
    role: (role as AdminUser['role']) || undefined,
  });
  const mutation = useUpdateUserStatus();
  return (
    <Section>
      <AdminPage title="User oversight" description="Search, inspect and manage registered accounts.">
        <Panel title="Users">
          <div className="grid gap-3 border-b border-white/10 p-5 md:grid-cols-[1fr_auto_auto]">
            <AdminInput
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Name, email or phone"
            />
            <AdminSelect
              value={role}
              onChange={(e) => {
                setRole(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All roles</option>
              <option value="USER">USER</option>
              <option value="HOSPITAL">HOSPITAL</option>
              <option value="AMBULANCE_DRIVER">AMBULANCE_DRIVER</option>
              <option value="ADMIN">ADMIN</option>
            </AdminSelect>
            <AdminSelect
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="PENDING">PENDING</option>
              <option value="SUSPENDED">SUSPENDED</option>
              <option value="REJECTED">REJECTED</option>
            </AdminSelect>
          </div>
          {q.isLoading ? (
            <Loading />
          ) : q.isError ? (
            <ErrorBox message={message(q.error)} retry={() => void q.refetch()} />
          ) : !q.data?.items.length ? (
            <Empty label="No users match these filters." />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-white/10 bg-white/[0.02] font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                    <tr>
                      <th className="px-6 py-3.5">User</th>
                      <th className="px-4 py-3.5">Role</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-4 py-3.5">Location</th>
                      <th className="px-4 py-3.5">Verification</th>
                      <th className="px-6 py-3.5">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.07]">
                    {q.data.items.map((u) => (
                      <tr key={u.id} className="hover:bg-white/[0.03]">
                        <td className="px-6 py-4">
                          <b className="text-white">{u.name}</b>
                          <div className="font-mono text-xs text-zinc-400">
                            {u.email} · {u.phone}
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          <Status value={u.role} />
                        </td>
                        <td className="px-4 py-4">
                          <Status value={u.accountStatus} />
                        </td>
                        <td className="px-4 py-4 text-zinc-300">
                          {u.city ?? '—'}, {u.state ?? '—'}
                        </td>
                        <td className="px-4 py-4 font-mono text-xs text-zinc-300">
                          {u.emailVerified && u.phoneVerified ? 'Verified' : 'Partial'}
                        </td>
                        <td className="px-6 py-4">
                          <ConfirmAction
                            label={u.accountStatus !== 'ACTIVE' ? 'Activate' : 'Suspend'}
                            variant={u.accountStatus !== 'ACTIVE' ? 'emerald' : 'danger'}
                            disabled={mutation.isPending}
                            onConfirm={() =>
                              mutation.mutate({
                                id: u.id,
                                status: u.accountStatus !== 'ACTIVE' ? 'ACTIVE' : 'SUSPENDED',
                              })
                            }
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pager {...q.data.pagination} onPage={setPage} />
            </>
          )}
        </Panel>
      </AdminPage>
    </Section>
  );
};

function ApprovalActions({
  id,
  verification,
  accountStatus,
  verify,
  changeStatus,
}: {
  id: string;
  verification: AdminVerificationStatus;
  accountStatus: AdminAccountStatus;
  verify: (id: string, status: AdminVerificationStatus) => void;
  changeStatus: (id: string, status: Extract<AdminAccountStatus, 'ACTIVE' | 'SUSPENDED' | 'REJECTED'>) => void;
}) {
  return (
    <div className="min-w-[210px] space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[11px] text-zinc-400">Verification:</span>
        {verification !== 'VERIFIED' && (
          <ConfirmAction variant="emerald" label="Verify" onConfirm={() => verify(id, 'VERIFIED')} />
        )}
        {verification !== 'REJECTED' && (
          <ConfirmAction variant="danger" label="Reject" onConfirm={() => verify(id, 'REJECTED')} />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[11px] text-zinc-400">Account:</span>
        {accountStatus !== 'ACTIVE' ? (
          <ConfirmAction variant="emerald" label="Activate" onConfirm={() => changeStatus(id, 'ACTIVE')} />
        ) : (
          <ConfirmAction variant="amber" label="Suspend" onConfirm={() => changeStatus(id, 'SUSPENDED')} />
        )}
      </div>
    </div>
  );
}

export const AdminHospitalsPage = () => {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const q = useAdminHospitals({ page, limit: 20, search });
  const verification = useUpdateHospitalVerification();
  const status = useUpdateHospitalStatus();

  const hospitalList = q.data?.items;
  const hospitalMarkers = useMemo(() => {
    if (!hospitalList) return [];
    return hospitalList
      .filter(
        (h) =>
          typeof h.latitude === 'number' &&
          typeof h.longitude === 'number' &&
          Number.isFinite(h.latitude) &&
          Number.isFinite(h.longitude),
      )
      .map((h) => ({
        id: h.id,
        latitude: h.latitude!,
        longitude: h.longitude!,
        title: h.name,
        type: 'HOSPITAL' as const,
        subtitle: `${h.hospitalType} · ${h.city ?? ''}`,
        isEmergency: h.emergencyAvailability === 'AVAILABLE',
      }));
  }, [hospitalList]);

  const mapCenter = useMemo(() => {
    if (hospitalMarkers.length > 0) {
      return { latitude: hospitalMarkers[0].latitude, longitude: hospitalMarkers[0].longitude };
    }
    return DEFAULT_JAIPUR_COORDINATES;
  }, [hospitalMarkers]);

  return (
    <Section>
      <AdminPage
        title="Hospital network"
        description="Registrations with verified intake capabilities, operational status, and GIS coverage."
      >
        {hospitalMarkers.length > 0 && (
          <div className="mb-6">
            <Panel title="Hospitals on the map" description="Shared hospital locations.">
              <div className="p-5">
                <div className="h-[440px] min-h-[400px] w-full overflow-hidden rounded-xl border border-white/10">
                  <MapView
                    center={mapCenter}
                    zoom={11}
                    markers={hospitalMarkers}
                    styles={darkMapStyle}
                    interactive
                    className="h-full w-full"
                  />
                </div>
                <div className="mt-3 flex items-center justify-between font-mono text-xs text-zinc-400">
                  <span>{hospitalMarkers.length} hospital locations</span>
                  <span>Emergency network</span>
                </div>
              </div>
            </Panel>
          </div>
        )}
        <Panel title="Hospitals">
          <div className="border-b border-white/10 p-5">
            <AdminInput
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Hospital, registration number, email or phone"
            />
          </div>
          {q.isLoading ? (
            <Loading />
          ) : q.isError ? (
            <ErrorBox message={message(q.error)} retry={() => void q.refetch()} />
          ) : !q.data?.items.length ? (
            <Empty label="No hospitals found." />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-white/10 bg-white/[0.02] font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                    <tr>
                      <th className="px-6 py-3.5">Hospital</th>
                      <th className="px-4 py-3.5">Type</th>
                      <th className="px-4 py-3.5">Location</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-6 py-3.5">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.07]">
                    {q.data.items.map((h: AdminHospital) => (
                      <tr key={h.id} className="align-top hover:bg-white/[0.03]">
                        <td className="px-6 py-4">
                          <b className="text-white">{h.name}</b>
                          <div className="font-mono text-xs text-zinc-400">
                            {h.registrationNumber} · {h.email}
                          </div>
                        </td>
                        <td className="px-4 py-4 text-zinc-300">{h.hospitalType}</td>
                        <td className="px-4 py-4 text-zinc-300">
                          {h.city ?? '—'}, {h.state ?? '—'}
                        </td>
                        <td className="space-y-1.5 px-4 py-4">
                          <div>
                            <Status value={h.verificationStatus} />
                          </div>
                          <div>
                            <Status value={h.accountStatus} />
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <ApprovalActions
                            id={h.id}
                            verification={h.verificationStatus}
                            accountStatus={h.accountStatus}
                            verify={(id, v) => verification.mutate({ id, verificationStatus: v })}
                            changeStatus={(id, s) => status.mutate({ id, status: s })}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pager {...q.data.pagination} onPage={setPage} />
            </>
          )}
        </Panel>
      </AdminPage>
    </Section>
  );
};

export const AdminAmbulancesPage = () => {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const q = useAdminAmbulances({ page, limit: 20, search });

  const ambulanceList = q.data?.items;
  const ambulanceMarkers = useMemo(() => {
    if (!ambulanceList) return [];
    return ambulanceList
      .filter(
        (a) =>
          typeof a.currentLatitude === 'number' &&
          typeof a.currentLongitude === 'number' &&
          Number.isFinite(a.currentLatitude) &&
          Number.isFinite(a.currentLongitude),
      )
      .map((a) => ({
        id: a.id,
        latitude: a.currentLatitude!,
        longitude: a.currentLongitude!,
        title: a.registrationNumber || a.vehicleNumber || 'Ambulance',
        type: 'AMBULANCE' as const,
        subtitle: `${a.currentStatus} · ${a.ambulanceType}`,
        metadata: {
          vehiclePlate: a.vehicleNumber,
          badgeText: a.currentStatus,
          isAvailable: a.currentStatus === 'AVAILABLE',
        },
      }));
  }, [ambulanceList]);

  const mapCenter = useMemo(() => {
    if (ambulanceMarkers.length > 0) {
      return { latitude: ambulanceMarkers[0].latitude, longitude: ambulanceMarkers[0].longitude };
    }
    return DEFAULT_JAIPUR_COORDINATES;
  }, [ambulanceMarkers]);

  return (
    <Section>
      <AdminPage title="Ambulances" description="Ambulance details and shared locations.">
        {ambulanceMarkers.length > 0 && (
          <div className="mb-6">
            <Panel title="Ambulances on the map" description="Where ambulances have shared their location.">
              <div className="p-5">
                <div className="h-[440px] min-h-[400px] w-full overflow-hidden rounded-xl border border-white/10">
                  <MapView
                    center={mapCenter}
                    zoom={12}
                    markers={ambulanceMarkers}
                    styles={darkMapStyle}
                    interactive
                    className="h-full w-full"
                  />
                </div>
                <div className="mt-3 flex items-center justify-between font-mono text-xs text-zinc-400">
                  <span>{ambulanceMarkers.length} ambulance locations</span>
                  <span>Live locations</span>
                </div>
              </div>
            </Panel>
          </div>
        )}
        <Panel title="Ambulances">
          <div className="border-b border-white/10 p-5">
            <AdminInput
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Registration, vehicle number, or type"
            />
          </div>
          {q.isLoading ? (
            <Loading />
          ) : q.isError ? (
            <ErrorBox message={message(q.error)} retry={() => void q.refetch()} />
          ) : !q.data?.items.length ? (
            <Empty label="No ambulances found." />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-white/10 bg-white/[0.02] font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                    <tr>
                      <th className="px-6 py-3.5">Ambulance</th>
                      <th className="px-4 py-3.5">Provider</th>
                      <th className="px-4 py-3.5">Driver</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-6 py-3.5">Location</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.07]">
                    {q.data.items.map((a: AdminAmbulance) => (
                      <tr key={a.id} className="hover:bg-white/[0.03]">
                        <td className="px-6 py-4">
                          <b className="font-mono text-white">{a.registrationNumber}</b>
                          <div className="font-mono text-xs text-zinc-400">
                            {a.vehicleNumber} · {a.ambulanceType}
                          </div>
                        </td>
                        <td className="px-4 py-4 text-zinc-300">{a.provider?.name ?? 'Not assigned'}</td>
                        <td className="px-4 py-4 text-zinc-300">
                          {a.assignedDriver?.name ?? 'Not assigned'}
                        </td>
                        <td className="space-y-1.5 px-4 py-4">
                          <div>
                            <Status value={a.currentStatus} />
                          </div>
                          <div>
                            <Status value={a.verificationStatus} />
                          </div>
                        </td>
                        <td className="px-6 py-4 font-mono text-xs text-zinc-400">
                          {a.currentLatitude !== undefined && a.currentLongitude !== undefined
                            ? `${a.currentLatitude}, ${a.currentLongitude}`
                            : 'No location shared'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pager {...q.data.pagination} onPage={setPage} />
            </>
          )}
        </Panel>
      </AdminPage>
    </Section>
  );
};

export const AdminProvidersPage = () => {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const q = useAdminProviders({ page, limit: 20, search });
  const v = useUpdateProviderVerification();
  const s = useUpdateProviderStatus();
  return (
    <Section>
      <AdminPage title="Ambulance companies" description="Check company details and account status.">
        <Panel title="Companies">
          <div className="border-b border-white/10 p-5">
            <AdminInput
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Company, registration, email, or phone"
            />
          </div>
          {q.isLoading ? (
            <Loading />
          ) : q.isError ? (
            <ErrorBox message={message(q.error)} retry={() => void q.refetch()} />
          ) : !q.data?.items.length ? (
            <Empty label="No companies found." />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-white/10 bg-white/[0.02] font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                    <tr>
                      <th className="px-6 py-3.5">Company</th>
                      <th className="px-4 py-3.5">City</th>
                      <th className="px-4 py-3.5">Ambulances</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-6 py-3.5">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.07]">
                    {q.data.items.map((p: AdminAmbulanceProvider) => (
                      <tr key={p.id} className="align-top hover:bg-white/[0.03]">
                        <td className="px-6 py-4">
                          <b className="text-white">{p.name}</b>
                          <div className="font-mono text-xs text-zinc-400">
                            {p.registrationNumber} · {p.email}
                          </div>
                        </td>
                        <td className="px-4 py-4 text-zinc-300">
                          {p.city ?? '—'}, {p.state ?? '—'}
                        </td>
                        <td className="px-4 py-4 font-mono text-sky-400">{p.ambulanceCount}</td>
                        <td className="space-y-1.5 px-4 py-4">
                          <div>
                            <Status value={p.verificationStatus} />
                          </div>
                          <div>
                            <Status value={p.accountStatus} />
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <ApprovalActions
                            id={p.id}
                            verification={p.verificationStatus}
                            accountStatus={p.accountStatus}
                            verify={(id, x) => v.mutate({ id, verificationStatus: x })}
                            changeStatus={(id, x) => s.mutate({ id, status: x })}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pager {...q.data.pagination} onPage={setPage} />
            </>
          )}
        </Panel>
      </AdminPage>
    </Section>
  );
};

export const AdminDriversPage = () => {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const q = useAdminDrivers({ page, limit: 20, search });
  const v = useUpdateDriverVerification();
  const s = useUpdateDriverStatus();
  return (
    <Section>
      <AdminPage title="Drivers" description="Check driver details, work status, and assigned ambulance.">
        <Panel title="Drivers">
          <div className="border-b border-white/10 p-5">
            <AdminInput
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Name, email, phone, or license"
            />
          </div>
          {q.isLoading ? (
            <Loading />
          ) : q.isError ? (
            <ErrorBox message={message(q.error)} retry={() => void q.refetch()} />
          ) : !q.data?.items.length ? (
            <Empty label="No drivers found." />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-white/10 bg-white/[0.02] font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                    <tr>
                      <th className="px-6 py-3.5">Driver</th>
                      <th className="px-4 py-3.5">Company</th>
                      <th className="px-4 py-3.5">Ambulance</th>
                      <th className="px-4 py-3.5">City</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-6 py-3.5">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.07]">
                    {q.data.items.map((d: AdminAmbulanceDriver) => (
                      <tr key={d.id} className="align-top hover:bg-white/[0.03]">
                        <td className="px-6 py-4">
                          <b className="text-white">{d.fullName}</b>
                          <div className="font-mono text-xs text-zinc-400">
                            {d.email} · {d.licenseNumber}
                          </div>
                        </td>
                        <td className="px-4 py-4 text-zinc-300">{d.provider?.name ?? 'Not assigned'}</td>
                        <td className="px-4 py-4 font-mono text-xs text-zinc-300">
                          {d.assignedAmbulance?.registrationNumber ?? 'Not assigned'}
                        </td>
                        <td className="px-4 py-4 text-zinc-300">
                          {d.city ?? '—'}, {d.state ?? '—'}
                        </td>
                        <td className="space-y-1.5 px-4 py-4">
                          <div>
                            <Status value={d.licenseVerificationStatus} />
                          </div>
                          <div>
                            <Status value={d.accountStatus} />
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <ApprovalActions
                            id={d.id}
                            verification={d.licenseVerificationStatus}
                            accountStatus={d.accountStatus}
                            verify={(id, x) => v.mutate({ id, verificationStatus: x })}
                            changeStatus={(id, x) => s.mutate({ id, status: x })}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pager {...q.data.pagination} onPage={setPage} />
            </>
          )}
        </Panel>
      </AdminPage>
    </Section>
  );
};

type InterventionTargetStatus =
  | 'REVIEWING'
  | 'PREPARING'
  | 'AMBULANCE_COORDINATION'
  | 'RESOLVED'
  | 'CANCELLED';

const VALID_ADMIN_TRANSITIONS: Record<string, InterventionTargetStatus[]> = {
  RECEIVED: ['REVIEWING', 'PREPARING', 'AMBULANCE_COORDINATION', 'CANCELLED'],
  REVIEWING: ['PREPARING', 'AMBULANCE_COORDINATION', 'CANCELLED'],
  PREPARING: ['AMBULANCE_COORDINATION', 'RESOLVED', 'CANCELLED'],
  AMBULANCE_COORDINATION: ['RESOLVED', 'CANCELLED'],
  RESOLVED: [],
  CANCELLED: [],
};

export const AdminEmergenciesPage = () => {
  const queryClient = useQueryClient();
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [candidateSearch, setCandidateSearch] = useState('');
  const [actionReason, setActionReason] = useState('');
  const [interveningItem, setInterveningItem] = useState<AdminEmergencyListItem | null>(null);
  const [targetStatus, setTargetStatus] = useState<InterventionTargetStatus>('REVIEWING');
  const [interveneReason, setInterveneReason] = useState('');

  const dispatchJobs = useQuery({
    queryKey: ['admin-dispatch-jobs'],
    queryFn: () => adminApi.dispatchJobs({ limit: 50 }),
    refetchInterval: 5000,
  });

  const refreshDispatch = async () => {
    await queryClient.invalidateQueries({ queryKey: ['admin-dispatch-jobs'] });
    await queryClient.invalidateQueries({ queryKey: ['admin', 'emergencies'] });
    await queryClient.invalidateQueries({ queryKey: ['admin-dispatch-candidates'] });
  };

  const defaultJobId =
    dispatchJobs.data?.find((job) => ['EXHAUSTED', 'ESCALATED', 'PENDING'].includes(job.status))?.id || '';
  const selectedJobExists = dispatchJobs.data?.some((job) => job.id === selectedJobId) ?? false;
  const activeJobId =
    selectedJobId === null || (selectedJobId !== '' && !selectedJobExists) ? defaultJobId : selectedJobId;
  const activeJob = dispatchJobs.data?.find((job) => job.id === activeJobId);

  const candidates = useQuery({
    queryKey: ['admin-dispatch-candidates', activeJobId],
    queryFn: () => adminApi.dispatchCandidates(activeJobId),
    enabled: Boolean(activeJob && ['EXHAUSTED', 'ESCALATED', 'PENDING'].includes(activeJob.status)),
    staleTime: 10_000,
  });

  const visibleCandidates = useMemo(() => {
    const needle = candidateSearch.trim().toLowerCase();
    const list = candidates.data?.candidates ?? [];
    if (!needle) return list;
    return list.filter((candidate) =>
      [
        candidate.fullName,
        candidate.phone,
        candidate.ambulance.registrationNumber,
        candidate.ambulance.vehicleNumber,
        candidate.ambulance.ambulanceType,
        ...candidate.ambulance.capabilities,
      ].some((value) => value.toLowerCase().includes(needle)),
    );
  }, [candidateSearch, candidates.data]);

  const retryDispatch = useMutation({
    mutationFn: (id: string) => adminApi.retryDispatchJob(id),
    onSuccess: refreshDispatch,
  });
  const manualDispatch = useMutation({
    mutationFn: ({ id, driverId, reason }: { id: string; driverId: string; reason: string }) =>
      adminApi.manualAssignDispatchJob(id, driverId, reason),
    onSuccess: async () => {
      setActionReason('');
      setSelectedDriverId('');
      await refreshDispatch();
    },
  });
  const escalateDispatch = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      adminApi.escalateDispatchJob(id, reason),
    onSuccess: refreshDispatch,
  });
  const interveneMutation = useMutation({
    mutationFn: ({ id, nextStatus, reason }: { id: string; nextStatus: InterventionTargetStatus; reason: string }) =>
      adminApi.interveneEmergency(id, { targetStatus: nextStatus, reason }),
    onSuccess: async () => {
      setInterveningItem(null);
      setInterveneReason('');
      await refreshDispatch();
    },
  });

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string>('');
  const [page, setPage] = useState(1);
  const q = useAdminEmergencies({
    page,
    limit: 20,
    search: search || undefined,
    status: status || undefined,
  });

  if (q.isLoading)
    return (
      <Section>
        <AdminPage title="Emergency requests">
          <Loading />
        </AdminPage>
      </Section>
    );
  if (q.isError || !q.data)
    return (
      <Section>
        <AdminPage title="Emergency requests">
          <ErrorBox message={message(q.error)} retry={() => void q.refetch()} />
        </AdminPage>
      </Section>
    );

  const itemByCode = new Map(q.data.items.map((x) => [x.requestCode, x]));
  const rows = q.data.items.map((x) => ({
    id: x.requestCode,
    category: x.situationType,
    hospital: x.hospital?.name ?? '—',
    ambulance: x.ambulance?.registrationNumber ?? 'Unassigned',
    eta: x.etaMinutes !== undefined ? `${x.etaMinutes} min` : 'Unavailable',
    status: x.status,
    area: x.pickup.label ?? 'Location unavailable',
  }));

  const availableTransitions = interveningItem ? VALID_ADMIN_TRANSITIONS[interveningItem.status] ?? [] : [];

  return (
    <Section>
      <AdminPage title="Emergency requests" description="Monitor active SOS incidents, dispatch offers, and administrative state transitions.">
        <div className="space-y-6">
          <Panel title="Emergency requests">
            <div className="flex flex-wrap gap-3 border-b border-white/10 p-5">
              <AdminInput
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Request code, emergency type, or ID"
                className="min-w-[220px] flex-1"
              />
              <AdminSelect
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All statuses</option>
                <option value="RECEIVED">New (RECEIVED)</option>
                <option value="REVIEWING">In review</option>
                <option value="PREPARING">Getting ready</option>
                <option value="AMBULANCE_COORDINATION">Ambulance coordination</option>
                <option value="RESOLVED">Closed</option>
                <option value="CANCELLED">Cancelled</option>
              </AdminSelect>
              <AdminButton
                size="sm"
                variant="secondary"
                onClick={() => void q.refetch()}
                icon={<RefreshCw className={`h-4 w-4 ${q.isFetching ? 'animate-spin' : ''}`} />}
              >
                Refresh
              </AdminButton>
            </div>
            {!q.data.items.length ? (
              <Empty label="No emergency requests match these filters." />
            ) : (
              <>
                <EmergencyTable
                  data={rows}
                  onSelect={(requestCode) => {
                    const matched = itemByCode.get(requestCode);
                    if (!matched) return;
                    const nextOpts = VALID_ADMIN_TRANSITIONS[matched.status] ?? [];
                    setInterveningItem(matched);
                    setTargetStatus(nextOpts[0] ?? 'REVIEWING');
                    setInterveneReason('');
                  }}
                />
                <Pager {...q.data.pagination} onPage={setPage} />
              </>
            )}
          </Panel>

          <Panel
            title="Ambulance assignment"
            description="Review eligible drivers, active offers, and decision history for each dispatch job."
          >
            {dispatchJobs.isLoading ? (
              <Loading />
            ) : dispatchJobs.isError ? (
              <ErrorBox message={message(dispatchJobs.error)} retry={() => void dispatchJobs.refetch()} />
            ) : !dispatchJobs.data?.length ? (
              <Empty label="No dispatch jobs have been created." />
            ) : (
              <div className="space-y-4 p-5">
                {dispatchJobs.data.map((job) => (
                  <article
                    key={job.id}
                    className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02]"
                  >
                    <button
                      type="button"
                      aria-expanded={activeJobId === job.id}
                      aria-controls={`dispatch-detail-${job.id}`}
                      onClick={() => {
                        setSelectedJobId(activeJobId === job.id ? '' : job.id);
                        setSelectedDriverId('');
                        setCandidateSearch('');
                        setActionReason('');
                      }}
                      className="flex min-h-14 w-full cursor-pointer flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-left transition hover:bg-white/[0.04]"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-mono text-sm font-semibold text-white">
                          {job.requestCode ?? job.emergencyRequestId}
                        </span>
                        <span className="mt-1 block font-mono text-xs text-zinc-400">
                          {job.situationType ?? job.category} · Round {job.generation} ·{' '}
                          {job.attempts.length} offers
                        </span>
                      </span>
                      <Status value={job.status} />
                    </button>
                    {activeJobId === job.id && (
                      <div
                        id={`dispatch-detail-${job.id}`}
                        className="space-y-4 border-t border-white/10 p-5"
                      >
                        {job.deadlineAt && (
                          <p className="font-mono text-xs text-zinc-400">
                            Current offer expires {new Date(job.deadlineAt).toLocaleString()}.
                          </p>
                        )}
                        {job.escalationReason && (
                          <p className="text-sm text-amber-300">Escalation: {job.escalationReason}</p>
                        )}
                        {job.attempts.length > 0 && (
                          <section aria-labelledby={`dispatch-attempts-${job.id}`}>
                            <h2
                              id={`dispatch-attempts-${job.id}`}
                              className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-400"
                            >
                              Assignment history
                            </h2>
                            <ol className="mt-2 divide-y divide-white/[0.07] border-y border-white/[0.07]">
                              {job.attempts
                                .slice()
                                .reverse()
                                .map((attempt) => (
                                  <li
                                    key={`${attempt.generation}-${attempt.attemptNumber}-${attempt.driverId}`}
                                    className="flex flex-wrap justify-between gap-2 py-2.5 text-xs text-zinc-300"
                                  >
                                    <span>
                                      <b className="text-white">Offer {attempt.attemptNumber}</b> ·{' '}
                                      {statusLabel(attempt.status)} · Driver{' '}
                                      <span className="font-mono text-zinc-400">{attempt.driverId}</span>
                                    </span>
                                    <span className="font-mono text-zinc-400">
                                      {attempt.routeSource === 'DRIVING' &&
                                      attempt.etaSeconds !== undefined
                                        ? `${Math.ceil(attempt.etaSeconds / 60)} min by road`
                                        : `${Math.round(attempt.routeDistanceMeters / 100) / 10} km distance estimate`}
                                    </span>
                                    {attempt.reason && (
                                      <span className="w-full text-zinc-400">{attempt.reason}</span>
                                    )}
                                  </li>
                                ))}
                            </ol>
                          </section>
                        )}
                        {job.events.length > 0 && (
                          <section aria-labelledby={`dispatch-events-${job.id}`}>
                            <h2
                              id={`dispatch-events-${job.id}`}
                              className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-400"
                            >
                              Dispatch events
                            </h2>
                            <ol className="mt-2 space-y-1.5">
                              {job.events
                                .slice()
                                .reverse()
                                .slice(0, 8)
                                .map((event, index) => (
                                  <li
                                    key={`${event.event}-${event.at}-${index}`}
                                    className="font-mono text-xs text-zinc-400"
                                  >
                                    <time dateTime={event.at}>
                                      {new Date(event.at).toLocaleString()}
                                    </time>{' '}
                                    · {statusLabel(event.event)}
                                    {event.reason ? ` — ${event.reason}` : ''}
                                  </li>
                                ))}
                            </ol>
                          </section>
                        )}
                        {['EXHAUSTED', 'ESCALATED', 'PENDING'].includes(job.status) ? (
                          <section
                            className="space-y-4 border-t border-white/10 pt-4"
                            aria-labelledby={`dispatch-actions-${job.id}`}
                          >
                            <div>
                              <h2
                                id={`dispatch-actions-${job.id}`}
                                className="text-sm font-semibold text-white"
                              >
                                Operational Action
                              </h2>
                              <p className="mt-1 text-xs text-zinc-400">
                                Eligible drivers with fresh location are listed below. Manual
                                assignments require at least 5 characters in the reason field.
                              </p>
                            </div>
                            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
                              <label className="sr-only" htmlFor={`candidate-search-${job.id}`}>
                                Search eligible drivers
                              </label>
                              <AdminInput
                                id={`candidate-search-${job.id}`}
                                value={candidateSearch}
                                onChange={(event) => setCandidateSearch(event.target.value)}
                                placeholder="Search name, vehicle, category, or capability"
                              />
                              <AdminButton
                                size="sm"
                                variant="secondary"
                                disabled={
                                  retryDispatch.isPending ||
                                  !['EXHAUSTED', 'ESCALATED'].includes(job.status)
                                }
                                onClick={() => retryDispatch.mutate(job.id)}
                              >
                                Retry dispatch
                              </AdminButton>
                              <AdminButton
                                size="sm"
                                variant="amber"
                                disabled={
                                  escalateDispatch.isPending ||
                                  job.status !== 'EXHAUSTED' ||
                                  actionReason.trim().length < 5
                                }
                                onClick={() =>
                                  escalateDispatch.mutate({
                                    id: job.id,
                                    reason: actionReason.trim(),
                                  })
                                }
                              >
                                Escalate
                              </AdminButton>
                            </div>
                            {candidates.isLoading ? (
                              <Loading />
                            ) : candidates.isError ? (
                              <ErrorBox
                                message={message(candidates.error)}
                                retry={() => void candidates.refetch()}
                              />
                            ) : !visibleCandidates.length ? (
                              <Empty
                                label={
                                  candidateSearch
                                    ? 'No eligible drivers match this search.'
                                    : 'No eligible drivers are available for this request right now.'
                                }
                              />
                            ) : (
                              <fieldset className="space-y-2">
                                <legend className="mb-2 font-mono text-xs font-semibold uppercase tracking-wider text-zinc-400">
                                  Eligible drivers
                                </legend>
                                {visibleCandidates.map((candidate: AdminDispatchCandidate) => (
                                  <label
                                    key={candidate.driverId}
                                    className={`flex min-h-16 cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                                      selectedDriverId === candidate.driverId
                                        ? 'border-rose-500/60 bg-rose-500/15'
                                        : 'border-white/10 bg-white/[0.02] hover:bg-white/[0.05]'
                                    }`}
                                  >
                                    <input
                                      type="radio"
                                      name={`dispatch-driver-${job.id}`}
                                      value={candidate.driverId}
                                      checked={selectedDriverId === candidate.driverId}
                                      onChange={() => setSelectedDriverId(candidate.driverId)}
                                      className="mt-1 h-4 w-4 accent-rose-500"
                                    />
                                    <span className="min-w-0 flex-1">
                                      <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                                        <span className="font-semibold text-white">
                                          {candidate.fullName} ·{' '}
                                          <span className="font-mono text-amber-300">
                                            {candidate.ambulance.vehicleNumber ||
                                              candidate.ambulance.registrationNumber}
                                          </span>
                                        </span>
                                        <span className="font-mono text-xs text-zinc-300">
                                          {candidate.routeSource === 'DRIVING' &&
                                          candidate.etaSeconds !== null
                                            ? `${Math.ceil(candidate.etaSeconds / 60)} min by road`
                                            : `${Math.round(candidate.distanceMeters / 100) / 10} km distance estimate`}
                                        </span>
                                      </span>
                                      <span className="mt-1 block font-mono text-xs text-zinc-400">
                                        {candidate.ambulance.ambulanceType} ·{' '}
                                        {candidate.qualificationStatus} license · GPS{' '}
                                        {candidate.gpsAgeSeconds === null
                                          ? 'unavailable'
                                          : `${candidate.gpsAgeSeconds}s old`}{' '}
                                        · Inspection{' '}
                                        {candidate.ambulance.inspectionStatus.toLowerCase()}
                                      </span>
                                      {candidate.ambulance.capabilities.length > 0 && (
                                        <span className="mt-1 block text-xs text-zinc-400">
                                          Capabilities: {candidate.ambulance.capabilities.join(', ')}
                                        </span>
                                      )}
                                    </span>
                                  </label>
                                ))}
                              </fieldset>
                            )}
                            <label
                              className="block font-mono text-xs font-semibold uppercase tracking-wider text-zinc-400"
                              htmlFor={`dispatch-reason-${job.id}`}
                            >
                              Reason for manual assignment or escalation
                              <AdminTextarea
                                id={`dispatch-reason-${job.id}`}
                                value={actionReason}
                                onChange={(event) => setActionReason(event.target.value)}
                                minLength={5}
                                maxLength={500}
                                rows={2}
                                aria-describedby={`dispatch-reason-help-${job.id}`}
                                className="mt-2 font-sans"
                              />
                            </label>
                            <p id={`dispatch-reason-help-${job.id}`} className="text-xs text-zinc-400">
                              At least 5 characters. Recorded permanently in dispatch events.
                            </p>
                            <div className="flex justify-end">
                              <AdminButton
                                size="sm"
                                variant="primary"
                                disabled={
                                  manualDispatch.isPending ||
                                  actionReason.trim().length < 5 ||
                                  !visibleCandidates.some(
                                    (candidate) => candidate.driverId === selectedDriverId,
                                  )
                                }
                                onClick={() =>
                                  manualDispatch.mutate({
                                    id: job.id,
                                    driverId: selectedDriverId,
                                    reason: actionReason.trim(),
                                  })
                                }
                              >
                                Assign selected driver
                              </AdminButton>
                            </div>
                          </section>
                        ) : (
                          <p className="text-xs text-zinc-400">
                            An offer is active. Wait for driver response or offer expiry before
                            reassigning.
                          </p>
                        )}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
            {(retryDispatch.isError || manualDispatch.isError || escalateDispatch.isError) && (
              <div className="p-4">
                <AdminErrorBanner
                  message={message(
                    retryDispatch.error || manualDispatch.error || escalateDispatch.error,
                  )}
                />
              </div>
            )}
            {(retryDispatch.isSuccess || manualDispatch.isSuccess || escalateDispatch.isSuccess) && (
              <p role="status" aria-live="polite" className="px-5 pb-5 font-mono text-xs text-emerald-300">
                Dispatch action recorded.
              </p>
            )}
          </Panel>
        </div>

        {/* Emergency Intervention Modal */}
        <AdminDetailModal
          open={Boolean(interveningItem)}
          title={
            interveningItem
              ? `Intervene: ${interveningItem.requestCode}`
              : 'Emergency intervention'
          }
          subtitle={
            interveningItem
              ? `${interveningItem.situationType} · Current status: ${interveningItem.status}`
              : undefined
          }
          onClose={() => setInterveningItem(null)}
          footer={
            <>
              <AdminButton
                size="sm"
                variant="secondary"
                onClick={() => setInterveningItem(null)}
              >
                Close
              </AdminButton>
              {availableTransitions.length > 0 && (
                <AdminButton
                  size="sm"
                  variant="primary"
                  disabled={interveneReason.trim().length < 5 || interveneMutation.isPending}
                  onClick={() => {
                    if (!interveningItem) return;
                    interveneMutation.mutate({
                      id: interveningItem.id,
                      nextStatus: targetStatus,
                      reason: interveneReason.trim(),
                    });
                  }}
                >
                  {interveneMutation.isPending ? 'Applying…' : 'Apply Transition'}
                </AdminButton>
              )}
            </>
          }
        >
          {interveningItem && (
            <div className="space-y-4">
              {interveneMutation.isError && (
                <AdminErrorBanner message={message(interveneMutation.error)} />
              )}
              {availableTransitions.length === 0 ? (
                <p className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-xs text-zinc-300">
                  This emergency is in a terminal state ({interveningItem.status}) and cannot be transitioned further.
                </p>
              ) : (
                <>
                  <label className="block font-mono text-xs uppercase tracking-wider text-zinc-400">
                    Target Status
                    <AdminSelect
                      value={targetStatus}
                      onChange={(e) => setTargetStatus(e.target.value as InterventionTargetStatus)}
                      className="mt-2 w-full"
                    >
                      {availableTransitions.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </AdminSelect>
                  </label>
                  <label className="block font-mono text-xs uppercase tracking-wider text-zinc-400">
                    Audit Reason (min 5 characters)
                    <AdminTextarea
                      rows={3}
                      placeholder="Explain why an administrative intervention is needed…"
                      value={interveneReason}
                      onChange={(e) => setInterveneReason(e.target.value)}
                      className="mt-2 font-sans"
                    />
                  </label>
                </>
              )}
            </div>
          )}
        </AdminDetailModal>
      </AdminPage>
    </Section>
  );
};

const ReportDashboard = ({ analytics = false }: { analytics?: boolean }) => {
  const end = new Date();
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 29);
  const [preset, setPreset] = useState<'TODAY' | '7D' | '30D' | '90D' | 'CUSTOM'>('30D');
  const [from, setFrom] = useState(start.toISOString().slice(0, 10));
  const [to, setTo] = useState(end.toISOString().slice(0, 10));
  const invalidRange = Boolean(from && to && from > to);

  const params = useMemo(
    () => ({
      from: !invalidRange && from ? new Date(from + 'T00:00:00.000Z').toISOString() : undefined,
      to: !invalidRange && to ? new Date(to + 'T23:59:59.999Z').toISOString() : undefined,
    }),
    [from, to, invalidRange],
  );
  const overview = useAdminReportOverview(params);
  const emergencies = useAdminEmergencyReports(params);
  const operational = useAdminAnalytics(params);

  const refresh = () => {
    void overview.refetch();
    void emergencies.refetch();
    void operational.refetch();
  };

  const apply = (p: 'TODAY' | '7D' | '30D' | '90D') => {
    const e = new Date();
    const s = new Date(e);
    s.setUTCDate(s.getUTCDate() - (p === 'TODAY' ? 0 : p === '7D' ? 6 : p === '30D' ? 29 : 89));
    setPreset(p);
    setFrom(s.toISOString().slice(0, 10));
    setTo(e.toISOString().slice(0, 10));
  };

  const exportCsv = async () => {
    try {
      const blob = await adminApi.exportReports({ ...params, format: 'csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'resq-emergency-report.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      window.alert(message(e));
    }
  };

  const exportJson = async () => {
    try {
      const blob = await adminApi.exportReports({ ...params, format: 'json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'resq-emergency-report.json';
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      window.alert(message(e));
    }
  };

  if (overview.isLoading || emergencies.isLoading || operational.isLoading) {
    return (
      <Section>
        <AdminPage title={analytics ? 'Analytics' : 'Reports'}>
          <Loading />
        </AdminPage>
      </Section>
    );
  }
  if (overview.isError || emergencies.isError || operational.isError) {
    return (
      <Section>
        <AdminPage title={analytics ? 'Analytics' : 'Reports'}>
          <ErrorBox
            message={message(overview.error || emergencies.error || operational.error)}
            retry={refresh}
          />
        </AdminPage>
      </Section>
    );
  }
  if (!overview.data || !emergencies.data || !operational.data) {
    return (
      <Section>
        <AdminPage title={analytics ? 'Analytics' : 'Reports'}>
          <Empty label="No operational data available for this period." />
        </AdminPage>
      </Section>
    );
  }

  const d = overview.data;
  const hospitalData = emergencies.data.hospitals.map((x) => ({ label: x.name, value: x.value }));

  return (
    <Section>
      <AdminPage
        title={analytics ? 'Analytics' : 'Reports'}
        description="Operational SLA, emergency demand breakdown, and fleet metrics across custom UTC windows."
        action={
          <div className="flex flex-wrap gap-2 print:hidden">
            <AdminButton size="sm" variant="secondary" onClick={() => window.print()}>
              Print
            </AdminButton>
            <AdminButton
              size="sm"
              variant="secondary"
              onClick={refresh}
              icon={<RefreshCw className="h-4 w-4" />}
            >
              Refresh
            </AdminButton>
            <AdminButton
              size="sm"
              variant="secondary"
              onClick={() => void exportJson()}
              icon={<Download className="h-4 w-4" />}
            >
              Export JSON
            </AdminButton>
            <AdminButton
              size="sm"
              variant="primary"
              onClick={() => void exportCsv()}
              icon={<Download className="h-4 w-4" />}
            >
              Export CSV
            </AdminButton>
          </div>
        }
      >
        <Panel title="Reporting Window">
          <div className="flex flex-wrap items-center gap-2.5 p-5">
            {(['TODAY', '7D', '30D', '90D', 'CUSTOM'] as const).map((p) => (
              <AdminButton
                key={p}
                size="sm"
                variant={preset === p ? 'primary' : 'secondary'}
                onClick={() => (p === 'CUSTOM' ? setPreset('CUSTOM') : apply(p))}
              >
                {p === 'TODAY'
                  ? 'Today'
                  : p === '7D'
                    ? 'Last 7 days'
                    : p === '30D'
                      ? 'Last 30 days'
                      : p === '90D'
                        ? 'Last 90 days'
                        : 'Custom'}
              </AdminButton>
            ))}
            {preset === 'CUSTOM' && (
              <>
                <label className="flex items-center gap-2 font-mono text-xs text-zinc-400">
                  From
                  <AdminInput
                    type="date"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                    className="h-9 w-40 font-mono"
                  />
                </label>
                <label className="flex items-center gap-2 font-mono text-xs text-zinc-400">
                  To
                  <AdminInput
                    type="date"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                    className="h-9 w-40 font-mono"
                  />
                </label>
              </>
            )}
          </div>
          {invalidRange && (
            <div className="px-5 pb-4">
              <AdminErrorBanner message="Start date must be on or before end date." />
            </div>
          )}
          <div className="border-t border-white/[0.07] px-5 py-3 font-mono text-xs text-zinc-400">
            Range: {from} to {to} (UTC). Last updated: {new Date(d.generatedAt).toLocaleString()}.
          </div>
        </Panel>

        <div className="mt-6">
          <MetricGrid
            metrics={[
              { label: 'Emergency requests', value: String(d.emergencies.totalRequests), detail: 'Selected period' },
              { label: 'Active emergencies', value: String(d.emergencies.activeRequests), detail: 'Selected period' },
              { label: 'Resolved', value: String(d.emergencies.resolved), detail: 'Selected period' },
              { label: 'Cancelled', value: String(d.emergencies.cancelled), detail: 'Selected period' },
              {
                label: 'Appointments',
                value: String(d.appointments?.total ?? 0),
                detail: `${d.appointments?.confirmed ?? 0} confirmed · ${d.appointments?.pending ?? 0} pending`,
              },
              {
                label: 'Care Requests',
                value: String(d.careRequests?.total ?? 0),
                detail: `${d.careRequests?.accepted ?? 0} accepted · ${d.careRequests?.pending ?? 0} pending`,
              },
              { label: 'Hospitals in network', value: String(d.hospitals.total), detail: `${d.hospitals.verified} verified` },
              { label: 'Ambulances in fleet', value: String(d.ambulances.total), detail: `${d.ambulances.available} available now` },
              { label: 'Drivers', value: String(d.drivers.total), detail: `${d.drivers.online} online` },
            ]}
          />
        </div>

        {d.emergencies.totalRequests === 0 ? (
          <div className="mt-6">
            <Panel title="Emergency analytics">
              <Empty label="No emergency requests in selected period." />
            </Panel>
          </div>
        ) : (
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <TrendChart
              title="Daily emergency volume"
              description="Requests grouped by UTC date."
              data={emergencies.data.trend.map((x) => ({ label: x._id, value: x.value }))}
            />
            <CategoryChart
              title="Emergency status"
              data={emergencies.data.status.map((x) => ({ label: statusLabel(x._id), value: x.value }))}
            />
            <CategoryChart
              title="Emergency type"
              data={emergencies.data.situations.map((x) => ({ label: x._id, value: x.value }))}
            />
            <CategoryChart title="Requests by hospital" data={hospitalData} />
            <Panel title="Ambulance operations">
              <div className="grid grid-cols-2 gap-4 p-6 text-sm">
                {operational.data.ambulanceStatus.map((x) => (
                  <div key={x.label} className="flex justify-between text-zinc-300">
                    <span>{x.label}</span>
                    <b className="font-mono text-white">{x.value}</b>
                  </div>
                ))}
              </div>
            </Panel>
            {analytics && (
              <Panel title="SLA & Resolution Telemetry">
                <div className="space-y-3 p-6 text-sm">
                  <div className="flex justify-between text-zinc-300">
                    <span>Cases closed</span>
                    <b className="font-mono text-emerald-400">
                      {operational.data.resolutionRatio === null
                        ? 'Not known'
                        : `${(operational.data.resolutionRatio * 100).toFixed(1)}%`}
                    </b>
                  </div>
                  <div className="flex justify-between text-zinc-300">
                    <span>Average time to review</span>
                    <b className="font-mono text-amber-300">
                      {operational.data.responseToReview.averageMinutes === null
                        ? 'Not known'
                        : `${operational.data.responseToReview.averageMinutes.toFixed(1)} min`}
                    </b>
                  </div>
                  <div className="flex justify-between text-zinc-300">
                    <span>Cases counted</span>
                    <b className="font-mono text-white">{operational.data.responseToReview.samples}</b>
                  </div>
                </div>
              </Panel>
            )}
          </div>
        )}
      </AdminPage>
    </Section>
  );
};

export const AdminReportsPage = () => <ReportDashboard />;
export const AdminAnalyticsPage = () => <ReportDashboard analytics />;
export const AdminSettingsPage = () => (
  <Section>
    <AdminPage title="Settings" description="Administrative security controls.">
      <Panel title="Account safety">
        <div className="p-6 text-sm text-zinc-400">
          Platform-wide policies are managed under Platform Settings.
        </div>
      </Panel>
    </AdminPage>
  </Section>
);
export default AdminOverviewPage;
