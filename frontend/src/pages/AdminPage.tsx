import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Download, RefreshCw } from 'lucide-react';
import { AdminPage, MetricGrid, Panel } from '../components/admin/AdminPrimitives';
import { CategoryChart, TrendChart } from '../components/admin/AdminCharts';
import { EmergencyTable } from '../components/admin/AdminTables';
import { Button } from '../components/common/Button';
import { MapView } from '../components/map/MapView';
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
import type { AdminAccountStatus, AdminAmbulance, AdminAmbulanceDriver, AdminAmbulanceProvider, AdminHospital, AdminUser, AdminVerificationStatus } from '../types/adminManagement';
import { adminApi, type AdminDispatchCandidate } from '../services/adminApi';

const Section = ({ children }: { children: ReactNode }) => <div className="w-full">{children}</div>;
const ErrorBox = ({ message, retry }: { message: string; retry: () => void }) => <div className="flex items-center justify-between gap-4 border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"><span>{message}</span><Button size="sm" variant="secondary" onClick={retry} icon={<RefreshCw className="h-4 w-4" />}>Try again</Button></div>;
const Loading = () => <div className="flex items-center justify-center p-12 text-sm text-slate-500">Loading admin data…</div>;
const Empty = ({ label }: { label: string }) => <div className="p-10 text-center text-sm text-slate-500">{label}</div>;
const statusLabel = (value: string) => value.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
const Status = ({ value }: { value: string }) => <span className="inline-flex rounded-full bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700">{statusLabel(value)}</span>;
const Pager = ({ page, totalPages, onPage }: { page: number; totalPages: number; onPage: (page: number) => void }) => <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500"><span>Page {page} of {Math.max(totalPages, 1)}</span><div className="flex gap-2"><Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)} icon={<ChevronLeft className="h-4 w-4" />}>Back</Button><Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => onPage(page + 1)} icon={<ChevronRight className="h-4 w-4" />}>Next</Button></div></div>;
const Search = ({ value, onChange, placeholder = 'Search…' }: { value: string; onChange: (v: string) => void; placeholder?: string }) => <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-100" />;
const Select = ({ value, onChange, children }: { value: string; onChange: (v: string) => void; children: ReactNode }) => <select value={value} onChange={(e) => onChange(e.target.value)} className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm outline-none">{children}</select>;
const ConfirmAction = ({ label, onConfirm, disabled = false }: { label: string; onConfirm: () => void; disabled?: boolean }) => <Button size="sm" variant="secondary" disabled={disabled} onClick={() => { if (window.confirm(`Are you sure you want to ${label.toLowerCase()}?`)) onConfirm(); }}>{label}</Button>;
const message = (error: unknown): string => error instanceof Error && error.message === 'Failed to fetch'
  ? 'Cannot connect. Check your internet and try again.'
  : 'Something went wrong. Try again.';

export const AdminOverviewPage = () => {
  const q = useAdminOverview();
  if (q.isLoading) return <Section><AdminPage title="Overview" description="Current ResQ totals."><Loading /></AdminPage></Section>;
  if (q.isError || !q.data) return <Section><AdminPage title="Overview"><ErrorBox message={message(q.error)} retry={() => void q.refetch()} /></AdminPage></Section>;
  const d = q.data;
  const metrics = [
    { label: 'Users', value: String(d.totalUsers), detail: `${d.activeUsers} active` },
    { label: 'Hospitals', value: String(d.totalHospitals), detail: `${d.verifiedHospitals} verified` },
    { label: 'Providers', value: String(d.totalAmbulanceProviders), detail: `${d.verifiedProviders} verified` },
    { label: 'Ambulances', value: String(d.totalAmbulances), detail: `${d.availableAmbulances ?? 0} available` },
    { label: 'Drivers', value: String(d.totalAmbulanceDrivers), detail: `${d.onlineDrivers ?? 0} online` },
    { label: 'Emergency requests', value: String(d.totalEmergencies ?? 0), detail: `${d.activeEmergencies ?? 0} open · ${d.resolvedEmergencies ?? 0} closed` },
    { label: 'Appointments', value: String(d.totalAppointments ?? 0), detail: `${d.pendingAppointments ?? 0} pending · ${d.confirmedAppointments ?? 0} confirmed` },
    { label: 'Waiting for review', value: String(d.pendingHospitals + d.pendingProviders + d.pendingDrivers), detail: 'New accounts to check' },
  ];
  return (
    <Section>
      <AdminPage title="Overview" description="Current totals from ResQ.">
        <MetricGrid metrics={metrics} />
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <Panel title="Accounts to check">
            <div className="space-y-3 p-5 text-sm">
              <div className="flex justify-between"><span>Hospitals</span><b>{d.pendingHospitals}</b></div>
              <div className="flex justify-between"><span>Providers</span><b>{d.pendingProviders}</b></div>
              <div className="flex justify-between"><span>Drivers</span><b>{d.pendingDrivers}</b></div>
              <div className="border-t border-slate-100 pt-2 flex justify-between text-xs text-slate-500">
                <span>Total waiting</span>
                <span className="font-semibold text-amber-700">{d.pendingHospitals + d.pendingProviders + d.pendingDrivers}</span>
              </div>
            </div>
          </Panel>
          <Panel title="Emergency requests">
            <div className="space-y-3 p-5 text-sm">
              <div className="flex justify-between"><span>Open requests</span><b className="text-red-700">{d.activeEmergencies ?? 0}</b></div>
              <div className="flex justify-between"><span>Closed emergencies</span><b className="text-emerald-700">{d.resolvedEmergencies ?? 0}</b></div>
              <div className="flex justify-between"><span>Cancelled requests</span><b className="text-slate-600">{d.cancelledEmergencies ?? 0}</b></div>
              <div className="border-t border-slate-100 pt-2 flex justify-between text-xs text-slate-500">
                <span>All emergency requests</span>
                <span className="font-semibold">{d.totalEmergencies ?? 0}</span>
              </div>
            </div>
          </Panel>
          <Panel title="Care and appointments">
            <div className="space-y-3 p-5 text-sm">
              <div className="flex justify-between"><span>Pending Appointments</span><b className="text-amber-700">{d.pendingAppointments ?? 0}</b></div>
              <div className="flex justify-between"><span>Confirmed Appointments</span><b className="text-teal-700">{d.confirmedAppointments ?? 0}</b></div>
              <div className="flex justify-between"><span>Done visits</span><b className="text-emerald-700">{d.completedAppointments ?? 0}</b></div>
              <div className="border-t border-slate-100 pt-2 flex justify-between text-xs text-slate-500">
                <span>Hospital care requests</span>
                <span className="font-semibold">{d.totalCareRequests ?? 0}</span>
              </div>
            </div>
          </Panel>
        </div>
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Panel title="Ambulances and drivers">
            <div className="grid grid-cols-2 gap-4 p-5 text-sm">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-500 uppercase">Ambulances</p>
                <div className="flex justify-between"><span>Available</span><b className="text-emerald-700">{d.availableAmbulances ?? 0}</b></div>
                <div className="flex justify-between"><span>On a trip</span><b className="text-amber-700">{d.busyAmbulances ?? 0}</b></div>
                <div className="flex justify-between"><span>Offline</span><b>{d.offlineAmbulances ?? 0}</b></div>
                <div className="flex justify-between"><span>Maintenance</span><b>{d.maintenanceAmbulances ?? 0}</b></div>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-500 uppercase">Drivers</p>
                <div className="flex justify-between"><span>On duty</span><b className="text-emerald-700">{d.onlineDrivers ?? 0}</b></div>
                <div className="flex justify-between"><span>On a trip</span><b className="text-amber-700">{d.busyDrivers ?? 0}</b></div>
                <div className="flex justify-between"><span>Off duty</span><b>{d.offlineDrivers ?? 0}</b></div>
              </div>
            </div>
          </Panel>
          <Panel title="Accounts">
            <div className="space-y-3 p-5 text-sm">
              <div className="flex justify-between"><span>Active User Accounts</span><b className="text-emerald-700">{d.activeUsers}</b></div>
              <div className="flex justify-between"><span>Paused accounts</span><b className="text-rose-700">{d.suspendedUsers}</b></div>
              <div className="flex justify-between"><span>Verified Hospitals</span><b>{d.verifiedHospitals} / {d.totalHospitals}</b></div>
              <div className="flex justify-between"><span>Verified Providers</span><b>{d.verifiedProviders} / {d.totalAmbulanceProviders}</b></div>
              <div className="flex justify-between"><span>Verified Drivers</span><b>{d.verifiedDrivers} / {d.totalAmbulanceDrivers}</b></div>
            </div>
          </Panel>
        </div>
      </AdminPage>
    </Section>
  );
};

export const AdminUsersPage = () => {
  const [search, setSearch] = useState(''); const [status, setStatus] = useState(''); const [role, setRole] = useState(''); const [page, setPage] = useState(1); const q = useAdminUsers({ page, limit: 20, search, status: status as AdminAccountStatus | undefined, role: role as AdminUser['role'] | undefined }); const mutation = useUpdateUserStatus();
  return <Section><AdminPage title="User oversight" description="Search, inspect and manage registered accounts."><Panel title="Users"><div className="grid gap-2 border-b border-slate-200 p-4 md:grid-cols-[1fr_auto_auto]"><Search value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Name, email or phone" /><Select value={role} onChange={(v) => { setRole(v); setPage(1); }}><option value="">All roles</option><option>USER</option><option>HOSPITAL</option><option>AMBULANCE_DRIVER</option><option>ADMIN</option></Select><Select value={status} onChange={(v) => { setStatus(v); setPage(1); }}><option value="">All statuses</option><option>ACTIVE</option><option>PENDING</option><option>SUSPENDED</option><option>REJECTED</option></Select></div>{q.isLoading ? <Loading /> : q.isError ? <ErrorBox message={message(q.error)} retry={() => void q.refetch()} /> : !q.data?.items.length ? <Empty label="No users match these filters." /> : <><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-slate-200 text-xs text-slate-500"><th className="px-4 py-3">User</th><th>Role</th><th>Status</th><th>Location</th><th>Verification</th><th>Action</th></tr></thead><tbody>{q.data.items.map((u) => <tr key={u.id} className="border-b border-slate-100"><td className="px-4 py-3"><b>{u.name}</b><div className="text-xs text-slate-500">{u.email} · {u.phone}</div></td><td><Status value={u.role} /></td><td><Status value={u.accountStatus} /></td><td>{u.city ?? '—'}, {u.state ?? '—'}</td><td>{u.emailVerified && u.phoneVerified ? 'Verified' : 'Partial'}</td><td><ConfirmAction label={u.accountStatus !== 'ACTIVE' ? 'Activate' : 'Suspend'} disabled={mutation.isPending} onConfirm={() => mutation.mutate({ id: u.id, status: u.accountStatus !== 'ACTIVE' ? 'ACTIVE' : 'SUSPENDED' })} /></td></tr>)}</tbody></table></div><Pager {...q.data.pagination} onPage={setPage} /></>}</Panel></AdminPage></Section>;
};

function ApprovalActions({ id, verification, accountStatus, verify, changeStatus }: { id: string; verification: AdminVerificationStatus; accountStatus: AdminAccountStatus; verify: (id: string, status: AdminVerificationStatus) => void; changeStatus: (id: string, status: Extract<AdminAccountStatus, 'ACTIVE' | 'SUSPENDED' | 'REJECTED'>) => void }) { return <div className="flex flex-wrap gap-2"><Status value={`V: ${verification}`} /><Status value={`A: ${accountStatus}`} />{verification !== 'VERIFIED' && <ConfirmAction label="Verify" onConfirm={() => verify(id, 'VERIFIED')} />}{verification !== 'REJECTED' && <ConfirmAction label="Reject" onConfirm={() => verify(id, 'REJECTED')} />}{accountStatus !== 'ACTIVE' ? <ConfirmAction label="Activate" onConfirm={() => changeStatus(id, 'ACTIVE')} /> : <ConfirmAction label="Suspend" onConfirm={() => changeStatus(id, 'SUSPENDED')} />}</div>; }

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
      .filter((h) => typeof h.latitude === 'number' && typeof h.longitude === 'number' && Number.isFinite(h.latitude) && Number.isFinite(h.longitude))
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
      <AdminPage title="Hospital network" description="Real registrations with verified intake capabilities, status, and GIS network coverage.">
        {hospitalMarkers.length > 0 && (
          <div className="mb-6">
            <Panel title="Hospitals on the map" description="Where hospitals have shared their location.">
              <div className="p-4">
                <div className="min-h-[400px] h-[440px] w-full overflow-hidden rounded-xl border border-slate-200">
                  <MapView center={mapCenter} zoom={11} markers={hospitalMarkers} interactive className="h-full w-full" />
                </div>
                <div className="mt-2.5 flex items-center justify-between text-xs text-slate-500">
                  <span>{hospitalMarkers.length} hospital locations</span>
                  <span>Emergency care</span>
                </div>
              </div>
            </Panel>
          </div>
        )}
        <Panel title="Hospitals">
          <div className="p-4">
            <Search value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Hospital, registration number, email or phone" />
          </div>
          {q.isLoading ? <Loading /> : q.isError ? <ErrorBox message={message(q.error)} retry={() => void q.refetch()} /> : !q.data?.items.length ? <Empty label="No hospitals found." /> : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="px-4 py-3">Hospital</th>
                      <th>Type</th>
                      <th>Location</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {q.data.items.map((h: AdminHospital) => (
                      <tr key={h.id} className="border-b border-slate-100 align-top">
                        <td className="px-4 py-3">
                          <b>{h.name}</b>
                          <div className="text-xs text-slate-500">{h.registrationNumber} · {h.email}</div>
                        </td>
                        <td>{h.hospitalType}</td>
                        <td>{h.city ?? '—'}, {h.state ?? '—'}</td>
                        <td>
                          <Status value={h.verificationStatus} />
                          <div className="mt-1"><Status value={h.accountStatus} /></div>
                        </td>
                        <td>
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
      .filter((a) => typeof a.currentLatitude === 'number' && typeof a.currentLongitude === 'number' && Number.isFinite(a.currentLatitude) && Number.isFinite(a.currentLongitude))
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
              <div className="p-4">
                <div className="min-h-[400px] h-[440px] w-full overflow-hidden rounded-xl border border-slate-200">
                  <MapView center={mapCenter} zoom={12} markers={ambulanceMarkers} interactive className="h-full w-full" />
                </div>
                <div className="mt-2.5 flex items-center justify-between text-xs text-slate-500">
                  <span>{ambulanceMarkers.length} ambulance locations</span>
                  <span>Live locations</span>
                </div>
              </div>
            </Panel>
          </div>
        )}
        <Panel title="Ambulances">
          <div className="p-4">
            <Search value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Registration, vehicle number, or type" />
          </div>
          {q.isLoading ? <Loading /> : q.isError ? <ErrorBox message={message(q.error)} retry={() => void q.refetch()} /> : !q.data?.items.length ? <Empty label="No ambulances found." /> : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="px-4 py-3">Ambulance</th>
                      <th>Provider</th>
                      <th>Driver</th>
                      <th>Status</th>
                      <th>Location</th>
                    </tr>
                  </thead>
                  <tbody>
                    {q.data.items.map((a: AdminAmbulance) => (
                      <tr key={a.id} className="border-b border-slate-100">
                        <td className="px-4 py-3">
                          <b>{a.registrationNumber}</b>
                          <div className="text-xs text-slate-500">{a.vehicleNumber} · {a.ambulanceType}</div>
                        </td>
                        <td>{a.provider?.name ?? 'Not assigned'}</td>
                        <td>{a.assignedDriver?.name ?? 'Not assigned'}</td>
                        <td>
                          <Status value={a.currentStatus} />
                          <div className="mt-1"><Status value={a.verificationStatus} /></div>
                        </td>
                        <td>{a.currentLatitude !== undefined && a.currentLongitude !== undefined ? `${a.currentLatitude}, ${a.currentLongitude}` : 'No location shared'}</td>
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

export const AdminProvidersPage = () => { const [search,setSearch]=useState(''); const [page,setPage]=useState(1); const q=useAdminProviders({page,limit:20,search}); const v=useUpdateProviderVerification(); const s=useUpdateProviderStatus(); return <Section><AdminPage title="Ambulance companies" description="Check company details and account status."><Panel title="Companies"><div className="p-4"><Search value={search} onChange={(x)=>{setSearch(x);setPage(1)}} placeholder="Company, registration, email, or phone"/></div>{q.isLoading?<Loading/>:q.isError?<ErrorBox message={message(q.error)} retry={()=>void q.refetch()}/>:!q.data?.items.length?<Empty label="No companies found."/>:<><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-slate-200 text-xs text-slate-500"><th className="px-4 py-3">Company</th><th>City</th><th>Ambulances</th><th>Status</th><th>Actions</th></tr></thead><tbody>{q.data.items.map((p:AdminAmbulanceProvider)=><tr key={p.id} className="border-b border-slate-100 align-top"><td className="px-4 py-3"><b>{p.name}</b><div className="text-xs text-slate-500">{p.registrationNumber} · {p.email}</div></td><td>{p.city??'—'}, {p.state??'—'}</td><td>{p.ambulanceCount}</td><td><Status value={p.verificationStatus}/><div className="mt-1"><Status value={p.accountStatus}/></div></td><td><ApprovalActions id={p.id} verification={p.verificationStatus} accountStatus={p.accountStatus} verify={(id,x)=>v.mutate({id,verificationStatus:x})} changeStatus={(id,x)=>s.mutate({id,status:x})}/></td></tr>)}</tbody></table></div><Pager {...q.data.pagination} onPage={setPage}/></>}</Panel></AdminPage></Section>; };

export const AdminDriversPage = () => { const [search,setSearch]=useState(''); const [page,setPage]=useState(1); const q=useAdminDrivers({page,limit:20,search}); const v=useUpdateDriverVerification(); const s=useUpdateDriverStatus(); return <Section><AdminPage title="Drivers" description="Check driver details, work status, and assigned ambulance."><Panel title="Drivers"><div className="p-4"><Search value={search} onChange={(x)=>{setSearch(x);setPage(1)}} placeholder="Name, email, phone, or license"/></div>{q.isLoading?<Loading/>:q.isError?<ErrorBox message={message(q.error)} retry={()=>void q.refetch()}/>:!q.data?.items.length?<Empty label="No drivers found."/>:<><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-slate-200 text-xs text-slate-500"><th className="px-4 py-3">Driver</th><th>Company</th><th>Ambulance</th><th>City</th><th>Status</th><th>Actions</th></tr></thead><tbody>{q.data.items.map((d:AdminAmbulanceDriver)=><tr key={d.id} className="border-b border-slate-100 align-top"><td className="px-4 py-3"><b>{d.fullName}</b><div className="text-xs text-slate-500">{d.email} · {d.licenseNumber}</div></td><td>{d.provider?.name??'Not assigned'}</td><td>{d.assignedAmbulance?.registrationNumber??'Not assigned'}</td><td>{d.city??'—'}, {d.state??'—'}</td><td><Status value={d.licenseVerificationStatus}/><div className="mt-1"><Status value={d.accountStatus}/></div></td><td><ApprovalActions id={d.id} verification={d.licenseVerificationStatus} accountStatus={d.accountStatus} verify={(id,x)=>v.mutate({id,verificationStatus:x})} changeStatus={(id,x)=>s.mutate({id,status:x})}/></td></tr>)}</tbody></table></div><Pager {...q.data.pagination} onPage={setPage}/></>}</Panel></AdminPage></Section>; };

export const AdminEmergenciesPage = () => {
  const queryClient = useQueryClient();
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [candidateSearch, setCandidateSearch] = useState('');
  const [actionReason, setActionReason] = useState('');
  const dispatchJobs = useQuery({ queryKey: ['admin-dispatch-jobs'], queryFn: () => adminApi.dispatchJobs({ limit: 50 }), refetchInterval: 5000 });
  const refreshDispatch = async () => {
    await queryClient.invalidateQueries({ queryKey: ['admin-dispatch-jobs'] });
    await queryClient.invalidateQueries({ queryKey: ['admin-emergencies'] });
    await queryClient.invalidateQueries({ queryKey: ['admin-dispatch-candidates'] });
  };
  const defaultJobId = dispatchJobs.data?.find((job) => ['EXHAUSTED', 'ESCALATED', 'PENDING'].includes(job.status))?.id || '';
  const selectedJobExists = dispatchJobs.data?.some((job) => job.id === selectedJobId) ?? false;
  const activeJobId = selectedJobId === null || (selectedJobId !== '' && !selectedJobExists) ? defaultJobId : selectedJobId;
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
  const retryDispatch = useMutation({ mutationFn: (id: string) => adminApi.retryDispatchJob(id), onSuccess: refreshDispatch });
  const manualDispatch = useMutation({
    mutationFn: ({ id, driverId, reason }: { id: string; driverId: string; reason: string }) => adminApi.manualAssignDispatchJob(id, driverId, reason),
    onSuccess: async () => {
      setActionReason('');
      setSelectedDriverId('');
      await refreshDispatch();
    },
  });
  const escalateDispatch = useMutation({ mutationFn: ({ id, reason }: { id: string; reason: string }) => adminApi.escalateDispatchJob(id, reason), onSuccess: refreshDispatch });
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string>('');
  const [page, setPage] = useState(1);
  const q = useAdminEmergencies({ page, limit: 20, search: search || undefined, status: status || undefined });
  if (q.isLoading) return <Section><AdminPage title="Emergency requests"><Loading /></AdminPage></Section>;
  if (q.isError || !q.data) return <Section><AdminPage title="Emergency requests"><ErrorBox message={message(q.error)} retry={() => void q.refetch()} /></AdminPage></Section>;
  const rows = q.data.items.map((x) => ({
    id: x.requestCode,
    category: x.situationType,
    hospital: x.hospital?.name ?? '—',
    ambulance: x.ambulance?.registrationNumber ?? 'Unassigned',
    eta: x.etaMinutes !== undefined ? `${x.etaMinutes} min` : 'Unavailable',
    status: x.status,
    area: x.pickup.label ?? 'Location unavailable',
  }));
  return (
    <Section>
      <AdminPage title="Emergency requests" description="View emergency requests and their ambulance details.">
        <Panel title="Emergency requests">
          <div className="flex flex-wrap gap-2 border-b border-slate-200 p-4">
            <Search value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Request code, emergency type, or ID" />
            <Select value={status} onChange={(v) => { setStatus(v); setPage(1); }}>
              <option value="">All statuses</option>
              <option value="RECEIVED">New</option>
              <option value="REVIEWING">In review</option>
              <option value="PREPARING">Getting ready</option>
              <option value="AMBULANCE_COORDINATION">Ambulance on the way</option>
              <option value="RESOLVED">Closed</option>
              <option value="CANCELLED">Cancelled</option>
            </Select>
            <Button size="sm" variant="secondary" onClick={() => void q.refetch()} icon={<RefreshCw className="h-4 w-4" />}>Refresh</Button>
          </div>
          {!q.data.items.length ? (
            <Empty label="No emergency requests match these filters." />
          ) : (
            <>
              <EmergencyTable data={rows} />
              <Pager {...q.data.pagination} onPage={setPage} />
            </>
          )}
        </Panel>
        <Panel title="Ambulance assignment" description="Review eligible drivers, active offers, and the decision history for each dispatch job.">
          {dispatchJobs.isLoading ? <Loading /> : dispatchJobs.isError ? <ErrorBox message={message(dispatchJobs.error)} retry={() => void dispatchJobs.refetch()} /> : !dispatchJobs.data?.length ? <Empty label="No dispatch jobs have been created." /> : (
            <div className="space-y-3 p-4">
              {dispatchJobs.data.map((job) => (
                <article key={job.id} className="overflow-hidden rounded-xl border border-slate-200">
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
                    className="flex min-h-14 w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-teal-700"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-slate-950">{job.requestCode ?? job.emergencyRequestId}</span>
                      <span className="mt-1 block text-xs text-slate-500">{job.situationType ?? job.category} · Round {job.generation} · {job.attempts.length} offers</span>
                    </span>
                    <Status value={job.status} />
                  </button>
                  {activeJobId === job.id && (
                    <div id={`dispatch-detail-${job.id}`} className="space-y-4 border-t border-slate-200 p-4">
                      {job.deadlineAt && <p className="text-xs text-slate-600">Current offer expires {new Date(job.deadlineAt).toLocaleString()}.</p>}
                      {job.escalationReason && <p className="text-sm text-amber-900">Escalation: {job.escalationReason}</p>}
                      {job.attempts.length > 0 && (
                        <section aria-labelledby={`dispatch-attempts-${job.id}`}>
                          <h4 id={`dispatch-attempts-${job.id}`} className="text-xs font-bold uppercase tracking-wide text-slate-600">Assignment history</h4>
                          <ol className="mt-2 divide-y divide-slate-100 border-y border-slate-100">
                            {job.attempts.slice().reverse().map((attempt) => (
                              <li key={`${attempt.generation}-${attempt.attemptNumber}-${attempt.driverId}`} className="flex flex-wrap justify-between gap-2 py-2 text-xs">
                                <span><b>Offer {attempt.attemptNumber}</b> · {statusLabel(attempt.status)} · Driver {attempt.driverId}</span>
                                <span className="text-slate-600">
                                  {attempt.routeSource === 'DRIVING' && attempt.etaSeconds !== undefined
                                    ? `${Math.ceil(attempt.etaSeconds / 60)} min by road`
                                    : `${Math.round(attempt.routeDistanceMeters / 100) / 10} km distance estimate`}
                                </span>
                                {attempt.reason && <span className="w-full text-slate-500">{attempt.reason}</span>}
                              </li>
                            ))}
                          </ol>
                        </section>
                      )}
                      {job.events.length > 0 && (
                        <section aria-labelledby={`dispatch-events-${job.id}`}>
                          <h4 id={`dispatch-events-${job.id}`} className="text-xs font-bold uppercase tracking-wide text-slate-600">Dispatch events</h4>
                          <ol className="mt-2 space-y-1">
                            {job.events.slice().reverse().slice(0, 8).map((event, index) => (
                              <li key={`${event.event}-${event.at}-${index}`} className="text-xs text-slate-600">
                                <time dateTime={event.at}>{new Date(event.at).toLocaleString()}</time> · {statusLabel(event.event)}{event.reason ? ` — ${event.reason}` : ''}
                              </li>
                            ))}
                          </ol>
                        </section>
                      )}
                      {['EXHAUSTED', 'ESCALATED', 'PENDING'].includes(job.status) ? (
                        <section className="space-y-3 border-t border-slate-200 pt-4" aria-labelledby={`dispatch-actions-${job.id}`}>
                          <div>
                            <h4 id={`dispatch-actions-${job.id}`} className="text-sm font-bold text-slate-900">Choose an operational action</h4>
                            <p className="mt-1 text-xs text-slate-600">Currently eligible drivers with fresh location are listed. Manual assignments and escalations require a reason.</p>
                          </div>
                          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
                            <label className="sr-only" htmlFor={`candidate-search-${job.id}`}>Search eligible drivers</label>
                            <input
                              id={`candidate-search-${job.id}`}
                              value={candidateSearch}
                              onChange={(event) => setCandidateSearch(event.target.value)}
                              placeholder="Search name, vehicle, category, or capability"
                              className="h-10 min-w-0 rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                            />
                            <Button size="sm" variant="secondary" disabled={retryDispatch.isPending || !['EXHAUSTED', 'ESCALATED'].includes(job.status)} onClick={() => retryDispatch.mutate(job.id)}>Retry dispatch</Button>
                            <Button size="sm" variant="secondary" disabled={escalateDispatch.isPending || job.status !== 'EXHAUSTED' || actionReason.trim().length < 5} onClick={() => escalateDispatch.mutate({ id: job.id, reason: actionReason.trim() })}>Escalate</Button>
                          </div>
                          {candidates.isLoading ? <Loading /> : candidates.isError ? <ErrorBox message={message(candidates.error)} retry={() => void candidates.refetch()} /> : !visibleCandidates.length ? (
                            <Empty label={candidateSearch ? 'No eligible drivers match this search.' : 'No eligible drivers are available for this request right now.'} />
                          ) : (
                            <fieldset className="space-y-1">
                              <legend className="mb-2 text-xs font-semibold text-slate-700">Eligible drivers</legend>
                              {visibleCandidates.map((candidate: AdminDispatchCandidate) => (
                                <label key={candidate.driverId} className="flex min-h-16 cursor-pointer items-start gap-3 border-b border-slate-100 px-2 py-3 hover:bg-slate-50">
                                  <input
                                    type="radio"
                                    name={`dispatch-driver-${job.id}`}
                                    value={candidate.driverId}
                                    checked={selectedDriverId === candidate.driverId}
                                    onChange={() => setSelectedDriverId(candidate.driverId)}
                                    className="mt-1 h-4 w-4 accent-teal-700"
                                  />
                                  <span className="min-w-0 flex-1">
                                    <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                                      <span className="font-semibold text-slate-900">{candidate.fullName} · {candidate.ambulance.vehicleNumber || candidate.ambulance.registrationNumber}</span>
                                      <span className="text-xs text-slate-700">
                                        {candidate.routeSource === 'DRIVING' && candidate.etaSeconds !== null
                                          ? `${Math.ceil(candidate.etaSeconds / 60)} min by road`
                                          : `${Math.round(candidate.distanceMeters / 100) / 10} km distance estimate`}
                                      </span>
                                    </span>
                                    <span className="mt-1 block text-xs text-slate-600">
                                      {candidate.ambulance.ambulanceType} · {candidate.qualificationStatus} license · GPS {candidate.gpsAgeSeconds === null ? 'unavailable' : `${candidate.gpsAgeSeconds}s old`} · Inspection {candidate.ambulance.inspectionStatus.toLowerCase()}
                                    </span>
                                    {candidate.ambulance.capabilities.length > 0 && <span className="mt-1 block text-xs text-slate-500">Capabilities: {candidate.ambulance.capabilities.join(', ')}</span>}
                                  </span>
                                </label>
                              ))}
                            </fieldset>
                          )}
                          <label className="block text-xs font-semibold text-slate-700" htmlFor={`dispatch-reason-${job.id}`}>
                            Reason for manual assignment or escalation
                            <textarea
                              id={`dispatch-reason-${job.id}`}
                              value={actionReason}
                              onChange={(event) => setActionReason(event.target.value)}
                              minLength={5}
                              maxLength={500}
                              rows={2}
                              aria-describedby={`dispatch-reason-help-${job.id}`}
                              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                            />
                          </label>
                          <p id={`dispatch-reason-help-${job.id}`} className="text-xs text-slate-500">At least 5 characters. The reason is recorded with the dispatch event.</p>
                          <div className="flex justify-end">
                            <Button
                              size="sm"
                              variant="primary"
                              disabled={manualDispatch.isPending || actionReason.trim().length < 5 || !visibleCandidates.some((candidate) => candidate.driverId === selectedDriverId)}
                              onClick={() => manualDispatch.mutate({ id: job.id, driverId: selectedDriverId, reason: actionReason.trim() })}
                            >
                              Assign selected driver
                            </Button>
                          </div>
                        </section>
                      ) : (
                        <p className="text-xs text-slate-600">An offer is active. Wait for the driver's response or offer expiry before choosing another driver.</p>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
          {(retryDispatch.isError || manualDispatch.isError || escalateDispatch.isError) && <p role="alert" aria-live="assertive" className="px-4 pb-4 text-sm text-rose-700">{message(retryDispatch.error || manualDispatch.error || escalateDispatch.error)}</p>}
          {(retryDispatch.isSuccess || manualDispatch.isSuccess || escalateDispatch.isSuccess) && <p role="status" aria-live="polite" className="px-4 pb-4 text-sm text-emerald-700">Dispatch action recorded.</p>}
        </Panel>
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
  const params = useMemo(() => ({
    from: from ? new Date(from + 'T00:00:00.000Z').toISOString() : undefined,
    to: to ? new Date(to + 'T23:59:59.999Z').toISOString() : undefined,
  }), [from, to]);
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
    return <Section><AdminPage title={analytics ? 'Analytics' : 'Reports'}><Loading /></AdminPage></Section>;
  }
  if (overview.isError || emergencies.isError || operational.isError) {
    return <Section><AdminPage title={analytics ? 'Analytics' : 'Reports'}><ErrorBox message={message(overview.error || emergencies.error || operational.error)} retry={refresh} /></AdminPage></Section>;
  }
  if (!overview.data || !emergencies.data || !operational.data) {
    return <Section><AdminPage title={analytics ? 'Analytics' : 'Reports'}><Empty label="No operational data available for this period." /></AdminPage></Section>;
  }
  const d = overview.data;
  const hospitalData = emergencies.data.hospitals.map((x) => ({ label: x.name, value: x.value }));
  return (
    <Section>
      <AdminPage
        title={analytics ? 'Analytics' : 'Reports'}
        description="Reports for the dates you choose."
        action={
          <div className="flex gap-2 print:hidden">
            <Button size="sm" variant="secondary" onClick={() => window.print()}>Print</Button>
            <Button size="sm" variant="secondary" onClick={refresh} icon={<RefreshCw className="h-4 w-4" />}>Refresh</Button>
            <Button size="sm" variant="secondary" onClick={exportJson} icon={<Download className="h-4 w-4" />}>Save JSON file</Button>
            <Button size="sm" variant="primary" onClick={exportCsv} icon={<Download className="h-4 w-4" />}>Save CSV file</Button>
          </div>
        }
      >
        <Panel title="Date range">
          <div className="flex flex-wrap items-center gap-2 p-4">
            {(['TODAY', '7D', '30D', '90D', 'CUSTOM'] as const).map((p) => (
              <Button key={p} size="sm" variant={preset === p ? 'primary' : 'secondary'} onClick={() => p === 'CUSTOM' ? setPreset('CUSTOM') : apply(p)}>
                {p === 'TODAY' ? 'Today' : p === '7D' ? 'Last 7 days' : p === '30D' ? 'Last 30 days' : p === '90D' ? 'Last 90 days' : 'Custom'}
              </Button>
            ))}
            {preset === 'CUSTOM' && (
              <>
                <label className="text-xs text-slate-500">Start date<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="ml-1 h-9 rounded-md border border-slate-200 px-2 text-sm" /></label>
                <label className="text-xs text-slate-500">End date<input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="ml-1 h-9 rounded-md border border-slate-200 px-2 text-sm" /></label>
              </>
            )}
            <Button size="sm" variant="secondary" onClick={refresh} icon={<RefreshCw className="h-4 w-4" />}>Refresh</Button>
            <Button size="sm" variant="secondary" onClick={exportJson} icon={<Download className="h-4 w-4" />}>Save JSON file</Button>
            <Button size="sm" variant="primary" onClick={exportCsv} icon={<Download className="h-4 w-4" />}>Save CSV file</Button>
          </div>
          <div className="px-4 pb-4 text-xs text-slate-500">Dates: {from} to {to} (UTC). Last updated: {new Date(d.generatedAt).toLocaleString()}.</div>
        </Panel>
        <div className="mt-6">
          <MetricGrid metrics={[
            { label: 'Emergency requests', value: String(d.emergencies.totalRequests), detail: 'Selected period' },
            { label: 'Active emergencies', value: String(d.emergencies.activeRequests), detail: 'Selected period' },
            { label: 'Resolved', value: String(d.emergencies.resolved), detail: 'Selected period' },
            { label: 'Cancelled', value: String(d.emergencies.cancelled), detail: 'Selected period' },
            { label: 'Appointments', value: String(d.appointments?.total ?? 0), detail: `${d.appointments?.confirmed ?? 0} confirmed · ${d.appointments?.pending ?? 0} pending` },
            { label: 'Care Requests', value: String(d.careRequests?.total ?? 0), detail: `${d.careRequests?.accepted ?? 0} accepted · ${d.careRequests?.pending ?? 0} pending` },
            { label: 'Hospitals in network', value: String(d.hospitals.total), detail: `${d.hospitals.verified} verified` },
            { label: 'Ambulances in fleet', value: String(d.ambulances.total), detail: `${d.ambulances.available} available now` },
            { label: 'Drivers', value: String(d.drivers.total), detail: `${d.drivers.online} online` },
          ]} />
        </div>
        {d.emergencies.totalRequests === 0 ? (
          <div className="mt-6"><Panel title="Emergency analytics"><Empty label="No emergency requests in selected period." /></Panel></div>
        ) : (
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <TrendChart title="Daily emergency volume" description="Requests grouped by UTC date." data={emergencies.data.trend.map((x) => ({ label: x._id, value: x.value }))} />
            <CategoryChart title="Emergency status" data={emergencies.data.status.map((x) => ({ label: statusLabel(x._id), value: x.value }))} />
            <CategoryChart title="Emergency type" data={emergencies.data.situations.map((x) => ({ label: x._id, value: x.value }))} />
            <CategoryChart title="Requests by hospital" data={hospitalData} />
            <Panel title="Ambulance operations">
              <div className="grid grid-cols-2 gap-3 p-5 text-sm">
                {operational.data.ambulanceStatus.map((x) => (
                  <div key={x.label} className="flex justify-between"><span>{x.label}</span><b>{x.value}</b></div>
                ))}
              </div>
            </Panel>
            {analytics && (
              <Panel title="How cases were handled">
                <div className="space-y-3 p-5 text-sm">
                  <div className="flex justify-between"><span>Cases closed</span><b>{operational.data.resolutionRatio === null ? 'Not known' : `${(operational.data.resolutionRatio * 100).toFixed(1)}%`}</b></div>
                  <div className="flex justify-between"><span>Average time to review</span><b>{operational.data.responseToReview.averageMinutes === null ? 'Not known' : `${operational.data.responseToReview.averageMinutes.toFixed(1)} min`}</b></div>
                  <div className="flex justify-between"><span>Cases counted</span><b>{operational.data.responseToReview.samples}</b></div>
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
export const AdminSettingsPage = () => <Section><AdminPage title="Settings" description="There are no admin settings to change here."><Panel title="Account safety"><div className="p-5 text-sm text-slate-600">The system checks who can sign in and what they can do. Settings are not saved on this page.</div></Panel></AdminPage></Section>;
export default AdminOverviewPage;
