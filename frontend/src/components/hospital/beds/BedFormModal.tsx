import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { BedDouble, X } from 'lucide-react';
import { hospitalApi } from '../../../services/hospitalApi';
import { BED_CATEGORY_OPTIONS, BED_STATUS_OPTIONS, type BedRecord } from './bedTypes';

interface DepartmentOption {
  _id: string;
  name: string;
  code: string;
}

const COMMON_DEPARTMENTS = [
  'Emergency Department',
  'General Medicine',
  'Critical Care',
  'ICU',
  'Cardiology',
  'Neurology',
  'Pediatrics',
  'Orthopedics',
  'Surgery',
  'Radiology',
];

interface BedFormModalProps {
  mode: 'create' | 'edit';
  initialBed?: BedRecord;
  departments: DepartmentOption[];
  onClose: () => void;
  onSuccess?: (bed: BedRecord) => void;
}

export const BedFormModal = ({
  mode,
  initialBed,
  departments,
  onClose,
  onSuccess,
}: BedFormModalProps) => {
  const qc = useQueryClient();
  const initialLocationType = initialBed?.roomNumber && !initialBed.ward ? 'room' : 'ward';
  const [locationType, setLocationType] = useState<'ward' | 'room'>(initialLocationType);
  const [locationValue, setLocationValue] = useState(
    initialLocationType === 'room' ? initialBed?.roomNumber ?? '' : initialBed?.ward ?? '',
  );
  const [bedType, setBedType] = useState(initialBed?.bedType ?? 'ICU');
  const [customCategory, setCustomCategory] = useState(initialBed?.customCategory ?? '');
  const [departmentId, setDepartmentId] = useState(initialBed?.departmentId ?? '');
  const [departmentChoice, setDepartmentChoice] = useState(
    initialBed?.departmentId ? `id:${initialBed.departmentId}` :
      initialBed?.departmentName ? `name:${initialBed.departmentName}` : '',
  );
  const [departmentName, setDepartmentName] = useState(initialBed?.departmentName ?? '');
  const [building, setBuilding] = useState(initialBed?.building ?? '');
  const [floor, setFloor] = useState(initialBed?.floor ?? '');
  const [status, setStatus] = useState(initialBed?.status ?? 'AVAILABLE');
  const [oxygenSupport, setOxygenSupport] = useState(Boolean(initialBed?.oxygenSupport));
  const [ventilatorCompatible, setVentilatorCompatible] = useState(Boolean(initialBed?.ventilatorCompatible));
  const [equipmentText, setEquipmentText] = useState((initialBed?.equipment ?? []).join(', '));
  const [notes, setNotes] = useState(initialBed?.notes ?? '');

  const parseList = (raw: string) =>
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const mutation = useMutation({
    mutationFn: async () => {
      const selectedDept = departments.find((d) => d._id === departmentId);
      const resolvedDeptName = selectedDept?.name ?? (departmentName.trim() || undefined);
      const equipment = parseList(equipmentText);
      const location = locationValue.trim();

      if (mode === 'create') {
        return hospitalApi.createBed({
          bedType,
          ...(bedType === 'CUSTOM' && customCategory.trim() ? { customCategory: customCategory.trim() } : {}),
          ...(departmentId ? { departmentId } : {}),
          ...(resolvedDeptName ? { departmentName: resolvedDeptName } : {}),
          ...(building.trim() ? { building: building.trim() } : {}),
          ...(floor.trim() ? { floor: floor.trim() } : {}),
          ...(locationType === 'ward' && location ? { ward: location } : {}),
          ...(locationType === 'room' && location ? { roomNumber: location } : {}),
          status,
          oxygenSupport,
          ventilatorCompatible,
          equipment,
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        });
      }

      if (!initialBed) throw new Error('Missing bed to update');
      return hospitalApi.updateBed(initialBed._id, {
        bedType,
        customCategory: bedType === 'CUSTOM' ? customCategory.trim() : '',
        departmentId: departmentId || null,
        departmentName: resolvedDeptName ?? '',
        building: building.trim(),
        floor: floor.trim(),
        ward: locationType === 'ward' ? location : '',
        roomNumber: locationType === 'room' ? location : '',
        oxygenSupport,
        ventilatorCompatible,
        equipment,
        notes: notes.trim(),
      });
    },
    onSuccess: async (saved) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['hospital', 'beds'] }),
        qc.invalidateQueries({ queryKey: ['hospital', 'resources'] }),
      ]);
      onSuccess?.(saved as unknown as BedRecord);
      onClose();
    },
  });

  return (
    <div data-lenis-prevent className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-black/75 p-4 backdrop-blur-sm">
      <div className="grid h-[calc(100dvh-2rem)] max-h-[92dvh] w-full max-w-2xl grid-rows-[auto_minmax(0,1fr)] overflow-hidden rounded-2xl border border-white/15 bg-zinc-950 text-zinc-100 shadow-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/15 text-rose-300">
              <BedDouble className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">
                {mode === 'create' ? 'Add Physical Bed' : `Edit Bed ${initialBed?.bedCode ?? ''}`}
              </h2>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close bed form"
            onClick={onClose}
            className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          data-lenis-prevent
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
          className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-5 touch-pan-y"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            {mode === 'edit' && (
              <div className="text-xs text-zinc-400">
                Permanent Bed ID
                <div className="mt-1.5 flex h-12 items-center rounded-xl border border-white/10 bg-white/[0.03] px-3 font-mono text-sm text-zinc-200">
                  {initialBed?.bedCode}
                </div>
              </div>
            )}

            <label className="block text-xs text-zinc-400">
              Bed Category
              <select
                value={bedType}
                onChange={(e) => setBedType(e.target.value)}
                className="input-dark mt-1.5 h-12 w-full px-3 text-sm"
              >
                {BED_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </label>

            {bedType === 'CUSTOM' && (
              <label className="block text-xs text-zinc-400">
                Custom Category Name
                <input
                  required
                  type="text"
                  placeholder="e.g. Burn Unit"
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  className="input-dark mt-1.5 h-12 w-full px-3 text-sm"
                />
              </label>
            )}

            <label className="block text-xs text-zinc-400">
              Department
              <select
                value={departmentChoice}
                onChange={(e) => {
                  const choice = e.target.value;
                  setDepartmentChoice(choice);
                  if (choice.startsWith('id:')) {
                    const nextId = choice.slice(3);
                    setDepartmentId(nextId);
                    const found = departments.find((d) => d._id === nextId);
                    setDepartmentName(found?.name ?? departmentName);
                  } else if (choice.startsWith('name:')) {
                    setDepartmentId('');
                    setDepartmentName(choice.slice(5));
                  } else {
                    setDepartmentId('');
                    setDepartmentName('');
                  }
                }}
                className="input-dark mt-1.5 h-12 w-full px-3 text-sm"
              >
                <option value="">Select department (optional)</option>
                {departments.length > 0
                  ? departments.map((dept) => (
                    <option key={dept._id} value={`id:${dept._id}`}>{dept.name}</option>
                  ))
                  : COMMON_DEPARTMENTS.map((name) => (
                    <option key={name} value={`name:${name}`}>{name}</option>
                  ))}
                {departmentChoice.startsWith('id:')
                  && !departments.some((dept) => `id:${dept._id}` === departmentChoice)
                  && <option value={departmentChoice}>{departmentName || 'Current department'}</option>}
                {departmentChoice.startsWith('name:')
                  && (departments.length > 0 || !COMMON_DEPARTMENTS.includes(departmentName))
                  && <option value={departmentChoice}>{departmentName}</option>}
                <option value="OTHER">Other (enter department)</option>
              </select>
              {departmentChoice === 'OTHER' && (
                <input
                  aria-label="Custom department name"
                  type="text"
                  placeholder="Enter department name"
                  value={departmentName}
                  onChange={(e) => setDepartmentName(e.target.value)}
                  className="input-dark mt-1.5 h-12 w-full px-3 text-sm"
                />
              )}
            </label>

            {mode === 'create' && (
              <label className="block text-xs text-zinc-400">
                Initial Operational Status
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as BedRecord['status'])}
                  className="input-dark mt-1.5 h-12 w-full px-3 text-sm"
                >
                  {BED_STATUS_OPTIONS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
            )}

            <label className="block text-xs text-zinc-400">
              Building / Wing
              <input
                type="text"
                placeholder="e.g. Trauma Wing B"
                value={building}
                onChange={(e) => setBuilding(e.target.value)}
                className="input-dark mt-1.5 h-12 w-full px-3 text-sm"
              />
            </label>

            <label className="block text-xs text-zinc-400">
              Floor Number
              <input
                type="text"
                placeholder="e.g. 2"
                value={floor}
                onChange={(e) => setFloor(e.target.value)}
                className="input-dark mt-1.5 h-12 w-full px-3 text-sm"
              />
            </label>

            <label className="block text-xs text-zinc-400">
              Location Type
              <select
                value={locationType}
                onChange={(e) => {
                  setLocationType(e.target.value === 'room' ? 'room' : 'ward');
                  setLocationValue('');
                }}
                className="input-dark mt-1.5 h-12 w-full px-3 text-sm"
              >
                <option value="ward">Ward</option>
                <option value="room">Room</option>
              </select>
            </label>

            <label className="block text-xs text-zinc-400">
              {locationType === 'ward' ? 'Ward' : 'Room Number'}
              <input
                type="text"
                placeholder={locationType === 'ward' ? 'e.g. Surgical ICU' : 'e.g. 204'}
                value={locationValue}
                onChange={(e) => setLocationValue(e.target.value)}
                className="input-dark mt-1.5 h-12 w-full px-3 text-sm"
              />
            </label>
          </div>

          <div className="grid gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-4 sm:grid-cols-2">
            <label className="flex min-h-12 cursor-pointer items-center gap-3 text-sm text-zinc-200">
              <input
                type="checkbox"
                checked={oxygenSupport}
                onChange={(e) => setOxygenSupport(e.target.checked)}
                className="h-5 w-5 accent-rose-500"
              />
              <span>Oxygen support available</span>
            </label>
            <label className="flex min-h-12 cursor-pointer items-center gap-3 text-sm text-zinc-200">
              <input
                type="checkbox"
                checked={ventilatorCompatible}
                onChange={(e) => setVentilatorCompatible(e.target.checked)}
                className="h-5 w-5 accent-rose-500"
              />
              <span>Ventilator compatible</span>
            </label>
          </div>

          <div className="grid gap-4">
            <label className="block text-xs text-zinc-400">
              Equipment (comma-separated)
              <input
                type="text"
                placeholder="e.g. Cardiac Monitor, Suction, Infusion Pump"
                value={equipmentText}
                onChange={(e) => setEquipmentText(e.target.value)}
                className="input-dark mt-1.5 h-12 w-full px-3 text-sm"
              />
            </label>
          </div>

          <label className="block text-xs text-zinc-400">
            Additional Notes
            <textarea
              rows={2}
              placeholder="Operational notes for nursing or dispatch coordination"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="input-dark mt-1.5 w-full p-3 text-sm"
            />
          </label>

          {mutation.isError && (
            <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
              {mutation.error instanceof Error ? mutation.error.message : 'Failed to save bed.'}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-white/10 pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="min-h-12 rounded-xl border border-white/15 px-5 text-sm font-semibold text-zinc-300 hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="min-h-12 rounded-xl bg-rose-600 px-6 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
            >
              {mutation.isPending ? 'Saving…' : mode === 'create' ? 'Create Bed & Generate ID + QR' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
