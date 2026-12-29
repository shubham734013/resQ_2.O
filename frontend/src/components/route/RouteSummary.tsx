import {
  Navigation,
  Clock,
  Phone,
  ShieldAlert,
  Flame,
  ShieldCheck,
  MapPin,
  CircleDot,
  ArrowRight,
  Info,
} from 'lucide-react';
import type { Facility } from '../../types/facility';
import type { RouteOptionItem } from '../../types/route';
import { Button } from '../common/Button';

export interface RouteSummaryProps {
  facility: Facility;
  selectedRoute: RouteOptionItem;
  isEmergency?: boolean;
  currentLocationName?: string;
  onStartNavigation: () => void;
  onCallFacility: () => void;
  className?: string;
}

export const RouteSummary = ({
  facility,
  selectedRoute,
  isEmergency = false,
  currentLocationName = 'Your Current Location',
  onStartNavigation,
  onCallFacility,
  className = '',
}: RouteSummaryProps) => (
  <div className={`space-y-4 ${className}`}>
    {isEmergency && (
      <div role="alert" className="p-3.5 bg-rose-500/10 border border-rose-500/30 rounded-2xl flex items-start gap-2.5 text-xs text-rose-200">
        <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <span className="font-bold text-rose-100 block">Emergency route</span>
          <p className="text-[11px] text-rose-200/80 leading-relaxed">
            Route to the hospital you chose. Confirm emergency admission availability before arrival if possible.
          </p>
        </div>
      </div>
    )}

    <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-4 sm:p-5 backdrop-blur-xl shadow-xl space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {facility.emergencyAvailable ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/25">
              <Flame className="w-3 h-3 text-rose-400" />
              Emergency care listed
            </span>
          ) : (
            <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-white/[0.05] text-zinc-300 border border-white/10">
              Urgent care
            </span>
          )}
          {facility.verified && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/25">
              <ShieldCheck className="w-3 h-3 text-emerald-400" />
              Verified
            </span>
          )}
          <span className="text-[11px] text-zinc-400 bg-white/[0.04] border border-white/10 px-2.5 py-0.5 rounded-full">
            {facility.openStatus || 'Open status unavailable'}
          </span>
        </div>
        <div className="text-[11px] text-zinc-400 font-mono">Updated {facility.lastUpdated}</div>
      </div>

      <div>
        <h2 className="text-lg sm:text-xl font-bold text-white leading-tight">{facility.name}</h2>
        <p className="text-xs text-zinc-400 mt-0.5">{facility.address}</p>
      </div>

      <div className="bg-white/[0.03] border border-white/10 rounded-xl p-3 text-xs space-y-2">
        <div className="flex items-start gap-2.5">
          <CircleDot className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <span className="text-[10px] font-mono uppercase font-bold tracking-wider text-zinc-400 block">Your place</span>
            <p className="text-zinc-200 truncate font-medium">{currentLocationName}</p>
          </div>
        </div>
        <div className="border-l-2 border-dashed border-white/15 ml-1.5 h-3" />
        <div className="flex items-start gap-2.5">
          <MapPin className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <span className="text-[10px] font-mono uppercase font-bold tracking-wider text-zinc-400 block">Hospital</span>
            <p className="text-white truncate font-semibold">{facility.name}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2.5 pt-1">
        <div className="bg-white/[0.03] border border-white/10 rounded-xl p-2.5 text-center">
          <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-zinc-400 block">Travel time</span>
          <div className="flex items-center justify-center gap-1 mt-1">
            <Clock className="w-3.5 h-3.5 text-rose-400" />
            <span className="text-base sm:text-lg font-bold font-mono text-white">{selectedRoute.duration}</span>
          </div>
        </div>
        <div className="bg-white/[0.03] border border-white/10 rounded-xl p-2.5 text-center">
          <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-zinc-400 block">Distance</span>
          <div className="flex items-center justify-center gap-1 mt-1">
            <Navigation className="w-3.5 h-3.5 text-sky-400" />
            <span className="text-base sm:text-lg font-bold font-mono text-white">{selectedRoute.distance}</span>
          </div>
        </div>
        <div className="bg-white/[0.03] border border-white/10 rounded-xl p-2.5 text-center">
          <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-zinc-400 block">Traffic</span>
          <span className="text-xs sm:text-sm font-bold text-zinc-200 mt-1.5 block capitalize">
            {selectedRoute.trafficCondition === 'unknown' ? 'Unavailable' : selectedRoute.trafficCondition}
          </span>
        </div>
      </div>

      <div className="text-[10px] text-zinc-400 flex items-center gap-1.5 pt-1">
        <Info className="w-3 h-3 text-zinc-400 shrink-0" />
        <span>Live route telemetry with estimated travel time and traffic status.</span>
      </div>
    </div>

    <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
      <Button variant="secondary" size="lg" icon={<Phone className="w-4 h-4" />} onClick={onCallFacility} aria-label={`Call ${facility.name} at ${facility.phone}`} className="flex-1">
        Call hospital
      </Button>
      <Button variant={isEmergency ? 'emergency' : 'primary'} size="lg" icon={<Navigation className="w-4 h-4" />} onClick={onStartNavigation} aria-label={`Start directions to ${facility.name}`} className="flex-1 font-bold">
        <span>Start directions</span>
        <ArrowRight className="w-4 h-4 ml-1" />
      </Button>
    </div>
  </div>
);
