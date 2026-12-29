import {
  useEffect,
  useId,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import {
  AlertTriangle,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  X,
} from 'lucide-react';
import type { AdminMetric } from '../../types/admin';

// ─── Shared Obsidian Form & Button Primitives ──────────────────────────────────
const adminInputBaseClass =
  'h-11 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 text-sm text-zinc-100 placeholder:text-zinc-400 outline-none transition focus:border-rose-500/60 focus:ring-1 focus:ring-rose-500/30 [color-scheme:dark]';

const adminSelectClass =
  'h-11 rounded-xl border border-white/10 bg-zinc-950/90 px-3 text-sm text-zinc-100 outline-none transition focus:border-rose-500/60 focus:ring-1 focus:ring-rose-500/30 [color-scheme:dark]';

const adminTextareaClass =
  'w-full rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-400 outline-none transition focus:border-rose-500/60 focus:ring-1 focus:ring-rose-500/30';

type AdminButtonVariant = 'primary' | 'secondary' | 'amber' | 'danger' | 'ghost' | 'emerald';
type AdminButtonSize = 'sm' | 'md' | 'lg';

const BUTTON_VARIANTS: Record<AdminButtonVariant, string> = {
  primary:
    'bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-rose-400 text-white border border-transparent shadow-lg shadow-rose-950/40',
  secondary:
    'bg-white/[0.04] hover:bg-white/[0.08] text-zinc-200 hover:text-white border border-white/10',
  amber:
    'bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-500/30',
  danger:
    'bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border border-rose-500/30',
  emerald:
    'bg-emerald-600 hover:bg-emerald-500 text-white border border-transparent shadow-md shadow-emerald-950/40',
  ghost:
    'bg-transparent hover:bg-white/[0.06] text-zinc-400 hover:text-zinc-100 border border-transparent',
};

const BUTTON_SIZES: Record<AdminButtonSize, string> = {
  sm: 'min-h-9 px-3 py-1.5 text-xs gap-1.5 rounded-xl whitespace-nowrap',
  md: 'min-h-10 px-4 py-2 text-xs sm:text-sm gap-2 rounded-xl whitespace-nowrap',
  lg: 'min-h-11 px-5 py-2.5 text-sm gap-2 rounded-xl whitespace-nowrap',
};

export const AdminButton = ({
  variant = 'secondary',
  size = 'md',
  icon,
  children,
  className = '',
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: AdminButtonVariant;
  size?: AdminButtonSize;
  icon?: ReactNode;
}) => (
  <button
    type={type}
    className={`inline-flex cursor-pointer items-center justify-center font-semibold transition-all disabled:pointer-events-none disabled:opacity-45 ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`}
    {...props}
  >
    {icon && <span className="inline-flex shrink-0 items-center">{icon}</span>}
    {children && <span>{children}</span>}
  </button>
);

export const AdminInput = ({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) => {
  const hasWidth = /\bw-/.test(className);
  return (
    <input
      aria-label={props['aria-label'] ?? props.placeholder ?? 'Input field'}
      className={`${adminInputBaseClass} ${hasWidth ? '' : 'w-full'} ${className}`}
      {...props}
    />
  );
};

export const AdminSelect = ({ className = '', children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) => (
  <select aria-label={props['aria-label'] ?? 'Select option'} className={`${adminSelectClass} ${className}`} {...props}>
    {children}
  </select>
);

export const AdminTextarea = ({ className = '', ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea
    aria-label={props['aria-label'] ?? props.placeholder ?? 'Text area'}
    className={`${adminTextareaClass} ${className}`}
    {...props}
  />
);

type BadgeTone = 'emerald' | 'amber' | 'rose' | 'sky' | 'neutral';

const BADGE_TONES: Record<BadgeTone, string> = {
  emerald: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300',
  amber: 'border-amber-500/30 bg-amber-500/15 text-amber-300',
  rose: 'border-rose-500/30 bg-rose-500/15 text-rose-300',
  sky: 'border-sky-500/30 bg-sky-500/15 text-sky-300',
  neutral: 'border-white/10 bg-white/[0.06] text-zinc-300',
};

const inferBadgeTone = (value: string): BadgeTone => {
  const s = value.toLowerCase();
  if (
    s.includes('active') ||
    s.includes('verified') ||
    s.includes('available') ||
    s.includes('operational') ||
    s.includes('resolved') ||
    s.includes('confirmed') ||
    s.includes('accepted') ||
    s.includes('completed') ||
    s.includes('online') ||
    s.includes('passed') ||
    s === 'enabled'
  ) {
    return 'emerald';
  }
  if (
    s.includes('pending') ||
    s.includes('review') ||
    s.includes('prepar') ||
    s.includes('limited') ||
    s.includes('escalated') ||
    s.includes('busy') ||
    s.includes('offer') ||
    s.includes('searching') ||
    s.includes('acknowledg')
  ) {
    return 'amber';
  }
  if (
    s.includes('suspend') ||
    s.includes('reject') ||
    s.includes('cancel') ||
    s.includes('exhausted') ||
    s.includes('unavailable') ||
    s.includes('offline') ||
    s.includes('failed') ||
    s.includes('critical') ||
    s.includes('high')
  ) {
    return 'rose';
  }
  if (s.includes('coordination') || s.includes('assigned') || s.includes('dispatch')) {
    return 'sky';
  }
  return 'neutral';
};

export const AdminBadge = ({
  label,
  tone,
  mono = false,
  className = '',
}: {
  label: string;
  tone?: BadgeTone;
  mono?: boolean;
  className?: string;
}) => {
  const resolved = tone ?? inferBadgeTone(label);
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
        mono ? 'font-mono' : ''
      } ${BADGE_TONES[resolved]} ${className}`}
    >
      {label}
    </span>
  );
};

export const AdminErrorBanner = ({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) => (
  <div
    role="alert"
    className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-5 py-4 text-sm text-rose-200 backdrop-blur-xl"
  >
    <span className="flex items-center gap-2.5">
      <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
      <span>{message}</span>
    </span>
    {onRetry && (
      <AdminButton size="sm" variant="danger" onClick={onRetry} icon={<RefreshCw className="h-3.5 w-3.5" />}>
        Try again
      </AdminButton>
    )}
  </div>
);

export const AdminLoadingState = ({ label = 'Loading operational data…' }: { label?: string }) => (
  <div className="flex items-center justify-center rounded-2xl border border-white/10 bg-white/[0.025] px-6 py-12 text-sm text-zinc-400 backdrop-blur-xl">
    <div className="mr-3 h-4 w-4 animate-spin rounded-full border-2 border-rose-500 border-t-transparent" />
    <span className="font-mono text-xs">{label}</span>
  </div>
);

// ─── Subtle Metric Sparkline SVG ───────────────────────────────────────────────
export type MetricSparkTone = 'sky' | 'emerald' | 'amber' | 'rose' | 'zinc';

const SPARK_COLORS: Record<MetricSparkTone, string> = {
  sky: '#38bdf8',
  emerald: '#10b981',
  amber: '#f59e0b',
  rose: '#f43f5e',
  zinc: '#a1a1aa',
};

export const SparkWave = ({
  tone = 'rose',
  className = 'pointer-events-none h-11 w-28 shrink-0 opacity-85',
}: {
  tone?: MetricSparkTone;
  className?: string;
}) => {
  const gradId = useId();
  const glowId = useId();
  const stroke = SPARK_COLORS[tone];
  return (
    <svg
      viewBox="0 0 180 72"
      preserveAspectRatio="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.34" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
        <filter id={glowId} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <path
        d="M0 58 C 22 56, 32 42, 52 46 C 72 50, 82 28, 102 34 C 122 40, 134 18, 152 24 C 164 28, 172 16, 180 18 L 180 72 L 0 72 Z"
        fill={`url(#${gradId})`}
      />
      <path
        d="M0 58 C 22 56, 32 42, 52 46 C 72 50, 82 28, 102 34 C 122 40, 134 18, 152 24 C 164 28, 172 16, 180 18"
        fill="none"
        stroke={stroke}
        strokeWidth="2.1"
        strokeLinecap="round"
        filter={`url(#${glowId})`}
      />
      <circle cx="152" cy="24" r="3" fill={stroke} filter={`url(#${glowId})`} />
    </svg>
  );
};

// ─── AdminPage Hero Glass Layout ──────────────────────────────────────────────
export const AdminPage = ({
  title,
  description,
  eyebrow = 'ResQ Governance',
  children,
  action,
}: {
  title: string;
  description?: string;
  eyebrow?: string;
  children: ReactNode;
  action?: ReactNode;
}) => (
  <div className="mx-auto w-full min-w-0 max-w-[1600px] space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
    <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025] p-6 backdrop-blur-xl shadow-2xl">
      <div className="pointer-events-none absolute -left-16 -top-16 h-48 w-48 rounded-full bg-rose-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-16 right-8 h-40 w-40 rounded-full bg-amber-500/10 blur-3xl" />
      <div className="relative flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-start gap-4">
          <div className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-rose-500/30 bg-gradient-to-br from-rose-500/20 to-rose-950/30 text-rose-400 shadow-[0_0_24px_rgba(244,63,94,0.18)] sm:flex">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/15 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-rose-300">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-400" />
                LIVE
              </span>
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-400">
                {eyebrow}
              </span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-white sm:text-[28px]">{title}</h2>
            {description && (
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-zinc-400 sm:text-sm">
                {description}
              </p>
            )}
          </div>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
    </section>
    <div>{children}</div>
  </div>
);

// ─── Metric Grid ──────────────────────────────────────────────────────────────
const METRIC_TONES: MetricSparkTone[] = ['sky', 'emerald', 'amber', 'rose'];

const METRIC_GLOWS: Record<MetricSparkTone, string> = {
  sky: 'bg-sky-500/15',
  emerald: 'bg-emerald-500/15',
  amber: 'bg-amber-500/15',
  rose: 'bg-rose-500/15',
  zinc: 'bg-zinc-400/10',
};

export const MetricGrid = ({ metrics }: { metrics: AdminMetric[] }) => (
  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 md:grid-cols-3 xl:grid-cols-4">
    {metrics.map((metric, idx) => {
      const tone = METRIC_TONES[idx % METRIC_TONES.length];
      return (
        <div
          key={metric.label}
          className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0d0e12]/90 p-5 backdrop-blur-xl transition-all duration-150 hover:border-white/20 hover:bg-white/[0.04]"
        >
          <div className={`pointer-events-none absolute -bottom-8 -right-8 h-28 w-28 rounded-full blur-2xl ${METRIC_GLOWS[tone]}`} />
          <SparkWave
            tone={tone}
            className="pointer-events-none absolute bottom-0 right-0 h-20 w-[62%] opacity-90"
          />
          <div className="relative z-10 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                {metric.label}
              </p>
              <p className="mt-2 font-sans text-[30px] font-bold leading-none tracking-tight text-white tabular-nums">
                {metric.value}
              </p>
            </div>
            {metric.trend && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
                <TrendingUp className="h-3 w-3" />
                {metric.trend}
              </span>
            )}
          </div>
          <p className="relative z-10 mt-3 truncate text-xs font-medium text-emerald-400/90">
            {metric.detail}
          </p>
        </div>
      );
    })}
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
    className={`overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025] backdrop-blur-xl shadow-2xl ${className}`}
  >
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-white/[0.02] px-6 py-4">
      <div>
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        {description && <p className="mt-0.5 text-xs text-zinc-400">{description}</p>}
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
  <div className="flex flex-col gap-3 sm:flex-row">
    <div className="relative flex-1">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        onChange={(event) => onSearch?.(event.target.value)}
        className={`${adminInputBaseClass} w-full pl-10`}
      />
    </div>
    <AdminButton type="button" variant="secondary" icon={<SlidersHorizontal className="h-4 w-4" />}>
      Filter
    </AdminButton>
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
    good: 'bg-emerald-400',
    warning: 'bg-amber-400',
    danger: 'bg-rose-400',
    neutral: 'bg-zinc-400',
  };
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap font-mono text-xs font-medium text-zinc-200">
      <span className={`h-2 w-2 rounded-full ${styles[tone]}`} />
      {label}
    </span>
  );
};

// ─── Empty State ──────────────────────────────────────────────────────────────
export const EmptyState = ({ label }: { label: string }) => (
  <div className="px-6 py-12 text-center text-sm text-zinc-400">{label}</div>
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
      className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-md sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0c0c10]/95 text-zinc-100 shadow-2xl backdrop-blur-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-6 py-4">
          <div className="min-w-0">
            <h3 className="truncate text-base font-bold text-white">{title}</h3>
            {subtitle && (
              <p className="mt-0.5 truncate font-mono text-xs text-zinc-400">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] p-2 text-zinc-400 transition hover:bg-white/[0.08] hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/60"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5 text-sm text-zinc-200">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-white/10 bg-zinc-950/80 px-6 py-4">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

export const DetailRow = ({ label, value }: { label: string; value: ReactNode }) => (
  <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
    <dt className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
      {label}
    </dt>
    <dd className="mt-1 break-words text-sm font-medium text-zinc-100">{value ?? '—'}</dd>
  </div>
);
