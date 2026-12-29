import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  Edit3,
  QrCode,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserPlus,
  Wrench,
  X,
} from 'lucide-react';
import { hospitalApi } from '../../../services/hospitalApi';
import { BED_STATUS_STYLES, formatBedCategory, type BedRecord } from './bedTypes';

interface BedDetailDrawerProps {
  bed: BedRecord;
  allBeds: BedRecord[];
  onClose: () => void;
  onEdit: (bed: BedRecord) => void;
  onViewQr: (bed: BedRecord) => void;
  onBedUpdated: (bed: BedRecord) => void;
  onBedRetired: () => void;
}

export const BedDetailDrawer = ({
  bed,
  allBeds,
  onClose,
  onEdit,
  onViewQr,
  onBedUpdated,
  onBedRetired,
}: BedDetailDrawerProps) => {
  const qc = useQueryClient();
  const [patientLabel, setPatientLabel] = useState('');
  const [tempPatientId, setTempPatientId] = useState('');
  const [emergencyId, setEmergencyId] = useState('');
  const [reserveEmergencyId, setReserveEmergencyId] = useState('');
  const [reserveMinutes, setReserveMinutes] = useState(30);
  const [targetBedId, setTargetBedId] = useState('');
  const [reason, setReason] = useState('');
  const [retireReason, setRetireReason] = useState('');
  const [activeAction, setActiveAction] = useState<
    null | 'allocate' | 'reserve' | 'transfer' | 'maintenance' | 'retire'
  >(null);

  const availableTargets = allBeds.filter(
    (b) => b._id !== bed._id && !b.isRetired && (b.status === 'AVAILABLE' || b.status === 'RESERVED'),
  );

  const syncAfter = async (updated?: Record<string, unknown>) => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['hospital', 'beds'] }),
      qc.invalidateQueries({ queryKey: ['hospital', 'resources'] }),
    ]);
    if (updated) onBedUpdated(updated as unknown as BedRecord);
    setActiveAction(null);
    setReason('');
  };

  const allocateMutation = useMutation({
    mutationFn: () =>
      hospitalApi.allocateBed(bed._id, {
        patientLabel: patientLabel.trim() || 'Unknown Emergency Patient',
        ...(tempPatientId.trim() ? { temporaryPatientId: tempPatientId.trim() } : {}),
        ...(emergencyId.trim() ? { emergencyRequestId: emergencyId.trim() } : {}),
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      }),
    onSuccess: (res) => syncAfter(res),
  });

  const reserveMutation = useMutation({
    mutationFn: () =>
      hospitalApi.reserveBed(bed._id, {
        emergencyRequestId: reserveEmergencyId.trim(),
        expiresInMinutes: reserveMinutes,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      }),
    onSuccess: (res) => syncAfter(res),
  });

  const extendMutation = useMutation({
    mutationFn: (additionalMinutes: number) =>
      hospitalApi.extendBedReservation(bed._id, { additionalMinutes, reason: 'Extended by staff' }),
    onSuccess: (res) => syncAfter(res),
  });

  const cancelReservationMutation = useMutation({
    mutationFn: () => hospitalApi.cancelBedReservation(bed._id, 'Reservation cancelled by staff'),
    onSuccess: (res) => syncAfter(res),
  });

  const transferMutation = useMutation({
    mutationFn: () =>
      hospitalApi.transferBed(bed._id, {
        targetBedId,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      }),
    onSuccess: (res) => syncAfter(res.sourceBed),
  });

  const releaseMutation = useMutation({
    mutationFn: (nextStatus: 'CLEANING' | 'AVAILABLE') =>
      hospitalApi.releaseBed(bed._id, {
        nextStatus,
        reason: nextStatus === 'CLEANING' ? 'Patient discharged — sent to cleaning' : 'Patient discharged — bed available',
      }),
    onSuccess: (res) => syncAfter(res),
  });

  const statusMutation = useMutation({
    mutationFn: (payload: { status: string; reason?: string }) =>
      hospitalApi.updateBedStatus(bed._id, payload),
    onSuccess: (res) => syncAfter(res),
  });

  const retireMutation = useMutation({
    mutationFn: () => hospitalApi.retireBed(bed._id, retireReason.trim()),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['hospital', 'beds'] }),
        qc.invalidateQueries({ queryKey: ['hospital', 'resources'] }),
      ]);
      onBedRetired();
    },
  });

  const anyError =
    allocateMutation.error ||
    reserveMutation.error ||
    extendMutation.error ||
    cancelReservationMutation.error ||
    transferMutation.error ||
    releaseMutation.error ||
    statusMutation.error ||
    retireMutation.error;

  const statusStyle = BED_STATUS_STYLES[bed.status] ?? BED_STATUS_STYLES.UNAVAILABLE;

  return (
    <div data-lenis-prevent className="fixed inset-0 z-50 flex justify-end overscroll-contain bg-black/75 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-xl flex-col border-l border-white/15 bg-zinc-950 text-zinc-100 shadow-2xl">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-mono text-lg font-bold text-white">{bed.bedCode}</h2>
              <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusStyle.badge}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${statusStyle.dot}`} />
                {statusStyle.label}
              </span>
            </div>
            <p className="mt-1 text-xs text-zinc-400">
              {bed.displayName && bed.displayName !== bed.bedCode ? `${bed.displayName} • ` : ''}
              {formatBedCategory(bed.bedType, bed.customCategory)}
              {bed.departmentName ? ` • ${bed.departmentName}` : ''}
            </p>
            {bed.bedUid && <p className="mt-0.5 font-mono text-[10px] text-zinc-400">UID: {bed.bedUid}</p>}
          </div>
          <button
            type="button"
            aria-label="Close bed details"
            onClick={onClose}
            className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/10 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div data-lenis-prevent className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-5 touch-pan-y">
          {/* Quick Metadata & Actions */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => onEdit(bed)}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-3 text-xs font-semibold text-zinc-100 hover:bg-white/10"
            >
              <Edit3 className="h-4 w-4" />
              Edit Bed
            </button>
            <button
              type="button"
              onClick={() => onViewQr(bed)}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-3 text-xs font-semibold text-zinc-100 hover:bg-white/10"
            >
              <QrCode className="h-4 w-4" />
              View QR
            </button>
            <button
              type="button"
              disabled={bed.status === 'OCCUPIED' || bed.status === 'RESERVED'}
              onClick={() => setActiveAction(activeAction === 'retire' ? null : 'retire')}
              className="col-span-2 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 text-xs font-semibold text-rose-200 hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-40 sm:col-span-1"
            >
              <Trash2 className="h-4 w-4" />
              Retire
            </button>
          </div>

          {/* Location & Capabilities */}
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-xs space-y-2">
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-zinc-300">
              <span>Building: <strong className="text-white">{bed.building || '—'}</strong></span>
              <span>Floor: <strong className="text-white">{bed.floor || '—'}</strong></span>
              <span>Ward: <strong className="text-white">{bed.ward || '—'}</strong></span>
              <span>Room: <strong className="text-white">{bed.roomNumber || '—'}</strong></span>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {bed.oxygenSupport && (
                <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-[11px] text-sky-200">
                  Oxygen Supported
                </span>
              )}
              {bed.ventilatorCompatible && (
                <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2.5 py-0.5 text-[11px] text-violet-200">
                  Ventilator Compatible
                </span>
              )}
              {(bed.equipment ?? []).map((item) => (
                <span key={item} className="rounded-full border border-white/15 bg-white/[0.04] px-2.5 py-0.5 text-[11px] text-zinc-300">
                  {item}
                </span>
              ))}
              {(bed.accessibilityFeatures ?? []).map((feat) => (
                <span key={feat} className="rounded-full border border-teal-500/30 bg-teal-500/10 px-2.5 py-0.5 text-[11px] text-teal-200">
                  {feat}
                </span>
              ))}
            </div>
            {bed.notes && <p className="pt-1 text-zinc-400">{bed.notes}</p>}
          </div>

          {/* Current Allocation / Reservation Card */}
          {bed.status === 'RESERVED' && (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-amber-200">
                <span className="font-semibold">Active Emergency Reservation</span>
                {bed.reservationExpiresAt && (
                  <span>Expires: {new Date(bed.reservationExpiresAt).toLocaleTimeString()}</span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setActiveAction('allocate')}
                  className="min-h-11 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-500"
                >
                  Confirm Patient Admission
                </button>
                <button
                  type="button"
                  disabled={extendMutation.isPending}
                  onClick={() => extendMutation.mutate(30)}
                  className="min-h-11 rounded-xl border border-amber-400/40 px-3 text-xs font-semibold text-amber-100 hover:bg-amber-500/20"
                >
                  +30m Extend
                </button>
                <button
                  type="button"
                  disabled={cancelReservationMutation.isPending}
                  onClick={() => cancelReservationMutation.mutate()}
                  className="min-h-11 rounded-xl border border-white/15 px-3 text-xs font-semibold text-zinc-200 hover:bg-white/10"
                >
                  Cancel Reservation
                </button>
              </div>
            </div>
          )}

          {bed.status === 'OCCUPIED' && (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 space-y-3">
              <div className="text-xs text-rose-100 space-y-1">
                <p className="font-semibold">Current Patient: {bed.allocatedPatientLabel || 'Unidentified Patient'}</p>
                {bed.allocatedTemporaryPatientId && (
                  <p className="font-mono text-[11px] text-rose-200">Temp ID: {bed.allocatedTemporaryPatientId}</p>
                )}
                {bed.allocatedAt && (
                  <p className="text-[11px] text-rose-200/80">Admitted: {new Date(bed.allocatedAt).toLocaleString()}</p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setActiveAction(activeAction === 'transfer' ? null : 'transfer')}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20"
                >
                  <ArrowRightLeft className="h-4 w-4" />
                  Transfer Bed
                </button>
                <button
                  type="button"
                  disabled={releaseMutation.isPending}
                  onClick={() => releaseMutation.mutate('CLEANING')}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-sky-600 px-3 text-xs font-semibold text-white hover:bg-sky-500"
                >
                  <Sparkles className="h-4 w-4" />
                  Release & Clean
                </button>
              </div>
            </div>
          )}

          {/* Status Action Buttons */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Workflow Actions</h3>
            <div className="flex flex-wrap gap-2">
              {bed.status === 'AVAILABLE' && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveAction(activeAction === 'allocate' ? null : 'allocate')}
                    className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-500"
                  >
                    <UserPlus className="h-4 w-4" />
                    Assign Patient
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveAction(activeAction === 'reserve' ? null : 'reserve')}
                    className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
                  >
                    <Clock className="h-4 w-4" />
                    Reserve Bed
                  </button>
                </>
              )}

              {bed.status === 'CLEANING' && (
                <button
                  type="button"
                  disabled={statusMutation.isPending}
                  onClick={() => statusMutation.mutate({ status: 'AVAILABLE', reason: 'Cleaning completed and verified' })}
                  className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Confirm Cleaning Complete
                </button>
              )}

              {(bed.status === 'MAINTENANCE' || bed.status === 'UNAVAILABLE') && (
                <button
                  type="button"
                  disabled={statusMutation.isPending}
                  onClick={() => statusMutation.mutate({ status: 'AVAILABLE', reason: 'Returned to service' })}
                  className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Mark Available
                </button>
              )}

              {bed.status !== 'MAINTENANCE' && bed.status !== 'OCCUPIED' && (
                <button
                  type="button"
                  onClick={() => setActiveAction(activeAction === 'maintenance' ? null : 'maintenance')}
                  className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-orange-500/35 bg-orange-500/10 px-4 text-xs font-semibold text-orange-200 hover:bg-orange-500/20"
                >
                  <Wrench className="h-4 w-4" />
                  Report Maintenance
                </button>
              )}
            </div>
          </div>

          {/* Inline Action Forms */}
          {activeAction === 'allocate' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                allocateMutation.mutate();
              }}
              className="space-y-3 rounded-2xl border border-white/15 bg-white/[0.03] p-4"
            >
              <h4 className="text-xs font-semibold text-white">Assign / Admit Patient</h4>
              <input
                required
                aria-label="Patient name or label"
                type="text"
                placeholder="Patient name or label (e.g. Unknown Male #12)"
                value={patientLabel}
                onChange={(e) => setPatientLabel(e.target.value)}
                className="input-dark h-11 w-full px-3 text-sm"
              />
              <input
                aria-label="Temporary Patient ID"
                type="text"
                placeholder="Temporary Patient ID (optional, for unidentified patients)"
                value={tempPatientId}
                onChange={(e) => setTempPatientId(e.target.value)}
                className="input-dark h-11 w-full px-3 text-sm"
              />
              <input
                aria-label="Emergency Request ID"
                type="text"
                placeholder="Emergency Request ID (optional 24-char ObjectId)"
                value={emergencyId}
                onChange={(e) => setEmergencyId(e.target.value)}
                className="input-dark h-11 w-full px-3 text-sm"
              />
              <button
                type="submit"
                disabled={allocateMutation.isPending}
                className="min-h-11 w-full rounded-xl bg-rose-600 text-xs font-semibold text-white hover:bg-rose-500"
              >
                {allocateMutation.isPending ? 'Assigning…' : 'Confirm Admission'}
              </button>
            </form>
          )}

          {activeAction === 'reserve' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                reserveMutation.mutate();
              }}
              className="space-y-3 rounded-2xl border border-white/15 bg-white/[0.03] p-4"
            >
              <h4 className="text-xs font-semibold text-white">Reserve Bed for Incoming Emergency</h4>
              <input
                required
                aria-label="Emergency Request ID to reserve bed"
                type="text"
                placeholder="Emergency Request ID (24-char ObjectId)"
                value={reserveEmergencyId}
                onChange={(e) => setReserveEmergencyId(e.target.value)}
                className="input-dark h-11 w-full px-3 text-sm"
              />
              <select
                aria-label="Reservation duration"
                value={reserveMinutes}
                onChange={(e) => setReserveMinutes(Number(e.target.value))}
                className="input-dark h-11 w-full px-3 text-sm"
              >
                <option value={15}>15 minutes</option>
                <option value={30}>30 minutes</option>
                <option value={60}>60 minutes</option>
                <option value={120}>2 hours</option>
              </select>
              <button
                type="submit"
                disabled={reserveMutation.isPending}
                className="min-h-11 w-full rounded-xl bg-amber-600 text-xs font-semibold text-white hover:bg-amber-500"
              >
                {reserveMutation.isPending ? 'Reserving…' : 'Confirm Reservation'}
              </button>
            </form>
          )}

          {activeAction === 'transfer' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                transferMutation.mutate();
              }}
              className="space-y-3 rounded-2xl border border-white/15 bg-white/[0.03] p-4"
            >
              <h4 className="text-xs font-semibold text-white">Transfer Patient to Another Bed</h4>
              <select
                required
                aria-label="Target bed for transfer"
                value={targetBedId}
                onChange={(e) => setTargetBedId(e.target.value)}
                className="input-dark h-11 w-full px-3 text-sm"
              >
                <option value="">Select target bed…</option>
                {availableTargets.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.bedCode} ({formatBedCategory(b.bedType, b.customCategory)})
                  </option>
                ))}
              </select>
              <input
                aria-label="Transfer reason"
                type="text"
                placeholder="Transfer reason (optional)"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="input-dark h-11 w-full px-3 text-sm"
              />
              <button
                type="submit"
                disabled={transferMutation.isPending || !targetBedId}
                className="min-h-11 w-full rounded-xl bg-rose-600 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {transferMutation.isPending ? 'Transferring…' : 'Confirm Transfer'}
              </button>
            </form>
          )}

          {activeAction === 'maintenance' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                statusMutation.mutate({ status: 'MAINTENANCE', reason: reason.trim() || 'Maintenance reported' });
              }}
              className="space-y-3 rounded-2xl border border-white/15 bg-white/[0.03] p-4"
            >
              <h4 className="text-xs font-semibold text-white">Report Maintenance Issue</h4>
              <input
                required
                aria-label="Maintenance issue description"
                type="text"
                placeholder="Describe the issue (e.g. Oxygen valve repair)"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="input-dark h-11 w-full px-3 text-sm"
              />
              <button
                type="submit"
                disabled={statusMutation.isPending}
                className="min-h-11 w-full rounded-xl bg-orange-600 text-xs font-semibold text-white hover:bg-orange-500"
              >
                Mark Under Maintenance
              </button>
            </form>
          )}

          {activeAction === 'retire' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                retireMutation.mutate();
              }}
              className="space-y-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-rose-200">
                <ShieldAlert className="h-4 w-4" />
                Soft-Retire Physical Bed
              </div>
              <p className="text-xs text-zinc-300">
                Historical records and audit trails are preserved. Retired identifiers are never reused.
              </p>
              <input
                required
                aria-label="Reason for bed retirement"
                minLength={2}
                type="text"
                placeholder="Reason for retirement (e.g. Frame decommissioned)"
                value={retireReason}
                onChange={(e) => setRetireReason(e.target.value)}
                className="input-dark h-11 w-full px-3 text-sm"
              />
              <button
                type="submit"
                disabled={retireMutation.isPending}
                className="min-h-11 w-full rounded-xl bg-rose-600 text-xs font-semibold text-white hover:bg-rose-500"
              >
                {retireMutation.isPending ? 'Retiring…' : 'Confirm Bed Retirement'}
              </button>
            </form>
          )}

          {anyError && (
            <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
              {anyError instanceof Error ? anyError.message : 'Action failed. Please try again.'}
            </p>
          )}

          {/* Complete Audit History */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Bed Audit History ({bed.history?.length ?? 0})
            </h3>
            <div className="space-y-2">
              {[...(bed.history ?? [])].reverse().slice(0, 30).map((entry, idx) => (
                <div key={idx} className="rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">
                      {entry.action || entry.status}
                      {entry.previousStatus && entry.previousStatus !== entry.status
                        ? ` (${entry.previousStatus} → ${entry.status})`
                        : ''}
                    </span>
                    <time className="text-[11px] text-zinc-400">
                      {new Date(entry.changedAt).toLocaleString()}
                    </time>
                  </div>
                  {entry.reason && <p className="mt-1 text-zinc-400">{entry.reason}</p>}
                  {entry.patientLabel && <p className="mt-1 text-rose-300">Patient: {entry.patientLabel}</p>}
                </div>
              ))}
              {(!bed.history || bed.history.length === 0) && (
                <p className="text-xs text-zinc-400">No audit history recorded yet.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
