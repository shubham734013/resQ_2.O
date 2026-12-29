import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import {
  BedDouble,
  CheckSquare,
  Edit3,
  Eye,
  Filter,
  Layers,
  LayoutGrid,
  List,
  Plus,
  Printer,
  QrCode,
  ScanLine,
  Search,
} from 'lucide-react';
import { hospitalApi } from '../../services/hospitalApi';
import { useHospitalProfile } from '../../hooks/useHospitalManagement';
import { createTrackingSocket } from '../../services/trackingSocket';
import {
  BED_CATEGORY_OPTIONS,
  BED_STATUS_OPTIONS,
  BED_STATUS_STYLES,
  formatBedCategory,
  type BedRecord,
} from '../../components/hospital/beds/bedTypes';
const BedFormModal = lazy(() =>
  import('../../components/hospital/beds/BedFormModal').then((m) => ({ default: m.BedFormModal })),
);
const BulkBedModal = lazy(() =>
  import('../../components/hospital/beds/BulkBedModal').then((m) => ({ default: m.BulkBedModal })),
);
const BedQrModal = lazy(() =>
  import('../../components/hospital/beds/BedQrModal').then((m) => ({ default: m.BedQrModal })),
);
const BedQrLabelPrint = lazy(() =>
  import('../../components/hospital/beds/BedQrLabelPrint').then((m) => ({ default: m.BedQrLabelPrint })),
);
const BedQrScannerModal = lazy(() =>
  import('../../components/hospital/beds/BedQrScannerModal').then((m) => ({ default: m.BedQrScannerModal })),
);
const BedDetailDrawer = lazy(() =>
  import('../../components/hospital/beds/BedDetailDrawer').then((m) => ({ default: m.BedDetailDrawer })),
);

type ViewMode = 'grid' | 'list' | 'department';

export const HospitalBedsPage = () => {
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const profile = useHospitalProfile();
  const hospitalName = profile.data?.name ?? 'resQ Hospital';

  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [floorFilter, setFloorFilter] = useState('');
  const [wardFilter, setWardFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [oxygenOnly, setOxygenOnly] = useState(false);
  const [ventilatorOnly, setVentilatorOnly] = useState(false);

  const [showAddModal, setShowAddModal] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [editingBed, setEditingBed] = useState<BedRecord | null>(null);
  const [qrBed, setQrBed] = useState<BedRecord | null>(null);
  const [detailBed, setDetailBed] = useState<BedRecord | null>(null);
  const [printBeds, setPrintBeds] = useState<BedRecord[] | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [qrUrlErrorState, setQrUrlErrorState] = useState<{ token: string; message: string } | null>(null);
  const currentQrToken = searchParams.get('qr');
  const qrUrlError =
    currentQrToken && qrUrlErrorState?.token === currentQrToken ? qrUrlErrorState.message : '';

  const bedsQuery = useQuery({
    queryKey: ['hospital', 'beds'],
    queryFn: () => hospitalApi.listBeds(),
    refetchInterval: 30_000,
  });

  const departmentsQuery = useQuery({
    queryKey: ['hospital', 'departments'],
    queryFn: hospitalApi.listDepartments,
  });

  const allBeds = useMemo(
    () => (bedsQuery.data?.items ?? []) as unknown as BedRecord[],
    [bedsQuery.data?.items],
  );
  const departments = (departmentsQuery.data?.items ?? []) as Array<{
    _id: string;
    name: string;
    code: string;
  }>;

  // Real-time Socket.IO synchronization
  useEffect(() => {
    const socket = createTrackingSocket();
    const refresh = () => {
      void qc.invalidateQueries({ queryKey: ['hospital', 'beds'] });
      void qc.invalidateQueries({ queryKey: ['hospital', 'resources'] });
    };
    socket.on('hospital:capacity-updated', refresh);
    socket.on('hospital:bed-reserved', refresh);
    socket.on('hospital:bed-updated', refresh);
    socket.on('hospital:bed-retired', refresh);
    return () => {
      socket.off('hospital:capacity-updated', refresh);
      socket.off('hospital:bed-reserved', refresh);
      socket.off('hospital:bed-updated', refresh);
      socket.off('hospital:bed-retired', refresh);
      socket.disconnect();
    };
  }, [qc]);

  // Handle ?qr=<token> deep-link from phone camera scan
  useEffect(() => {
    const qrToken = searchParams.get('qr');
    if (!qrToken) return;
    let active = true;
    hospitalApi
      .resolveBedByQr(qrToken)
      .then((bed) => {
        if (!active) return;
        setQrUrlErrorState(null);
        setDetailBed(bed as unknown as BedRecord);
        const next = new URLSearchParams(searchParams);
        next.delete('qr');
        setSearchParams(next, { replace: true });
      })
      .catch((err) => {
        if (!active) return;
        setQrUrlErrorState({
          token: qrToken,
          message: err instanceof Error ? err.message : 'Invalid or unauthorized bed QR code.',
        });
      });
    return () => {
      active = false;
    };
  }, [searchParams, setSearchParams]);

  const filteredBeds = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allBeds.filter((bed) => {
      if (departmentFilter && bed.departmentId !== departmentFilter && bed.departmentName !== departmentFilter) {
        return false;
      }
      if (categoryFilter && bed.bedType !== categoryFilter) return false;
      if (statusFilter && bed.status !== statusFilter) return false;
      if (floorFilter && (bed.floor ?? '').toLowerCase() !== floorFilter.toLowerCase()) return false;
      if (wardFilter && (bed.ward ?? '').toLowerCase() !== wardFilter.toLowerCase()) return false;
      if (oxygenOnly && !bed.oxygenSupport) return false;
      if (ventilatorOnly && !bed.ventilatorCompatible) return false;
      if (q) {
        const hay = [
          bed.bedCode,
          bed.bedUid,
          bed.displayName,
          bed.departmentName,
          bed.ward,
          bed.roomNumber,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allBeds, departmentFilter, categoryFilter, statusFilter, floorFilter, wardFilter, oxygenOnly, ventilatorOnly, search]);

  const summary = useMemo(() => {
    const serverSummary = bedsQuery.data?.summary as Record<string, unknown> | undefined;
    if (serverSummary && typeof serverSummary.total === 'number') {
      return {
        total: Number(serverSummary.total ?? 0),
        available: Number(serverSummary.available ?? 0),
        reserved: Number(serverSummary.reserved ?? 0),
        occupied: Number(serverSummary.occupied ?? 0),
        cleaning: Number(serverSummary.cleaning ?? 0),
        maintenance: Number(serverSummary.maintenance ?? 0),
        unavailable: Number(serverSummary.unavailable ?? 0),
        occupancyPercent: Number(serverSummary.occupancyPercent ?? 0),
        updatedAt: typeof serverSummary.updatedAt === 'string' ? serverSummary.updatedAt : '',
      };
    }
    const total = allBeds.length;
    const available = allBeds.filter((b) => b.status === 'AVAILABLE').length;
    const reserved = allBeds.filter((b) => b.status === 'RESERVED').length;
    const occupied = allBeds.filter((b) => b.status === 'OCCUPIED').length;
    const cleaning = allBeds.filter((b) => b.status === 'CLEANING').length;
    const maintenance = allBeds.filter((b) => b.status === 'MAINTENANCE').length;
    const unavailable = allBeds.filter((b) => b.status === 'UNAVAILABLE').length;
    return {
      total,
      available,
      reserved,
      occupied,
      cleaning,
      maintenance,
      unavailable,
      occupancyPercent: total > 0 ? Math.round(((occupied + reserved) / total) * 100) : 0,
      updatedAt: '',
    };
  }, [allBeds, bedsQuery.data?.summary]);

  const uniqueFloors = useMemo(
    () => Array.from(new Set(allBeds.map((b) => b.floor).filter((v): v is string => Boolean(v)))),
    [allBeds],
  );
  const uniqueWards = useMemo(
    () => Array.from(new Set(allBeds.map((b) => b.ward).filter((v): v is string => Boolean(v)))),
    [allBeds],
  );

  const groupedByDepartment = useMemo(() => {
    const groups: Record<string, BedRecord[]> = {};
    for (const bed of filteredBeds) {
      const key = bed.departmentName || formatBedCategory(bed.bedType, bed.customCategory);
      if (!groups[key]) groups[key] = [];
      groups[key].push(bed);
    }
    return Object.entries(groups);
  }, [filteredBeds]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const renderBedCard = (bed: BedRecord) => {
    const style = BED_STATUS_STYLES[bed.status] ?? BED_STATUS_STYLES.UNAVAILABLE;
    const checked = selectedIds.includes(bed._id);
    const location = [
      bed.building,
      bed.floor ? `Fl ${bed.floor}` : '',
      bed.ward ? `Ward ${bed.ward}` : '',
      bed.roomNumber ? `Rm ${bed.roomNumber}` : '',
    ]
      .filter(Boolean)
      .join(' • ');

    return (
      <article
        key={bed._id}
        className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 transition hover:border-white/20"
      >
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-start gap-2.5">
              <input
                type="checkbox"
                aria-label={`Select ${bed.bedCode} for bulk label printing`}
                checked={checked}
                onChange={() => toggleSelect(bed._id)}
                className="mt-1 h-4 w-4 shrink-0 accent-rose-500"
              />
              <div className="min-w-0">
                <p className="truncate font-mono text-base font-bold text-white">{bed.bedCode}</p>
                <p className="truncate text-xs text-zinc-400">
                  {bed.displayName && bed.displayName !== bed.bedCode ? `${bed.displayName} • ` : ''}
                  {formatBedCategory(bed.bedType, bed.customCategory)}
                </p>
              </div>
            </div>
            <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${style.badge}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
              {style.label}
            </span>
          </div>

          <div className="space-y-1 text-xs text-zinc-400">
            {bed.departmentName && <p className="text-zinc-200">{bed.departmentName}</p>}
            {location && <p>{location}</p>}
            {bed.status === 'OCCUPIED' && bed.allocatedPatientLabel && (
              <p className="font-medium text-rose-300">Patient: {bed.allocatedPatientLabel}</p>
            )}
            {bed.status === 'RESERVED' && bed.reservationExpiresAt && (
              <p className="font-medium text-amber-300">
                Reserved until {new Date(bed.reservationExpiresAt).toLocaleTimeString()}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {bed.oxygenSupport && (
              <span className="rounded-full border border-sky-500/25 bg-sky-500/10 px-2 py-0.5 text-[10px] text-sky-200">
                O₂
              </span>
            )}
            {bed.ventilatorCompatible && (
              <span className="rounded-full border border-violet-500/25 bg-violet-500/10 px-2 py-0.5 text-[10px] text-violet-200">
                Ventilator
              </span>
            )}
            {(bed.equipment ?? []).slice(0, 2).map((eq) => (
              <span key={eq} className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[10px] text-zinc-300">
                {eq}
              </span>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 border-t border-white/10 pt-3">
          <button
            type="button"
            onClick={() => setDetailBed(bed)}
            className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-white/10 px-2 text-xs font-semibold text-white hover:bg-white/15"
          >
            <Eye className="h-3.5 w-3.5" />
            Details
          </button>
          <button
            type="button"
            onClick={() => setEditingBed(bed)}
            className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-white/10 px-2 text-xs font-semibold text-zinc-200 hover:bg-white/10"
          >
            <Edit3 className="h-3.5 w-3.5" />
            Edit
          </button>
          <button
            type="button"
            onClick={() => setQrBed(bed)}
            className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/20"
          >
            <QrCode className="h-3.5 w-3.5" />
            QR
          </button>
        </div>
      </article>
    );
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 font-sans sm:p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-white/10 pb-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-rose-500/20 bg-rose-500/10 px-3 py-1 text-xs font-mono text-rose-300">
            <BedDouble className="h-3.5 w-3.5" />
            <span>Individual Bed & QR Identification</span>
          </div>
          <h1 className="text-2xl font-light text-zinc-100 sm:text-3xl">Bed Management & QR Command</h1>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-rose-600 px-5 text-sm font-semibold text-white shadow-lg shadow-rose-950/30 hover:bg-rose-500"
          >
            <Plus className="h-4 w-4" />
            Add Bed
          </button>
          <button
            type="button"
            onClick={() => setShowBulkModal(true)}
            className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 text-sm font-semibold text-zinc-100 hover:bg-white/10"
          >
            <Layers className="h-4 w-4" />
            Add Multiple
          </button>
          <button
            type="button"
            onClick={() => setShowScanner(true)}
            className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 text-sm font-semibold text-emerald-200 hover:bg-emerald-500/20"
          >
            <ScanLine className="h-4 w-4" />
            Scan Bed QR
          </button>
          {filteredBeds.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const chosen =
                  selectedIds.length > 0
                    ? filteredBeds.filter((b) => selectedIds.includes(b._id))
                    : filteredBeds;
                setPrintBeds(chosen);
              }}
              className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 text-sm font-semibold text-zinc-200 hover:bg-white/10"
            >
              <Printer className="h-4 w-4" />
              {selectedIds.length > 0 ? `Print Labels (${selectedIds.length})` : 'Print All Labels'}
            </button>
          )}
        </div>
      </div>

      {qrUrlError && (
        <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          {qrUrlError}
        </div>
      )}

      {/* Summary Metrics */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        {[
          { label: 'Total Beds', value: summary.total, tone: 'text-white' },
          { label: 'Available', value: summary.available, tone: 'text-emerald-300' },
          { label: 'Reserved', value: summary.reserved, tone: 'text-amber-300' },
          { label: 'Occupied', value: summary.occupied, tone: 'text-rose-300' },
          { label: 'Cleaning', value: summary.cleaning, tone: 'text-sky-300' },
          { label: 'Maintenance', value: summary.maintenance, tone: 'text-orange-300' },
          { label: 'Unavailable', value: summary.unavailable, tone: 'text-zinc-400' },
          { label: 'Occupancy', value: `${summary.occupancyPercent}%`, tone: 'text-white' },
        ].map((metric) => (
          <div key={metric.label} className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
            <p className="text-[11px] text-zinc-400">{metric.label}</p>
            <p className={`mt-1 font-mono text-2xl font-bold ${metric.tone}`}>{metric.value}</p>
          </div>
        ))}
      </section>

      {/* Filters & View Switcher */}
      <section className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
            <Filter className="h-4 w-4 text-rose-400" />
            <span>Filter & View Beds</span>
          </div>
          <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-zinc-900 p-1">
            {[
              { id: 'grid' as const, label: 'Grid', icon: LayoutGrid },
              { id: 'list' as const, label: 'List', icon: List },
              { id: 'department' as const, label: 'Department', icon: CheckSquare },
            ].map((mode) => {
              const Icon = mode.icon;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setViewMode(mode.id)}
                  className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold ${
                    viewMode === mode.id ? 'bg-rose-600 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {mode.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-zinc-400" />
            <input
              aria-label="Search Bed ID, label, ward, or room"
              type="search"
              placeholder="Search Bed ID, label, ward, room…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input-dark h-11 w-full pl-9 pr-3 text-xs"
            />
          </div>
          <select aria-label="Filter by bed category" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="input-dark h-11 px-3 text-xs">
            <option value="">All Categories</option>
            {BED_CATEGORY_OPTIONS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
          <select aria-label="Filter by bed status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-dark h-11 px-3 text-xs">
            <option value="">All Statuses</option>
            {BED_STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select aria-label="Filter by department" value={departmentFilter} onChange={(e) => setDepartmentFilter(e.target.value)} className="input-dark h-11 px-3 text-xs">
            <option value="">All Departments</option>
            {departments.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
          </select>
          <div className="flex gap-2">
            <select aria-label="Filter by floor" value={floorFilter} onChange={(e) => setFloorFilter(e.target.value)} className="input-dark h-11 flex-1 px-2 text-xs">
              <option value="">Floor</option>
              {uniqueFloors.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
            <select aria-label="Filter by ward" value={wardFilter} onChange={(e) => setWardFilter(e.target.value)} className="input-dark h-11 flex-1 px-2 text-xs">
              <option value="">Ward</option>
              {uniqueWards.map((w) => <option key={w} value={w}>{w}</option>)}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-zinc-300">
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" checked={oxygenOnly} onChange={(e) => setOxygenOnly(e.target.checked)} className="h-4 w-4 accent-rose-500" />
            <span>Oxygen support only</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" checked={ventilatorOnly} onChange={(e) => setVentilatorOnly(e.target.checked)} className="h-4 w-4 accent-rose-500" />
            <span>Ventilator compatible only</span>
          </label>
        </div>
      </section>

      {/* Content */}
      {bedsQuery.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-44 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]" />
          ))}
        </div>
      ) : bedsQuery.isError ? (
        <div role="alert" className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-sm text-rose-200">
          Could not load beds. Please refresh and verify your permissions.
        </div>
      ) : filteredBeds.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-12 text-center space-y-3">
          <BedDouble className="mx-auto h-10 w-10 text-zinc-400" />
          <p className="text-base font-semibold text-zinc-200">No physical beds match your filters</p>
          <p className="text-xs text-zinc-400">
            Click <strong>+ Add Bed</strong> or <strong>Add Multiple</strong> to create beds with unique QR codes.
          </p>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredBeds.map(renderBedCard)}
        </div>
      ) : viewMode === 'list' ? (
        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.03]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-[11px] uppercase tracking-wider text-zinc-400">
              <tr>
                <th className="px-4 py-3">Bed ID</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Department / Location</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {filteredBeds.map((bed) => {
                const style = BED_STATUS_STYLES[bed.status] ?? BED_STATUS_STYLES.UNAVAILABLE;
                return (
                  <tr key={bed._id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3 font-mono font-semibold text-white">{bed.bedCode}</td>
                    <td className="px-4 py-3 text-zinc-300">{formatBedCategory(bed.bedType, bed.customCategory)}</td>
                    <td className="px-4 py-3 text-zinc-400">
                      {[bed.departmentName, bed.floor ? `Fl ${bed.floor}` : '', bed.ward].filter(Boolean).join(' • ') || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${style.badge}`}>
                        {style.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-2">
                        <button type="button" onClick={() => setDetailBed(bed)} className="rounded-lg bg-white/10 px-3 py-1.5 font-semibold text-white">Details</button>
                        <button type="button" onClick={() => setEditingBed(bed)} className="rounded-lg border border-white/15 px-3 py-1.5 text-zinc-200">Edit</button>
                        <button type="button" onClick={() => setQrBed(bed)} className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-rose-200">QR</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedByDepartment.map(([groupName, groupBeds]) => (
            <section key={groupName} className="space-y-3">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <h2 className="text-sm font-semibold text-white">{groupName}</h2>
                <span className="text-xs text-zinc-400">
                  {groupBeds.filter((b) => b.status === 'AVAILABLE').length} / {groupBeds.length} available
                </span>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {groupBeds.map(renderBedCard)}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Modals & Drawers */}
      <Suspense fallback={null}>
        {showAddModal && (
          <BedFormModal
            mode="create"
            departments={departments}
            onClose={() => setShowAddModal(false)}
            onSuccess={(created) => setDetailBed(created)}
          />
        )}

        {editingBed && (
          <BedFormModal
            mode="edit"
            initialBed={editingBed}
            departments={departments}
            onClose={() => setEditingBed(null)}
            onSuccess={(updated) => {
              if (detailBed?._id === updated._id) setDetailBed(updated);
            }}
          />
        )}

        {showBulkModal && (
          <BulkBedModal
            departments={departments}
            onClose={() => setShowBulkModal(false)}
            onCreatedPrint={(created) => {
              setShowBulkModal(false);
              setPrintBeds(created);
            }}
          />
        )}

        {qrBed && (
          <BedQrModal
            bed={qrBed}
            hospitalName={hospitalName}
            onClose={() => setQrBed(null)}
            onOpenPrint={(bed) => setPrintBeds([bed])}
            onBedUpdated={(updated) => {
              setQrBed(updated);
              if (detailBed?._id === updated._id) setDetailBed(updated);
            }}
          />
        )}

        {printBeds && (
          <BedQrLabelPrint
            beds={printBeds}
            hospitalName={hospitalName}
            onClose={() => setPrintBeds(null)}
          />
        )}

        {showScanner && (
          <BedQrScannerModal
            onClose={() => setShowScanner(false)}
            onBedResolved={(bed) => {
              setShowScanner(false);
              setDetailBed(bed);
            }}
          />
        )}

        {detailBed && (
          <BedDetailDrawer
            bed={detailBed}
            allBeds={allBeds}
            onClose={() => setDetailBed(null)}
            onEdit={(b) => setEditingBed(b)}
            onViewQr={(b) => setQrBed(b)}
            onBedUpdated={(updated) => setDetailBed(updated)}
            onBedRetired={() => setDetailBed(null)}
          />
        )}
      </Suspense>
    </div>
  );
};
