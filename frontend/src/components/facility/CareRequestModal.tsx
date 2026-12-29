import { useEffect, useState } from 'react';
import { X, AlertCircle, CheckCircle2, Send, ShieldAlert, Clock, Building2 } from 'lucide-react';
import type { Facility } from '../../types/facility';
import { useCreateCareRequest } from '../../hooks/useHospitalCareRequests';
import type { CareRequestType, PreferredTiming, ContactPreference } from '../../services/hospitalCareRequestApi';
import { Button } from '../common/Button';
import { useNavigate } from 'react-router-dom';

interface CareRequestModalProps {
  facility: Facility;
  isOpen: boolean;
  onClose: () => void;
}

export const CareRequestModal = ({ facility, isOpen, onClose }: CareRequestModalProps) => {
  const navigate = useNavigate();
  const createMutation = useCreateCareRequest();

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
  const [requestType, setRequestType] = useState<CareRequestType>('GENERAL_CONSULTATION');
  const [visitReason, setVisitReason] = useState('');
  const [preferredTiming, setPreferredTiming] = useState<PreferredTiming>('FLEXIBLE');
  const [contactPreference, setContactPreference] = useState<ContactPreference>('IN_APP');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdReferenceId, setCreatedReferenceId] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (visitReason.trim().length < 3) {
      setErrorMessage('Tell us why you need care in at least 3 characters.');
      return;
    }

    createMutation.mutate(
      {
        hospitalId: facility.id,
        serviceDepartment: department,
        requestType,
        visitReason: visitReason.trim(),
        preferredTiming,
        contactPreference,
      },
      {
        onSuccess: (data) => {
          setCreatedReferenceId(data.referenceId);
        },
        onError: () => {
          setErrorMessage('We could not send your care request. Try again.');
        },
      }
    );
  };

  const handleReset = () => {
    setCreatedReferenceId(null);
    setVisitReason('');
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
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-zinc-100">Ask the hospital for care</h2>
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
              <span className="font-semibold">For non-emergency care</span>
              <p className="text-[11px] leading-relaxed text-amber-200/80">
                Use this form for regular care only. For a serious emergency, call 112 now.
              </p>
            </div>
          </div>

          {createdReferenceId ? (
            /* Success Receipt */
            <div className="text-center py-6 space-y-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-emerald-500/20 bg-emerald-500/10 text-emerald-300">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-zinc-100">Request sent</h3>
                <p className="text-xs text-zinc-400">
                  {facility.name} received your request. It has not been accepted yet.
                </p>
              </div>

              <div className="mx-auto max-w-sm space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-left">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-zinc-400">Request number:</span>
                  <span className="font-mono font-bold text-zinc-100">{createdReferenceId}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-zinc-400">Department:</span>
                  <span className="font-medium text-zinc-100">{department}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-zinc-400">Status:</span>
                  <span className="rounded-full border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300">Waiting for the hospital</span>
                </div>
              </div>

              <div className="pt-3 flex gap-2 justify-center">
                <Button variant="secondary" size="md" onClick={handleReset}>
                  Done
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => {
                    handleReset();
                    navigate('/appointments');
                  }}
                >
                  View My Requests
                </Button>
              </div>
            </div>
          ) : (
            /* Request Form */
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMessage && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-300">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Department */}
              <div className="space-y-1.5">
                <label htmlFor="care-department" className="text-xs font-semibold text-zinc-300">Department</label>
                <select
                  id="care-department"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-sm text-zinc-100 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15 [color-scheme:dark]"
                >
                  {availableDepts.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              {/* Request Type */}
              <div className="space-y-1.5">
                <label htmlFor="care-request-type" className="text-xs font-semibold text-zinc-300">Type of visit</label>
                <select
                  id="care-request-type"
                  value={requestType}
                  onChange={(e) => setRequestType(e.target.value as CareRequestType)}
                  className="h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-sm text-zinc-100 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15 [color-scheme:dark]"
                >
                  <option value="GENERAL_CONSULTATION">General visit</option>
                  <option value="SPECIALIST_CONSULTATION">Visit with a doctor for one type of care</option>
                  <option value="DIAGNOSTIC">Test or lab visit</option>
                  <option value="FOLLOW_UP">Return visit</option>
                  <option value="ROUTINE_CHECKUP">Regular health check</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>

              {/* Reason for Visit */}
              <div className="space-y-1.5">
                <label htmlFor="care-visit-reason" className="text-xs font-semibold text-zinc-300">Why are you asking?</label>
                <textarea
                  id="care-visit-reason"
                  value={visitReason}
                  onChange={(e) => setVisitReason(e.target.value)}
                  rows={3}
                  placeholder="Tell us what you need. For non-emergency care only…"
                  className="w-full resize-none rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15"
                  required
                />
              </div>

              {/* Preferred Timing & Contact Preference Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="care-preferred-timing" className="flex items-center gap-1 text-xs font-semibold text-zinc-300">
                    <Clock className="h-3.5 w-3.5 text-zinc-400" />
                    <span>Best time</span>
                  </label>
                  <select
                    id="care-preferred-timing"
                    value={preferredTiming}
                    onChange={(e) => setPreferredTiming(e.target.value as PreferredTiming)}
                    className="h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-xs text-zinc-100 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15 [color-scheme:dark]"
                  >
                    <option value="FLEXIBLE">Any time</option>
                    <option value="MORNING">Morning (9:00 am–12:00 pm)</option>
                    <option value="AFTERNOON">Afternoon (12:00 pm–4:00 pm)</option>
                    <option value="EVENING">Evening (4:00–8:00 pm)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="care-contact-preference" className="text-xs font-semibold text-zinc-300">How should we contact you?</label>
                  <select
                    id="care-contact-preference"
                    value={contactPreference}
                    onChange={(e) => setContactPreference(e.target.value as ContactPreference)}
                    className="h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-xs text-zinc-100 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15 [color-scheme:dark]"
                  >
                    <option value="IN_APP">App alert</option>
                    <option value="PHONE">Phone call</option>
                    <option value="EMAIL">Email</option>
                    <option value="SMS">Text message</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-white/10 pt-4">
                <Button variant="secondary" size="md" onClick={onClose} type="button">
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  type="submit"
                  disabled={createMutation.isPending}
                  icon={<Send className="w-4 h-4" />}
                >
                  {createMutation.isPending ? 'Sending…' : 'Send request'}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
