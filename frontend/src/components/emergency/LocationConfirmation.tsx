import { useState } from 'react';
import { MapPin, ArrowRight, RefreshCw, Edit3, AlertCircle } from 'lucide-react';
import type { UserLocation } from '../../types/facility';
import { mapsApi } from '../../services/mapsApi';
import { isGenericPickupLabel, usePickupAddress } from '../../hooks/usePickupAddress';
import { MapView } from '../map/MapView';
import { darkMapStyle } from '../map/darkMapStyle';

export interface LocationConfirmationProps {
  currentLocation: UserLocation;
  onConfirmLocation: (location: UserLocation) => void;
  onBack?: () => void;
  isLocationUnavailable?: boolean;
  onRetryLocation?: () => void;
  className?: string;
}

export const LocationConfirmation = ({
  currentLocation,
  onConfirmLocation,
  onBack,
  isLocationUnavailable = false,
  onRetryLocation,
  className = '',
}: LocationConfirmationProps) => {
  const [customLocation, setCustomLocation] = useState<UserLocation | null>(null);
  const [isChangingLocation, setIsChangingLocation] = useState(false);
  const [customInput, setCustomInput] = useState('');
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [geocodeError, setGeocodeError] = useState<string | null>(null);

  const selectedLocation = customLocation ?? currentLocation;
  const isManualLocation = customLocation !== null;
  const needsReverseGeocoding =
    !isManualLocation || isGenericPickupLabel(selectedLocation.label);
  const valid =
    Number.isFinite(selectedLocation.latitude) &&
    selectedLocation.latitude >= -90 &&
    selectedLocation.latitude <= 90 &&
    Number.isFinite(selectedLocation.longitude) &&
    selectedLocation.longitude >= -180 &&
    selectedLocation.longitude <= 180 &&
    selectedLocation.label !== 'Location unavailable';
  const pickupAddress = usePickupAddress(valid ? selectedLocation : null, !isManualLocation);
  const resolvedAddress =
    pickupAddress.address !== 'Finding nearby address…' && pickupAddress.address !== 'Pickup address unavailable'
      ? pickupAddress.address
      : undefined;
  const displayedAddress = pickupAddress.address;
  const isResolvingAddress = needsReverseGeocoding && pickupAddress.isLoading;

  const applyAddress = async () => {
    if (!customInput.trim()) return;
    setIsGeocoding(true);
    setGeocodeError(null);
    try {
      const place = await mapsApi.geocode(customInput.trim());
      setCustomLocation({
        latitude: place.latitude,
        longitude: place.longitude,
        label: place.formattedAddress,
        accuracy: 'approximate',
        timestamp: Date.now(),
      });
      setIsChangingLocation(false);
      setCustomInput('');
    } catch {
      setGeocodeError('We could not find this address. Check it and try again.');
    } finally {
      setIsGeocoding(false);
    }
  };

  const retryLocation = () => {
    setCustomLocation(null);
    onRetryLocation?.();
  };

  const setMapLocation = ({ latitude, longitude }: { latitude: number; longitude: number }) => {
    setCustomLocation({
      latitude,
      longitude,
      label: 'Map pin location',
      accuracy: 'approximate',
      timestamp: Date.now(),
    });
    setIsChangingLocation(false);
    setGeocodeError(null);
  };

  return (
    <div className={`space-y-6 flex-1 flex flex-col justify-between ${className}`}>
      <div className="space-y-6">
        {/* Title & Guidance */}
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-mono">
            <MapPin className="w-3.5 h-3.5" />
            <span>Pickup place</span>
          </div>
          <h2 className="text-2xl md:text-3xl font-light text-zinc-100 tracking-tight">
            Confirm your real location
          </h2>
          <p className="text-zinc-400 text-sm leading-relaxed max-w-xl">
            ResQ needs your phone's GPS or a confirmed address to find nearby hospitals and driving routes.
          </p>
        </div>

        {/* Location Unavailable Warning */}
        {isLocationUnavailable && (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 text-xs text-amber-200 space-y-3 backdrop-blur-md">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 shrink-0 text-amber-400" />
              <div className="space-y-1">
                <p className="font-semibold text-amber-100 text-sm">We cannot find your phone's location</p>
                <p className="leading-relaxed text-zinc-400">
                  Automatic GPS is unavailable or blocked. Retry GPS, search an address, or tap the map to place your pickup pin.
                </p>
              </div>
            </div>
            {onRetryLocation && (
              <button
                type="button"
                onClick={retryLocation}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl border border-amber-500/40 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30 text-xs font-semibold transition cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Try again</span>
              </button>
            )}
          </div>
        )}

        {/* Selected Location Dark Glass Card */}
        <div className="bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-col gap-2 border-b border-white/10 pb-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              {valid ? (
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
                </span>
              ) : (
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
              )}
              <span className="text-xs font-mono uppercase tracking-wider text-emerald-400 font-semibold">
                {valid ? (isManualLocation ? 'Pickup Location Set' : 'GPS Location Found') : 'Location Not Detected'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setIsChangingLocation((value) => !value)}
              className="inline-flex min-h-12 items-center gap-1.5 self-start rounded-xl px-2 text-xs font-semibold text-rose-400 hover:text-rose-300 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{isChangingLocation ? 'Cancel edit' : 'Enter custom address'}</span>
            </button>
          </div>

          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center shrink-0 text-rose-400">
              <MapPin className="w-6 h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="font-bold text-white text-base block break-words">
                {valid ? displayedAddress : 'Waiting for a real location…'}
              </span>
              {valid && (
                <div className="flex flex-wrap items-center gap-2 mt-2">
                  <span className="text-[11px] font-medium text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-lg border border-emerald-500/20">
                    {isManualLocation
                      ? (selectedLocation.label === 'Map pin location' ? 'Map pin · approximate' : 'Address · approximate')
                      : (selectedLocation.accuracy === 'high' ? 'Precise GPS' : 'Approximate GPS')}
                  </span>
                </div>
              )}
            </div>
          </div>
          {valid && pickupAddress.isError && needsReverseGeocoding && (
            <p role="alert" className="text-xs text-amber-300">
              We could not find a street address. Add a custom address or nearby landmark for the driver.
            </p>
          )}

          {/* Address Search Form */}
          {isChangingLocation && (
            <div className="pt-4 border-t border-white/10 space-y-3">
              <label htmlFor="custom-loc-input" className="text-xs font-semibold text-zinc-300 block">
                Search pickup address or landmark
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="custom-loc-input"
                  type="text"
                  value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void applyAddress();
                    }
                  }}
                  placeholder="For example: MI Road, Jaipur"
                  className="min-h-12 min-w-0 flex-1 px-3.5 text-sm bg-white/[0.04] border border-white/10 rounded-xl text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-rose-500/50 transition-all"
                />
                <button
                  type="button"
                  onClick={() => void applyAddress()}
                  disabled={!customInput.trim() || isGeocoding}
                  className="min-h-12 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition disabled:opacity-50 cursor-pointer sm:min-w-28"
                >
                  {isGeocoding ? 'Locating…' : 'Locate'}
                </button>
              </div>
              {geocodeError && (
                <p className="text-xs text-rose-400 font-medium">{geocodeError}</p>
              )}
            </div>
          )}
        </div>

        {/* Interactive Map Preview in Dark Frame */}
        <div className="border border-white/10 rounded-2xl overflow-hidden shadow-2xl bg-zinc-950/90 h-[min(42svh,360px)] min-h-[260px] relative">
          <MapView
            center={valid ? { latitude: selectedLocation.latitude, longitude: selectedLocation.longitude } : undefined}
            onMapClick={setMapLocation}
            onMapDragEnd={setMapLocation}
            options={{ styles: darkMapStyle }}
            interactive
            zoom={valid ? 15 : 5}
            className="h-full w-full"
          />
          <div
            aria-label="Pickup pin. Drag the map to move the pin."
            className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-full pointer-events-none drop-shadow-xl"
          >
            <MapPin className="h-10 w-10 fill-rose-500/30 text-rose-400" />
          </div>
          <div className="absolute top-3 left-3 z-20 max-w-[calc(100%-5.5rem)] rounded-xl border border-white/10 bg-zinc-950/85 px-3 py-2 text-xs text-zinc-200 shadow-lg pointer-events-none">
            {valid ? 'Drag map or tap to move pickup pin' : 'Drag map or tap to set pickup pin'}
          </div>
          {onRetryLocation && (
            <button
              type="button"
              onClick={retryLocation}
              className="absolute top-3 right-3 z-20 min-h-12 rounded-xl border border-white/10 bg-zinc-950/90 px-3 text-xs font-semibold text-white shadow-lg hover:bg-zinc-900"
            >
              Use device GPS
            </button>
          )}
          <div className="absolute bottom-3 left-3 z-20 bg-zinc-950/80 backdrop-blur-md px-3 py-1.5 rounded-xl text-xs font-mono text-zinc-300 border border-white/10 shadow-lg flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${valid ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
            <span>{valid ? 'Live Coordinates Locked' : 'Waiting for coordinates'}</span>
          </div>
        </div>
      </div>

      {/* Sticky Bottom Actions */}
      <div className="pt-4 sticky bottom-0 bg-[#070709]/95 backdrop-blur-xl pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-white/10 -mx-4 px-4 sm:mx-0 sm:px-0 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:gap-3 z-20">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="min-h-12 w-full px-4 rounded-xl border border-white/10 bg-white/[0.04] text-xs font-semibold text-zinc-300 hover:bg-white/[0.08] transition cursor-pointer sm:w-1/3"
          >
            Back
          </button>
        )}
        <button
          type="button"
          className={`${onBack ? 'sm:w-2/3' : 'w-full'} min-h-12 w-full flex items-center justify-center gap-2 rounded-xl px-4 sm:px-6 bg-gradient-to-r from-rose-600 to-rose-500 text-white text-sm font-semibold shadow-lg shadow-rose-950/50 transition cursor-pointer disabled:opacity-50`}
          onClick={() => onConfirmLocation({
            ...selectedLocation,
            label: resolvedAddress ?? (needsReverseGeocoding ? 'Pickup address unavailable' : selectedLocation.label),
          })}
          disabled={!valid || isGeocoding || isResolvingAddress}
        >
          <span>Confirm place and find hospitals</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
