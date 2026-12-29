import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Layers, Printer, Upload, X } from 'lucide-react';
import { hospitalApi } from '../../../services/hospitalApi';
import { BED_CATEGORY_OPTIONS, type BedRecord } from './bedTypes';

interface DepartmentOption {
  _id: string;
  name: string;
  code: string;
}

interface BulkBedModalProps {
  departments: DepartmentOption[];
  onClose: () => void;
  onCreatedPrint?: (beds: BedRecord[]) => void;
}

export const BulkBedModal = ({ departments, onClose, onCreatedPrint }: BulkBedModalProps) => {
  const qc = useQueryClient();
  useEffect(() => {
    const scrollY = window.scrollY;
    const previousBodyOverflow = document.body.style.overflow;
    const previousBodyPosition = document.body.style.position;
    const previousBodyTop = document.body.style.top;
    const previousBodyLeft = document.body.style.left;
    const previousBodyRight = document.body.style.right;
    const previousBodyWidth = document.body.style.width;
    const previousDocumentOverflow = document.documentElement.style.overflow;

    document.body.style.overflow = 'hidden';
    document.body.style.position = 'fixed';
    document.body.style.top = `-${scrollY}px`;
    document.body.style.left = '0';
    document.body.style.right = '0';
    document.body.style.width = '100%';
    document.documentElement.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.body.style.position = previousBodyPosition;
      document.body.style.top = previousBodyTop;
      document.body.style.left = previousBodyLeft;
      document.body.style.right = previousBodyRight;
      document.body.style.width = previousBodyWidth;
      document.documentElement.style.overflow = previousDocumentOverflow;
      window.scrollTo(0, scrollY);
    };
  }, []);

  const [bedType, setBedType] = useState('GENERAL_WARD');
  const [customCategory, setCustomCategory] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [departmentName, setDepartmentName] = useState('');
  const [building, setBuilding] = useState('');
  const [floor, setFloor] = useState('');
  const [ward, setWard] = useState('');
  const [roomNumber, setRoomNumber] = useState('');
  const [count, setCount] = useState(5);
  const [oxygenSupport, setOxygenSupport] = useState(false);
  const [ventilatorCompatible, setVentilatorCompatible] = useState(false);
  const [createdBeds, setCreatedBeds] = useState<BedRecord[] | null>(null);
  const [csvError, setCsvError] = useState('');

  const mutation = useMutation({
    mutationFn: () => {
      const selectedDept = departments.find((d) => d._id === departmentId);
      const resolvedDeptName = selectedDept?.name ?? (departmentName.trim() || undefined);
      return hospitalApi.bulkCreateBeds({
        bedType,
        ...(bedType === 'CUSTOM' && customCategory.trim() ? { customCategory: customCategory.trim() } : {}),
        ...(departmentId ? { departmentId } : {}),
        ...(resolvedDeptName ? { departmentName: resolvedDeptName } : {}),
        ...(building.trim() ? { building: building.trim() } : {}),
        ...(floor.trim() ? { floor: floor.trim() } : {}),
        ...(ward.trim() ? { ward: ward.trim() } : {}),
        ...(roomNumber.trim() ? { roomNumber: roomNumber.trim() } : {}),
        count: Math.min(Math.max(1, Number(count) || 1), 100),
        oxygenSupport,
        ventilatorCompatible,
      });
    },
    onSuccess: async (res) => {
      const items = (res.items ?? []) as unknown as BedRecord[];
      setCreatedBeds(items);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['hospital', 'beds'] }),
        qc.invalidateQueries({ queryKey: ['hospital', 'resources'] }),
      ]);
    },
  });

  const handleCsvUpload = async (file: File) => {
    setCsvError('');
    try {
      const text = await file.text();
      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length < 2) {
        setCsvError('CSV must include a header row and at least one bed row.');
        return;
      }
      const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
      const typeIdx = headers.indexOf('bedtype');
      if (typeIdx === -1) {
        setCsvError('CSV header must include a bedType column.');
        return;
      }
      const created: BedRecord[] = [];
      for (const row of lines.slice(1, 51)) {
        const cols = row.split(',').map((c) => c.trim());
        const rowType = (cols[typeIdx] || 'GENERAL_WARD').toUpperCase();
        const floorIdx = headers.indexOf('floor');
        const wardIdx = headers.indexOf('ward');
        const deptIdx = headers.indexOf('departmentname');
        const res = await hospitalApi.createBed({
          bedType: rowType,
          ...(floorIdx >= 0 && cols[floorIdx] ? { floor: cols[floorIdx] } : {}),
          ...(wardIdx >= 0 && cols[wardIdx] ? { ward: cols[wardIdx] } : {}),
          ...(deptIdx >= 0 && cols[deptIdx] ? { departmentName: cols[deptIdx] } : {}),
        });
        created.push(res as unknown as BedRecord);
      }
      setCreatedBeds(created);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['hospital', 'beds'] }),
        qc.invalidateQueries({ queryKey: ['hospital', 'resources'] }),
      ]);
    } catch (err) {
      setCsvError(err instanceof Error ? err.message : 'Failed to import CSV rows.');
    }
  };

  return (
    <div data-lenis-prevent className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-black/75 p-4 backdrop-blur-sm">
      <div className="grid h-[calc(100dvh-2rem)] max-h-[92dvh] w-full max-w-2xl grid-rows-[auto_minmax(0,1fr)] overflow-hidden rounded-2xl border border-white/15 bg-zinc-950 text-zinc-100 shadow-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/15 text-rose-300">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">Add Multiple Beds</h2>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close bulk bed modal"
            onClick={onClose}
            className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div data-lenis-prevent className="no-scrollbar min-h-0 space-y-5 overflow-y-auto overscroll-contain p-5 touch-pan-y">
          {createdBeds ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">
                Successfully created <strong>{createdBeds.length}</strong> beds with unique permanent IDs and QR codes.
              </div>
              <div className="max-h-56 space-y-2 overflow-y-auto rounded-xl border border-white/10 bg-white/[0.02] p-3">
                {createdBeds.map((b) => (
                  <div key={b._id} className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-white">{b.bedCode}</span>
                    <span className="text-zinc-400">{b.bedType}</span>
                  </div>
                ))}
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                {onCreatedPrint && (
                  <button
                    type="button"
                    onClick={() => onCreatedPrint(createdBeds)}
                    className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 text-sm font-semibold text-white hover:bg-rose-500"
                  >
                    <Printer className="h-4 w-4" />
                    Print All {createdBeds.length} QR Labels
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-12 rounded-xl border border-white/15 px-5 text-sm font-semibold text-zinc-200 hover:bg-white/10"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                mutation.mutate();
              }}
              className="space-y-4"
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs text-zinc-400">
                  Bed Category
                  <select value={bedType} onChange={(e) => setBedType(e.target.value)} className="input-dark mt-1.5 h-12 w-full px-3 text-sm">
                    {BED_CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </label>

                {bedType === 'CUSTOM' && (
                  <label className="block text-xs text-zinc-400">
                    Custom Category
                    <input
                      required
                      type="text"
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value)}
                      className="input-dark mt-1.5 h-12 w-full px-3 text-sm"
                    />
                    <span className="mt-1.5 block text-[11px] leading-relaxed text-zinc-400">
                      Enter the hospital-specific category name shown for these beds.
                    </span>
                  </label>
                )}

                <label className="block text-xs text-zinc-400">
                  Department
                  {departments.length > 0 ? (
                    <select
                      value={departmentId}
                      onChange={(e) => {
                        setDepartmentId(e.target.value);
                        const found = departments.find((d) => d._id === e.target.value);
                        setDepartmentName(found?.name ?? '');
                      }}
                      className="input-dark mt-1.5 h-12 w-full px-3 text-sm"
                    >
                      <option value="">Select department (optional)</option>
                      {departments.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
                    </select>
                  ) : (
                    <input
                      aria-label="Department name"
                      type="text"
                      placeholder="e.g. General Medicine"
                      value={departmentName}
                      onChange={(e) => setDepartmentName(e.target.value)}
                      className="input-dark mt-1.5 h-12 w-full px-3 text-sm"
                    />
                  )}
                </label>

                <label className="block text-xs text-zinc-400">
                  Bed Count (1–100)
                  <input
                    required
                    type="number"
                    min={1}
                    max={100}
                    value={count}
                    onChange={(e) => setCount(Number(e.target.value))}
                    className="input-dark mt-1.5 h-12 w-full px-3 text-sm"
                  />
                </label>

                <label className="block text-xs text-zinc-400">
                  Building / Wing
                  <input type="text" value={building} onChange={(e) => setBuilding(e.target.value)} className="input-dark mt-1.5 h-12 w-full px-3 text-sm" />
                </label>

                <label className="block text-xs text-zinc-400">
                  Floor
                  <input type="text" value={floor} onChange={(e) => setFloor(e.target.value)} className="input-dark mt-1.5 h-12 w-full px-3 text-sm" />
                </label>

                <label className="block text-xs text-zinc-400">
                  Ward / Room
                  <input
                    type="text"
                    placeholder="e.g. Ward B"
                    value={ward}
                    onChange={(e) => setWard(e.target.value)}
                    className="input-dark mt-1.5 h-12 w-full px-3 text-sm"
                  />
                </label>

                <label className="block text-xs text-zinc-400">
                  Room Number (optional)
                  <input type="text" value={roomNumber} onChange={(e) => setRoomNumber(e.target.value)} className="input-dark mt-1.5 h-12 w-full px-3 text-sm" />
                </label>
              </div>

              <div className="grid gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3 sm:grid-cols-2">
                <label className="flex min-h-11 cursor-pointer items-center gap-3 text-xs text-zinc-200">
                  <input type="checkbox" checked={oxygenSupport} onChange={(e) => setOxygenSupport(e.target.checked)} className="h-5 w-5 accent-rose-500" />
                  <span>Oxygen support on all beds</span>
                </label>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 text-xs text-zinc-200">
                  <input type="checkbox" checked={ventilatorCompatible} onChange={(e) => setVentilatorCompatible(e.target.checked)} className="h-5 w-5 accent-rose-500" />
                  <span>Ventilator compatible</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-white/15 bg-white/[0.02] p-3">
                <div className="text-xs text-zinc-400">
                  <p className="font-semibold text-zinc-200">Or import from CSV</p>
                  <p>Columns: <code className="text-zinc-300">bedType,floor,ward,departmentName</code></p>
                </div>
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-white/15 px-3 text-xs font-semibold text-zinc-200 hover:bg-white/10">
                  <Upload className="h-4 w-4" />
                  Import CSV
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleCsvUpload(file);
                    }}
                  />
                </label>
              </div>

              {(mutation.isError || csvError) && (
                <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
                  {csvError || (mutation.error instanceof Error ? mutation.error.message : 'Bulk creation failed.')}
                </p>
              )}

              <div className="flex flex-col-reverse gap-2 border-t border-white/10 pt-4 sm:flex-row sm:justify-end">
                <button type="button" onClick={onClose} className="min-h-12 rounded-xl border border-white/15 px-5 text-sm font-semibold text-zinc-300 hover:bg-white/10">
                  Cancel
                </button>
                <button type="submit" disabled={mutation.isPending} className="min-h-12 rounded-xl bg-rose-600 px-6 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-50">
                  {mutation.isPending ? 'Creating Beds…' : `Create ${count} Beds & QR Codes`}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
