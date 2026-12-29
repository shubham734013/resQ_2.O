import { useEffect, useState } from 'react';
import { ArrowRight, Phone, Navigation as NavigationIcon, MapPin, Compass, Volume2, VolumeX, AlertOctagon, Wifi, WifiOff, Languages } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MapView } from '../map/MapView';
import { darkMapStyle } from '../map/darkMapStyle';
import { ROUTES } from '../../routes/routePaths';
import type { NavigationState } from '../../types/ambulance';
import type { RouteOptionItem } from '../../types/route';
import type { UserLocation } from '../../types/facility';

interface NavigationPanelProps {
  title: string;
  tripStatus: string;
  destinationName: string;
  destinationAddress: string;
  destinationCoordinates: { latitude: number; longitude: number };
  navigation: NavigationState;
  userLocation: UserLocation;
  route: RouteOptionItem;
  onAction: () => void;
  actionLabel: string;
  actionPending?: boolean;
  actionError?: string | null;
  onCall?: () => void;
  patientName?: string;
  patientPhone?: string;
  isForSomeoneElse?: boolean;
}

export const NavigationPanel = ({
  title,
  tripStatus,
  destinationName,
  destinationAddress,
  destinationCoordinates,
  navigation,
  userLocation,
  route,
  onAction,
  actionLabel,
  actionPending = false,
  actionError = null,
  onCall,
  patientName,
  patientPhone,
  isForSomeoneElse = false,
}: NavigationPanelProps) => {
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [lang, setLang] = useState<'en' | 'hi'>('en');
  const [online, setOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!voiceEnabled || !navigation.instruction) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(navigation.instruction);
      utterance.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
      utterance.rate = 1.05;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Speech synthesis may be unavailable
    }
  }, [voiceEnabled, navigation.instruction, lang]);

  const localizedTitle =
    lang === 'hi'
      ? title === 'Going to patient'
        ? 'मरीज़ की ओर जा रहे हैं'
        : 'अस्पताल की ओर जा रहे हैं'
      : title;
  const localizedAction =
    lang === 'hi'
      ? actionLabel === 'At pickup'
        ? 'पिकअप पर पहुँचे'
        : actionLabel === 'At the hospital'
          ? 'अस्पताल पहुँचे'
          : actionLabel
      : actionLabel;

  return (
  <div className="flex flex-1 flex-col font-sans">
    <div className="grid flex-1 grid-rows-[minmax(320px,50vh)_auto] lg:grid-cols-[1.4fr_0.6fr] lg:grid-rows-none min-h-screen">
      <div className="relative min-h-[320px] overflow-hidden bg-[#070709] lg:min-h-full">
        <MapView
          userLocation={userLocation}
          center={userLocation}
          destination={{
            ...destinationCoordinates,
            name: destinationName,
            address: destinationAddress,
            isEmergency: title === 'Going to patient',
          }}
          activeRoute={route}
          alternativeRoutes={[]}
          currentStepIndex={navigation.currentStepIndex}
          isNavigating
          interactive
          options={{ styles: darkMapStyle }}
          className="h-full w-full"
        />

        {/* Floating Dark Glass Live Instruction Overlay Card */}
        <div className="absolute left-3 right-3 top-4 z-30 sm:left-6 sm:right-auto sm:w-[460px]">
          <div className="rounded-2xl border border-white/10 bg-zinc-950/85 px-5 py-4 backdrop-blur-xl shadow-2xl shadow-black/80 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-rose-400 font-mono">
                <Compass className="h-3.5 w-3.5 animate-spin" />
                {localizedTitle}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setLang((prev) => (prev === 'en' ? 'hi' : 'en'))}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/15 text-zinc-200 text-[10px] font-mono hover:bg-white/[0.12]"
                  title="Switch language"
                >
                  <Languages className="h-3 w-3" />
                  {lang.toUpperCase()}
                </button>
                <button
                  type="button"
                  onClick={() => setVoiceEnabled((v) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/15 text-zinc-200 text-[10px] font-mono hover:bg-white/[0.12]"
                  title="Toggle voice guidance"
                >
                  {voiceEnabled ? <Volume2 className="h-3 w-3 text-emerald-400" /> : <VolumeX className="h-3 w-3 text-zinc-400" />}
                </button>
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-mono ${online ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-amber-500/15 border-amber-500/30 text-amber-300'}`}>
                  {online ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                  {online ? 'LIVE' : 'OFFLINE'}
                </span>
              </div>
            </div>
            <p className="text-base sm:text-lg font-semibold text-zinc-100 leading-snug">
              {navigation.instruction}
            </p>
            <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400 pt-1">
              <span>{route.distance} • {route.duration}</span>
              <Link to={ROUTES.DRIVER.INCIDENTS} className="inline-flex items-center gap-1 text-rose-400 hover:text-rose-300 font-semibold">
                <AlertOctagon className="h-3 w-3" />
                SOS
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* ── Dark Glass Side Instruction & Telemetry Sheet ────────── */}
      <aside className="flex flex-col bg-zinc-950/90 border-l border-white/10 backdrop-blur-xl text-zinc-100">
        <div className="flex-1 space-y-6 p-5 sm:p-7 overflow-y-auto">
          {/* Destination Header */}
          <div className="space-y-1.5 border-b border-white/10 pb-5">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-rose-400" />
              <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">Going to</p>
            </div>
            <h1 className="text-xl sm:text-2xl font-light text-zinc-100 tracking-tight leading-tight">
              {destinationName}
            </h1>
            <p className="text-xs text-zinc-400 leading-relaxed">{destinationAddress}</p>
          </div>

          <div
            aria-live="polite"
            className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/20 bg-rose-500/[0.06] p-4"
          >
            <div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">Current trip status</p>
              <p className="mt-1 text-sm font-semibold text-rose-200">{tripStatus}</p>
            </div>
            <span className="h-2 w-2 shrink-0 rounded-full bg-rose-400 animate-pulse" aria-hidden="true" />
          </div>

          {/* Time and distance */}
          <div className="grid grid-cols-2 gap-3.5">
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 backdrop-blur-md">
              <p className="text-[11px] font-mono text-zinc-400 uppercase">Time to arrive</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-rose-300">{navigation.eta}</p>
              <p className="text-[10px] text-zinc-400 mt-0.5">Based on traffic</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 backdrop-blur-md">
              <p className="text-[11px] font-mono text-zinc-400 uppercase">Distance to go</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-zinc-100">{navigation.distance}</p>
              <p className="text-[10px] text-zinc-400 mt-0.5">Road distance</p>
            </div>
          </div>

          {/* Next Navigation Instruction Box */}
          <div className="flex items-start gap-3.5 rounded-xl border border-white/10 bg-white/[0.02] p-4 backdrop-blur-md">
            <div className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 shrink-0">
              <ArrowRight className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-mono text-zinc-400 uppercase">Next step</p>
              <p className="mt-1 text-sm font-medium text-zinc-200 leading-snug">{navigation.instruction}</p>
            </div>
          </div>

          {/* Patient Contact Card */}
          {(patientName || patientPhone) && (
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-emerald-300 font-bold">
                    {isForSomeoneElse ? 'Patient · requested by another person' : 'Patient Contact'}
                  </p>
                  <p className="text-sm font-bold text-white truncate mt-0.5">{patientName || 'Emergency Patient'}</p>
                  {patientPhone && (
                    <p className="text-xs font-mono text-zinc-300 mt-0.5">{patientPhone}</p>
                  )}
                </div>
                {patientPhone && (
                  <a
                    href={`tel:${patientPhone.replace(/[^0-9+]/g, '')}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-bold text-white shadow-lg transition shrink-0"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    <span>Call Patient</span>
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Call Action Button */}
          {!patientPhone && onCall && (
            <button
              type="button"
              onClick={onCall}
              className="flex items-center justify-center gap-2.5 w-full rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-zinc-200 font-semibold py-3 text-xs transition cursor-pointer"
            >
              <Phone className="h-4 w-4 text-emerald-400" />
              <span>Call Patient</span>
            </button>
          )}
        </div>

        {/* Sticky Action Footer */}
        <div className="sticky bottom-0 border-t border-white/10 bg-zinc-950/95 p-5 backdrop-blur-md sm:p-6">
          {actionError && (
            <p role="alert" className="mb-3 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
              {actionError}
            </p>
          )}
          <button
            type="button"
            onClick={onAction}
            disabled={actionPending}
            aria-busy={actionPending}
            className="flex items-center justify-center gap-2.5 w-full min-h-14 rounded-xl bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-rose-600 text-white font-semibold text-sm shadow-xl shadow-rose-950/60 hover:scale-[1.01] active:scale-[0.99] transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
          >
            <NavigationIcon className="h-4 w-4" />
            <span>{actionPending ? 'Updating trip…' : localizedAction}</span>
          </button>
        </div>
      </aside>
    </div>
  </div>
  );
};
