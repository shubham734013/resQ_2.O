import { Calendar, Clock, Building2, RefreshCw, Search, ChevronRight } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { adminApi } from '../../services/adminApi';
import type { HospitalAppointment } from '../../services/hospitalAppointmentApi';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Button } from '../../components/common/Button';
import { AdminDetailModal, DetailRow } from '../../components/admin/AdminPrimitives';

export const AdminAppointmentsPage = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selected, setSelected] = useState<HospitalAppointment | null>(null);

  const appointments = useQuery({
    queryKey: ['admin-appointments-registry'],
    queryFn: () => adminApi.appointments({ limit: 100 }),
  });

  const items = appointments.data?.items ?? [];
  const list = items.filter((item: HospitalAppointment) => {
    const hosp = typeof item.hospitalId === 'object' && item.hospitalId ? item.hospitalId.name : '';
    const dept = item.serviceDepartment || '';
    return hosp.toLowerCase().includes(searchTerm.toLowerCase()) || dept.toLowerCase().includes(searchTerm.toLowerCase());
  });

  const selectedFacility =
    selected && typeof selected.hospitalId === 'object' && selected.hospitalId
      ? selected.hospitalId.name
      : 'Hospital Facility';

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 p-4 font-sans sm:p-6 lg:p-8">
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.16em] text-teal-700">
            ResQ Admin
          </p>
          <h1 className="text-2xl font-black text-slate-950 sm:text-3xl">
            Appointments and care requests
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            All hospital appointments and care requests. Click any card to view full details.
          </p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          icon={<RefreshCw className="h-3.5 w-3.5" />}
          onClick={() => void appointments.refetch()}
          disabled={appointments.isFetching}
        >
          Refresh
        </Button>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6 space-y-5">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by hospital or department"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-500/15"
          />
        </div>

        {appointments.isLoading ? (
          <div className="py-10 text-center text-sm text-slate-500">Loading appointments…</div>
        ) : appointments.isError ? (
          <div className="flex items-center justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
            <span>Could not load appointments. Try again.</span>
            <Button size="sm" variant="secondary" icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={() => void appointments.refetch()}>
              Retry
            </Button>
          </div>
        ) : list.length === 0 ? (
          <div className="py-12 text-center">
            <Calendar className="mx-auto mb-2 h-8 w-8 text-slate-300" />
            <p className="text-sm font-semibold text-slate-700">No appointments found.</p>
            <p className="mt-1 text-xs text-slate-400">New hospital bookings will show here.</p>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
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
                  className="group flex w-full flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/50 p-4 text-left transition-all duration-150 hover:border-teal-500/50 hover:bg-white hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                >
                  <div className="flex w-full items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-teal-700">
                        <Building2 className="h-3.5 w-3.5" />
                        {item.serviceDepartment}
                      </span>
                      <h3 className="mt-1.5 truncate text-sm font-bold text-slate-950 group-hover:text-teal-800">
                        {facilityName}
                      </h3>
                    </div>
                    <StatusBadge
                      variant={
                        item.status === 'CONFIRMED'
                          ? 'verified'
                          : item.status === 'PENDING'
                          ? 'waitTime'
                          : 'neutral'
                      }
                      label={item.status}
                    />
                  </div>

                  <div className="flex w-full items-center justify-between border-t border-slate-200/80 pt-3 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      {item.slotDate} &bull; {item.startTime} - {item.endTime}
                    </span>
                    <ChevronRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-teal-600" />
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
          <Button size="sm" variant="secondary" onClick={() => setSelected(null)}>
            Close
          </Button>
        }
      >
        {selected && (
          <dl className="grid gap-3 sm:grid-cols-2">
            <DetailRow label="Appointment Code" value={<span className="font-mono">{selected.appointmentCode}</span>} />
            <DetailRow label="Status" value={selected.status} />
            <DetailRow label="Hospital" value={selectedFacility} />
            <DetailRow label="Department / Service" value={selected.serviceDepartment} />
            <DetailRow label="Date" value={selected.slotDate} />
            <DetailRow label="Time Slot" value={`${selected.startTime} - ${selected.endTime} (${selected.slotDurationMinutes} min)`} />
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
            {selected.rejectionReason && <DetailRow label="Rejection Reason" value={selected.rejectionReason} />}
            {selected.cancellationReason && <DetailRow label="Cancellation Reason" value={selected.cancellationReason} />}
            {selected.createdAt && (
              <DetailRow label="Created" value={new Date(selected.createdAt).toLocaleString()} />
            )}
          </dl>
        )}
      </AdminDetailModal>
    </div>
  );
};
