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
        status.toLowerCase().includes('review') ||
        status.toLowerCase().includes('prepar') ||
        status.toLowerCase().includes('coordination') ||
        status.toLowerCase().includes('investigating') ||
        status.toLowerCase().includes('en route')
      ? 'warning'
      : status.toLowerCase().includes('suspended') ||
          status.toLowerCase().includes('offline') ||
          status.toLowerCase().includes('cancelled') ||
          status.toLowerCase().includes('unavailable') ||
          status.toLowerCase().includes('high')
        ? 'danger'
        : 'neutral';

export const EmergencyTable = ({
  data,
  onSelect,
}: {
  data: AdminEmergency[];
  onSelect?: (id: string) => void;
}) => (
  <div className="w-full overflow-x-auto">
    <table className="w-full min-w-[760px] text-left text-sm">
      <thead className="border-b border-white/10 bg-white/[0.02] font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
        <tr>
          <th className="px-5 py-4">Request</th>
          <th className="px-5 py-4">Type</th>
          <th className="px-5 py-4">Hospital</th>
          <th className="px-5 py-4">Ambulance</th>
          <th className="px-5 py-4">ETA</th>
          <th className="px-5 py-4">Status</th>
          {onSelect && <th className="px-5 py-4 text-right">Action</th>}
        </tr>
      </thead>
      <tbody className="divide-y divide-white/[0.07]">
        {data.map((item) => (
          <tr key={item.id} className="transition-colors hover:bg-white/[0.03]">
            <td className="px-5 py-4">
              <span className="font-mono text-sm font-semibold text-white">{item.id}</span>
              <p className="mt-0.5 text-[11px] text-zinc-400">{item.area}</p>
            </td>
            <td className="px-5 py-4 text-zinc-200">{item.category}</td>
            <td className="px-5 py-4 text-zinc-300">{item.hospital}</td>
            <td className="px-5 py-4 font-mono text-xs font-medium text-zinc-200">{item.ambulance}</td>
            <td className="px-5 py-4 font-mono text-xs font-semibold text-amber-300">{item.eta}</td>
            <td className="px-5 py-4">
              <StatusDot label={item.status} tone={tone(item.status)} />
            </td>
            {onSelect && (
              <td className="px-5 py-4 text-right">
                <button
                  type="button"
                  onClick={() => onSelect(item.id)}
                  className="cursor-pointer whitespace-nowrap rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-zinc-200 transition hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-200"
                >
                  Intervene
                </button>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
