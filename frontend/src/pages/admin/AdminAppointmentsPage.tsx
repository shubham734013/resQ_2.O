import { Calendar, Clock, Building2, RefreshCw, Search, ChevronRight } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { adminApi } from '../../services/adminApi';
import type { HospitalAppointment } from '../../services/hospitalAppointmentApi';
import {
  AdminBadge,
  AdminButton,
  AdminDetailModal,
  AdminErrorBanner,
  AdminInput,
  AdminLoadingState,
  AdminPage,
  AdminSelect,
  DetailRow,
} from '../../components/admin/AdminPrimitives';

export const AdminAppointmentsPage = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selected, setSelected] = useState<HospitalAppointment | null>(null);

  const appointments = useQuery({
    queryKey: ['admin-appointments-registry', statusFilter],
    queryFn: () =>
      adminApi.appointments({
        limit: 100,
        status: statusFilter || undefined,
      }),
  });

  const items = appointments.data?.items ?? [];
  const needle = searchTerm.trim().toLowerCase();
  const list = items.filter((item: HospitalAppointment) => {
    if (!needle) return true;
    const hosp = typeof item.hospitalId === 'object' && item.hospitalId ? item.hospitalId.name : '';
    const dept = item.serviceDepartment || '';
    const code = item.appointmentCode || '';
    const patient =
      typeof item.userId === 'object' && item.userId
        ? `${item.userId.name ?? ''} ${item.userId.email ?? ''}`
        : '';
    return (
      hosp.toLowerCase().includes(needle) ||
      dept.toLowerCase().includes(needle) ||
      code.toLowerCase().includes(needle) ||
      patient.toLowerCase().includes(needle)
    );
  });

  const selectedFacility =
    selected && typeof selected.hospitalId === 'object' && selected.hospitalId
      ? selected.hospitalId.name
      : 'Hospital Facility';

  return (
    <AdminPage
      eyebrow="Care Oversight"
      title="Appointments & Care Requests"
      description="Platform-wide hospital appointments and direct care bookings. Select any card to view full patient and slot details."
      action={
        <AdminButton
          size="sm"
          variant="secondary"
          icon={<RefreshCw className={`h-3.5 w-3.5 ${appointments.isFetching ? 'animate-spin' : ''}`} />}
          onClick={() => void appointments.refetch()}
          disabled={appointments.isFetching}
        >
          Refresh
        </AdminButton>
      }
    >
      <div className="space-y-6 rounded-2xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur-xl shadow-2xl">
        <div className="flex flex-wrap gap-3">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <AdminInput
              type="text"
              placeholder="Search by hospital, department, code, or patient"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
          <AdminSelect
            aria-label="Filter appointments by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All statuses</option>
            <option value="PENDING">PENDING</option>
            <option value="CONFIRMED">CONFIRMED</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="CANCELLED">CANCELLED</option>
            <option value="REJECTED">REJECTED</option>
          </AdminSelect>
        </div>

        {appointments.isLoading ? (
          <AdminLoadingState label="Loading appointments…" />
        ) : appointments.isError ? (
          <AdminErrorBanner
            message="Could not load appointments. Try again."
            onRetry={() => void appointments.refetch()}
          />
        ) : list.length === 0 ? (
          <div className="py-12 text-center">
            <Calendar className="mx-auto mb-3 h-8 w-8 text-zinc-400" />
            <p className="text-sm font-semibold text-zinc-200">No appointments found.</p>
            <p className="mt-1 text-xs text-zinc-400">Matching hospital bookings will appear here.</p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {list.map((item: HospitalAppointment) => {
              const facilityName =
                typeof item.hospitalId === 'object' && item.hospitalId
                  ? item.hospitalId.name
                  : 'Hospital Facility';
              return (
                <button
                  key={item._id}
                  type="button"
                  onClick={() => setSelected(item)}
                  className="group flex w-full cursor-pointer flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.02] p-5 text-left transition-all duration-150 hover:border-rose-500/40 hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/50"
                >
                  <div className="flex w-full items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-amber-300">
                        <Building2 className="h-3.5 w-3.5 text-rose-400" />
                        {item.serviceDepartment}
                      </span>
                      <h2 className="mt-1.5 truncate text-sm font-bold text-white group-hover:text-rose-200">
                        {facilityName}
                      </h2>
                    </div>
                    <AdminBadge label={item.status} mono />
                  </div>

                  <div className="flex w-full items-center justify-between border-t border-white/[0.08] pt-3 text-xs text-zinc-400">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px]">
                      <Clock className="h-3.5 w-3.5 text-zinc-400" />
                      {item.slotDate} &bull; {item.startTime} - {item.endTime}
                    </span>
                    <ChevronRight className="h-4 w-4 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-rose-400" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <AdminDetailModal
        open={Boolean(selected)}
        title={selectedFacility}
        subtitle={selected ? `${selected.serviceDepartment} · Appointment ID ${selected._id}` : undefined}
        onClose={() => setSelected(null)}
        footer={
          <AdminButton size="sm" variant="secondary" onClick={() => setSelected(null)}>
            Close
          </AdminButton>
        }
      >
        {selected && (
          <dl className="grid gap-3 sm:grid-cols-2">
            <DetailRow
              label="Appointment Code"
              value={<span className="font-mono text-amber-300">{selected.appointmentCode}</span>}
            />
            <DetailRow label="Status" value={<AdminBadge label={selected.status} mono />} />
            <DetailRow label="Hospital" value={selectedFacility} />
            <DetailRow label="Department / Service" value={selected.serviceDepartment} />
            <DetailRow label="Date" value={<span className="font-mono">{selected.slotDate}</span>} />
            <DetailRow
              label="Time Slot"
              value={
                <span className="font-mono">
                  {selected.startTime} - {selected.endTime} ({selected.slotDurationMinutes} min)
                </span>
              }
            />
            <DetailRow
              label="Patient"
              value={
                typeof selected.userId === 'object' && selected.userId
                  ? `${selected.userId.name} (${selected.userId.email}${selected.userId.phone ? ` · ${selected.userId.phone}` : ''})`
                  : String(selected.userId)
              }
            />
            <DetailRow label="Visit Reason" value={selected.visitReason} />
            {selected.notes && <DetailRow label="Notes" value={selected.notes} />}
            {selected.rejectionReason && (
              <DetailRow label="Rejection Reason" value={selected.rejectionReason} />
            )}
            {selected.cancellationReason && (
              <DetailRow label="Cancellation Reason" value={selected.cancellationReason} />
            )}
            {selected.createdAt && (
              <DetailRow
                label="Created"
                value={<span className="font-mono text-xs">{new Date(selected.createdAt).toLocaleString()}</span>}
              />
            )}
          </dl>
        )}
      </AdminDetailModal>
    </AdminPage>
  );
};
