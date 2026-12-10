import { StatusDot } from './AdminPrimitives';
import type { AdminEmergency } from '../../types/admin';

const tone = (status: string): 'good' | 'warning' | 'danger' | 'neutral' =>
  status.toLowerCase().includes('active') ||
  status.toLowerCase().includes('verified') ||
  status.toLowerCase().includes('available') ||
  status.toLowerCase().includes('operational') ||
  status.toLowerCase().includes('resolved')
    ? 'good'
    : status.toLowerCase().includes('pending') ||
      status.toLowerCase().includes('limited') ||
      status.toLowerCase().includes('investigating') ||
      status.toLowerCase().includes('en route')
    ? 'warning'
    : status.toLowerCase().includes('suspended') ||
      status.toLowerCase().includes('offline') ||
      status.toLowerCase().includes('unavailable') ||
      status.toLowerCase().includes('high')
    ? 'danger'
    : 'neutral';

export const EmergencyTable = ({ data }: { data: AdminEmergency[] }) => (
  <div className="overflow-x-auto">
    <table className="w-full min-w-[760px] text-left text-sm">
      <thead className="bg-slate-50 text-xs font-semibold text-slate-500">
        <tr>
          <th className="px-5 py-3">Request</th>
          <th className="px-5 py-3">Type</th>
          <th className="px-5 py-3">Hospital</th>
          <th className="px-5 py-3">Ambulance</th>
          <th className="px-5 py-3">Arrival time</th>
          <th className="px-5 py-3">Status</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {data.map((item) => (
          <tr key={item.id} className="hover:bg-slate-50">
            <td className="px-5 py-3.5 font-semibold text-slate-900">
              {item.id}
              <p className="text-[11px] font-normal text-slate-400">{item.area}</p>
            </td>
            <td className="px-5 py-3.5 text-slate-600">{item.category}</td>
            <td className="px-5 py-3.5 text-slate-600">{item.hospital}</td>
            <td className="px-5 py-3.5 font-medium">{item.ambulance}</td>
            <td className="px-5 py-3.5 font-semibold">{item.eta}</td>
            <td className="px-5 py-3.5">
              <StatusDot label={item.status} tone={tone(item.status)} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
