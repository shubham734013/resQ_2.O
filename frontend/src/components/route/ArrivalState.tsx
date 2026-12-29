import {
  CheckCircle2,
  Building2,
  MapPin,
  ExternalLink,
  Flame,
  Home,
  Phone,
  Navigation,
} from 'lucide-react';
import type { Facility } from '../../types/facility';
import { Button } from '../common/Button';

export interface ArrivalStateProps {
  facility: Facility;
  isEmergency?: boolean;
  onViewFacility: () => void;
  onEndTrip: () => void;
  className?: string;
}

export const ArrivalState = ({
  facility,
  isEmergency = false,
  onViewFacility,
  onEndTrip,
  className = '',
}: ArrivalStateProps) => {
  const handleCall = () => {
    window.location.href = `tel:${facility.phone.replace(/[^0-9+]/g, '')}`;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="arrival-dialog-title"
      className={`bg-[#0b0b0f]/95 border border-white/15 rounded-2xl p-5 sm:p-6 shadow-2xl backdrop-blur-2xl space-y-5 text-center max-w-lg w-full mx-auto text-zinc-100 ${className}`}
    >
      <div className="w-14 h-14 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto shadow-[0_0_24px_rgba(16,185,129,0.2)]">
        <CheckCircle2 className="w-8 h-8 stroke-[2.2]" />
      </div>

      <div className="space-y-1.5">
        <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 px-3 py-0.5 rounded-full inline-block">
          Route ended
        </span>
        <h2
          id="arrival-dialog-title"
          className="text-xl sm:text-2xl font-bold text-white tracking-tight"
        >
          Confirm your arrival
        </h2>
        <p className="text-xs sm:text-sm text-zinc-400 max-w-sm mx-auto">
          Make sure you have reached <strong className="text-zinc-100">{facility.name}</strong>.
        </p>
      </div>

      <div className="bg-white/[0.03] border border-white/10 rounded-xl p-4 text-left space-y-2.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-bold text-white text-sm sm:text-base truncate">
              {facility.name}
            </h3>
            <p className="text-xs text-zinc-400 flex items-center gap-1 mt-0.5 truncate">
              <MapPin className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              <span>{facility.address}</span>
            </p>
          </div>

          {facility.emergencyAvailable && (
            <span className="shrink-0 text-[10px] font-mono font-semibold px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/25 flex items-center gap-1">
              <Flame className="w-3 h-3 text-rose-400" />
              Emergency care
            </span>
          )}
        </div>

        {isEmergency ? (
          <div className="p-2.5 bg-rose-500/10 border border-rose-500/25 rounded-lg text-xs text-rose-200 flex items-center gap-2">
            <Navigation className="w-4 h-4 text-rose-400 shrink-0" />
            <span className="font-medium text-[11px]">
              Follow signs to emergency care. Ask hospital staff if you need immediate assistance.
            </span>
          </div>
        ) : (
          <div className="p-2.5 bg-sky-500/10 border border-sky-500/25 rounded-lg text-xs text-sky-200 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-sky-400 shrink-0" />
            <span className="font-medium text-[11px]">
              Check with hospital reception or security for parking &amp; admission check-in.
            </span>
          </div>
        )}
      </div>

      <div className="space-y-2 pt-1">
        <div className="flex flex-col sm:flex-row gap-2">
          <Button
            variant="outline"
            size="lg"
            icon={<Phone className="w-4 h-4" />}
            onClick={handleCall}
            aria-label={`Call the hospital at ${facility.phone}`}
            className="flex-1"
          >
            Call hospital
          </Button>

          <Button
            variant="secondary"
            size="lg"
            icon={<ExternalLink className="w-4 h-4" />}
            onClick={onViewFacility}
            aria-label="View hospital details"
            className="flex-1 font-semibold"
          >
            Hospital details
          </Button>
        </div>

        <Button
          variant="primary"
          size="lg"
          fullWidth
          icon={<Home className="w-4 h-4" />}
          onClick={onEndTrip}
          aria-label="End trip and go home"
          className="font-bold"
        >
          End trip and go home
        </Button>
      </div>
    </div>
  );
};
