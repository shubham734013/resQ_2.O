import { CheckCircle2, Clock, Navigation, AlertCircle } from 'lucide-react';
import type { RouteOptionItem } from '../../types/route';

export interface RouteOptionProps {
  route: RouteOptionItem;
  isSelected: boolean;
  onSelect: () => void;
  className?: string;
}

export const RouteOption = ({
  route,
  isSelected,
  onSelect,
  className = '',
}: RouteOptionProps) => {
  const getTrafficBadge = () => {
    switch (route.trafficCondition) {
      case 'light':
        return (
          <span className="text-[11px] font-medium text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 rounded-full">
            Light traffic
          </span>
        );
      case 'moderate':
        return (
          <span className="text-[11px] font-medium text-amber-300 bg-amber-500/10 border border-amber-500/25 px-2 py-0.5 rounded-full">
            Some traffic
          </span>
        );
      case 'heavy':
        return (
          <span className="text-[11px] font-medium text-rose-300 bg-rose-500/10 border border-rose-500/25 px-2 py-0.5 rounded-full flex items-center gap-1">
            <AlertCircle className="w-3 h-3 text-rose-400" />
            Heavy traffic
          </span>
        );
    }
  };

  return (
    <button
      type="button"
      role="radio"
      aria-checked={isSelected}
      onClick={onSelect}
      className={`w-full text-left p-3.5 sm:p-4 rounded-2xl border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
        isSelected
          ? 'bg-rose-500/10 border-rose-500/60 shadow-[0_0_20px_rgba(244,63,94,0.16)]'
          : 'bg-white/[0.03] border-white/10 hover:border-white/20 hover:bg-white/[0.05]'
      } ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            {route.isRecommended ? (
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-rose-300 bg-rose-500/15 border border-rose-500/30 px-2 py-0.5 rounded-full">
                Suggested
              </span>
            ) : (
              <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-zinc-400 bg-white/[0.05] border border-white/10 px-2 py-0.5 rounded-full">
                Alternate
              </span>
            )}
            {getTrafficBadge()}
          </div>
          <p className="text-xs sm:text-sm font-semibold text-white truncate">
            {route.viaRoute}
          </p>
          <p className="text-[11px] text-zinc-400 line-clamp-1">
            {route.summary}
          </p>
        </div>

        <div className="text-right shrink-0 flex flex-col items-end justify-between self-stretch">
          <div className="flex items-center gap-2">
            <div className="text-right">
              <span className="text-sm sm:text-base font-bold font-mono text-white block leading-tight">
                {route.duration}
              </span>
              <span className="text-[11px] text-zinc-400 font-mono">
                {route.distance}
              </span>
            </div>
            <div>
              {isSelected ? (
                <CheckCircle2 className="w-5 h-5 text-rose-400" aria-hidden="true" />
              ) : (
                <div className="w-5 h-5 rounded-full border border-white/20" aria-hidden="true" />
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 text-[10px] text-zinc-400 mt-2">
            <span className="flex items-center gap-0.5">
              <Clock className="w-3 h-3" />
              ETA
            </span>
            <span className="flex items-center gap-0.5">
              <Navigation className="w-3 h-3" />
              Direct
            </span>
          </div>
        </div>
      </div>
    </button>
  );
};
