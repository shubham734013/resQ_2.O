import type { CategoryValue, TrendPoint } from '../../types/admin';
import { Panel } from './AdminPrimitives';

const max = (items: TrendPoint[]) => Math.max(...items.map((item) => item.value), 1);

const BAR_PALETTE = [
  'bg-rose-500',
  'bg-amber-400',
  'bg-emerald-400',
  'bg-sky-400',
  'bg-orange-400',
  'bg-violet-400',
];

export const TrendChart = ({
  title,
  description,
  data,
  suffix = '',
}: {
  title: string;
  description?: string;
  data: TrendPoint[];
  suffix?: string;
}) => {
  const highest = max(data);
  const total = data.reduce((sum, point) => sum + point.value, 0);

  return (
    <Panel
      title={title}
      description={description}
      headerAction={
        data.length > 0 ? (
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[11px] font-semibold text-zinc-200 tabular-nums">
            Total: {total}
            {suffix}
          </span>
        ) : undefined
      }
    >
      {data.length === 0 ? (
        <div className="p-10 text-center text-sm text-zinc-400">
          No data available for the selected period.
        </div>
      ) : (
        <div className="px-5 py-6 sm:px-6">
          <div className="flex h-48 items-end gap-1.5 overflow-hidden border-b border-l border-white/10 pl-3 sm:gap-2">
            {data.map((point) => (
              <div
                key={point.label}
                className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end"
              >
                <span className="mb-1 font-mono text-[10px] font-semibold text-zinc-300 opacity-0 transition-opacity group-hover:opacity-100 tabular-nums">
                  {point.value}
                </span>
                <div
                  className="relative w-full rounded-t-md bg-gradient-to-t from-rose-600 to-rose-400 transition-all duration-150 group-hover:from-rose-500 group-hover:to-amber-400"
                  style={{ height: Math.max((point.value / highest) * 100, 5) + '%' }}
                  title={`${point.label}: ${point.value}${suffix}`}
                />
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-1.5 overflow-hidden pl-3 sm:gap-2">
            {data.map((point, index) => (
              <span
                key={point.label}
                className="min-w-0 flex-1 truncate text-center font-mono text-[10px] font-medium text-zinc-400"
                title={point.label}
              >
                {data.length > 14 ? (index % 5 === 0 ? point.label : '') : point.label}
              </span>
            ))}
          </div>
        </div>
      )}
    </Panel>
  );
};

export const CategoryChart = ({
  data,
  title = 'Breakdown',
  description = 'Recorded values in the selected reporting range.',
}: {
  data: CategoryValue[];
  title?: string;
  description?: string;
}) => {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  const highest = Math.max(...data.map((item) => item.value), 1);

  return (
    <Panel
      title={title}
      description={description}
      headerAction={
        data.length > 0 ? (
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[11px] font-semibold text-zinc-200 tabular-nums">
            {total} recorded
          </span>
        ) : undefined
      }
    >
      {data.length === 0 ? (
        <div className="p-10 text-center text-sm text-zinc-400">
          No data available for the selected period.
        </div>
      ) : (
        <div className="p-5 sm:p-6">
          <div className="space-y-4">
            {data.map((item, idx) => {
              const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
              return (
                <div key={item.label}>
                  <div className="mb-1.5 flex justify-between gap-3 text-xs">
                    <span className="min-w-0 truncate font-medium text-zinc-200" title={item.label}>
                      {item.label}
                    </span>
                    <span className="shrink-0 font-mono font-bold text-white tabular-nums">
                      {item.value}
                      {total > 0 ? ` · ${pct}%` : ''}
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-white/[0.06]">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${BAR_PALETTE[idx % BAR_PALETTE.length]}`}
                      style={{ width: (item.value / highest) * 100 + '%' }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Panel>
  );
};
