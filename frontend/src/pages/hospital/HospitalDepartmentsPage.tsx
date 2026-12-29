import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Stethoscope } from 'lucide-react';
import { hospitalApi } from '../../services/hospitalApi';

export const HospitalDepartmentsPage = () => {
  const qc = useQueryClient();
  const [code, setCode] = useState('ED');
  const [name, setName] = useState('Emergency Department');
  const [availability, setAvailability] = useState<'AVAILABLE' | 'LIMITED' | 'UNAVAILABLE'>('AVAILABLE');
  const [staffOnDutyCount, setStaffOnDutyCount] = useState('6');
  const [bedCapacity, setBedCapacity] = useState('20');

  const [resType, setResType] = useState('VENTILATOR');
  const [resName, setResName] = useState('');
  const [totalUnits, setTotalUnits] = useState('10');
  const [availableUnits, setAvailableUnits] = useState('8');

  const depts = useQuery({ queryKey: ['hospital', 'departments'], queryFn: hospitalApi.listDepartments });
  const resources = useQuery({ queryKey: ['hospital', 'resource-items'], queryFn: hospitalApi.listResourceItems });

  const saveDept = useMutation({
    mutationFn: () =>
      hospitalApi.upsertDepartment({
        code: code.trim(),
        name: name.trim(),
        operationalAvailability: availability,
        receivingEmergency: availability !== 'UNAVAILABLE',
        staffOnDutyCount: Number(staffOnDutyCount) || 0,
        bedCapacity: Number(bedCapacity) || 0,
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['hospital', 'departments'] });
    },
  });

  const saveResource = useMutation({
    mutationFn: () =>
      hospitalApi.upsertResourceItem({
        resourceType: resType,
        name: resName.trim(),
        totalUnits: Number(totalUnits) || 0,
        availableUnits: Number(availableUnits) || 0,
        status: Number(availableUnits) > 0 ? 'AVAILABLE' : 'UNAVAILABLE',
      }),
    onSuccess: async () => {
      setResName('');
      await qc.invalidateQueries({ queryKey: ['hospital', 'resource-items'] });
    },
  });

  return (
    <div className="mx-auto w-full max-w-6xl p-4 sm:p-6 lg:p-8 space-y-8 font-sans">
      <div>
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs font-mono mb-2">
          <Building2 className="h-3.5 w-3.5" />
          <span>Departments & Medical Equipment</span>
        </div>
        <h1 className="text-2xl font-light text-zinc-100">Departments & Resource Availability</h1>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveDept.mutate();
        }}
        className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 space-y-4"
      >
        <h2 className="text-base font-semibold text-zinc-100">Configure Department</h2>
        <div className="grid gap-3 sm:grid-cols-5">
          <div className="space-y-1.5">
            <label htmlFor="department-code" className="text-xs font-medium text-zinc-400">Department code</label>
            <input id="department-code" required type="text" value={code} onChange={(e) => setCode(e.target.value)} className="input-dark h-11 w-full px-3 text-sm" />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor="department-name" className="text-xs font-medium text-zinc-400">Department name</label>
            <input id="department-name" required type="text" value={name} onChange={(e) => setName(e.target.value)} className="input-dark h-11 w-full px-3 text-sm" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="department-availability" className="text-xs font-medium text-zinc-400">Availability</label>
            <select id="department-availability" value={availability} onChange={(e) => setAvailability(e.target.value as 'AVAILABLE' | 'LIMITED' | 'UNAVAILABLE')} className="input-dark h-11 w-full px-3 text-sm">
              <option value="AVAILABLE">Available</option>
              <option value="LIMITED">Limited</option>
              <option value="UNAVAILABLE">Unavailable</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="department-staff-count" className="text-xs font-medium text-zinc-400">Staff on duty</label>
            <input id="department-staff-count" type="number" min={0} value={staffOnDutyCount} onChange={(e) => setStaffOnDutyCount(e.target.value)} className="input-dark h-11 w-full px-3 text-sm" />
          </div>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="w-full space-y-1.5 sm:w-40">
            <label htmlFor="department-bed-capacity" className="text-xs font-medium text-zinc-400">Bed capacity</label>
            <input id="department-bed-capacity" type="number" min={0} value={bedCapacity} onChange={(e) => setBedCapacity(e.target.value)} className="input-dark h-11 w-full px-3 text-sm" />
          </div>
          <button type="submit" className="min-h-[44px] px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold">
            Save Department
          </button>
        </div>
      </form>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(depts.data?.items ?? []).map((d, idx) => (
          <div key={String(d._id ?? idx)} className="bg-white/[0.03] border border-white/10 rounded-2xl p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <p className="font-semibold text-white">{String(d.name)}</p>
              <span className="text-xs font-mono text-emerald-300">{String(d.operationalAvailability)}</span>
            </div>
            <p className="text-xs text-zinc-400">
              Code: {String(d.code)} • Staff: {String(d.staffOnDutyCount)} • Beds: {String(d.bedCapacity)}
            </p>
          </div>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!resName.trim()) return;
          saveResource.mutate();
        }}
        className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Stethoscope className="h-4 w-4 text-rose-400" />
          <h2 className="text-base font-semibold text-zinc-100">Equipment & Resource Inventory</h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="space-y-1.5">
            <label htmlFor="resource-type" className="text-xs font-medium text-zinc-400">Resource type</label>
            <select id="resource-type" value={resType} onChange={(e) => setResType(e.target.value)} className="input-dark h-11 w-full px-3 text-sm">
              {['VENTILATOR', 'OXYGEN', 'PATIENT_MONITOR', 'EMERGENCY_EQUIPMENT', 'DIAGNOSTIC', 'OPERATION_THEATRE', 'STRETCHER'].map((r) => (
                <option key={r} value={r}>{r.replace('_', ' ')}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="resource-name" className="text-xs font-medium text-zinc-400">Equipment name</label>
            <input id="resource-name" required type="text" value={resName} onChange={(e) => setResName(e.target.value)} className="input-dark h-11 w-full px-3 text-sm" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="resource-total-units" className="text-xs font-medium text-zinc-400">Total units</label>
            <input id="resource-total-units" type="number" min={0} value={totalUnits} onChange={(e) => setTotalUnits(e.target.value)} className="input-dark h-11 w-full px-3 text-sm" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="resource-available-units" className="text-xs font-medium text-zinc-400">Available units</label>
            <input id="resource-available-units" type="number" min={0} value={availableUnits} onChange={(e) => setAvailableUnits(e.target.value)} className="input-dark h-11 w-full px-3 text-sm" />
          </div>
        </div>
        <button type="submit" className="min-h-[44px] px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold">
          Save Resource Item
        </button>
      </form>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {(resources.data?.items ?? []).map((r, idx) => (
          <div key={String(r._id ?? idx)} className="bg-white/[0.03] border border-white/10 rounded-2xl p-4 flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-white">{String(r.name)}</p>
              <p className="text-xs font-mono text-zinc-400">{String(r.resourceType)}</p>
            </div>
            <span className="text-xs font-mono text-emerald-300">
              {String(r.availableUnits)} / {String(r.totalUnits)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
