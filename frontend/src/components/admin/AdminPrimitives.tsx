import { useEffect, type ReactNode } from 'react';
import { Search, SlidersHorizontal, TrendingUp, X } from 'lucide-react';
import { Button } from '../common/Button';
import type { AdminMetric } from '../../types/admin';

// ─── AdminPage layout ─────────────────────────────────────────────────────────
export const AdminPage = ({
  title,
  description,
  children,
  action,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  action?: ReactNode;
}) => (
  <div className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
    {/* Page header */}
    <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.16em] text-teal-700">
          ResQ Admin
        </p>
        <h2 className="text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">
          {title}
        </h2>
        {description && (
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600">
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
    <div>{children}</div>
  </div>
);

// ─── Metric Grid ──────────────────────────────────────────────────────────────
export const MetricGrid = ({ metrics }: { metrics: AdminMetric[] }) => (
  <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
    {metrics.map((metric) => (
      <div
        key={metric.label}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-all duration-150 hover:border-slate-300 hover:shadow-sm"
      >
        <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          {metric.label}
        </p>
        <div className="mb-1 flex items-end justify-between gap-2">
          <p className="text-3xl font-black tracking-tight text-slate-950 tabular-nums">
            {metric.value}
          </p>
          {metric.trend && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
              <TrendingUp className="h-3 w-3" />
              {metric.trend}
            </span>
          )}
        </div>
        <p className="text-xs text-slate-500">{metric.detail}</p>
      </div>
    ))}
  </div>
);

// ─── Panel ─────────────────────────────────────────────────────────────────────
export const Panel = ({
  title,
  description,
  children,
  className = '',
  headerAction,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
  headerAction?: ReactNode;
}) => (
  <section
    className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs ${className}`}
  >
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-4">
      <div>
        <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        {description && (
          <p className="mt-0.5 text-xs text-slate-500">{description}</p>
        )}
      </div>
      {headerAction && <div>{headerAction}</div>}
    </div>
    <div>{children}</div>
  </section>
);

// ─── Filter Bar ───────────────────────────────────────────────────────────────
export const FilterBar = ({
  placeholder = 'Search',
  onSearch,
}: {
  placeholder?: string;
  onSearch?: (value: string) => void;
}) => (
  <div className="flex flex-col gap-2 sm:flex-row">
    <div className="relative flex-1">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        onChange={(event) => onSearch?.(event.target.value)}
        className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-500/15"
      />
    </div>
    <Button type="button" variant="secondary" icon={<SlidersHorizontal className="h-4 w-4" />}>
      Filter
    </Button>
  </div>
);

// ─── Status Dot ───────────────────────────────────────────────────────────────
export const StatusDot = ({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'good' | 'warning' | 'danger' | 'neutral';
}) => {
  const styles = {
    good: 'bg-emerald-500',
    warning: 'bg-amber-500',
    danger: 'bg-rose-500',
    neutral: 'bg-slate-400',
  };
  return (
    <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
      <span className={`h-2 w-2 rounded-full ${styles[tone]}`} />
      {label}
    </span>
  );
};

// ─── Empty State ──────────────────────────────────────────────────────────────
export const EmptyState = ({ label }: { label: string }) => (
  <div className="px-5 py-12 text-center text-sm text-slate-500">{label}</div>
);

// ─── Accessible Detail Modal ──────────────────────────────────────────────────
export const AdminDetailModal = ({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-50 px-5 py-4">
          <div className="min-w-0">
            <h3 className="truncate text-base font-bold text-slate-950">{title}</h3>
            {subtitle && <p className="mt-0.5 truncate text-xs text-slate-500">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto p-5 text-sm text-slate-700">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

export const DetailRow = ({ label, value }: { label: string; value: ReactNode }) => (
  <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
    <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</dt>
    <dd className="mt-1 break-words text-sm font-medium text-slate-900">{value ?? '—'}</dd>
  </div>
);
