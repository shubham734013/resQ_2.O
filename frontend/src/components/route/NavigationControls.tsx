import {
  Phone,
  X,
  LocateFixed,
  Clock,
  Navigation,
} from 'lucide-react';
import { Button } from '../common/Button';
import { IconButton } from '../common/IconButton';

export interface NavigationControlsProps {
  remainingTime: string;
  remainingDistance: string;
  etaTime: string;
  facilityName: string;
  facilityPhone: string;
  currentStepIndex: number;
  totalSteps: number;
  onNextStep: () => void;
  onRecenter: () => void;
  onCallFacility: () => void;
  onEndNavigation: () => void;
  isEmergency?: boolean;
  className?: string;
}

export const NavigationControls = ({
  remainingTime,
  remainingDistance,
  etaTime,
  facilityName,
  facilityPhone,
  currentStepIndex,
  totalSteps,
  onNextStep,
  onRecenter,
  onCallFacility,
  onEndNavigation,
  isEmergency = false,
  className = '',
}: NavigationControlsProps) => {
  return (
    <div
      role="region"
      aria-label="Directions controls"
      className={`bg-[#0b0b0f]/95 backdrop-blur-xl border border-white/10 rounded-2xl p-4 sm:p-5 shadow-2xl space-y-3.5 text-zinc-100 ${className}`}
    >
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div className="flex items-baseline gap-2.5">
          <span className="text-2xl sm:text-3xl font-bold font-mono text-white tracking-tight tabular-nums">
            {remainingTime}
          </span>
          <div className="flex items-center gap-1.5 text-xs text-zinc-400 font-medium">
            <Clock className="w-3.5 h-3.5 text-rose-400" />
            <span>Arrive at {etaTime}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-right">
          <div className="flex items-center gap-1.5 text-xs sm:text-sm font-mono font-semibold text-zinc-200 bg-white/[0.05] border border-white/10 px-2.5 py-1 rounded-lg">
            <Navigation className="w-3.5 h-3.5 text-sky-400" />
            <span>{remainingDistance}</span>
          </div>
          <span className="text-[11px] text-zinc-400 font-mono hidden sm:inline-block">
            Turn {currentStepIndex + 1} of {totalSteps}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="min-w-0">
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 block">
            {isEmergency ? 'Hospital' : 'Going to'}
          </span>
          <p className="font-semibold text-white truncate text-sm">
            {facilityName}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <IconButton
            icon={<LocateFixed className="w-4 h-4 text-zinc-200" />}
            size="md"
            variant="default"
            aria-label="Show your place on the map"
            onClick={onRecenter}
          />
          <IconButton
            icon={<Phone className="w-4 h-4 text-zinc-200" />}
            size="md"
            variant="default"
            aria-label={`Call ${facilityName} at ${facilityPhone}`}
            onClick={onCallFacility}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
        <div className="sm:col-span-4">
          <Button
            variant="outline"
            size="md"
            fullWidth
            icon={<X className="w-4 h-4 text-rose-400" />}
            onClick={onEndNavigation}
            aria-label="Stop directions"
            className="text-rose-300 border-rose-500/30 hover:bg-rose-500/15 font-semibold"
          >
            Stop directions
          </Button>
        </div>

        <div className="sm:col-span-8">
          <Button
            variant={currentStepIndex + 1 >= totalSteps ? 'primary' : 'secondary'}
            size="md"
            fullWidth
            onClick={onNextStep}
            aria-label={currentStepIndex + 1 >= totalSteps ? 'Arrive at the hospital' : 'Show the next step'}
          >
            {currentStepIndex + 1 >= totalSteps ? 'Arrive at the hospital' : 'Next step'}
          </Button>
        </div>
      </div>
    </div>
  );
};
