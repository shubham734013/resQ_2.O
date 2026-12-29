import { useEffect, useState } from 'react';
import { X, Calendar, Clock, AlertCircle, CheckCircle2, ShieldAlert, Building2 } from 'lucide-react';
import type { Facility } from '../../types/facility';
import { useAppointmentAvailability, useBookAppointment } from '../../hooks/useHospitalAppointments';
import { Button } from '../common/Button';
import { useNavigate } from 'react-router-dom';

interface AppointmentBookingModalProps {
  facility: Facility;
  isOpen: boolean;
  onClose: () => void;
  onSwitchToCareRequest?: () => void;
}

// Format a calendar date in the user's local timezone (not UTC).
const formatLocalDate = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Helper to format tomorrow's date YYYY-MM-DD using local calendar time.
const getDefaultDate = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return formatLocalDate(d);
};

export const AppointmentBookingModal = ({
  facility,
  isOpen,
  onClose,
  onSwitchToCareRequest,
}: AppointmentBookingModalProps) => {
  const navigate = useNavigate();
  const bookMutation = useBookAppointment();

  useEffect(() => {
    if (!isOpen) return;

    const previousBodyOverflow = document.body.style.overflow;
    const previousDocumentOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousDocumentOverflow;
    };
  }, [isOpen]);

  const availableDepts = facility.departments && facility.departments.length > 0
    ? facility.departments
    : facility.capabilities && facility.capabilities.length > 0
    ? facility.capabilities
    : ['General Medicine'];

  const [department, setDepartment] = useState(availableDepts[0] || 'General Medicine');
  const [selectedDate, setSelectedDate] = useState(getDefaultDate());
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [visitReason, setVisitReason] = useState('');
  const [notes, setNotes] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmedCode, setConfirmedCode] = useState<string | null>(null);

  // Availability query
  const { data: availability, isLoading: isCheckingSlots, refetch: refetchSlots } = useAppointmentAvailability(
    facility.id,
    department,
    selectedDate,
    isOpen
  );

  if (!isOpen) return null;

  const handleBooking = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!selectedTime) {
      setErrorMessage('Choose an open visit time.');
      return;
    }
    if (visitReason.trim().length < 3) {
      setErrorMessage('Tell us why you want the visit in at least 3 characters.');
      return;
    }

    bookMutation.mutate(
      {
        hospitalId: facility.id,
        department,
        date: selectedDate,
        startTime: selectedTime,
        visitReason: visitReason.trim(),
        notes: notes.trim() || undefined,
      },
      {
        onSuccess: (data) => {
          setConfirmedCode(data.appointmentCode);
        },
        onError: () => {
          setErrorMessage('We could not hold this visit time. Choose another time and try again.');
          // Refresh slots in case the selected slot was taken
          refetchSlots();
        },
      }
    );
  };

  const handleReset = () => {
    setConfirmedCode(null);
    setSelectedTime(null);
    setVisitReason('');
    setNotes('');
    setErrorMessage(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain p-4 bg-black/75 backdrop-blur-md">
      <div className="relative my-auto flex max-h-[90dvh] min-h-0 w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/10 bg-zinc-950 shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 bg-zinc-900/90 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-500/20 bg-indigo-500/10 text-indigo-300">
              <Calendar className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-zinc-100">Book a hospital visit</h2>
              <p className="max-w-xs truncate text-xs text-zinc-400">{facility.name}</p>
            </div>
          </div>
          <button
            onClick={handleReset}
            className="rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-white"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">
          {/* Emergency Safety Banner */}
          <div className="flex items-start gap-3 rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-xs text-amber-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <div className="space-y-0.5">
              <span className="font-semibold">Regular visit</span>
              <p className="text-[11px] leading-relaxed text-amber-200/80">
                Use this for regular visits. For a serious emergency, call 112 now.
              </p>
            </div>
          </div>

          {confirmedCode ? (
            /* Confirmation Screen */
            <div className="text-center py-6 space-y-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-emerald-500/20 bg-emerald-500/10 text-emerald-300">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-zinc-100">Visit time held</h3>
                <p className="text-xs text-zinc-400">
                  The hospital must confirm this time.
                </p>
              </div>

              <div className="mx-auto max-w-sm space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-left">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-zinc-400">Visit code:</span>
                  <span className="font-mono font-bold text-zinc-100">{confirmedCode}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-zinc-400">Hospital:</span>
                  <span className="font-medium text-zinc-100">{facility.name}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-zinc-400">Department:</span>
                  <span className="font-medium text-zinc-100">{department}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-zinc-400">Date and time:</span>
                  <span className="font-bold text-indigo-300">{selectedDate} at {selectedTime}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-zinc-400">Status:</span>
                  <span className="rounded-full border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300">Waiting for the hospital</span>
                </div>
              </div>

              <div className="pt-3 flex gap-2 justify-center">
                <Button variant="secondary" size="md" onClick={handleReset}>
                  Close
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => {
                    handleReset();
                    navigate('/appointments');
                  }}
                >
                  View My Appointments
                </Button>
              </div>
            </div>
          ) : (
            /* Booking Form */
            <form onSubmit={handleBooking} className="space-y-4">
              {errorMessage && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-300">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Department & Date Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="booking-department" className="text-xs font-semibold text-zinc-300">Department</label>
                  <select
                    id="booking-department"
                    value={department}
                    onChange={(e) => {
                      setDepartment(e.target.value);
                      setSelectedTime(null);
                    }}
                    className="h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-xs text-zinc-100 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15"
                  >
                    {availableDepts.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="booking-date" className="text-xs font-semibold text-zinc-300">Date</label>
                  <input
                    id="booking-date"
                    type="date"
                    min={formatLocalDate(new Date())}
                    value={selectedDate}
                    onChange={(e) => {
                      setSelectedDate(e.target.value);
                      setSelectedTime(null);
                    }}
                    className="h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-xs text-zinc-100 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15 [color-scheme:dark]"
                    required
                  />
                </div>
              </div>

              {/* Available Slots Section */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
                    <Clock className="h-3.5 w-3.5 text-zinc-400" />
                    <span>Available times</span>
                  </label>
                  {isCheckingSlots && (
                    <span className="animate-pulse text-[11px] text-zinc-400">Checking times…</span>
                  )}
                </div>

                {availability?.isConfigured === false ? (
                  /* Not Configured State */
                  <div className="space-y-2 rounded-xl border border-dashed border-white/10 bg-white/[0.03] p-4 text-center">
                    <p className="text-xs text-zinc-300">
                      No visit times are set for <span className="font-semibold">{department}</span> here.
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      You can ask this hospital for care instead.
                    </p>
                    {onSwitchToCareRequest && (
                      <Button
                        variant="secondary"
                        size="sm"
                        type="button"
                        onClick={onSwitchToCareRequest}
                        icon={<Building2 className="w-3.5 h-3.5" />}
                      >
                        Ask the hospital for care
                      </Button>
                    )}
                  </div>
                ) : availability?.isBlackout ? (
                  <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-xs text-amber-200">
                    The clinic is closed on {selectedDate}. Please choose another date.
                  </div>
                ) : availability?.isDayOff ? (
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs text-zinc-300">
                    The {department} department is closed this day. Please choose another date.
                  </div>
                ) : availability?.slots && availability.slots.length > 0 ? (
                  /* Slot Selector Grid */
                  <div className="grid max-h-48 grid-cols-3 gap-2 overflow-y-auto overscroll-contain rounded-xl border border-white/10 p-1 sm:grid-cols-4">
                    {availability.slots.map((slot) => {
                      const isSelected = selectedTime === slot.startTime;
                      return (
                        <button
                          key={slot.startTime}
                          type="button"
                          disabled={!slot.isAvailable}
                          onClick={() => setSelectedTime(slot.startTime)}
                          className={`p-2 rounded-lg text-xs font-medium border text-center transition-all ${
                            isSelected
                              ? 'bg-indigo-500 text-white border-indigo-400 shadow-xs'
                              : slot.isAvailable
                              ? 'bg-white/[0.04] hover:bg-indigo-500/10 border-white/10 text-zinc-200'
                              : 'bg-white/[0.02] border-white/[0.06] text-zinc-400 cursor-not-allowed opacity-60'
                          }`}
                        >
                          <div>{slot.startTime}</div>
                          <div className={`mt-0.5 text-[10px] ${isSelected ? 'text-indigo-100' : slot.isAvailable ? 'text-zinc-400' : 'text-zinc-400'}`}>
                            {slot.isAvailable ? `${slot.availableCapacity} left` : 'Booked'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-center text-xs text-zinc-400">
                    No times are open on this date. Choose another date.
                  </div>
                )}
              </div>

              {/* Reason for Visit */}
              <div className="space-y-1.5">
                <label htmlFor="booking-visit-reason" className="text-xs font-semibold text-zinc-300">Why are you going?</label>
                <textarea
                  id="booking-visit-reason"
                  value={visitReason}
                  onChange={(e) => setVisitReason(e.target.value)}
                  rows={2}
                  placeholder="Tell us what you need, like a heart check or a new prescription…"
                  className="w-full resize-none rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15"
                  required
                />
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <label htmlFor="booking-notes" className="text-xs font-semibold text-zinc-300">Notes (optional)</label>
                <input
                  id="booking-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Share any needs or requests…"
                  className="h-10 w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 text-xs text-zinc-100 outline-none transition placeholder:text-zinc-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-white/10 pt-4">
                <Button variant="secondary" size="md" onClick={onClose} type="button">
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  type="submit"
                  disabled={bookMutation.isPending || !selectedTime || !availability?.isConfigured}
                  icon={<Calendar className="w-4 h-4" />}
                >
                  {bookMutation.isPending ? 'Saving your request…' : 'Ask for this time'}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
