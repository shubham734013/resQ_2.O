import { MapPin, RefreshCw } from 'lucide-react';
import type { UserLocation } from '../../types/facility';

export interface LocationIndicatorProps {
  location: UserLocation;
  isUpdating?: boolean;
  onRefresh?: () => void;
  className?: string;
  compact?: boolean;
}

export const LocationIndicator = ({
  location,
  isUpdating = false,
  onRefresh,
  className = '',
  compact = false,
}: LocationIndicatorProps) => {
  return (
    <div
      className={`inline-flex items-center gap-2 text-xs text-zinc-200 bg-[#0b0b0f]/90 backdrop-blur-md border border-white/10 rounded-xl px-3 py-1.5 shadow-lg select-none ${className}`}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-1.5 text-zinc-300 shrink-0">
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
        </span>
        <MapPin className="w-3.5 h-3.5 text-rose-400" aria-hidden="true" />
      </div>

      <div className="flex flex-col min-w-0">
        {!compact && (
          <span className="text-[10px] uppercase font-mono font-semibold tracking-wider text-zinc-400 leading-tight">
            Current Location
          </span>
        )}
        <span className="font-medium text-zinc-100 truncate text-xs leading-tight">
          {location.label}
        </span>
      </div>

      {onRefresh && (
        <button
          type="button"
          onClick={onRefresh}
          disabled={isUpdating}
          aria-label="Update your location"
          className="ml-auto p-1 text-zinc-400 hover:text-white rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${isUpdating ? 'animate-spin text-rose-400' : ''}`}
            aria-hidden="true"
          />
        </button>
      )}
    </div>
  );
};
