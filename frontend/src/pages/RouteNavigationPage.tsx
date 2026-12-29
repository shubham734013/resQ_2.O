import { useState, useMemo, useEffect, useCallback, useRef, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useParams, useNavigate, useSearchParams, useOutletContext } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  AlertTriangle,
  RefreshCw,
  Layers,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Search,
  MapPin,
  Compass,
  ArrowUpDown,
  X,
  Flame,
  CheckCircle2,
  LocateFixed,
} from 'lucide-react';
import type { Facility, UserLocation } from '../types/facility';
import type { NavigationMode } from '../types/route';
import { useFacility } from '../hooks/useFacility';
import { useFacilities } from '../hooks/useFacilities';
import { useNearbyFacilities } from '../hooks/useNearbyFacilities';
import { useMapRoute } from '../hooks/useMapRoute';
import { useLocationState } from '../hooks/useLocationState';
import { mapsApi } from '../services/mapsApi';
import { MapView } from '../components/map/MapView';
import { darkMapStyle } from '../components/map/darkMapStyle';
import { RouteOption } from '../components/route/RouteOption';
import { RouteSummary } from '../components/route/RouteSummary';
import { NavigationInstruction } from '../components/route/NavigationInstruction';
import { NavigationControls } from '../components/route/NavigationControls';
import { ArrivalState } from '../components/route/ArrivalState';
import { Button } from '../components/common/Button';

interface LayoutContext {
  currentLocation: UserLocation;
  location: { latitude: number; longitude: number; accuracyMeters?: number; timestamp: number } | null;
  permissionState: 'prompt' | 'granted' | 'denied' | 'unsupported' | 'unknown';
  locationError: string | null;
  refreshLocation: () => void;
  isUpdating: boolean;
}

interface SelectedDestination {
  id?: string;
  name: string;
  address?: string;
  city?: string;
  phone?: string;
  latitude: number;
  longitude: number;
  emergencyAvailable?: boolean;
}

export const RouteNavigationPage = () => {
  const { facilityId } = useParams<{ facilityId: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isEmergency = searchParams.get('emergency') === 'true';

  const outletContext = useOutletContext<LayoutContext | undefined>();
  const fallback = useLocationState();
  const currentLocation = outletContext?.currentLocation ?? fallback.currentLocation;
  const location = outletContext?.location ?? fallback.location;
  const permissionState = outletContext?.permissionState ?? fallback.permissionState;
  const refreshLocation = outletContext?.refreshLocation ?? fallback.refreshLocation;
  const { facility } = useFacility(facilityId);

  // Direction Search & Overrides
  const [customDestination, setCustomDestination] = useState<SelectedDestination | null>(null);
  const [customOrigin, setCustomOrigin] = useState<{ latitude: number; longitude: number; label: string } | null>(null);
  const [isEditingOrigin, setIsEditingOrigin] = useState(false);
  const [originInput, setOriginInput] = useState('');
  const [isGeocodingOrigin, setIsGeocodingOrigin] = useState(false);
  const [originGeocodeError, setOriginGeocodeError] = useState<string | null>(null);

  // Direction Search Modal / Drawer
  const [isSearchOpen, setIsSearchOpen] = useState(!facilityId);
  const [destinationSearchText, setDestinationSearchText] = useState('');
  const [placesSearchResults, setPlacesSearchResults] = useState<Array<{ id: string; name: string; address?: string; latitude: number; longitude: number }>>([]);
  const [isSearchingPlaces, setIsSearchingPlaces] = useState(false);

  // Nearby facilities for quick direction destinations
  const hasRealOrigin = Boolean(
    customOrigin || (location && Number.isFinite(location.latitude) && (location.latitude !== 0 || location.longitude !== 0))
  );
  const originCoords = useMemo(() => (
    customOrigin ?? (location ? { latitude: location.latitude, longitude: location.longitude } : null)
  ), [customOrigin, location]);
  const nearbyFacilities = useNearbyFacilities(originCoords?.latitude ?? null, originCoords?.longitude ?? null);

  // Facilities list for auto-matching destination search query
  const { facilities: matchingFacilities } = useFacilities({
    searchQuery: destinationSearchText,
  });

  // Effective destination
  const effectiveDestination = useMemo<SelectedDestination | null>(() => {
    if (customDestination) return customDestination;
    if (facility && typeof facility.latitude === 'number' && typeof facility.longitude === 'number') {
      return {
        id: facility.id,
        name: facility.name,
        address: facility.address,
        phone: facility.phone,
        latitude: facility.latitude,
        longitude: facility.longitude,
        emergencyAvailable: facility.emergencyAvailable,
      };
    }
    return null;
  }, [customDestination, facility]);

  // Route calculation
  const routeOptions = useMemo(() => ({
    customOrigin: customOrigin ? { latitude: customOrigin.latitude, longitude: customOrigin.longitude } : null,
    customDestination: effectiveDestination ? { latitude: effectiveDestination.latitude, longitude: effectiveDestination.longitude, name: effectiveDestination.name, address: effectiveDestination.address } : null,
  }), [customOrigin, effectiveDestination]);

  const {
    routes: availableRoutes,
    isLoading: isRouteLoading,
    isFallback,
    refetch: refetchRoute,
  } = useMapRoute(facility ?? null, location ? currentLocation : null, routeOptions);

  useEffect(() => {
    if (permissionState === 'prompt') refreshLocation();
  }, [permissionState, refreshLocation]);

  // Navigation State Machine
  const [navigationMode, setNavigationMode] = useState<NavigationMode>('preview');
  const [selectedRouteId, setSelectedRouteId] = useState<string>('route-recommended');
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);
  const [isMobilePanelExpanded, setIsMobilePanelExpanded] = useState<boolean>(false);
  const [recenterCounter, setRecenterCounter] = useState<number>(0);
  const mobilePanelDragRef = useRef<{ pointerId: number; startY: number; moved: boolean } | null>(null);
  const ignoreMobilePanelClickRef = useRef(false);

  const handleMobilePanelPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (event.currentTarget.tagName !== 'BUTTON' && (event.target as HTMLElement).closest('button')) return;

    mobilePanelDragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleMobilePanelPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = mobilePanelDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const deltaY = event.clientY - drag.startY;
    if (Math.abs(deltaY) < 10) return;

    drag.moved = true;
    setIsMobilePanelExpanded(deltaY < 0);
  };

  const handleMobilePanelPointerEnd = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = mobilePanelDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    mobilePanelDragRef.current = null;
    if (drag.moved) {
      ignoreMobilePanelClickRef.current = true;
      window.setTimeout(() => {
        ignoreMobilePanelClickRef.current = false;
      }, 0);
    }
  };

  const toggleMobilePanel = () => {
    if (ignoreMobilePanelClickRef.current) {
      ignoreMobilePanelClickRef.current = false;
      return;
    }
    setIsMobilePanelExpanded((prev) => !prev);
  };

  const activeRoute = useMemo(() => {
    return availableRoutes.find((r) => r.id === selectedRouteId) || availableRoutes[0] || null;
  }, [availableRoutes, selectedRouteId]);

  // External TomTom navigation URL
  const externalDirectionsUrl = useMemo(() => {
    if (!effectiveDestination) return '';
    return `https://www.tomtom.com/en_us/navigation/?destination=${effectiveDestination.latitude},${effectiveDestination.longitude}`;
  }, [effectiveDestination]);

  const alternativeRoutes = useMemo(() => {
    return availableRoutes.filter((r) => r.id !== activeRoute?.id);
  }, [availableRoutes, activeRoute]);

  const currentInstruction = useMemo(() => {
    if (!activeRoute || !activeRoute.instructions.length) return null;
    return activeRoute.instructions[currentStepIndex] || activeRoute.instructions[0];
  }, [activeRoute, currentStepIndex]);

  const nextInstruction = useMemo(() => {
    if (!activeRoute) return undefined;
    return activeRoute.instructions[currentStepIndex + 1];
  }, [activeRoute, currentStepIndex]);

  const [sessionStartTime] = useState(() => Date.now());

  const etaClockTime = useMemo(() => {
    if (!activeRoute?.durationSeconds) return null;
    const arrivalDate = new Date(sessionStartTime + Math.round(activeRoute.durationSeconds / 60) * 60 * 1000);
    return arrivalDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }, [activeRoute, sessionStartTime]);

  // Search places through the TomTom-backed backend.
  const searchPlaces = useCallback(async (query: string) => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setPlacesSearchResults([]);
      return;
    }
    setIsSearchingPlaces(true);
    try {
      const places = await mapsApi.placeSearch(trimmed);
      const mapped = places.flatMap((p) => {
        if (!p.location?.latitude || !p.location?.longitude) return [];
        return [{
          id: p.id,
          name: p.displayName,
          address: p.formattedAddress,
          latitude: p.location.latitude,
          longitude: p.location.longitude,
        }];
      });
      setPlacesSearchResults(mapped);
    } catch {
      setPlacesSearchResults([]);
    } finally {
      setIsSearchingPlaces(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (destinationSearchText.trim().length >= 2) {
        void searchPlaces(destinationSearchText);
      } else {
        setPlacesSearchResults([]);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [destinationSearchText, searchPlaces]);

  // Geocode custom origin address
  const handleApplyOriginAddress = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    const query = originInput.trim();
    if (!query) return;
    setIsGeocodingOrigin(true);
    setOriginGeocodeError(null);
    try {
      const geocoded = await mapsApi.geocode(query);
      setCustomOrigin({
        latitude: geocoded.latitude,
        longitude: geocoded.longitude,
        label: geocoded.formattedAddress,
      });
      setIsEditingOrigin(false);
      setOriginInput('');
    } catch {
      setOriginGeocodeError('We could not find this place. Check the address and try again.');
    } finally {
      setIsGeocodingOrigin(false);
    }
  };

  const handleUseGpsOrigin = () => {
    setCustomOrigin(null);
    setIsEditingOrigin(false);
    refreshLocation();
  };

  const handleSelectFacilityDestination = (fac: Facility) => {
    setCustomDestination(null);
    setIsSearchOpen(false);
    navigate(`/route/${fac.id}${isEmergency ? '?emergency=true' : ''}`);
  };

  const handleSelectCustomDestination = (dest: { id: string; name: string; address?: string; latitude: number; longitude: number }) => {
    setCustomDestination({
      id: dest.id,
      name: dest.name,
      address: dest.address,
      latitude: dest.latitude,
      longitude: dest.longitude,
      emergencyAvailable: false,
    });
    setIsSearchOpen(false);
  };

  const handleSwapOriginDestination = () => {
    if (!effectiveDestination || !originCoords) return;
    const oldDest = { ...effectiveDestination };
    const oldOriginLabel = customOrigin?.label ?? currentLocation.label;

    setCustomDestination({
      name: oldOriginLabel,
      address: oldOriginLabel,
      latitude: originCoords.latitude,
      longitude: originCoords.longitude,
    });
    setCustomOrigin({
      latitude: oldDest.latitude,
      longitude: oldDest.longitude,
      label: oldDest.name,
    });
  };

  // Handlers for Navigation Steps
  const handleStartNavigation = () => {
    setCurrentStepIndex(0);
    setNavigationMode('navigating');
  };

  const handleEndNavigation = () => {
    setNavigationMode('preview');
    setCurrentStepIndex(0);
  };

  const handleNextStep = () => {
    if (!activeRoute) return;
    if (currentStepIndex + 1 >= activeRoute.instructions.length) {
      setNavigationMode('arrived');
    } else {
      setCurrentStepIndex((prev) => prev + 1);
    }
  };

  const handleRecenter = () => {
    setRecenterCounter((prev) => prev + 1);
  };

  const handleCallFacility = () => {
    const phone = effectiveDestination?.phone || facility?.phone;
    if (phone) {
      window.location.href = `tel:${phone.replace(/[^0-9+]/g, '')}`;
    }
  };

  const handleBack = () => {
    if (navigationMode === 'navigating') {
      handleEndNavigation();
    } else if (isEmergency) {
      navigate('/sos');
    } else if (facility) {
      navigate(`/facility/${facility.id}`);
    } else {
      navigate('/search');
    }
  };

  // Prepare a synthesized Facility model for RouteSummary
  const displayFacility: Facility | null = useMemo(() => {
    if (facility) return facility;
    if (effectiveDestination) {
      return {
        id: effectiveDestination.id ?? 'custom-destination',
        name: effectiveDestination.name,
        type: 'Hospital',
        category: 'general',
        address: effectiveDestination.address ?? 'Address verified',
        phone: effectiveDestination.phone ?? '',
        openStatus: 'Destination Verified',
        isOpen: true,
        emergencyAvailable: Boolean(effectiveDestination.emergencyAvailable),
        latitude: effectiveDestination.latitude,
        longitude: effectiveDestination.longitude,
        distance: activeRoute?.distance ?? '',
        estimatedTime: activeRoute?.duration ?? '',
        verified: true,
        capabilities: [],
        lastUpdated: 'Live Navigation',
      };
    }
    return null;
  }, [facility, effectiveDestination, activeRoute]);

  const activeOriginLabel = customOrigin?.label ?? currentLocation.label ?? 'Current Location';

  return (
    <div className="relative flex-1 flex flex-col min-h-0 h-[calc(100dvh-4.5rem)] overflow-hidden bg-[#070709] text-zinc-100">
      <h1 className="sr-only">Route Navigation</h1>
      {/* ========================================================
          TOP DIRECTION CONTROLS BAR (When in preview mode)
          ======================================================== */}
      {navigationMode === 'preview' && (
        <div className="absolute top-3 left-3 right-3 sm:top-4 sm:left-4 sm:right-auto sm:max-w-xl z-40 flex flex-wrap items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Back"
            className="flex items-center gap-1.5 bg-[#0b0b0f]/90 backdrop-blur-md border border-white/10 text-zinc-200 text-xs font-semibold px-3 py-2 rounded-xl shadow-lg hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">
              {isEmergency ? 'Emergency Flow' : 'Back'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsSearchOpen(true)}
            className="flex items-center gap-2 bg-[#0b0b0f]/90 backdrop-blur-md border border-white/10 text-zinc-100 text-xs font-medium px-3.5 py-2 rounded-xl shadow-lg hover:bg-white/[0.08] transition-colors cursor-pointer min-w-0"
          >
            <Search className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            <span className="truncate max-w-[140px] sm:max-w-[200px] font-semibold">
              {effectiveDestination?.name ?? 'Search Destination'}
            </span>
            <span className="text-[11px] text-zinc-400 font-normal">Change</span>
          </button>

          {effectiveDestination && originCoords && (
            <button
              type="button"
              onClick={handleSwapOriginDestination}
              title="Swap start and end places"
              aria-label="Swap start and end places"
              className="p-2 bg-[#0b0b0f]/90 backdrop-blur-md border border-white/10 text-zinc-300 rounded-xl shadow-lg hover:bg-white/[0.08] transition cursor-pointer"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
            </button>
          )}

          {externalDirectionsUrl && (
            <a
              href={externalDirectionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 bg-[#0b0b0f]/90 backdrop-blur-md border border-white/10 text-rose-300 text-xs font-semibold px-3 py-2 rounded-xl shadow-lg hover:bg-white/[0.08] transition-colors ml-auto sm:ml-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Open Maps</span>
            </a>
          )}
        </div>
      )}

      {/* ========================================================
          FULL MAP VIEW LAYER
          ======================================================== */}
      <div className="absolute inset-0 z-0">
        <MapView
          center={effectiveDestination ? { latitude: effectiveDestination.latitude, longitude: effectiveDestination.longitude } : originCoords ? { latitude: originCoords.latitude, longitude: originCoords.longitude } : undefined}
          userLocation={customOrigin ? { latitude: customOrigin.latitude, longitude: customOrigin.longitude, label: customOrigin.label, accuracy: 'high' } : currentLocation}
          destination={effectiveDestination ? {
            latitude: effectiveDestination.latitude,
            longitude: effectiveDestination.longitude,
            name: effectiveDestination.name,
            address: effectiveDestination.address,
            isEmergency: isEmergency || Boolean(effectiveDestination.emergencyAvailable),
          } : undefined}
          activeRoute={activeRoute}
          alternativeRoutes={navigationMode === 'preview' ? alternativeRoutes : []}
          onSelectRoute={setSelectedRouteId}
          isNavigating={navigationMode === 'navigating'}
          currentStepIndex={currentStepIndex}
          interactive={true}
          onRecenter={handleRecenter}
          recenterTrigger={recenterCounter}
          styles={darkMapStyle}
          options={{ styles: darkMapStyle }}
          className="w-full h-full"
        />
      </div>

      {/* Route Calculation Floating Spinner */}
      {isRouteLoading && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-40 bg-[#0b0b0f]/95 backdrop-blur-md border border-white/15 px-4 py-2 rounded-full shadow-lg flex items-center gap-2">
          <div className="w-4 h-4 border-2 border-rose-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-xs font-semibold text-zinc-200">Finding a driving route…</span>
        </div>
      )}

      {/* ========================================================
          ACTIVE NAVIGATION MODE: TOP TURN INSTRUCTION BANNER
          ======================================================== */}
      {navigationMode === 'navigating' && currentInstruction && effectiveDestination && (
        <div className="absolute top-3 inset-x-3 sm:top-4 sm:inset-x-auto sm:left-4 sm:right-auto sm:w-[440px] z-40 pointer-events-auto">
          <NavigationInstruction
            currentInstruction={currentInstruction}
            nextInstruction={nextInstruction}
            destinationName={effectiveDestination.name}
            isEmergency={isEmergency}
          />
        </div>
      )}

      {/* ========================================================
          ACTIVE NAVIGATION MODE: BOTTOM CONTROLS BAR
          ======================================================== */}
      {navigationMode === 'navigating' && effectiveDestination && (
        <div className="absolute bottom-3 inset-x-3 sm:bottom-4 sm:inset-x-auto sm:left-4 sm:right-auto sm:w-[440px] z-40 pointer-events-auto">
          <NavigationControls
            remainingTime={currentInstruction?.remainingTime || activeRoute?.duration || 'Calculating'}
            remainingDistance={currentInstruction?.remainingDistance || activeRoute?.distance || 'Calculating'}
            etaTime={etaClockTime ?? 'Calculating'}
            facilityName={effectiveDestination.name}
            facilityPhone={effectiveDestination.phone || facility?.phone || ''}
            currentStepIndex={currentStepIndex}
            totalSteps={activeRoute?.instructions.length || 1}
            onNextStep={handleNextStep}
            onRecenter={handleRecenter}
            onCallFacility={handleCallFacility}
            onEndNavigation={handleEndNavigation}
            isEmergency={isEmergency}
          />
        </div>
      )}

      {/* ========================================================
          ROUTE PREVIEW MODE: DESKTOP & TABLET TWO-PANE SIDEBAR
          ======================================================== */}
      {navigationMode === 'preview' && (
        <div className="hidden md:flex absolute top-16 left-4 bottom-4 w-[420px] z-30 flex-col bg-[#0b0b0f]/95 backdrop-blur-2xl border border-white/10 rounded-2xl shadow-2xl overflow-hidden pointer-events-auto">
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {isFallback && activeRoute && (
              <div className="p-3.5 bg-amber-500/10 border border-amber-500/25 rounded-xl text-xs text-amber-200 space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-amber-300">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Estimated route</span>
                </div>
                <p className="text-[11px] text-amber-200/80 leading-relaxed">
                  Route estimated along direct arterial paths. For live turn-by-turn traffic navigation, open in external maps.
                </p>
                <div className="flex items-center gap-2 pt-1">
                  {externalDirectionsUrl && (
                    <a
                      href={externalDirectionsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-200 underline"
                    >
                      Open in Maps <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => void refetchRoute()}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300 hover:text-white ml-auto cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" /> Retry Route
                  </button>
                </div>
              </div>
            )}

            {!hasRealOrigin && (
              <div className="p-4 bg-white/[0.03] border border-white/10 rounded-xl text-xs text-zinc-200 space-y-3">
                <div className="flex items-start gap-2">
                  <Compass className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <span className="font-bold text-white block">Add your starting place</span>
                    <p className="text-[11px] text-zinc-400 leading-relaxed">
                      Enable GPS access or enter an address to calculate driving directions.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    icon={<LocateFixed className="w-3.5 h-3.5" />}
                    onClick={refreshLocation}
                  >
                    Enable GPS Location
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    icon={<MapPin className="w-3.5 h-3.5" />}
                    onClick={() => setIsEditingOrigin(true)}
                  >
                    Enter Starting Address
                  </Button>
                </div>
              </div>
            )}

            {isEditingOrigin && (
              <form onSubmit={handleApplyOriginAddress} className="p-3.5 bg-white/[0.04] border border-white/10 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Set starting place</span>
                  <button
                    type="button"
                    aria-label="Close starting place editor"
                    onClick={() => setIsEditingOrigin(false)}
                    className="text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    aria-label="Starting place"
                    value={originInput}
                    onChange={(e) => setOriginInput(e.target.value)}
                    placeholder="Enter a starting place, like MI Road, Jaipur…"
                    className="flex-1 h-9 px-3 text-xs bg-white/[0.04] border border-white/10 rounded-lg text-zinc-100 placeholder-zinc-400 focus:outline-none focus:border-rose-500/60"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={!originInput.trim() || isGeocodingOrigin}
                  >
                    {isGeocodingOrigin ? 'Locating...' : 'Set'}
                  </Button>
                </div>
                {originGeocodeError && (
                  <p className="text-[11px] text-rose-400 font-medium">{originGeocodeError}</p>
                )}
                {customOrigin && (
                  <button
                    type="button"
                    onClick={handleUseGpsOrigin}
                    className="text-[11px] text-rose-400 hover:underline font-semibold cursor-pointer"
                  >
                    Switch back to GPS location
                  </button>
                )}
              </form>
            )}

            <div className="p-3.5 bg-white/[0.03] border border-white/10 rounded-xl text-xs space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <div className="w-2.5 h-2.5 rounded-full bg-sky-400 mt-1 shrink-0" />
                  <div className="min-w-0">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 block">Start place</span>
                    <p className="font-semibold text-zinc-200 truncate">{activeOriginLabel}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditingOrigin(true)}
                  className="text-[11px] font-semibold text-rose-400 hover:text-rose-300 shrink-0 cursor-pointer"
                >
                  Change
                </button>
              </div>

              <div className="border-l-2 border-dashed border-white/15 ml-1 h-2" />

              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <div className="w-2.5 h-2.5 rounded-full bg-rose-500 mt-1 shrink-0" />
                  <div className="min-w-0">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 block">End place</span>
                    <p className="font-bold text-white truncate">
                      {effectiveDestination?.name ?? 'No destination selected'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSearchOpen(true)}
                  className="text-[11px] font-semibold text-rose-400 hover:text-rose-300 shrink-0 cursor-pointer"
                >
                  Search
                </button>
              </div>
            </div>

            {displayFacility && activeRoute && (
              <RouteSummary
                facility={displayFacility}
                selectedRoute={activeRoute}
                isEmergency={isEmergency}
                currentLocationName={activeOriginLabel}
                onStartNavigation={handleStartNavigation}
                onCallFacility={handleCallFacility}
              />
            )}

            {availableRoutes.length > 1 && (
              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-400">
                    Route Options
                  </span>
                  <span className="text-[11px] text-zinc-400 flex items-center gap-1">
                    <Layers className="w-3 h-3 text-rose-400" />
                    {availableRoutes.length} options available
                  </span>
                </div>

                <div className="space-y-2" role="radiogroup" aria-label="Route choices">
                  {availableRoutes.map((route) => (
                    <RouteOption
                      key={route.id}
                      route={route}
                      isSelected={selectedRouteId === route.id}
                      onSelect={() => setSelectedRouteId(route.id)}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {navigationMode === 'preview' && (
        <div className="md:hidden absolute bottom-0 inset-x-0 z-30 pointer-events-auto bg-[#0b0b0f]/95 backdrop-blur-2xl border-t border-white/10 rounded-t-2xl shadow-2xl transition-all duration-300">
          <button
            type="button"
            aria-expanded={isMobilePanelExpanded}
            aria-controls="mobile-route-details"
            onClick={toggleMobilePanel}
            onPointerDown={handleMobilePanelPointerDown}
            onPointerMove={handleMobilePanelPointerMove}
            onPointerUp={handleMobilePanelPointerEnd}
            onPointerCancel={handleMobilePanelPointerEnd}
            className="flex w-full items-center justify-between px-4 py-3 border-b border-white/10 cursor-grab active:cursor-grabbing touch-none select-none"
          >
            <span className="w-8 h-1 rounded-full bg-white/20" />
            <div className="text-[11px] font-semibold text-zinc-400 flex items-center gap-1">
              <span>{isMobilePanelExpanded ? 'Hide route details' : 'Route details'}</span>
              {isMobilePanelExpanded ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
            </div>
          </button>

          <div
            id="mobile-route-details"
            className={`p-4 space-y-4 max-h-[72vh] overflow-y-auto ${
              isMobilePanelExpanded ? 'block' : 'hidden'
            }`}
          >
            {isFallback && activeRoute && (
              <div className="p-2.5 bg-amber-500/10 border border-amber-500/25 rounded-lg text-xs text-amber-200">
                <p className="font-semibold">Estimated route</p>
                <p className="text-[11px] text-amber-200/80">
                  Estimated road distance and time.
                </p>
              </div>
            )}

            {!hasRealOrigin && (
              <div className="p-3 bg-white/[0.03] border border-white/10 rounded-xl text-xs space-y-2">
                <p className="font-bold text-white">Add a place to get driving directions</p>
                <div className="flex gap-2">
                  <Button variant="primary" size="sm" onClick={refreshLocation}>
                    Enable GPS
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setIsEditingOrigin(true)}>
                    Enter Address
                  </Button>
                </div>
              </div>
            )}

            {displayFacility && activeRoute && (
              <RouteSummary
                facility={displayFacility}
                selectedRoute={activeRoute}
                isEmergency={isEmergency}
                currentLocationName={activeOriginLabel}
                onStartNavigation={handleStartNavigation}
                onCallFacility={handleCallFacility}
              />
            )}

            {availableRoutes.length > 1 && (
              <div className="space-y-2 pt-1 border-t border-white/10">
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-400 block">
                  Select Route
                </span>
                <div className="space-y-2" role="radiogroup" aria-label="Route choices">
                  {availableRoutes.map((route) => (
                    <RouteOption
                      key={route.id}
                      route={route}
                      isSelected={selectedRouteId === route.id}
                      onSelect={() => setSelectedRouteId(route.id)}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {!isMobilePanelExpanded && (
            <div
              className="p-3.5 flex items-center justify-between gap-3 cursor-grab active:cursor-grabbing touch-none select-none"
              onPointerDown={handleMobilePanelPointerDown}
              onPointerMove={handleMobilePanelPointerMove}
              onPointerUp={handleMobilePanelPointerEnd}
              onPointerCancel={handleMobilePanelPointerEnd}
            >
              <div className="min-w-0">
                <p className="font-bold text-white text-sm truncate max-w-[180px]">
                  {effectiveDestination?.name ?? 'Choose a destination'}
                </p>
                <p className="text-xs text-zinc-400">
                  {activeRoute
                    ? <>{activeRoute.duration} &bull; {activeRoute.distance}</>
                    : !hasRealOrigin
                      ? 'Set your starting place'
                      : 'Calculating your route...'}
                </p>
              </div>
              {effectiveDestination && activeRoute ? (
                <Button
                  variant={isEmergency ? 'emergency' : 'primary'}
                  size="md"
                  onClick={handleStartNavigation}
                  className="font-bold shrink-0"
                >
                  Start
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => setIsMobilePanelExpanded(true)}
                  className="font-bold shrink-0"
                >
                  {!hasRealOrigin ? 'Set pickup' : 'Details'}
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      {isSearchOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 pointer-events-auto">
          <div className="bg-[#0c0c10]/95 rounded-2xl shadow-2xl border border-white/10 w-full max-w-lg max-h-[88vh] flex flex-col overflow-hidden text-zinc-100">
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <div>
                <h2 className="font-bold text-white text-base">Find a place</h2>
                <p className="text-xs text-zinc-400">Search for hospitals, clinics, or emergency locations.</p>
              </div>
              <button
                type="button"
                aria-label="Close destination search"
                onClick={() => setIsSearchOpen(false)}
                className="p-2 rounded-xl border border-white/10 bg-white/[0.04] text-zinc-400 hover:text-white hover:bg-white/[0.08] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 border-b border-white/10 space-y-3">
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 pointer-events-none" />
                <input
                  type="text"
                  aria-label="Search hospitals, clinics, or places"
                  value={destinationSearchText}
                  onChange={(e) => setDestinationSearchText(e.target.value)}
                  placeholder="Search hospitals, clinics, or places…"
                  autoFocus
                  className="w-full h-11 pl-10 pr-10 text-sm bg-white/[0.04] border border-white/10 rounded-xl text-zinc-100 placeholder-zinc-400 focus:outline-none focus:border-rose-500/60 transition"
                />
                {destinationSearchText && (
                  <button
                    type="button"
                    aria-label="Clear destination search"
                    onClick={() => setDestinationSearchText('')}
                    className="absolute right-3 p-1 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {placesSearchResults.length > 0 && (
                <div className="space-y-2">
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-400 block">
                    Map Search Results
                  </span>
                  <div className="space-y-1.5">
                    {placesSearchResults.map((place) => (
                      <button
                        key={place.id}
                        type="button"
                        onClick={() => handleSelectCustomDestination(place)}
                        className="w-full p-3 rounded-xl border border-white/10 bg-white/[0.02] hover:border-rose-500/35 hover:bg-white/[0.05] text-left transition flex items-start gap-3 cursor-pointer"
                      >
                        <MapPin className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-white text-xs sm:text-sm truncate">{place.name}</p>
                          <p className="text-[11px] text-zinc-400 truncate">{place.address}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchingFacilities.length > 0 && (
                <div className="space-y-2">
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-400 block">
                    {destinationSearchText ? 'Matching Facilities' : 'Verified Facilities'}
                  </span>
                  <div className="space-y-1.5">
                    {matchingFacilities.slice(0, 6).map((fac) => (
                      <button
                        key={fac.id}
                        type="button"
                        onClick={() => handleSelectFacilityDestination(fac)}
                        className="w-full p-3 rounded-xl border border-white/10 bg-white/[0.02] hover:border-emerald-500/35 hover:bg-white/[0.05] text-left transition flex items-start justify-between gap-3 cursor-pointer"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <Building2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="font-bold text-white text-xs sm:text-sm truncate">{fac.name}</p>
                            <p className="text-[11px] text-zinc-400 truncate">{fac.address}</p>
                            <div className="flex items-center gap-1.5 mt-1">
                              {fac.emergencyAvailable && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-rose-300 bg-rose-500/15 px-1.5 py-0.5 rounded">
                                  <Flame className="w-2.5 h-2.5" /> Emergency
                                </span>
                              )}
                              {fac.verified && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-emerald-300 bg-emerald-500/15 px-1.5 py-0.5 rounded">
                                  <CheckCircle2 className="w-2.5 h-2.5" /> Verified
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        {fac.distance && (
                          <span className="text-xs font-mono font-semibold text-zinc-300 shrink-0 self-center">
                            {fac.distance}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {!destinationSearchText && (nearbyFacilities.data?.items?.length ?? 0) > 0 && (
                <div className="space-y-2">
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-400 block">
                    Nearby Emergency Facilities
                  </span>
                  <div className="space-y-1.5">
                    {nearbyFacilities.data?.items.slice(0, 5).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectFacilityDestination({
                          id: item.id,
                          name: item.name,
                          type: item.type ?? 'Hospital',
                          category: 'emergency',
                          address: item.address ?? item.city ?? '',
                          phone: item.phone ?? '',
                          openStatus: 'Nearby Emergency',
                          isOpen: true,
                          emergencyAvailable: item.emergencyAvailability === 'AVAILABLE',
                          latitude: item.latitude,
                          longitude: item.longitude,
                          distance: `${(item.distanceMeters / 1000).toFixed(1)} km`,
                          estimatedTime: '',
                          verified: item.verificationStatus === 'VERIFIED',
                          capabilities: item.capabilities,
                          lastUpdated: 'Live',
                        })}
                        className="w-full p-3 rounded-xl border border-white/10 bg-white/[0.02] hover:border-rose-500/35 hover:bg-white/[0.05] text-left transition flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-white text-xs truncate">{item.name}</p>
                          <p className="text-[11px] text-zinc-400 truncate">{item.address || item.city}</p>
                        </div>
                        <span className="text-xs font-mono font-bold text-rose-400 shrink-0">
                          {(item.distanceMeters / 1000).toFixed(1)} km
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {isSearchingPlaces && (
                <div className="py-6 text-center text-xs text-zinc-400 flex items-center justify-center gap-2">
                  <div className="w-3.5 h-3.5 border-2 border-rose-500 border-t-transparent rounded-full animate-spin" />
                  <span>Searching for places…</span>
                </div>
              )}
            </div>

            <div className="p-3 border-t border-white/10 bg-zinc-950/80 flex justify-end">
              <Button variant="secondary" size="sm" onClick={() => setIsSearchOpen(false)}>
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {navigationMode === 'arrived' && displayFacility && (
        <div className="absolute inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
          <ArrivalState
            facility={displayFacility}
            isEmergency={isEmergency}
            onViewFacility={() => navigate(`/user/hospitals/${displayFacility.id}`)}
            onEndTrip={() => navigate('/user/dashboard')}
          />
        </div>
      )}
    </div>
  );
};
