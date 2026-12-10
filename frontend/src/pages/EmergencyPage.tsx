import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, Building2, CheckCircle2, Clock, MapPin, Navigation, Phone, RefreshCw, ShieldCheck } from 'lucide-react';
import type { Facility, UserLocation } from '../types/facility';
import type { GeoPoint } from '../types/maps';
import type { EmergencyFlowStep, EmergencyRequestView, EmergencySituationId, FacilityRecommendationItem } from '../types/emergency';
import { EMERGENCY_SITUATIONS, getRecommendedFacilities } from '../data/emergencySituations';
import { emergencyApi, EmergencyApiError, type EmergencyDiscoveryHospital } from '../services/emergencyApi';
import { facilityApi } from '../services/facilityApi';
import { useAuth } from '../context/AuthContext';
import { useMapRoute } from '../hooks/useMapRoute';
import { EmergencyMode } from '../components/emergency/EmergencyMode';
import { SituationSelector } from '../components/emergency/SituationSelector';
import { LocationConfirmation } from '../components/emergency/LocationConfirmation';
import { EmergencySearchState } from '../components/emergency/EmergencySearchState';
import { FacilityRecommendation } from '../components/emergency/FacilityRecommendation';
import { CoordinationStatus } from '../components/emergency/CoordinationStatus';
import { Button } from '../components/common/Button';
import { MapView } from '../components/map/MapView';
import { darkMapStyle } from '../components/map/darkMapStyle';
import { ROUTES } from '../routes/routePaths';

interface LayoutContext {
  currentLocation: UserLocation;
  location?: GeoPoint | null;
  refreshLocation: () => void;
  isUpdating: boolean;
  permissionState: 'prompt' | 'granted' | 'denied' | 'unsupported' | 'unknown';
  locationError?: string | null;
}

const ACTIVE_STATUSES: EmergencyRequestView['status'][] = ['RECEIVED', 'REVIEWING', 'PREPARING', 'AMBULANCE_COORDINATION'];
const hasCoordinates = (location: { latitude: number; longitude: number } | null | undefined): boolean =>
  Boolean(
    location &&
    Number.isFinite(location.latitude) &&
    location.latitude >= -90 &&
    location.latitude <= 90 &&
    Number.isFinite(location.longitude) &&
    location.longitude >= -180 &&
    location.longitude <= 180
  );
const activeEmergencyQueryKey = ['emergency-requests', 'active'] as const;
const formatDistance = (meters: number) => meters >= 1000 ? (meters / 1000).toFixed(1) + ' km' : Math.round(meters) + ' m';
const relativeUpdated = (iso: string) => {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return minutes + ' min ago';
  return Math.round(minutes / 60) + ' hr ago';
};
const toFacility = (item: EmergencyDiscoveryHospital): Facility => ({
  id: item.id,
  name: item.name,
  type: item.type,
  category: (() => {
    const text = [item.type, ...item.services, ...item.capabilities].join(' ').toLowerCase();
    if (text.includes('trauma')) return 'trauma';
    if (text.includes('cardio') || text.includes('heart')) return 'cardiology';
    if (text.includes('neuro') || text.includes('stroke')) return 'neurology';
    if (text.includes('pediatric') || text.includes('paediatric')) return 'pediatric';
    if (text.includes('urgent')) return 'urgent_care';
    return 'emergency';
  })(),
  distance: formatDistance(item.distanceMeters),
  distanceMeters: item.distanceMeters,
  distanceType: item.distanceType,
  estimatedTime: item.estimatedTime ?? 'Driving ETA unavailable',
  emergencyAvailable: item.emergencyAvailability === 'AVAILABLE',
  verified: item.verified,
  lastUpdated: relativeUpdated(item.lastUpdated),
  latitude: item.latitude,
  longitude: item.longitude,
  address: [item.address, item.city, item.state, item.country].filter(Boolean).join(', '),
  phone: item.phone,
  openStatus: item.emergencyAvailability === 'LIMITED' ? 'Emergency intake reported as limited' : 'Emergency intake reported as available',
  isOpen: true,
  isAvailable: true,
  isTestHospital: item.isTestHospital,
  capabilities: [...item.services, ...item.capabilities],
});
const situationIdForLabel = (label: string): EmergencySituationId =>
  EMERGENCY_SITUATIONS.find((situation) => situation.label === label)?.id ?? 'other';
const fallbackFacility = (hospitalId: string): Facility => ({
  id: hospitalId, name: 'Selected hospital', type: 'Hospital', category: 'emergency', distance: 'Unavailable',
  estimatedTime: 'Driving ETA unavailable', emergencyAvailable: false, verified: false, lastUpdated: 'unknown',
  address: 'Hospital details are temporarily unavailable', phone: '', openStatus: 'Request already exists',
  isOpen: false, isAvailable: false, capabilities: [],
});
const loadActiveEmergency = async (): Promise<EmergencyRequestView | null> => {
  try {
    const response = await emergencyApi.list({ limit: 50 });
    return response?.items?.find((item) => ACTIVE_STATUSES.includes(item.status)) ?? null;
  } catch (error) {
    if (error instanceof EmergencyApiError && (error.status === 401 || error.status === 403)) {
      return null;
    }
    throw error;
  }
};

export const EmergencyPage = () => {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const outletContext = useOutletContext<LayoutContext | undefined>();
  const [fallbackLocation, setFallbackLocation] = useState<UserLocation>({ latitude: 0, longitude: 0, label: 'Location unavailable', accuracy: 'approximate' });
  const [fallbackPermission, setFallbackPermission] = useState<LayoutContext['permissionState']>('prompt');
  const [fallbackError, setFallbackError] = useState<string | null>(null);
  const refreshFallbackLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setFallbackPermission('unsupported');
      setFallbackError('Your browser cannot share your location. Enter an address instead.');
      return;
    }
    setFallbackError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setFallbackLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          label: 'Current location',
          accuracy: position.coords.accuracy <= 50 ? 'high' : 'approximate',
          accuracyMeters: position.coords.accuracy,
          timestamp: position.timestamp,
        });
        setFallbackPermission('granted');
        setFallbackError(null);
      },
      (error) => {
        setFallbackPermission(error.code === error.PERMISSION_DENIED ? 'denied' : 'unknown');
        setFallbackError(error.code === error.PERMISSION_DENIED
          ? 'You did not let us use your location. Try again or enter an address.'
          : 'We cannot find your location right now. Try again or enter an address.');
      },
      { enableHighAccuracy: true, maximumAge: 60000, timeout: 10000 },
    );
  }, []);
  const currentLocation = outletContext?.currentLocation ?? fallbackLocation;
  const refreshLocation = outletContext?.refreshLocation ?? refreshFallbackLocation;
  const permissionState = outletContext?.permissionState ?? fallbackPermission;
  const locationError = outletContext?.locationError ?? fallbackError;
  const hasRealLocation = outletContext
    ? hasCoordinates(outletContext.location)
    : fallbackLocation.label === 'Current location' && hasCoordinates(fallbackLocation);
  const locationForConfirmation: UserLocation = hasRealLocation
    ? currentLocation
    : { latitude: 0, longitude: 0, label: 'Location unavailable', accuracy: 'approximate' };
  const valid = hasRealLocation;
  const preselectedId = searchParams.get('facility');

  const [currentStep, setCurrentStep] = useState<EmergencyFlowStep>('situation');
  const [selectedSituationId, setSelectedSituationId] = useState<EmergencySituationId | null>(null);
  const [confirmedLocation, setConfirmedLocation] = useState<UserLocation | null>(null);
  const [recommendations, setRecommendations] = useState<FacilityRecommendationItem[]>([]);
  const [selectedFacility, setSelectedFacility] = useState<Facility | null>(null);
  const [emergencyRequestId, setEmergencyRequestId] = useState<string | null>(null);
  const [searchRadius, setSearchRadius] = useState(30000);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [requiresSignIn, setRequiresSignIn] = useState(false);
  const [coordinationError, setCoordinationError] = useState<string | null>(null);
  const [isCreatingRequest, setIsCreatingRequest] = useState(false);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [isForSomeoneElse, setIsForSomeoneElse] = useState(false);
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [patientAge, setPatientAge] = useState('');
  const idempotencyKeyRef = useRef<string | null>(null);

  const { routes: confirmationRoutes, isLoading: isLoadingRoutes } = useMapRoute(
    currentStep === 'confirmation' ? selectedFacility : null,
    currentStep === 'confirmation' ? confirmedLocation : null,
  );
  const sortedConfirmationRoutes = useMemo(
    () => [...confirmationRoutes].sort((a, b) => a.durationSeconds - b.durationSeconds),
    [confirmationRoutes],
  );
  const activeConfirmationRoute = useMemo(
    () => sortedConfirmationRoutes.find((r) => r.id === selectedRouteId) ?? sortedConfirmationRoutes[0] ?? null,
    [sortedConfirmationRoutes, selectedRouteId],
  );
  const alternativeConfirmationRoutes = useMemo(
    () => sortedConfirmationRoutes.filter((r) => r.id !== activeConfirmationRoute?.id),
    [sortedConfirmationRoutes, activeConfirmationRoute?.id],
  );

  const activeRequestQuery = useQuery({
    queryKey: activeEmergencyQueryKey,
    queryFn: loadActiveEmergency,
    enabled: Boolean(isAuthenticated && (user?.role === 'USER' || user?.role === 'ADMIN')),
    staleTime: 15000,
    retry: 1,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    if (!hasRealLocation && (permissionState === 'prompt' || permissionState === 'unknown')) refreshLocation();
  }, [hasRealLocation, permissionState, refreshLocation]);

  // Recover a persistent active request after refresh/navigation before allowing a second SOS.
  useEffect(() => {
    const active = activeRequestQuery.data;
    if (!active || emergencyRequestId || isCreatingRequest) return;
    let cancelled = false;
    void (async () => {
      let facility = fallbackFacility(active.hospitalId);
      try {
        facility = await facilityApi.getById(active.hospitalId);
      } catch {
        // Keep the persistent request visible even if the hospital profile was subsequently hidden.
      }
      if (cancelled) return;
      setEmergencyRequestId(active.id);
      setSelectedFacility({
        ...facility,
        distance: typeof active.routeDistanceMeters === 'number' ? formatDistance(active.routeDistanceMeters) : facility.distance || 'Unavailable',
        distanceMeters: active.routeDistanceMeters ?? facility.distanceMeters,
        distanceType: typeof active.routeDistanceMeters === 'number' ? 'DRIVING' : facility.distanceType,
        estimatedTime: typeof active.etaMinutes === 'number' ? active.etaMinutes + ' min' : 'Driving ETA unavailable',
      });
      setSelectedSituationId(active.category ?? situationIdForLabel(active.situationType));
      if (typeof active.latitude === 'number' && typeof active.longitude === 'number') {
        setConfirmedLocation({
          latitude: active.latitude, longitude: active.longitude, label: active.location || 'Previously confirmed location',
          accuracy: 'approximate', timestamp: new Date(active.reportedAt).getTime(),
        });
      }
      setCurrentStep('coordination');
    })();
    return () => { cancelled = true; };
  }, [activeRequestQuery.data, emergencyRequestId, isCreatingRequest]);

  useEffect(() => {
    if (!preselectedId || !valid || selectedFacility) return;
    let cancelled = false;
    void (async () => {
      try {
        const data = await emergencyApi.discover(currentLocation.latitude, currentLocation.longitude, selectedSituationId ?? 'other', 50000);
        const found = data.items.find((item) => item.id === preselectedId);
        if (found && !cancelled) setSelectedFacility(toFacility(found));
      } catch {
        // The user can continue through the normal discovery path if a deep link is stale.
      }
    })();
    return () => { cancelled = true; };
  }, [preselectedId, valid, currentLocation.latitude, currentLocation.longitude, selectedFacility, selectedSituationId]);

  const selectedSituation = useMemo(
    () => EMERGENCY_SITUATIONS.find((situation) => situation.id === selectedSituationId),
    [selectedSituationId],
  );
  const flowLocation = confirmedLocation ?? locationForConfirmation;
  const locationUnavailable = permissionState === 'denied' || permissionState === 'unsupported' || (!valid && Boolean(locationError));

  const handleLocationConfirm = async (location: UserLocation) => {
    if (!Number.isFinite(location.latitude) || location.latitude < -90 || location.latitude > 90 ||
        !Number.isFinite(location.longitude) || location.longitude < -180 || location.longitude > 180 ||
        !selectedSituationId) {
      setSearchError('Choose a pickup place and what happened before searching.');
      return;
    }
    setConfirmedLocation(location);
    setCurrentStep('searching');
    setIsSearching(true);
    setSearchError(null);
    setRequiresSignIn(false);
    setCoordinationError(null);
    setRecommendations([]);
    setSelectedFacility(null);
    setEmergencyRequestId(null);
    idempotencyKeyRef.current = null;
    try {
      const data = await emergencyApi.discover(location.latitude, location.longitude, selectedSituationId, searchRadius);
      const facilities = data.items.map(toFacility);
      setRecommendations(getRecommendedFacilities(selectedSituationId, facilities));
      setCurrentStep('recommendations');
      if (facilities.length === 0) setSearchError(null);
    } catch (error) {
      const needsSignIn = error instanceof EmergencyApiError && error.status === 401;
      setRequiresSignIn(needsSignIn);
      setSearchError(needsSignIn
        ? isAuthenticated
          ? 'Your sign-in session expired. Sign in again before searching for emergency hospitals.'
          : 'Sign in to your account before searching for emergency hospitals.'
        : 'We could not find hospitals. Try again.');
      setCurrentStep('recommendations');
    } finally {
      setIsSearching(false);
    }
  };

  const handleSelectRecommendation = useCallback((item: FacilityRecommendationItem) => {
    setSelectedFacility(item.facility);
    setCoordinationError(null);
    setCurrentStep('confirmation');
  }, []);

  const handleConfirmEmergency = async () => {
    if (!selectedFacility || !selectedSituation || !confirmedLocation || isCreatingRequest) return;
    const parsedPatientAge = patientAge.trim() ? Number(patientAge) : undefined;
    if (isForSomeoneElse && (
      patientName.trim().length < 2 ||
      patientName.trim().length > 120 ||
      patientPhone.trim().length < 5 ||
      patientPhone.trim().length > 30
    )) {
      setCoordinationError('Enter a patient name (2–120 characters) and a reachable phone number (5–30 characters).');
      return;
    }
    if (isForSomeoneElse && parsedPatientAge !== undefined &&
        (!Number.isInteger(parsedPatientAge) || parsedPatientAge < 0 || parsedPatientAge > 120)) {
      setCoordinationError('Enter a valid patient age between 0 and 120, or leave it blank.');
      return;
    }
    setIsCreatingRequest(true);
    setCoordinationError(null);
    try {
      // Recheck active requests at submit time to protect against stale tabs and repeat submissions.
      let active: EmergencyRequestView | null = null;
      try {
        active = await queryClient.fetchQuery({ queryKey: activeEmergencyQueryKey, queryFn: loadActiveEmergency, staleTime: 0 });
      } catch {
        // Non-blocking fallback: allow fresh submission to proceed using idempotency key
      }
      if (active) {
        setEmergencyRequestId(active.id);
        setSelectedSituationId(situationIdForLabel(active.situationType));
        let activeFacility = fallbackFacility(active.hospitalId);
        try { activeFacility = await facilityApi.getById(active.hospitalId); } catch { /* preserve request visibility */ }
        setSelectedFacility(activeFacility);
        setCurrentStep('coordination');
        return;
      }
      // Refresh eligibility immediately before confirmation; never trust a stale availability badge.
      const latest = await emergencyApi.discover(
        confirmedLocation.latitude, confirmedLocation.longitude, selectedSituation.id, searchRadius, false,
      );
      const current = latest.items.find((item) => item.id === selectedFacility.id);
      if (!current) {
        setRecommendations(getRecommendedFacilities(selectedSituation.id, latest.items.map(toFacility)));
        setSelectedFacility(null);
        setCurrentStep('recommendations');
        setCoordinationError('This hospital can no longer help with this emergency. Choose another trusted hospital.');
        return;
      }
      const refreshedFacility = {
        ...toFacility(current),
        distance: selectedFacility.distance,
        distanceMeters: selectedFacility.distanceMeters,
        distanceType: selectedFacility.distanceType,
        estimatedTime: selectedFacility.estimatedTime,
        routeSummary: selectedFacility.routeSummary,
      };
      setSelectedFacility(refreshedFacility);
      const key = idempotencyKeyRef.current ?? (globalThis.crypto?.randomUUID?.() ?? `resq-${Date.now()}-${Math.random().toString(36).slice(2)}`);
      idempotencyKeyRef.current = key;
      const request = await emergencyApi.create({
        hospitalId: refreshedFacility.id,
        situationType: selectedSituation.label,
        category: selectedSituation.id,
        location: confirmedLocation.label,
        latitude: confirmedLocation.latitude,
        longitude: confirmedLocation.longitude,
        isForSomeoneElse,
        ...(isForSomeoneElse ? {
          patientName: patientName.trim(),
          patientPhone: patientPhone.trim(),
          ...(parsedPatientAge !== undefined ? { patientAge: parsedPatientAge } : {}),
        } : {}),
      }, key);
      setEmergencyRequestId(request.id);
      setSelectedFacility({
        ...refreshedFacility,
        distance: typeof request.routeDistanceMeters === 'number' ? formatDistance(request.routeDistanceMeters) : refreshedFacility.distance,
        distanceMeters: request.routeDistanceMeters ?? refreshedFacility.distanceMeters,
        distanceType: typeof request.routeDistanceMeters === 'number' ? 'DRIVING' : refreshedFacility.distanceType,
        estimatedTime: typeof request.etaMinutes === 'number' ? request.etaMinutes + ' min' : 'Driving ETA unavailable',
      });
      idempotencyKeyRef.current = null;
      await queryClient.invalidateQueries({ queryKey: activeEmergencyQueryKey });
      await queryClient.invalidateQueries({ queryKey: ['user', 'emergencies'] });
      setCurrentStep('coordination');
      if (typeof request.etaMinutes !== 'number') {
        setCoordinationError('Your request was saved, but we cannot show a travel time. Keep 112 ready. Call the hospital if you need help.');
      }
    } catch {
      setCoordinationError('We could not send your emergency request. Try again or call 112.');
    } finally {
      setIsCreatingRequest(false);
    }
  };

  const mapMarkers = useMemo(() => recommendations.flatMap((item) => {
    const { latitude, longitude } = item.facility;
    if (typeof latitude !== 'number' || typeof longitude !== 'number') return [];
    return [{
      id: item.facility.id,
      type: 'HOSPITAL' as const,
      latitude,
      longitude,
      title: item.facility.name,
      subtitle: item.facility.address,
      isEmergency: true,
      isSelected: selectedFacility?.id === item.facility.id,
      onClick: () => handleSelectRecommendation(item),
    }];
  }), [recommendations, selectedFacility?.id, handleSelectRecommendation]);

  const meta = currentStep === 'situation'
    ? { step: 1, label: 'Situation' }
    : currentStep === 'location'
      ? { step: 2, label: 'Location' }
      : currentStep === 'coordination'
        ? { step: 5, label: 'Coordination' }
        : currentStep === 'confirmation'
          ? { step: 4, label: 'Confirm SOS' }
          : { step: 3, label: 'Care Options' };

  return (
    <EmergencyMode stepNumber={meta.step} totalSteps={5} currentStepLabel={meta.label} onExit={() => navigate(ROUTES.USER.DASHBOARD)}>
      {activeRequestQuery.isLoading && !emergencyRequestId && (
        <div role="status" aria-live="polite" className="mb-4 rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl p-4 text-xs font-medium text-zinc-300 flex items-center gap-2.5 shadow-xl">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
          <span>Checking for an open emergency request…</span>
        </div>
      )}
      {activeRequestQuery.isError && !emergencyRequestId && isAuthenticated && user?.role === 'USER' && (
        <div role="alert" className="mb-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200 space-y-2 backdrop-blur-xl">
          <p className="font-semibold">We could not check for open requests. Try again before sending SOS so you do not send it twice.</p>
          <Button variant="outline" size="sm" onClick={() => void activeRequestQuery.refetch()}>Try again</Button>
        </div>
      )}
      {currentStep === 'situation' && (
        <SituationSelector
          selectedSituation={selectedSituationId}
          onSelectSituation={setSelectedSituationId}
          onContinue={() => selectedSituationId && setCurrentStep('location')}
        />
      )}
      {currentStep === 'location' && (
        <LocationConfirmation
          currentLocation={confirmedLocation ?? locationForConfirmation}
          onConfirmLocation={handleLocationConfirm}
          onBack={() => setCurrentStep('situation')}
          isLocationUnavailable={locationUnavailable}
          onRetryLocation={refreshLocation}
        />
      )}
      {currentStep === 'searching' && isSearching && <EmergencySearchState situationLabel={selectedSituation?.label} />}
      {currentStep === 'recommendations' && !isSearching && (
        <div className="flex-1 space-y-6">
          <button
            type="button"
            onClick={() => setCurrentStep('location')}
            className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] px-3.5 text-xs font-semibold text-zinc-300 hover:text-white transition cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Change place</span>
          </button>
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-mono">
              <Building2 className="w-3.5 h-3.5" />
              <span>Trusted Hospital Choices</span>
            </div>
            <h2 className="text-2xl md:text-3xl font-light text-zinc-100 tracking-tight">
              Hospitals for {selectedSituation?.label ?? 'your emergency'}
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed font-normal">
              Verified facilities matched by declared clinical capabilities, emergency intake availability, and proximity.
            </p>
          </div>
          {coordinationError && (
            <div role="alert" className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200 font-medium backdrop-blur-md">
              {coordinationError}
            </div>
          )}
          {searchError && (
            <div role="alert" className="space-y-4 rounded-2xl border border-rose-500/30 bg-white/[0.03] backdrop-blur-xl p-6 text-center shadow-2xl">
              <AlertTriangle className="mx-auto h-8 w-8 text-rose-400" />
              <h3 className="text-sm font-bold text-white">{requiresSignIn ? 'Sign in required' : 'We could not find hospitals'}</h3>
              <p className="text-xs text-zinc-400 max-w-md mx-auto">{searchError}</p>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                {requiresSignIn ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate(ROUTES.PUBLIC.LOGIN, { state: { from: ROUTES.USER.EMERGENCY } })}
                  >
                    Sign in to continue
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={() => void handleLocationConfirm(flowLocation)}>Search again</Button>
                )}
                <Button variant="emergency" size="sm" icon={<Phone className="h-3.5 w-3.5" />} onClick={() => { window.location.href = 'tel:112'; }}>Call 112</Button>
              </div>
            </div>
          )}
          {!searchError && recommendations.length === 0 && (
            <div role="status" className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl p-8 text-center shadow-2xl">
              <Building2 className="mx-auto h-9 w-9 text-zinc-500" />
              <h3 className="text-base font-bold text-white">No matching hospital found</h3>
              <p className="text-xs text-zinc-400 max-w-sm mx-auto leading-relaxed">
                We could not find a trusted hospital with the right care and open emergency intake within {Math.round(searchRadius / 1000)} km.
              </p>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <Button variant="emergency" size="md" icon={<Phone className="h-4 w-4" />} onClick={() => { window.location.href = 'tel:112'; }}>Call 112</Button>
                {searchRadius < 100000 && <Button variant="outline" size="md" onClick={() => { const next = Math.min(100000, searchRadius * 2); setSearchRadius(next); void handleLocationConfirm(flowLocation); }}>Search farther away</Button>}
              </div>
            </div>
          )}
          {recommendations.length > 0 && (
            <>
              <div className="overflow-hidden rounded-2xl border border-white/10 bg-zinc-950/90 shadow-2xl">
                <MapView
                  center={confirmedLocation ? { latitude: confirmedLocation.latitude, longitude: confirmedLocation.longitude } : undefined}
                  userLocation={confirmedLocation ?? undefined}
                  markers={mapMarkers}
                  options={{ styles: darkMapStyle }}
                  interactive
                  className="h-[260px] sm:h-[340px]"
                />
              </div>
              <div role="feed" aria-label="Trusted emergency hospitals" className="space-y-4">
                {recommendations.map((item, index) => (
                  <FacilityRecommendation
                    key={item.facility.id}
                    item={item}
                    isPrimary={index === 0}
                    onSelect={handleSelectRecommendation}
                    onViewDetails={(chosen) => navigate(`/facility/${chosen.facility.id}?emergency=true`)}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}
      {currentStep === 'confirmation' && selectedFacility && confirmedLocation && selectedSituation && (
        <div className="flex-1 space-y-6">
          <button
            type="button"
            onClick={() => setCurrentStep('recommendations')}
            className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] px-3.5 text-xs font-semibold text-zinc-300 hover:text-white transition cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Pick another hospital</span>
          </button>
          <div className="space-y-2">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-mono uppercase tracking-wider">
              Step 4: Final Confirmation
            </span>
            <h2 className="text-2xl md:text-3xl font-light text-zinc-100 tracking-tight">Check Emergency Request</h2>
            <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed font-normal">Check the patient, pickup place, and hospital. ResQ checks the hospital again before sending the request.</p>
          </div>
          <section className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:p-6">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">Who needs help?</p>
              <p className="mt-1 text-sm text-zinc-300">You can request emergency help for yourself or another person.</p>
            </div>
            <div role="group" aria-label="Who needs emergency help?" className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={!isForSomeoneElse}
                onClick={() => { setIsForSomeoneElse(false); setCoordinationError(null); }}
                className={`rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                  !isForSomeoneElse
                    ? 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                    : 'border-white/10 bg-white/[0.02] text-zinc-300 hover:bg-white/[0.06]'
                }`}
              >
                For me
              </button>
              <button
                type="button"
                aria-pressed={isForSomeoneElse}
                onClick={() => { setIsForSomeoneElse(true); setCoordinationError(null); }}
                className={`rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                  isForSomeoneElse
                    ? 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                    : 'border-white/10 bg-white/[0.02] text-zinc-300 hover:bg-white/[0.06]'
                }`}
              >
                For someone else
              </button>
            </div>
            {isForSomeoneElse ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1.5 text-xs text-zinc-300">
                  <span>Patient name <span className="text-rose-300">*</span></span>
                  <input
                    required
                    aria-required="true"
                    value={patientName}
                    onChange={(event) => { setPatientName(event.target.value); setCoordinationError(null); }}
                    autoComplete="name"
                    maxLength={120}
                    placeholder="Name of the person needing help"
                    className="min-h-12 w-full rounded-xl border border-white/10 bg-zinc-900/80 px-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500/60 focus:outline-none"
                  />
                </label>
                <label className="space-y-1.5 text-xs text-zinc-300">
                  <span>Patient or caregiver phone <span className="text-rose-300">*</span></span>
                  <input
                    required
                    aria-required="true"
                    value={patientPhone}
                    onChange={(event) => { setPatientPhone(event.target.value); setCoordinationError(null); }}
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    maxLength={30}
                    placeholder="Reachable phone number"
                    className="min-h-12 w-full rounded-xl border border-white/10 bg-zinc-900/80 px-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500/60 focus:outline-none"
                  />
                </label>
                <label className="space-y-1.5 text-xs text-zinc-300 sm:col-span-2">
                  <span>Patient age (optional)</span>
                  <input
                    value={patientAge}
                    onChange={(event) => { setPatientAge(event.target.value); setCoordinationError(null); }}
                    type="number"
                    min={0}
                    max={120}
                    step={1}
                    inputMode="numeric"
                    placeholder="Age in years"
                    className="min-h-12 w-full rounded-xl border border-white/10 bg-zinc-900/80 px-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500/60 focus:outline-none sm:max-w-xs"
                  />
                </label>
              </div>
            ) : (
              <p className="rounded-xl border border-white/5 bg-white/[0.02] p-3 text-xs text-zinc-400">
                We’ll use your account name and phone number for the patient details.
              </p>
            )}
          </section>
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-zinc-950/90 shadow-2xl">
            <MapView
              center={typeof selectedFacility.latitude === 'number' && typeof selectedFacility.longitude === 'number' ? { latitude: selectedFacility.latitude, longitude: selectedFacility.longitude } : { latitude: confirmedLocation.latitude, longitude: confirmedLocation.longitude }}
              userLocation={confirmedLocation}
              destination={typeof selectedFacility.latitude === 'number' && typeof selectedFacility.longitude === 'number' ? { latitude: selectedFacility.latitude, longitude: selectedFacility.longitude, name: selectedFacility.name, address: selectedFacility.address, isEmergency: false } : undefined}
              activeRoute={activeConfirmationRoute}
              alternativeRoutes={alternativeConfirmationRoutes}
              onSelectRoute={(routeId) => setSelectedRouteId(routeId)}
              options={{ styles: darkMapStyle }}
              interactive
              className="h-[260px] sm:h-[340px]"
            />
          </div>

          {/* Multiple Shortest & Live-Traffic Route Selector */}
          <div className="bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Navigation className="h-4 w-4 text-rose-400" />
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-200">
                  Available Routes (Live Traffic)
                </h3>
              </div>
              {isLoadingRoutes && (
                <span className="text-[11px] font-mono text-zinc-400 animate-pulse">Calculating routes…</span>
              )}
            </div>
            {sortedConfirmationRoutes.length > 0 ? (
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {sortedConfirmationRoutes.map((route, idx) => {
                  const isSelected = route.id === activeConfirmationRoute?.id;
                  const trafficBadge = route.trafficCondition === 'heavy'
                    ? { text: 'Heavy traffic', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/30' }
                    : route.trafficCondition === 'moderate'
                      ? { text: 'Moderate traffic', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' }
                      : route.trafficCondition === 'light'
                        ? { text: 'Light traffic', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' }
                        : { text: 'Live estimate', cls: 'bg-white/10 text-zinc-300 border-white/15' };
                  return (
                    <button
                      key={route.id}
                      type="button"
                      onClick={() => setSelectedRouteId(route.id)}
                      className={`text-left rounded-xl min-h-12 p-3.5 border transition cursor-pointer space-y-2 ${
                        isSelected
                          ? 'border-rose-500 bg-rose-500/15 shadow-lg shadow-rose-950/40'
                          : 'border-white/10 bg-white/[0.02] hover:border-white/25 hover:bg-white/[0.05]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">
                          {idx === 0 ? 'Shortest / Fastest' : `Way ${idx + 1}`}
                        </span>
                        <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${trafficBadge.cls}`}>
                          {trafficBadge.text}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between font-mono">
                        <span className="text-sm font-bold text-emerald-400">{route.duration}</span>
                        <span className="text-xs text-zinc-300">{route.distance}</span>
                      </div>
                      <p className="text-[11px] font-semibold text-zinc-200 truncate">
                        {route.viaRoute && route.viaRoute !== 'TomTom route' ? route.viaRoute : route.summary}
                      </p>
                    </button>
                  );
                })}
              </div>
            ) : !isLoadingRoutes ? (
              <p className="text-xs text-zinc-400">Showing direct route to selected hospital.</p>
            ) : null}
          </div>
          <div className="bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-4">
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/20 p-2.5 text-rose-400"><ShieldCheck className="h-5 w-5" /></div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">What happened</p>
                <p className="mt-1 font-bold text-white text-base">{selectedSituation.label}</p>
              </div>
            </div>
            <div className="flex items-start gap-4 border-t border-white/10 pt-4">
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/20 p-2.5 text-rose-400"><MapPin className="h-5 w-5" /></div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">Pickup place</p>
                <p className="mt-1 font-bold text-white text-base">{confirmedLocation.label}</p>
              </div>
            </div>
            <div className="flex items-start gap-4 border-t border-white/10 pt-4">
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/20 p-2.5 text-rose-400"><Building2 className="h-5 w-5" /></div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold text-white text-base">{selectedFacility.name}</p>
                  {selectedFacility.verified && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300 border border-emerald-500/30">
                      <CheckCircle2 className="h-3 w-3" /> Verified Hospital
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-zinc-400">{selectedFacility.address || 'Address unavailable'}</p>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-mono text-zinc-300 bg-white/[0.04] p-3 rounded-xl border border-white/10">
                  <span><strong>{activeConfirmationRoute?.distance ?? selectedFacility.distance}</strong> {selectedFacility.distanceMeters ? (selectedFacility.distanceType === 'DRIVING' ? 'driving distance' : 'straight-line distance') : ''}</span>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400"><Clock className="h-3.5 w-3.5" />{activeConfirmationRoute?.duration ?? selectedFacility.estimatedTime ?? 'Driving ETA unavailable'}</span>
                </div>
                {selectedFacility.phone && <p className="mt-2 text-xs text-zinc-400">Contact: <span className="text-zinc-200">{selectedFacility.phone}</span></p>}
                {selectedFacility.capabilities.length > 0 && <p className="mt-1 text-xs text-zinc-500">Care offered: {selectedFacility.capabilities.slice(0, 5).join(', ')}</p>}
              </div>
            </div>
          </div>
          {selectedFacility.estimatedTime === 'Driving ETA unavailable' && (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
              TomTom Routing could not provide a driving ETA. ResQ will not invent one; the request can still be saved, and direct emergency calling remains available.
            </div>
          )}
          {coordinationError && <div role="alert" className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-300">{coordinationError}</div>}
          <div className="sticky bottom-0 space-y-3 border-t border-white/10 bg-[#070709]/95 backdrop-blur-xl pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] -mx-4 px-4 sm:mx-0 sm:px-0 z-20">
            <button
              type="button"
              disabled={isCreatingRequest || activeRequestQuery.isError}
              onClick={() => void handleConfirmEmergency()}
              className="min-h-12 w-full flex items-center justify-center gap-2 py-4 px-6 rounded-xl bg-gradient-to-r from-rose-600 via-rose-500 to-rose-600 hover:from-rose-500 hover:to-rose-600 text-white font-bold text-sm shadow-xl shadow-rose-950/80 transition cursor-pointer active:scale-95 disabled:opacity-50"
            >
              {isCreatingRequest ? 'Validating hospital and saving request…' : 'Confirm SOS Request'}
            </button>
            <p className="text-center text-[11px] text-zinc-500">This sends a request to the hospital. It does not send an ambulance.</p>
            <button type="button" className="flex min-h-12 w-full items-center justify-center gap-2 text-xs font-semibold text-rose-400 hover:text-rose-300 cursor-pointer" onClick={() => { window.location.href = 'tel:112'; }}><Phone className="h-3.5 w-3.5" /> Call 112 now</button>
          </div>
        </div>
      )}
      {currentStep === 'coordination' && selectedFacility && (
        <CoordinationStatus
          facility={selectedFacility}
          onExit={() => navigate(ROUTES.USER.PROFILE)}
          emergencyRequestId={emergencyRequestId}
          isCreatingRequest={isCreatingRequest}
          error={coordinationError}
        />
      )}
    </EmergencyMode>
  );
};
