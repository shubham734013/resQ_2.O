import {
  ArrowUp,
  CornerUpRight,
  CornerUpLeft,
  ArrowUpRight,
  ArrowUpLeft,
  RotateCcw,
  MapPin,
  ShieldAlert,
} from 'lucide-react';
import type { NavigationInstruction as NavInstructionType, ManeuverType } from '../../types/route';

export interface NavigationInstructionProps {
  currentInstruction: NavInstructionType;
  nextInstruction?: NavInstructionType;
  destinationName: string;
  isEmergency?: boolean;
  className?: string;
}

const getManeuverIcon = (maneuver: ManeuverType) => {
  const iconProps = { className: 'w-7 h-7 sm:w-8 sm:h-8 text-white stroke-[2.5]' };
  switch (maneuver) {
    case 'turn-right':
      return <CornerUpRight {...iconProps} />;
    case 'turn-left':
      return <CornerUpLeft {...iconProps} />;
    case 'slight-right':
      return <ArrowUpRight {...iconProps} />;
    case 'slight-left':
      return <ArrowUpLeft {...iconProps} />;
    case 'u-turn':
      return <RotateCcw {...iconProps} />;
    case 'arrive':
      return <MapPin {...iconProps} className="w-7 h-7 sm:w-8 sm:h-8 text-rose-400 stroke-[2.5]" />;
    case 'straight':
    default:
      return <ArrowUp {...iconProps} />;
  }
};

export const NavigationInstruction = ({
  currentInstruction,
  nextInstruction,
  destinationName,
  isEmergency = false,
  className = '',
}: NavigationInstructionProps) => {
  return (
    <div
      role="banner"
      aria-live="polite"
      aria-label={`Directions: ${currentInstruction.instruction}`}
      className={`bg-[#0b0b0f]/95 text-white rounded-2xl shadow-2xl border border-white/10 p-4 sm:p-5 backdrop-blur-xl ${className}`}
    >
      {isEmergency && (
        <div className="flex items-center gap-1.5 pb-2 mb-2 border-b border-white/10 text-rose-400 text-xs font-semibold">
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>Emergency directions &bull; {destinationName}</span>
        </div>
      )}

      <div className="flex items-center gap-4 sm:gap-5">
        <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-rose-600 to-rose-700 border border-rose-500/40 flex items-center justify-center shrink-0 shadow-lg shadow-rose-950/60">
          {getManeuverIcon(currentInstruction.maneuver)}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black tracking-tight text-white tabular-nums">
              {currentInstruction.distanceToNext}
            </span>
            <span className="text-xs sm:text-sm font-medium text-zinc-400 truncate">
              to {currentInstruction.streetName}
            </span>
          </div>
          <p className="text-sm sm:text-base font-bold text-zinc-100 truncate mt-0.5">
            {currentInstruction.instruction}
          </p>
        </div>
      </div>

      {nextInstruction && (
        <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between text-xs text-zinc-400">
          <div className="flex items-center gap-1.5 truncate">
            <span className="font-mono font-semibold uppercase tracking-wider text-[10px] text-zinc-400">
              Then:
            </span>
            <span className="truncate text-zinc-300 font-medium">
              {nextInstruction.instruction}
            </span>
          </div>
          <span className="shrink-0 font-mono text-[11px] text-zinc-400 pl-2">
            {nextInstruction.distanceToNext}
          </span>
        </div>
      )}
    </div>
  );
};
