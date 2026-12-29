import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3 } from 'lucide-react';
import { ambulanceDriverApi } from '../../services/ambulanceDriverApi';

const formatDuration = (seconds: number) => {
  const safeSeconds = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  const totalMinutes = Math.round(safeSeconds / 60);
  if (safeSeconds > 0 && totalMinutes === 0) return '<1 min';

  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} min`;
  return minutes === 0 ? `${hours} hr` : `${hours} hr ${minutes} min`;
};

export const DriverAnalyticsPage = () => {
  const [days, setDays] = useState(30);
  const analytics = useQuery({
    queryKey: ['ambulance-driver', 'analytics', days],
    queryFn: () => ambulanceDriverApi.getAnalytics(days),
  });

  const d = analytics.data;

  const cards = [
    { label: 'Completed Trips', value: d?.completedTrips ?? 0 },
    { label: 'Dispatch Ack Rate', value: `${d?.dispatchAcknowledgmentRate ?? 100}%` },
    { label: 'Avg Response Time', value: formatDuration(d?.avgResponseTimeSeconds ?? 0) },
    { label: 'Avg Pickup Wait', value: formatDuration(d?.avgPickupWaitSeconds ?? 0) },
    {
      label: 'Avg Handover Duration',
      value: d
        ? d.avgHandoverDurationSeconds === null
          ? 'No data'
          : formatDuration(d.avgHandoverDurationSeconds)
        : '—',
    },
    { label: 'Total Duty Hours', value: `${d?.totalDutyHours ?? 0} hrs` },
    { label: 'Readiness Compliance', value: `${d?.readinessCompliancePercent ?? 100}%` },
    { label: 'Reported Incidents', value: d?.reportedIncidents ?? 0 },
  ];

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full space-y-6 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs font-mono mb-2">
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Operational Metrics</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-light text-zinc-100 tracking-tight">Driver Operational Analytics</h1>
        </div>
        <select
          aria-label="Analytics date range"
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          className="input-dark h-10 px-3 text-xs"
        >
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </select>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="bg-white/[0.03] border border-white/10 rounded-2xl p-5">
            <p className="text-xs text-zinc-400">{c.label}</p>
            <p className="text-2xl font-semibold text-zinc-100 mt-2">{analytics.isLoading ? '…' : c.value}</p>
          </div>
        ))}
      </div>

      <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 space-y-3">
        <h2 className="text-base font-semibold text-zinc-100">Availability History</h2>
        {(d?.availabilityHistory ?? []).length === 0 ? (
          <p className="text-xs text-zinc-400">No availability transitions recorded in this window.</p>
        ) : (
          <div className="space-y-2">
            {(d?.availabilityHistory ?? []).map((entry, idx) => (
              <div key={idx} className="rounded-xl border border-white/10 bg-white/[0.02] px-4 py-2.5 flex items-center justify-between text-xs">
                <span className="font-mono text-zinc-100">{entry.status}</span>
                <span className="text-zinc-400">{entry.reason ?? 'Status change'}</span>
                <span className="text-zinc-400">{new Date(entry.changedAt).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
