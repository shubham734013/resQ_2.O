import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Languages,
  MapPin,
  Mic,
  MicOff,
  Navigation,
  PhoneCall,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { emergencyApi, emergencyCancellationErrorMessage } from '../../services/emergencyApi';
import { userApi } from '../../services/userApi';
import { cacheUserRecord, clearCachedUserRecord, getCachedUserRecord } from '../../services/userOfflineStore';
import { useLocationState } from '../../hooks/useLocationState';
import { usePickupAddress } from '../../hooks/usePickupAddress';
import { mapsApi } from '../../services/mapsApi';
import { ROUTES } from '../../routes/routePaths';

interface QuickSosPageProps {
  guestMode?: boolean;
}

export const QuickSosPage = ({ guestMode = false }: QuickSosPageProps) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { location, permissionState, refreshLocation, isUpdating } = useLocationState();
  const [cancelledNotice, setCancelledNotice] = useState<string | null>(null);
  const [langOverride, setLangOverride] = useState<'en' | 'hi' | null>(null);
  const [manualLat, setManualLat] = useState('');
  const [manualLng, setManualLng] = useState('');
  const [manualAddress, setManualAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [callbackPhone, setCallbackPhone] = useState('');
  const [bookingMode, setBookingMode] = useState<'self' | 'family' | 'unknown'>('self');
  const [selectedFamilyId, setSelectedFamilyId] = useState('');
  const [confirmedStep, setConfirmedStep] = useState(false);
  const [online, setOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [listening, setListening] = useState(false);
  const [voiceDraft, setVoiceDraft] = useState<{ text: string; landmark?: string; phone?: string } | null>(null);
  const [submittedSos, setSubmittedSos] = useState<{
    id: string;
    requestCode: string;
    hospitalName?: string;
    pickupOtp?: string;
    guestToken?: string;
    acknowledgedAt: string;
  } | null>(null);
  const [extraSymptoms, setExtraSymptoms] = useState('');
  const [extraAccessibility, setExtraAccessibility] = useState('');
  const [detailsSaved, setDetailsSaved] = useState(false);
  const idempotencyKeyRef = useRef<string>(crypto.randomUUID());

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
    void getCachedUserRecord('active_sos').then((cached) => {
      if (cached?.data && typeof cached.data.requestCode === 'string' && !submittedSos) {
        setSubmittedSos(cached.data as unknown as typeof submittedSos);
      }
    });
  }, [submittedSos]);

  const familyQuery = useQuery({
    queryKey: ['user', 'family'],
    queryFn: userApi.listFamily,
    enabled: !guestMode,
  });

  const prefsQuery = useQuery({
    queryKey: ['user', 'preferences'],
    queryFn: userApi.getPreferences,
    enabled: !guestMode,
  });

  const prefsLang =
    prefsQuery.data?.language === 'hi' || prefsQuery.data?.language === 'en'
      ? prefsQuery.data.language
      : null;

  const storedLang: 'en' | 'hi' = (() => {
    try {
      return localStorage.getItem('resq_sos_lang') === 'hi' ? 'hi' : 'en';
    } catch {
      return 'en';
    }
  })();

  const lang: 'en' | 'hi' = langOverride ?? prefsLang ?? storedLang;

  useEffect(() => {
    if (prefsLang) {
      try {
        localStorage.setItem('resq_sos_lang', prefsLang);
      } catch {
        // ignore storage errors
      }
    }
  }, [prefsLang]);

  const toggleLanguage = () => {
    const next: 'en' | 'hi' = lang === 'en' ? 'hi' : 'en';
    setLangOverride(next);
    try {
      localStorage.setItem('resq_sos_lang', next);
    } catch {
      // ignore storage errors
    }
    if (!guestMode) {
      void userApi.updatePreferences({ language: next }).catch(() => undefined);
    }
  };

  const hasManualCoordinates = Boolean(manualLat.trim() && manualLng.trim());
  const resolvedLat = hasManualCoordinates ? Number(manualLat) : location?.latitude;
  const resolvedLng = hasManualCoordinates ? Number(manualLng) : location?.longitude;
  const invalidManualCoordinates =
    hasManualCoordinates &&
    (typeof resolvedLat !== 'number' ||
      resolvedLat < -90 ||
      resolvedLat > 90 ||
      typeof resolvedLng !== 'number' ||
      resolvedLng < -180 ||
      resolvedLng > 180);
  const hasCoordinates =
    typeof resolvedLat === 'number' &&
    Number.isFinite(resolvedLat) &&
    resolvedLat >= -90 &&
    resolvedLat <= 90 &&
    typeof resolvedLng === 'number' &&
    Number.isFinite(resolvedLng) &&
    resolvedLng >= -180 &&
    resolvedLng <= 180;
  const pickupAddress = usePickupAddress(
    hasCoordinates
      ? {
          latitude: resolvedLat!,
          longitude: resolvedLng!,
          label: hasManualCoordinates ? manualAddress : 'Current location',
        }
      : null,
  );

  const sosMutation = useMutation({
    mutationFn: async () => {
      setCancelledNotice(null);
      if (!online) {
        throw new Error('No internet connection. Your SOS was NOT sent. Call 112 directly for immediate emergency help.');
      }
      if (!hasCoordinates) {
        throw new Error('Location is unavailable. Enable GPS, search for a pickup address, or enter coordinates before sending SOS.');
      }
      const payload = {
        latitude: resolvedLat!,
        longitude: resolvedLng!,
        ...(location ? { requesterLatitude: location.latitude, requesterLongitude: location.longitude } : {}),
        ...(landmark.trim() ? { landmark: landmark.trim(), location: landmark.trim() } : {}),
        ...(callbackPhone.trim() ? { callbackPhone: callbackPhone.trim() } : {}),
        isForSomeoneElse: bookingMode !== 'self',
        patientIdentityUnknown: bookingMode === 'unknown',
        ...(bookingMode === 'family' && selectedFamilyId ? { familyProfileId: selectedFamilyId } : {}),
        idempotencyKey: idempotencyKeyRef.current,
      };
      return guestMode ? userApi.guestSos(payload) : userApi.quickSos(payload);
    },
    onSuccess: async (data) => {
      setSubmittedSos(data);
      await cacheUserRecord('active_sos', data as unknown as Record<string, unknown>);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['emergency-requests'] }),
        queryClient.invalidateQueries({ queryKey: ['user', 'emergencies'] }),
        queryClient.invalidateQueries({ queryKey: ['emergency-requests', 'dashboard'] }),
      ]);
    },
  });

  const sosStatusQuery = useQuery({
    queryKey: ['emergency-request', 'quick-sos', submittedSos?.id],
    queryFn: () => emergencyApi.get(submittedSos!.id),
    enabled: Boolean(!guestMode && submittedSos?.id),
    refetchInterval: 10_000,
    retry: false,
  });

  const liveSosStatus = sosStatusQuery.data?.status;
  const isRemoteClosed = Boolean(
    !guestMode && submittedSos && (liveSosStatus === 'CANCELLED' || liveSosStatus === 'RESOLVED'),
  );
  const activeSos = isRemoteClosed ? null : submittedSos;
  const displayedNotice =
    cancelledNotice ??
    (isRemoteClosed
      ? liveSosStatus === 'CANCELLED'
        ? 'Your SOS request has been cancelled.'
        : 'Your previous SOS request has been resolved.'
      : null);

  useEffect(() => {
    if (isRemoteClosed) {
      void clearCachedUserRecord('active_sos');
      idempotencyKeyRef.current = crypto.randomUUID();
    }
  }, [isRemoteClosed]);

  const cancelSosMutation = useMutation({
    mutationFn: async () => {
      if (!submittedSos?.id) {
        throw new Error('No active SOS request found.');
      }
      return emergencyApi.cancel(submittedSos.id);
    },
    onSuccess: async () => {
      await clearCachedUserRecord('active_sos');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['emergency-requests'] }),
        queryClient.invalidateQueries({ queryKey: ['user', 'emergencies'] }),
        queryClient.invalidateQueries({ queryKey: ['emergency-requests', 'dashboard'] }),
      ]);
      setSubmittedSos(null);
      setConfirmedStep(false);
      idempotencyKeyRef.current = crypto.randomUUID();
      setCancelledNotice('Your SOS request was cancelled successfully.');
    },
  });

  const updateDetailsMutation = useMutation({
    mutationFn: () =>
      userApi.updateEmergencyDetails(submittedSos!.id, {
        ...(extraSymptoms.trim() ? { symptomsSummary: extraSymptoms.trim() } : {}),
        ...(extraAccessibility.trim() ? { accessibilityNeeds: extraAccessibility.trim() } : {}),
        ...(landmark.trim() ? { landmark: landmark.trim() } : {}),
      }),
    onSuccess: () => setDetailsSaved(true),
  });

  const addressLookupMutation = useMutation({
    mutationFn: (address: string) => mapsApi.geocode(address),
    onSuccess: (place) => {
      setManualLat(String(place.latitude));
      setManualLng(String(place.longitude));
      setManualAddress(place.formattedAddress);
      setLandmark(place.formattedAddress);
    },
  });

  const guestTrackingQuery = useQuery({
    queryKey: ['public', 'guest-sos', submittedSos?.guestToken],
    queryFn: () => userApi.guestStatus(submittedSos!.guestToken!),
    enabled: Boolean(guestMode && submittedSos?.guestToken),
    refetchInterval: 5000,
  });

  const startVoiceSos = () => {
    const SpeechRec = (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown }).SpeechRecognition
      || (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SpeechRec) return;
    const rec = new SpeechRec() as {
      lang: string;
      interimResults: boolean;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onerror: () => void;
      onend: () => void;
      start: () => void;
    };
    rec.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (event) => {
      const text = event.results[0]?.[0]?.transcript ?? '';
      const phoneMatch = /(\+?\d[\d\s-]{8,14})/.exec(text);
      setVoiceDraft({
        text,
        landmark: text.slice(0, 120),
        phone: phoneMatch?.[1]?.replace(/\s+/g, ''),
      });
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  return (
    <main className="min-h-[100svh] bg-[#070709] text-zinc-100 p-4 sm:p-6 lg:p-8 pb-[calc(1rem+env(safe-area-inset-bottom))] font-sans">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Direct 112 Banner — Always Accessible */}
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/15 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-bold uppercase tracking-wider text-rose-300">
              {lang === 'hi' ? 'आपातकालीन सहायता (112)' : 'Emergency Direct Call (India 112)'}
            </p>
          </div>
          <div className="grid grid-cols-[auto_1fr] gap-2 sm:flex sm:items-center">
            <button
              type="button"
              onClick={toggleLanguage}
              className="min-h-12 px-3 rounded-xl border border-white/15 bg-white/[0.06] text-xs font-mono inline-flex items-center justify-center gap-1.5"
              aria-label={`Switch language to ${lang === 'en' ? 'Hindi' : 'English'}`}
            >
              <Languages className="h-3.5 w-3.5" />
              {lang.toUpperCase()}
            </button>
            <a
              href="tel:112"
              className="min-h-12 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              <PhoneCall className="h-4 w-4" />
              {lang === 'hi' ? '112 कॉल करें' : 'Call 112'}
            </a>
          </div>
        </div>

        {!online && (
          <div role="alert" className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex items-center gap-3 text-xs text-amber-200">
            <WifiOff className="h-5 w-5 text-amber-400 shrink-0" />
            <span>You are offline. SOS requests cannot be submitted without connectivity — call 112 directly.</span>
          </div>
        )}

        {displayedNotice && !activeSos && (
          <div role="status" className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex items-center justify-between gap-3 text-xs text-emerald-200">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>{displayedNotice}</span>
            </span>
            {cancelledNotice && (
              <button
                type="button"
                onClick={() => setCancelledNotice(null)}
                className="text-emerald-300 hover:text-white underline cursor-pointer"
              >
                Dismiss
              </button>
            )}
          </div>
        )}

        {activeSos ? (
          <div className="bg-white/[0.03] border border-emerald-500/30 rounded-2xl p-4 sm:p-6 space-y-5">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl font-semibold text-white">
                  {lang === 'hi' ? 'SOS अनुरोध प्राप्त हुआ' : 'SOS request received'}
                </h1>
                <p className="text-xs font-mono text-zinc-400">
                  Code: {activeSos.requestCode} • Hospital: {activeSos.hospitalName ?? 'Not yet assigned'}
                </p>
              </div>
            </div>
            <p role="status" aria-live="polite" className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] p-3 text-xs leading-relaxed text-zinc-300">
              Your request was received. This does not confirm that an ambulance has been assigned.
            </p>

            {activeSos.pickupOtp && (
              <div className="rounded-xl border border-white/10 bg-black/40 p-4 flex items-center justify-between">
                <span className="text-xs text-zinc-400">Pickup Verification OTP</span>
                <span className="text-2xl font-mono font-bold tracking-[0.25em] text-emerald-300">
                  {activeSos.pickupOtp}
                </span>
              </div>
            )}

            {guestMode && guestTrackingQuery.data && (
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 space-y-1 text-xs">
                <p className="text-zinc-300 font-semibold">
                  Dispatch Status: {guestTrackingQuery.data.tripStatus ?? guestTrackingQuery.data.status}
                </p>
                {guestTrackingQuery.data.ambulance ? (
                  <p className="text-emerald-300">
                    Ambulance {guestTrackingQuery.data.ambulance.vehicleNumber} ({guestTrackingQuery.data.ambulance.ambulanceType}) assigned.
                  </p>
                ) : (
                  <p className="text-amber-300">Searching for nearest available ambulance…</p>
                )}
              </div>
            )}

            {!guestMode && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => navigate(ROUTES.USER.TRACKING(activeSos.id))}
                    className="min-h-12 w-full sm:w-auto px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Navigation className="h-4 w-4" />
                    Open Live Tracking
                  </button>

                  {sosStatusQuery.data?.canCancel !== false && (
                    <button
                      type="button"
                      disabled={cancelSosMutation.isPending}
                      onClick={() => {
                        if (window.confirm(`Cancel this SOS request (${activeSos.requestCode})?`)) {
                          cancelSosMutation.mutate();
                        }
                      }}
                      className="min-h-12 w-full sm:w-auto px-5 rounded-xl border border-rose-500/35 bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="h-4 w-4 text-rose-400" />
                      {cancelSosMutation.isPending ? 'Cancelling…' : 'Cancel SOS Request'}
                    </button>
                  )}
                </div>

                {cancelSosMutation.isError && (
                  <p role="alert" className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
                    {emergencyCancellationErrorMessage(cancelSosMutation.error)}
                  </p>
                )}
              </div>
            )}

            {/* Details Later Section */}
            {!guestMode && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  updateDetailsMutation.mutate();
                }}
                className="border-t border-white/10 pt-5 space-y-3"
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Optional: Add Details While Help Is Arranged
                </p>
                <label className="block space-y-1.5 text-xs text-zinc-300">
                  <span>Observed symptoms or condition (optional)</span>
                <input
                  type="text"
                  autoComplete="off"
                  value={extraSymptoms}
                  onChange={(e) => setExtraSymptoms(e.target.value)}
                  className="input-dark min-h-12 w-full px-3 text-sm"
                />
                </label>
                <label className="block space-y-1.5 text-xs text-zinc-300">
                  <span>Accessibility needs (optional)</span>
                <input
                  type="text"
                  autoComplete="off"
                  value={extraAccessibility}
                  onChange={(e) => setExtraAccessibility(e.target.value)}
                  className="input-dark min-h-12 w-full px-3 text-sm"
                />
                </label>
                <button
                  type="submit"
                  disabled={updateDetailsMutation.isPending}
                  className="min-h-12 px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-white"
                >
                  {updateDetailsMutation.isPending ? 'Saving…' : detailsSaved ? 'Details Updated' : 'Update Optional Details'}
                </button>
                  {updateDetailsMutation.isError && (
                    <p role="alert" className="text-xs text-rose-300">
                      {updateDetailsMutation.error instanceof Error
                        ? updateDetailsMutation.error.message
                        : 'Could not update emergency details.'}
                    </p>
                  )}
              </form>
            )}
          </div>
        ) : (
          <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-4 sm:p-8 space-y-5 sm:space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-mono mb-2">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>{guestMode ? 'Guest Emergency Access' : 'Quick SOS — Help First, Details Later'}</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-light text-white tracking-tight">
                  {lang === 'hi' ? 'तुरंत एम्बुलेंस सहायता' : 'Request Emergency Help'}
                </h1>
              </div>
              <button
                type="button"
                onClick={startVoiceSos}
                className="min-h-12 px-3.5 rounded-xl border border-white/15 bg-white/[0.05] hover:bg-white/[0.1] text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
                title="Voice-assisted SOS"
                aria-label={listening ? 'Stop voice assistance' : 'Start voice assistance'}
              >
                {listening ? <MicOff className="h-4 w-4 text-rose-400" /> : <Mic className="h-4 w-4 text-emerald-400" />}
                <span>{listening ? 'Listening…' : 'Voice Assist'}</span>
              </button>
            </div>

            {voiceDraft && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-2 text-xs">
                <p className="font-semibold text-emerald-300">Voice Suggestion (Confirm before applying):</p>
                <p className="text-zinc-200">&ldquo;{voiceDraft.text}&rdquo;</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (voiceDraft.landmark) setLandmark(voiceDraft.landmark);
                      if (voiceDraft.phone) setCallbackPhone(voiceDraft.phone);
                      setVoiceDraft(null);
                    }}
                    className="min-h-12 rounded-lg bg-emerald-600 px-3 text-white font-semibold"
                  >
                    Apply Landmark & Phone
                  </button>
                  <button
                    type="button"
                    onClick={() => setVoiceDraft(null)}
                    className="min-h-12 rounded-lg bg-white/10 px-3 text-zinc-300"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {/* Who needs help? */}
            <div className="space-y-2" role="group" aria-labelledby="sos-who-needs-help">
              <p id="sos-who-needs-help" className="text-xs font-semibold uppercase tracking-wider text-zinc-300">Who needs assistance?</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  { key: 'self', label: lang === 'hi' ? 'मेरे लिए (Self)' : 'For Myself' },
                  ...(!guestMode ? [{ key: 'family', label: lang === 'hi' ? 'परिवार का सदस्य' : 'Family / Dependent' }] : []),
                  { key: 'unknown', label: lang === 'hi' ? 'अज्ञात व्यक्ति' : 'Unknown / Unconscious Person' },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setBookingMode(opt.key as 'self' | 'family' | 'unknown')}
                    aria-pressed={bookingMode === opt.key}
                    className={`min-h-12 px-4 rounded-xl border text-xs font-semibold transition flex items-center justify-center gap-2 ${
                      bookingMode === opt.key
                        ? 'bg-rose-500/20 border-rose-500/50 text-white'
                        : 'bg-white/[0.02] border-white/10 text-zinc-300 hover:bg-white/[0.06]'
                    }`}
                  >
                    <UserCheck className="h-4 w-4" />
                    {opt.label}
                  </button>
                ))}
              </div>
              {bookingMode === 'family' && !guestMode && (
                <label className="mt-2 block space-y-1.5 text-xs text-zinc-300">
                  <span>Saved family profile (optional)</span>
                  <select
                    value={selectedFamilyId}
                    onChange={(e) => setSelectedFamilyId(e.target.value)}
                    className="input-dark min-h-12 w-full px-3 text-sm"
                  >
                    <option value="">Select a profile</option>
                    {(familyQuery.data?.items ?? []).map((f) => (
                      <option key={f._id} value={f._id}>
                        {f.name} ({f.relationship})
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            {/* Pickup Location */}
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-2.5" aria-live="polite">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-zinc-100">
                      {hasCoordinates
                        ? hasManualCoordinates ? 'Pickup location set' : 'GPS location ready'
                        : invalidManualCoordinates
                          ? 'Check manual coordinates'
                          : permissionState === 'denied' ? 'GPS permission denied' : 'Detecting GPS location…'}
                    </p>
                    {(hasCoordinates || invalidManualCoordinates || permissionState === 'denied') && (
                      <p className="break-words text-xs text-zinc-400">
                        {hasCoordinates
                          ? `${pickupAddress.address}${!hasManualCoordinates && location?.accuracyMeters ? ` · ±${Math.round(location.accuracyMeters)} m accuracy` : ''}`
                          : invalidManualCoordinates
                            ? 'Latitude must be between −90 and 90; longitude must be between −180 and 180.'
                            : 'Search for an address or enter coordinates below.'}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={refreshLocation}
                  disabled={isUpdating}
                  className="min-h-12 w-full shrink-0 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-xs font-semibold text-rose-300 hover:text-rose-200 inline-flex items-center justify-center gap-2 sm:w-auto"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isUpdating ? 'animate-spin' : ''}`} />
                  Refresh GPS
                </button>
              </div>

              <div className="space-y-2">
                <label htmlFor="sos-pickup-address" className="block text-xs font-medium text-zinc-300">
                  Search or correct pickup address (optional)
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="sos-pickup-address"
                    type="text"
                    autoComplete="street-address"
                    placeholder="Street address, building, or landmark"
                    value={manualAddress}
                    onChange={(e) => {
                      setManualAddress(e.target.value);
                      setManualLat('');
                      setManualLng('');
                    }}
                    className="input-dark min-h-12 min-w-0 flex-1 px-3 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => addressLookupMutation.mutate(manualAddress.trim())}
                    disabled={!manualAddress.trim() || addressLookupMutation.isPending}
                    className="min-h-12 rounded-xl bg-white/[0.08] px-4 text-xs font-semibold text-white hover:bg-white/[0.14] disabled:opacity-50 sm:min-w-36"
                  >
                    {addressLookupMutation.isPending ? 'Finding address…' : 'Use this address'}
                  </button>
                </div>
                {addressLookupMutation.isError && (
                  <p role="alert" className="text-xs text-rose-300">
                    {addressLookupMutation.error instanceof Error
                      ? addressLookupMutation.error.message
                      : 'We could not find this address. Check it and try again.'}
                  </p>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1.5 text-xs text-zinc-300">
                  <span>Nearby landmark or pickup note (optional)</span>
                <input
                  type="text"
                  autoComplete="off"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  className="input-dark min-h-12 w-full px-3 text-sm"
                />
                </label>
                <label className="space-y-1.5 text-xs text-zinc-300">
                  <span>Callback phone (optional)</span>
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={callbackPhone}
                  onChange={(e) => setCallbackPhone(e.target.value)}
                  className="input-dark min-h-12 w-full px-3 text-sm"
                />
                </label>
              </div>

              <details open={!location} className="rounded-xl border border-white/10 bg-black/10 p-3">
                <summary className="min-h-10 cursor-pointer py-2 text-xs font-semibold text-zinc-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500">
                  Enter coordinates manually
                </summary>
                <div className="grid gap-3 pt-2 sm:grid-cols-2">
                  <label className="space-y-1.5 text-xs text-zinc-300">
                    <span>Latitude</span>
                  <input
                    type="number"
                    step="any"
                    inputMode="decimal"
                    autoComplete="off"
                    aria-label="Manual latitude"
                    value={manualLat}
                    onChange={(e) => { setManualLat(e.target.value); setManualAddress(''); }}
                    className="input-dark min-h-12 w-full px-3 text-sm"
                  />
                  </label>
                  <label className="space-y-1.5 text-xs text-zinc-300">
                    <span>Longitude</span>
                  <input
                    type="number"
                    step="any"
                    inputMode="decimal"
                    autoComplete="off"
                    aria-label="Manual longitude"
                    value={manualLng}
                    onChange={(e) => { setManualLng(e.target.value); setManualAddress(''); }}
                    className="input-dark min-h-12 w-full px-3 text-sm"
                  />
                  </label>
                </div>
              </details>
            </div>

            {sosMutation.isError && (
              <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-200 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{sosMutation.error instanceof Error ? sosMutation.error.message : 'Unable to send SOS.'}</span>
              </div>
            )}

            {/* Two-tap Accessible Confirmation */}
            {!confirmedStep ? (
              <button
                type="button"
                onClick={() => {
                  if (isRemoteClosed) {
                    setSubmittedSos(null);
                    idempotencyKeyRef.current = crypto.randomUUID();
                  }
                  setConfirmedStep(true);
                }}
                className="w-full min-h-14 rounded-2xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white text-base font-bold shadow-xl shadow-rose-950/50 transition"
              >
                {lang === 'hi' ? 'SOS भेजने के लिए आगे बढ़ें' : 'Tap to Send Emergency SOS'}
              </button>
            ) : (
              <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 space-y-3">
                <p className="text-xs leading-relaxed text-zinc-200">
                  Sending submits this request for ResQ care coordination; it does not confirm ambulance assignment.
                </p>
                  <div className="flex flex-col-reverse gap-2 sm:flex-row sm:gap-3">
                  <button
                    type="button"
                    disabled={sosMutation.isPending}
                    onClick={() => sosMutation.mutate()}
                      className="min-h-12 flex-1 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold disabled:opacity-50"
                  >
                    {sosMutation.isPending ? 'Sending SOS…' : 'Confirm & Send SOS Now'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmedStep(false)}
                    className="min-h-12 px-4 rounded-xl border border-white/15 bg-white/[0.05] text-xs font-semibold text-zinc-200 sm:min-w-24"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {guestMode && (
              <p className="text-center text-xs text-zinc-400">
                Have an account?{' '}
                <Link to={ROUTES.PUBLIC.LOGIN} className="text-rose-400 hover:underline font-semibold">
                  Sign in
                </Link>
              </p>
            )}
          </div>
        )}
      </div>
    </main>
  );
};
