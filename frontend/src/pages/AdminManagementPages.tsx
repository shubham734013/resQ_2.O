import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { AdminPage, Panel } from '../components/admin/AdminPrimitives';
import { Button } from '../components/common/Button';
import {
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
import type { AdminAccountStatus, AdminListParams, AdminRole, AdminVerificationStatus } from '../types/adminManagement';

const Loading = () => <div className="p-10 text-center text-sm text-slate-500">Loading live admin data…</div>;
const Empty = ({ label }: { label: string }) => <div className="p-10 text-center text-sm text-slate-500">{label}</div>;
const statusLabel = (value: string) => value.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
const Status = ({ value }: { value: string }) => <span className="inline-flex rounded-full bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700">{statusLabel(value)}</span>;
const ErrorBox = ({ retry }: { retry: () => void }) => <div className="flex items-center justify-between gap-4 border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"><span>Could not load admin data. Try again.</span><Button size="sm" variant="secondary" onClick={retry} icon={<RefreshCw className="h-4 w-4" />}>Try again</Button></div>;
const Search = ({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) => <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="h-10 min-w-[220px] flex-1 rounded-md border border-slate-200 bg-white px-3 text-sm outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-100" />;
const Select = ({ value, onChange, children }: { value: string; onChange: (value: string) => void; children: ReactNode }) => <select value={value} onChange={(e) => onChange(e.target.value)} className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm outline-none">{children}</select>;
const Pager = ({ page, totalPages, onPage }: { page: number; totalPages: number; onPage: (page: number) => void }) => <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500"><span>Page {page} of {Math.max(totalPages, 1)}</span><div className="flex gap-2"><Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)} icon={<ChevronLeft className="h-4 w-4" />}>Back</Button><Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => onPage(page + 1)} icon={<ChevronRight className="h-4 w-4" />}>Next</Button></div></div>;
const useDebounced = (value: string, delay = 350) => { const [result, setResult] = useState(value); useEffect(() => { const id = window.setTimeout(() => setResult(value), delay); return () => window.clearTimeout(id); }, [value, delay]); return result; };
const useFilters = () => { const [searchInput, setSearchInput] = useState(''); const search = useDebounced(searchInput); const [page, setPage] = useState(1); const update = (fn: () => void) => { fn(); setPage(1); }; return { searchInput, search, setSearchInput, page, setPage, update }; };
const DetailLink = ({ to }: { to: string }) => <Link className="font-medium text-slate-700 underline-offset-2 hover:underline" to={to}>View details</Link>;
const ConfirmAction = ({ label, onConfirm, disabled, size = 'sm' }: { label: string; onConfirm: () => void; disabled?: boolean; size?: 'sm' | 'md' | 'lg' }) => <Button size={size} variant="secondary" disabled={disabled} onClick={() => { if (window.confirm(`Are you sure you want to ${label.toLowerCase()}?`)) onConfirm(); }}>{label}</Button>;

const ManagementShell = ({ title, description, children }: { title: string; description: string; children: ReactNode }) => <div className="w-full"><AdminPage title={title} description={description}>{children}</AdminPage></div>;

export const AdminUsersManagementPage = () => {
  const f = useFilters(); const [role, setRole] = useState(''); const [status, setStatus] = useState('');
  const [city, setCity] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [sortBy, setSortBy] = useState('createdAt'); const [sortOrder, setSortOrder] = useState<'asc'|'desc'>('desc');
  const params: AdminListParams = { page:f.page, limit:20, search:f.search, role:role as AdminRole|undefined, status:status as AdminAccountStatus|undefined, city:city || undefined, from:from || undefined, to:to || undefined, sortBy, sortOrder };
  const q=useAdminUsers(params); const mutation=useUpdateUserStatus();
  const clear=()=>{f.setSearchInput('');setRole('');setStatus('');setCity('');setFrom('');setTo('');setSortBy('createdAt');setSortOrder('desc');f.setPage(1);};
  return <ManagementShell title="Users" description="Find and manage user accounts."><Panel title="Users"><div className="flex flex-wrap gap-2 border-b border-slate-200 p-4"><Search value={f.searchInput} onChange={f.setSearchInput} placeholder="Name, email, or phone" /><Select value={role} onChange={(v)=>f.update(()=>setRole(v))}><option value="">All roles</option><option value="USER">User</option><option value="HOSPITAL">Hospital</option><option value="AMBULANCE_DRIVER">Ambulance driver</option><option value="ADMIN">Admin</option></Select><Select value={status} onChange={(v)=>f.update(()=>setStatus(v))}><option value="">All statuses</option><option value="PENDING">Waiting</option><option value="ACTIVE">Active</option><option value="SUSPENDED">Paused</option><option value="REJECTED">Declined</option></Select><input value={city} onChange={(e)=>f.update(()=>setCity(e.target.value))} placeholder="City" className="h-10 w-32 rounded-md border border-slate-200 px-3 text-sm" /><input aria-label="Start date" type="date" value={from} onChange={(e)=>f.update(()=>setFrom(e.target.value))} className="h-10 rounded-md border border-slate-200 px-3 text-sm" /><input aria-label="End date" type="date" value={to} onChange={(e)=>f.update(()=>setTo(e.target.value))} className="h-10 rounded-md border border-slate-200 px-3 text-sm" /><Select value={sortBy} onChange={(v)=>f.update(()=>setSortBy(v))}><option value="createdAt">Newest</option><option value="name">Name</option><option value="email">Email</option><option value="role">Role</option><option value="accountStatus">Status</option></Select><Select value={sortOrder} onChange={(v)=>setSortOrder(v as 'asc'|'desc')}><option value="desc">Newest first</option><option value="asc">Oldest first</option></Select><Button size="sm" variant="ghost" onClick={clear}>Clear</Button></div>{q.isLoading?<Loading/>:q.isError?<ErrorBox retry={()=>void q.refetch()}/>:!q.data?.items.length?<Empty label="No users match these filters."/>:<><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-slate-200 text-xs text-slate-500"><th className="px-4 py-3">User</th><th>Role</th><th>Status</th><th>City</th><th>Checks</th><th>Details</th><th>Actions</th></tr></thead><tbody>{q.data.items.map(u=><tr key={u.id} className="border-b border-slate-100"><td className="px-4 py-3"><b>{u.name}</b><div className="text-xs text-slate-500">{u.email} · {u.phone}</div></td><td><Status value={u.role}/></td><td><Status value={u.accountStatus}/></td><td>{u.city??'—'}, {u.state??'—'}</td><td>{u.emailVerified&&u.phoneVerified?'Done':'Not all done'}</td><td><DetailLink to={`/admin/users/${u.id}`}/></td><td><div className="flex flex-wrap gap-2"><ConfirmAction disabled={mutation.isPending} label={u.accountStatus!=='ACTIVE'?'Activate':'Suspend'} onConfirm={()=>mutation.mutate({id:u.id,status:u.accountStatus!=='ACTIVE'?'ACTIVE':'SUSPENDED'})}/>{u.accountStatus!=='REJECTED'&&<ConfirmAction disabled={mutation.isPending} label="Decline" onConfirm={()=>mutation.mutate({id:u.id,status:'REJECTED'})}/>}</div></td></tr>)}</tbody></table></div><Pager {...q.data.pagination} onPage={f.setPage}/></>}</Panel></ManagementShell>;
};

const ApprovalActions = ({ id, verification, accountStatus, verify, changeStatus, pending, size = 'sm' }: { id:string; verification:AdminVerificationStatus; accountStatus:AdminAccountStatus; verify:(id:string,status:AdminVerificationStatus)=>void; changeStatus:(id:string,status:Extract<AdminAccountStatus,'ACTIVE'|'SUSPENDED'|'REJECTED'>)=>void; pending:boolean; size?:'sm'|'md'|'lg' }) => (
  <div className="grid gap-3 sm:grid-cols-2">
    <div role="group" aria-label="License verification actions">
      <p className="mb-1.5 text-xs font-semibold text-slate-600">License check · <Status value={verification}/></p>
      <div className="flex flex-wrap gap-2">
        {verification!=='VERIFIED'&&<ConfirmAction size={size} disabled={pending} label="Verify" onConfirm={()=>verify(id,'VERIFIED')}/>}
        {verification!=='REJECTED'&&<ConfirmAction size={size} disabled={pending} label="Reject" onConfirm={()=>verify(id,'REJECTED')}/>}
      </div>
    </div>
    <div role="group" aria-label="Account status actions">
      <p className="mb-1.5 text-xs font-semibold text-slate-600">Account · <Status value={accountStatus}/></p>
      <div className="flex flex-wrap gap-2">
        {accountStatus!=='ACTIVE'
          ? <ConfirmAction size={size} disabled={pending} label="Activate" onConfirm={()=>changeStatus(id,'ACTIVE')}/>
          : <ConfirmAction size={size} disabled={pending} label="Suspend" onConfirm={()=>changeStatus(id,'SUSPENDED')}/>}
      </div>
    </div>
  </div>
);

export const AdminHospitalsManagementPage = () => {
  const f=useFilters(); const [verification,setVerification]=useState(''); const [status,setStatus]=useState(''); const [city,setCity]=useState(''); const [hospitalType,setHospitalType]=useState(''); const [sortBy,setSortBy]=useState('createdAt');
  const q=useAdminHospitals({page:f.page,limit:20,search:f.search,verification:verification as AdminVerificationStatus|undefined,status:status as AdminAccountStatus|undefined,city:city||undefined,hospitalType:hospitalType||undefined,sortBy});
  const v=useUpdateHospitalVerification(); const s=useUpdateHospitalStatus();
  const clear=()=>{f.setSearchInput('');setVerification('');setStatus('');setCity('');setHospitalType('');setSortBy('createdAt');f.setPage(1);};
  return <ManagementShell title="Hospitals" description="Check hospital details and account status."><Panel title="Hospitals"><div className="flex flex-wrap gap-2 border-b border-slate-200 p-4"><Search value={f.searchInput} onChange={f.setSearchInput} placeholder="Name, registration, email, or phone"/><Select value={verification} onChange={v=>f.update(()=>setVerification(v))}><option value="">All checks</option><option value="PENDING">Waiting</option><option value="VERIFIED">Checked</option><option value="REJECTED">Declined</option></Select><Select value={status} onChange={v=>f.update(()=>setStatus(v))}><option value="">All account statuses</option><option value="PENDING">Waiting</option><option value="ACTIVE">Active</option><option value="SUSPENDED">Paused</option><option value="REJECTED">Declined</option></Select><input value={city} onChange={e=>f.update(()=>setCity(e.target.value))} placeholder="City" className="h-10 w-32 rounded-md border border-slate-200 px-3 text-sm"/><input value={hospitalType} onChange={e=>f.update(()=>setHospitalType(e.target.value))} placeholder="Hospital type" className="h-10 w-36 rounded-md border border-slate-200 px-3 text-sm"/><Select value={sortBy} onChange={v=>f.update(()=>setSortBy(v))}><option value="createdAt">Newest</option><option value="name">Name</option><option value="city">City</option><option value="verificationStatus">Check</option></Select><Button size="sm" variant="ghost" onClick={clear}>Clear</Button></div>{(v.isError||s.isError)&&<div role="alert" className="m-4 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{v.error instanceof Error?v.error.message:s.error instanceof Error?s.error.message:'Could not update the hospital. Try again.'}</div>}{q.isLoading?<Loading/>:q.isError?<ErrorBox retry={()=>void q.refetch()}/>:!q.data?.items.length?<Empty label="No hospitals found."/>:<><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-slate-200 text-xs text-slate-500"><th className="px-4 py-3">Hospital</th><th>Type</th><th>City</th><th>Emergency care</th><th>Status</th><th>Details</th><th>Actions</th></tr></thead><tbody>{q.data.items.map(h=><tr key={h.id} className="border-b border-slate-100 align-top"><td className="px-4 py-3"><b>{h.name}</b><div className="text-xs text-slate-500">{h.registrationNumber} · {h.email}</div></td><td>{h.hospitalType}</td><td>{h.city??'—'}, {h.state??'—'}</td><td>{statusLabel(h.emergencyAvailability)}</td><td><Status value={h.verificationStatus}/><div className="mt-1"><Status value={h.accountStatus}/></div></td><td><DetailLink to={`/admin/hospitals/${h.id}`}/></td><td><ApprovalActions id={h.id} verification={h.verificationStatus} accountStatus={h.accountStatus} pending={v.isPending||s.isPending} verify={(id,x)=>v.mutate({id,verificationStatus:x})} changeStatus={(id,x)=>s.mutate({id,status:x})}/></td></tr>)}</tbody></table></div><Pager {...q.data.pagination} onPage={f.setPage}/></>}</Panel></ManagementShell>;
};

export const AdminProvidersManagementPage = () => {
  const f=useFilters(); const [verification,setVerification]=useState(''); const [status,setStatus]=useState(''); const [city,setCity]=useState(''); const [sortBy,setSortBy]=useState('createdAt');
  const q=useAdminProviders({page:f.page,limit:20,search:f.search,verification:verification as AdminVerificationStatus|undefined,status:status as AdminAccountStatus|undefined,city:city||undefined,sortBy});
  const v=useUpdateProviderVerification(); const s=useUpdateProviderStatus();
  const clear=()=>{f.setSearchInput('');setVerification('');setStatus('');setCity('');setSortBy('createdAt');f.setPage(1);};
  return <ManagementShell title="Ambulance companies" description="Check company details and account status."><Panel title="Companies"><div className="flex flex-wrap gap-2 border-b border-slate-200 p-4"><Search value={f.searchInput} onChange={f.setSearchInput} placeholder="Company, registration, email, or phone"/><Select value={verification} onChange={v=>f.update(()=>setVerification(v))}><option value="">All checks</option><option value="PENDING">Waiting</option><option value="VERIFIED">Checked</option><option value="REJECTED">Declined</option></Select><Select value={status} onChange={v=>f.update(()=>setStatus(v))}><option value="">All account statuses</option><option value="PENDING">Waiting</option><option value="ACTIVE">Active</option><option value="SUSPENDED">Paused</option><option value="REJECTED">Declined</option></Select><input value={city} onChange={e=>f.update(()=>setCity(e.target.value))} placeholder="City" className="h-10 w-32 rounded-md border border-slate-200 px-3 text-sm"/><Select value={sortBy} onChange={v=>f.update(()=>setSortBy(v))}><option value="createdAt">Newest</option><option value="name">Name</option><option value="city">City</option><option value="verificationStatus">Check</option></Select><Button size="sm" variant="ghost" onClick={clear}>Clear</Button></div>{q.isLoading?<Loading/>:q.isError?<ErrorBox retry={()=>void q.refetch()}/>:!q.data?.items.length?<Empty label="No companies found."/>:<><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-slate-200 text-xs text-slate-500"><th className="px-4 py-3">Company</th><th>City</th><th>Service</th><th>Ambulances</th><th>Status</th><th>Details</th><th>Actions</th></tr></thead><tbody>{q.data.items.map(p=><tr key={p.id} className="border-b border-slate-100 align-top"><td className="px-4 py-3"><b>{p.name}</b><div className="text-xs text-slate-500">{p.registrationNumber} · {p.email}</div></td><td>{p.city??'—'}, {p.state??'—'}</td><td>{p.serviceType}</td><td>{p.ambulanceCount}</td><td><Status value={p.verificationStatus}/><div className="mt-1"><Status value={p.accountStatus}/></div></td><td><DetailLink to={`/admin/providers/${p.id}`}/></td><td><ApprovalActions id={p.id} verification={p.verificationStatus} accountStatus={p.accountStatus} pending={v.isPending||s.isPending} verify={(id,x)=>v.mutate({id,verificationStatus:x})} changeStatus={(id,x)=>s.mutate({id,status:x})}/></td></tr>)}</tbody></table></div><Pager {...q.data.pagination} onPage={f.setPage}/></>}</Panel></ManagementShell>;
};

export const AdminAmbulancesManagementPage = () => {
  const f=useFilters(); const [currentStatus,setCurrentStatus]=useState(''); const [verification,setVerification]=useState(''); const [provider,setProvider]=useState(''); const [sortBy,setSortBy]=useState('createdAt');
  const q=useAdminAmbulances({page:f.page,limit:20,search:f.search,currentStatus:currentStatus||undefined,verification:verification as AdminVerificationStatus|undefined,provider:provider||undefined,sortBy});
  const clear=()=>{f.setSearchInput('');setCurrentStatus('');setVerification('');setProvider('');setSortBy('createdAt');f.setPage(1);};
  return <ManagementShell title="Ambulances" description="View ambulances, their drivers, and their locations."><Panel title="Ambulances"><div className="flex flex-wrap gap-2 border-b border-slate-200 p-4"><Search value={f.searchInput} onChange={f.setSearchInput} placeholder="Registration, vehicle number, or type"/><Select value={currentStatus} onChange={v=>f.update(()=>setCurrentStatus(v))}><option value="">All statuses</option><option value="AVAILABLE">Ready</option><option value="BUSY">On a trip</option><option value="OFFLINE">Offline</option><option value="MAINTENANCE">Being fixed</option></Select><Select value={verification} onChange={v=>f.update(()=>setVerification(v))}><option value="">All checks</option><option value="PENDING">Waiting</option><option value="VERIFIED">Checked</option><option value="REJECTED">Declined</option></Select><input aria-label="Company ID" value={provider} onChange={e=>f.update(()=>setProvider(e.target.value))} placeholder="Company ID" className="h-10 w-48 rounded-md border border-slate-200 px-3 text-sm"/><Select value={sortBy} onChange={v=>f.update(()=>setSortBy(v))}><option value="createdAt">Newest</option><option value="registrationNumber">Registration</option><option value="vehicleNumber">Vehicle</option><option value="currentStatus">Status</option></Select><Button size="sm" variant="ghost" onClick={clear}>Clear</Button></div>{q.isLoading?<Loading/>:q.isError?<ErrorBox retry={()=>void q.refetch()}/>:!q.data?.items.length?<Empty label="No ambulances found."/>:<><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-slate-200 text-xs text-slate-500"><th className="px-4 py-3">Ambulance</th><th>Company</th><th>Driver</th><th>Status</th><th>Location</th><th>Details</th></tr></thead><tbody>{q.data.items.map(a=><tr key={a.id} className="border-b border-slate-100"><td className="px-4 py-3"><b>{a.registrationNumber}</b><div className="text-xs text-slate-500">{a.vehicleNumber} · {a.ambulanceType}</div></td><td>{a.provider?.name??'Not assigned'}</td><td>{a.assignedDriver?.name??'Not assigned'}</td><td><Status value={a.currentStatus}/><div className="mt-1"><Status value={a.verificationStatus}/></div></td><td>{a.currentLatitude!==undefined&&a.currentLongitude!==undefined?`${a.currentLatitude}, ${a.currentLongitude}`:'Not shared'}</td><td><DetailLink to={`/admin/ambulances/${a.id}`}/></td></tr>)}</tbody></table></div><Pager {...q.data.pagination} onPage={f.setPage}/></>}</Panel></ManagementShell>;
};

export const AdminDriversManagementPage = () => {
  const f=useFilters(); const [verification,setVerification]=useState(''); const [status,setStatus]=useState(''); const [availability,setAvailability]=useState(''); const [provider,setProvider]=useState(''); const [sortBy,setSortBy]=useState('createdAt');
  const q=useAdminDrivers({page:f.page,limit:20,search:f.search,verification:verification as AdminVerificationStatus|undefined,status:status as AdminAccountStatus|undefined,availability:availability||undefined,provider:provider||undefined,sortBy});
  const v=useUpdateDriverVerification(); const s=useUpdateDriverStatus();
  const clear=()=>{f.setSearchInput('');setVerification('');setStatus('');setAvailability('');setProvider('');setSortBy('createdAt');f.setPage(1);};
  return (
    <ManagementShell title="Drivers" description="Review driver identity, fleet assignment, and operational status.">
      <Panel title="Drivers">
        <div className="flex flex-wrap gap-2 border-b border-slate-200 p-4">
          <Search value={f.searchInput} onChange={f.setSearchInput} placeholder="Name, email, phone, or license"/>
          <Select value={verification} onChange={v=>f.update(()=>setVerification(v))}>
            <option value="">All license checks</option><option value="PENDING">Waiting</option><option value="VERIFIED">Checked</option><option value="REJECTED">Declined</option>
          </Select>
          <Select value={status} onChange={v=>f.update(()=>setStatus(v))}>
            <option value="">All account statuses</option><option value="PENDING">Waiting</option><option value="ACTIVE">Active</option><option value="SUSPENDED">Paused</option><option value="REJECTED">Declined</option>
          </Select>
          <Select value={availability} onChange={v=>f.update(()=>setAvailability(v))}>
            <option value="">All work status</option><option value="AVAILABLE">Ready</option><option value="BUSY">On a trip</option><option value="OFFLINE">Off duty</option>
          </Select>
          <input aria-label="Company ID" value={provider} onChange={e=>f.update(()=>setProvider(e.target.value))} placeholder="Company ID" className="h-10 w-48 rounded-md border border-slate-200 px-3 text-sm"/>
          <Select value={sortBy} onChange={v=>f.update(()=>setSortBy(v))}>
            <option value="createdAt">Newest</option><option value="fullName">Name</option><option value="email">Email</option><option value="availabilityStatus">Work status</option>
          </Select>
          <Button size="sm" variant="ghost" onClick={clear}>Clear</Button>
        </div>
        {(v.isError || s.isError) && (
          <p role="alert" className="mx-4 mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
            {v.error instanceof Error ? v.error.message : s.error instanceof Error ? s.error.message : 'Could not update this driver. Try again.'}
          </p>
        )}
        {q.isLoading ? <Loading/> : q.isError ? <ErrorBox retry={()=>void q.refetch()}/> : !q.data?.items.length ? <Empty label="No drivers found."/> : (
          <>
            <ul aria-label="Drivers matching current filters" className="space-y-3 bg-slate-50/60 p-4 sm:p-5">
              {q.data.items.map((d) => (
                <li key={d.id}>
                  <article className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                    <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <h4 className="break-words text-base font-bold text-slate-950">{d.fullName}</h4>
                        <p className="mt-1 break-words text-sm text-slate-700">{d.email}</p>
                        <p className="mt-1 text-xs text-slate-600">Phone {d.phone} <span aria-hidden="true">·</span> License {d.licenseNumber}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-end">
                        <span className="text-xs font-semibold text-slate-600">Work status</span>
                        <Status value={d.availabilityStatus}/>
                      </div>
                    </header>

                    <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-3">
                      <div className="min-w-0">
                        <dt className="text-xs font-semibold text-slate-500">Company</dt>
                        <dd className="mt-1 break-words text-sm text-slate-900">{d.provider?.name ?? 'Not assigned'}</dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs font-semibold text-slate-500">Assigned ambulance</dt>
                        <dd className="mt-1 break-words text-sm text-slate-900">{d.assignedAmbulance?.registrationNumber ?? 'Not assigned'}</dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs font-semibold text-slate-500">Base location</dt>
                        <dd className="mt-1 break-words text-sm text-slate-900">{[d.city, d.state].filter(Boolean).join(', ') || 'Not provided'}</dd>
                      </div>
                    </dl>

                    <div className="mt-4 border-t border-slate-100 pt-4">
                      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
                        <Link
                          to={`/admin/drivers/${d.id}`}
                          aria-label={`View full details for ${d.fullName}`}
                          className="inline-flex min-h-11 w-fit items-center rounded-lg px-2 text-sm font-semibold text-slate-700 underline-offset-2 hover:text-slate-950 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
                        >
                          View full details
                        </Link>
                        <ApprovalActions
                          id={d.id}
                          verification={d.licenseVerificationStatus}
                          accountStatus={d.accountStatus}
                          pending={v.isPending || s.isPending}
                          size="lg"
                          verify={(id,x)=>v.mutate({id,verificationStatus:x})}
                          changeStatus={(id,x)=>s.mutate({id,status:x})}
                        />
                      </div>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
            <Pager {...q.data.pagination} onPage={f.setPage}/>
          </>
        )}
      </Panel>
    </ManagementShell>
  );
};
