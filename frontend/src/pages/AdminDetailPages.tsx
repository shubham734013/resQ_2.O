import { type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import {
  AdminBadge,
  AdminErrorBanner,
  AdminLoadingState,
  AdminPage,
  Panel,
} from '../components/admin/AdminPrimitives';
import {
  useAdminAmbulance,
  useAdminDriver,
  useAdminHospital,
  useAdminProvider,
  useAdminUser,
} from '../hooks/useAdminManagement';
import type {
  AdminAmbulance,
  AdminAmbulanceDriver,
  AdminAmbulanceProvider,
  AdminHospital,
  AdminUser,
} from '../types/adminManagement';

const Field = ({ label, value, mono = false }: { label: string; value: ReactNode; mono?: boolean }) => (
  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
    <dt className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
      {label}
    </dt>
    <dd className={`mt-1.5 break-words text-sm text-zinc-100 ${mono ? 'font-mono text-xs' : ''}`}>
      {value ?? '—'}
    </dd>
  </div>
);

const DetailGrid = ({ children }: { children: ReactNode }) => (
  <dl className="grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-3">{children}</dl>
);

const Header = ({ title, back }: { title: string; back: string }) => (
  <div className="mb-6 flex items-center gap-3">
    <Link
      to={back}
      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-zinc-300 transition hover:bg-white/[0.08] hover:text-white"
      aria-label="Back to list"
    >
      <ArrowLeft className="h-4 w-4" />
    </Link>
    <h2 className="text-lg font-semibold text-white">{title}</h2>
  </div>
);

const Shell = ({ children, title, back }: { children: ReactNode; title: string; back: string }) => (
  <div className="w-full">
    <AdminPage title={title} description="Account and operational metadata.">
      <Header title={title} back={back} />
      {children}
    </AdminPage>
  </div>
);

export const AdminUserDetailPage = () => {
  const { id = '' } = useParams();
  const q = useAdminUser(id);
  if (q.isLoading)
    return (
      <Shell title="User details" back="/admin/users">
        <AdminLoadingState label="Loading user record…" />
      </Shell>
    );
  if (q.isError || !q.data)
    return (
      <Shell title="User details" back="/admin/users">
        <AdminErrorBanner message="Could not load user details." onRetry={() => void q.refetch()} />
      </Shell>
    );
  const u: AdminUser = q.data;
  return (
    <Shell title={u.name} back="/admin/users">
      <Panel title="Account Profile">
        <DetailGrid>
          <Field label="Name" value={u.name} />
          <Field label="Email" value={u.email} mono />
          <Field label="Phone" value={u.phone} mono />
          <Field label="Role" value={<AdminBadge label={u.role} mono />} />
          <Field label="Account status" value={<AdminBadge label={u.accountStatus} mono />} />
          <Field label="Email verified" value={u.emailVerified ? 'Yes' : 'No'} />
          <Field label="Phone verified" value={u.phoneVerified ? 'Yes' : 'No'} />
          <Field label="Address" value={u.address} />
          <Field label="City" value={u.city} />
          <Field label="State" value={u.state} />
          <Field label="Country" value={u.country} />
          <Field
            label="Map location"
            value={
              u.latitude !== undefined && u.longitude !== undefined
                ? `${u.latitude}, ${u.longitude}`
                : 'Not shared'
            }
            mono
          />
          <Field label="Created" value={new Date(u.createdAt).toLocaleString()} mono />
          <Field label="Updated" value={new Date(u.updatedAt).toLocaleString()} mono />
        </DetailGrid>
      </Panel>
    </Shell>
  );
};

export const AdminHospitalDetailPage = () => {
  const { id = '' } = useParams();
  const q = useAdminHospital(id);
  if (q.isLoading)
    return (
      <Shell title="Hospital details" back="/admin/hospitals">
        <AdminLoadingState label="Loading hospital record…" />
      </Shell>
    );
  if (q.isError || !q.data)
    return (
      <Shell title="Hospital details" back="/admin/hospitals">
        <AdminErrorBanner message="Could not load hospital details." onRetry={() => void q.refetch()} />
      </Shell>
    );
  const h: AdminHospital = q.data;
  return (
    <Shell title={h.name} back="/admin/hospitals">
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Hospital Profile">
          <DetailGrid>
            <Field label="Name" value={h.name} />
            <Field label="Registration" value={h.registrationNumber} mono />
            <Field label="Email" value={h.email} mono />
            <Field label="Phone" value={h.phone} mono />
            <Field label="Type" value={h.hospitalType} />
            <Field label="Emergency care" value={<AdminBadge label={h.emergencyAvailability} mono />} />
            <Field label="Verification" value={<AdminBadge label={h.verificationStatus} mono />} />
            <Field label="Account status" value={<AdminBadge label={h.accountStatus} mono />} />
            <Field label="Address" value={h.address} />
            <Field label="City" value={h.city} />
            <Field label="State" value={h.state} />
            <Field label="Country" value={h.country} />
            <Field
              label="Map location"
              value={
                h.latitude !== undefined && h.longitude !== undefined
                  ? `${h.latitude}, ${h.longitude}`
                  : 'Not shared'
              }
              mono
            />
            <Field label="Created" value={new Date(h.createdAt).toLocaleString()} mono />
            <Field label="Updated" value={new Date(h.updatedAt).toLocaleString()} mono />
          </DetailGrid>
        </Panel>
        <Panel title="Services and Resources">
          <DetailGrid>
            <Field label="Services" value={h.services.length ? h.services.join(', ') : 'None listed'} />
            <Field
              label="Capabilities"
              value={h.capabilities.length ? h.capabilities.join(', ') : 'None listed'}
            />
            <Field
              label="Resource summary"
              value={
                Object.keys(h.resourceSummary).length
                  ? Object.entries(h.resourceSummary)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(' · ')
                  : 'No resources listed'
              }
              mono
            />
          </DetailGrid>
        </Panel>
      </div>
    </Shell>
  );
};

export const AdminProviderDetailPage = () => {
  const { id = '' } = useParams();
  const q = useAdminProvider(id);
  if (q.isLoading)
    return (
      <Shell title="Provider details" back="/admin/providers">
        <AdminLoadingState label="Loading provider record…" />
      </Shell>
    );
  if (q.isError || !q.data)
    return (
      <Shell title="Provider details" back="/admin/providers">
        <AdminErrorBanner message="Could not load provider details." onRetry={() => void q.refetch()} />
      </Shell>
    );
  const p: AdminAmbulanceProvider = q.data;
  return (
    <Shell title={p.name} back="/admin/providers">
      <Panel title="Provider Profile">
        <DetailGrid>
          <Field label="Name" value={p.name} />
          <Field label="Registration" value={p.registrationNumber} mono />
          <Field label="Email" value={p.email} mono />
          <Field label="Phone" value={p.phone} mono />
          <Field label="Service type" value={p.serviceType} />
          <Field label="Ambulances" value={p.ambulanceCount} mono />
          <Field label="Verification" value={<AdminBadge label={p.verificationStatus} mono />} />
          <Field label="Account status" value={<AdminBadge label={p.accountStatus} mono />} />
          <Field label="Address" value={p.address} />
          <Field label="City" value={p.city} />
          <Field label="State" value={p.state} />
          <Field label="Country" value={p.country} />
          <Field
            label="Map location"
            value={
              p.latitude !== undefined && p.longitude !== undefined
                ? `${p.latitude}, ${p.longitude}`
                : 'Not shared'
            }
            mono
          />
          <Field label="Created" value={new Date(p.createdAt).toLocaleString()} mono />
          <Field label="Updated" value={new Date(p.updatedAt).toLocaleString()} mono />
        </DetailGrid>
      </Panel>
    </Shell>
  );
};

export const AdminAmbulanceDetailPage = () => {
  const { id = '' } = useParams();
  const q = useAdminAmbulance(id);
  if (q.isLoading)
    return (
      <Shell title="Ambulance details" back="/admin/ambulances">
        <AdminLoadingState label="Loading ambulance record…" />
      </Shell>
    );
  if (q.isError || !q.data)
    return (
      <Shell title="Ambulance details" back="/admin/ambulances">
        <AdminErrorBanner message="Could not load ambulance details." onRetry={() => void q.refetch()} />
      </Shell>
    );
  const a: AdminAmbulance = q.data;
  return (
    <Shell title={a.registrationNumber} back="/admin/ambulances">
      <Panel title="Ambulance Unit">
        <DetailGrid>
          <Field label="Registration" value={a.registrationNumber} mono />
          <Field label="Vehicle" value={a.vehicleNumber} mono />
          <Field label="Type" value={a.ambulanceType} />
          <Field label="Operational status" value={<AdminBadge label={a.currentStatus} mono />} />
          <Field label="Verification" value={<AdminBadge label={a.verificationStatus} mono />} />
          <Field label="Account status" value={<AdminBadge label={a.accountStatus} mono />} />
          <Field label="Company" value={a.provider?.name ?? 'Not assigned'} />
          <Field label="Driver" value={a.assignedDriver?.name ?? 'Not assigned'} />
          <Field
            label="Care capabilities"
            value={a.capabilities.length ? a.capabilities.join(', ') : 'None listed'}
          />
          <Field label="Service area" value={a.serviceArea} />
          <Field
            label="Current location"
            value={
              a.currentLatitude !== undefined && a.currentLongitude !== undefined
                ? `${a.currentLatitude}, ${a.currentLongitude}`
                : 'Not shared'
            }
            mono
          />
          <Field label="Created" value={new Date(a.createdAt).toLocaleString()} mono />
          <Field label="Updated" value={new Date(a.updatedAt).toLocaleString()} mono />
        </DetailGrid>
      </Panel>
    </Shell>
  );
};

export const AdminDriverDetailPage = () => {
  const { id = '' } = useParams();
  const q = useAdminDriver(id);
  if (q.isLoading)
    return (
      <Shell title="Driver details" back="/admin/drivers">
        <AdminLoadingState label="Loading driver record…" />
      </Shell>
    );
  if (q.isError || !q.data)
    return (
      <Shell title="Driver details" back="/admin/drivers">
        <AdminErrorBanner message="Could not load driver details." onRetry={() => void q.refetch()} />
      </Shell>
    );
  const d: AdminAmbulanceDriver = q.data;
  return (
    <Shell title={d.fullName} back="/admin/drivers">
      <Panel title="Driver Profile">
        <DetailGrid>
          <Field label="Name" value={d.fullName} />
          <Field label="Email" value={d.email} mono />
          <Field label="Phone" value={d.phone} mono />
          <Field label="License" value={d.licenseNumber} mono />
          <Field
            label="License check"
            value={<AdminBadge label={d.licenseVerificationStatus} mono />}
          />
          <Field label="Work status" value={<AdminBadge label={d.availabilityStatus} mono />} />
          <Field label="Account status" value={<AdminBadge label={d.accountStatus} mono />} />
          <Field label="Company" value={d.provider?.name ?? 'Not assigned'} />
          <Field
            label="Ambulance"
            value={d.assignedAmbulance?.registrationNumber ?? 'Not assigned'}
            mono
          />
          <Field label="Address" value={d.address} />
          <Field label="City" value={d.city} />
          <Field label="State" value={d.state} />
          <Field label="Country" value={d.country} />
          <Field
            label="Registered location"
            value={
              d.registeredLatitude !== undefined && d.registeredLongitude !== undefined
                ? `${d.registeredLatitude}, ${d.registeredLongitude}`
                : 'Not shared'
            }
            mono
          />
          <Field label="Created" value={new Date(d.createdAt).toLocaleString()} mono />
          <Field label="Updated" value={new Date(d.updatedAt).toLocaleString()} mono />
        </DetailGrid>
      </Panel>
    </Shell>
  );
};
