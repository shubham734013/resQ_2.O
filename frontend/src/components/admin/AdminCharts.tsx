import type { CategoryValue, TrendPoint } from '../../types/admin';
import { Panel } from './AdminPrimitives';

const max = (items: TrendPoint[]) => Math.max(...items.map((item) => item.value), 1);

const BAR_PALETTE = [
  'bg-teal-600',
  'bg-slate-800',
  'bg-rose-500',
  'bg-amber-500',
  'bg-emerald-600',
  'bg-indigo-600',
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
          <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 tabular-nums">
            Total: {total}
            {suffix}
          </span>
        ) : undefined
      }
    >
      {data.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-500">
          No data available for the selected period.
        </div>
      ) : (
        <div className="px-4 py-5 sm:px-5">
          <div className="flex h-48 items-end gap-1.5 overflow-hidden border-b border-l border-slate-200 pl-3 sm:gap-2">
            {data.map((point) => (
              <div
                key={point.label}
                className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end"
              >
                <span className="mb-1 text-[10px] font-semibold text-slate-500 opacity-0 transition-opacity group-hover:opacity-100 tabular-nums">
                  {point.value}
                </span>
                <div
                  className="relative w-full rounded-t-md bg-teal-600 transition-all duration-150 group-hover:bg-teal-700"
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
                className="min-w-0 flex-1 truncate text-center text-[10px] font-medium text-slate-500"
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
          <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 tabular-nums">
            {total} recorded
          </span>
        ) : undefined
      }
    >
      {data.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-500">
          No data available for the selected period.
        </div>
      ) : (
        <div className="p-4 sm:p-5">
          <div className="space-y-3.5">
            {data.map((item, idx) => {
              const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
              return (
                <div key={item.label}>
                  <div className="mb-1.5 flex justify-between gap-3 text-xs">
                    <span className="min-w-0 truncate font-medium text-slate-700" title={item.label}>
                      {item.label}
                    </span>
                    <span className="shrink-0 font-bold text-slate-900 tabular-nums">
                      {item.value}
                      {total > 0 ? ` · ${pct}%` : ''}
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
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
