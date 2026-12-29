import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, Minus, Plus } from 'lucide-react';
import type { MapViewProps } from '../../types/route';
import { DEFAULT_JAIPUR_COORDINATES } from '../../types/maps';

const tomTomApiKey = (import.meta.env.VITE_TOMTOM_API_KEY as string | undefined)?.trim();
const hasTomTomKey = Boolean(tomTomApiKey && tomTomApiKey !== 'YOUR_TOMTOM_API_KEY');

const isValidCoordinate = (c?: { latitude?: number | null; longitude?: number | null } | null): c is { latitude: number; longitude: number } =>
  Boolean(
    c &&
    typeof c.latitude === 'number' &&
    typeof c.longitude === 'number' &&
    Number.isFinite(c.latitude) &&
    Number.isFinite(c.longitude) &&
    (c.latitude !== 0 || c.longitude !== 0)
  );

type MovingAmbulanceMarker = {
  marker: L.Marker;
  target: L.LatLng;
  animationFrame: number | null;
};

const createAmbulanceIcon = () =>
  L.divIcon({
    className: 'custom-marker-leaflet-icon custom-ambulance-leaflet-icon',
    html: `
      <div style="width: 44px; height: 44px; display: flex; align-items: center; justify-content: center;">
        <div style="width: 30px; height: 30px; border-radius: 10px; background: linear-gradient(135deg, #e11d48, #f43f5e); display: flex; align-items: center; justify-content: center; border: 2px solid #ffffff; box-shadow: 0 8px 16px rgba(225, 29, 72, 0.5);">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M10 17h4V5H2v12h3m9 0h4l3 3v-7h-7v4z"/>
            <circle cx="7" cy="17" r="2"/>
            <circle cx="17" cy="17" r="2"/>
          </svg>
        </div>
      </div>
    `,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  });

export const LeafletMapView = ({
  center,
  zoom = 13,
  mapLayer = 'street',
  userLocation,
  destination,
  markers = [],
  activeRoute,
  alternativeRoutes = [],
  onSelectRoute,
  onRecenter,
  recenterTrigger,
  onMapClick,
  onMapDragEnd,
  autoFitBounds = true,
  interactive = true,
  showZoomControls = true,
  scrollWheelZoom = true,
  isNavigating = false,
  className = '',
}: MapViewProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const ambulanceMarkersLayerRef = useRef<L.LayerGroup | null>(null);
  const ambulanceMarkersRef = useRef(new Map<string, MovingAmbulanceMarker>());
  const mapVisibleRef = useRef(true);
  const documentVisibleRef = useRef(true);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const baseLayersRef = useRef<{ street: L.TileLayer | null; satellite: L.TileLayer | null }>({
    street: null,
    satellite: null,
  });

  const fallbackCenter = useMemo(
    () => (isValidCoordinate(center) ? center : undefined)
      ?? (isValidCoordinate(userLocation) ? { latitude: userLocation.latitude, longitude: userLocation.longitude } : undefined)
      ?? (isValidCoordinate(destination) ? { latitude: destination.latitude, longitude: destination.longitude } : undefined)
      ?? DEFAULT_JAIPUR_COORDINATES,
    [center, userLocation, destination],
  );
  const fallbackLatitude = fallbackCenter.latitude;
  const fallbackLongitude = fallbackCenter.longitude;
  const initialViewRef = useRef({ latitude: fallbackLatitude, longitude: fallbackLongitude, zoom });

  const [mapReady, setMapReady] = useState(false);
  const lastFittedKeyRef = useRef<string>('');
  const onSelectRouteRef = useRef(onSelectRoute);
  useEffect(() => {
    onSelectRouteRef.current = onSelectRoute;
  }, [onSelectRoute]);

  const settleAmbulanceMarkers = useCallback(() => {
    for (const entry of ambulanceMarkersRef.current.values()) {
      if (entry.animationFrame !== null) {
        window.cancelAnimationFrame(entry.animationFrame);
        entry.animationFrame = null;
      }
      entry.marker.setLatLng(entry.target);
    }
  }, []);

  // Initialize Leaflet Map instance
  useEffect(() => {
    const ambulanceMarkers = ambulanceMarkersRef.current;
    if (!containerRef.current) return;
    documentVisibleRef.current = document.visibilityState === 'visible';
    const handleVisibilityChange = () => {
      documentVisibleRef.current = document.visibilityState === 'visible';
      if (!documentVisibleRef.current) settleAmbulanceMarkers();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    const visibilityObserver =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(([entry]) => {
            mapVisibleRef.current = Boolean(entry?.isIntersecting);
            if (!mapVisibleRef.current) settleAmbulanceMarkers();
          });
    if (visibilityObserver) visibilityObserver.observe(containerRef.current);

    if (!mapRef.current) {
      const map = L.map(containerRef.current, {
        center: [initialViewRef.current.latitude, initialViewRef.current.longitude],
        zoom: initialViewRef.current.zoom,
        zoomControl: false,
        scrollWheelZoom: false,
        attributionControl: true,
      });

      const tomTomTileUrl = hasTomTomKey
        ? `https://api.tomtom.com/map/1/tile/basic/night/{z}/{x}/{y}.png?key=${encodeURIComponent(tomTomApiKey ?? '')}&tileSize=512&view=IN&language=en-US`
        : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
      const fallbackLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors',
      });
      const satelliteLayer = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          maxZoom: 19,
          attribution: 'Tiles &copy; Esri',
        },
      );
      const tileLayer = L.tileLayer(tomTomTileUrl, hasTomTomKey
        ? {
            maxZoom: 20,
            tileSize: 512,
            zoomOffset: -1,
            attribution: '&copy; TomTom',
          }
        : {
            maxZoom: 19,
            attribution: '&copy; OpenStreetMap contributors',
          });
      let tileErrorCount = 0;
      const fallbackToOpenStreetMap = () => {
        tileErrorCount += 1;
        if (tileErrorCount < 4) return;
        tileLayer.off('tileerror', fallbackToOpenStreetMap);
        if (map.hasLayer(tileLayer)) {
          tileLayer.remove();
          fallbackLayer.addTo(map);
        }
        baseLayersRef.current.street = fallbackLayer;
      };

      if (hasTomTomKey) tileLayer.on('tileerror', fallbackToOpenStreetMap);
      tileLayer.addTo(map);
      baseLayersRef.current = { street: tileLayer, satellite: satelliteLayer };

      markersLayerRef.current = L.layerGroup().addTo(map);
      ambulanceMarkersLayerRef.current = L.layerGroup().addTo(map);
      routeLayerRef.current = L.layerGroup().addTo(map);

      mapRef.current = map;
      setMapReady(true);
    }

    return () => {
      visibilityObserver?.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      for (const entry of ambulanceMarkers.values()) {
        if (entry.animationFrame !== null) window.cancelAnimationFrame(entry.animationFrame);
      }
      ambulanceMarkers.clear();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markersLayerRef.current = null;
        ambulanceMarkersLayerRef.current = null;
        routeLayerRef.current = null;
        baseLayersRef.current = { street: null, satellite: null };
      }
    };
  }, [settleAmbulanceMarkers]);

  useEffect(() => {
    const map = mapRef.current;
    const layers = baseLayersRef.current;
    const selectedLayer = mapLayer === 'satellite' ? layers.satellite : layers.street;
    if (!map || !mapReady || !selectedLayer) return;

    Object.values(layers).forEach((layer) => {
      if (layer && layer !== selectedLayer && map.hasLayer(layer)) map.removeLayer(layer);
    });
    if (!map.hasLayer(selectedLayer)) selectedLayer.addTo(map);
  }, [mapLayer, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (scrollWheelZoom) map.scrollWheelZoom.enable();
    else map.scrollWheelZoom.disable();
  }, [scrollWheelZoom, mapReady]);

  // Keep Leaflet viewport synced when animated/modal containers resize
  useEffect(() => {
    const container = containerRef.current;
    const map = mapRef.current;
    if (!container || !map || !mapReady) return;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        map.invalidateSize({ animate: false });
      });
    });
    observer.observe(container);
    // Also trigger once right after initial paint for framer-motion/modal transitions
    const timer = window.setTimeout(() => map.invalidateSize({ animate: false }), 200);
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [mapReady]);

  // Update center when center prop changes (only when not showing a multi-point route/bounds)
  const hasRouteGeometry = Boolean(
    activeRoute?.mapPath?.length ||
    activeRoute?.polylinePoints?.length ||
    (isValidCoordinate(userLocation) && isValidCoordinate(destination)),
  );
  useEffect(() => {
    if (!mapRef.current || !mapReady || (autoFitBounds && hasRouteGeometry)) return;
    mapRef.current.setView([fallbackLatitude, fallbackLongitude], mapRef.current.getZoom(), { animate: true });
  }, [fallbackLatitude, fallbackLongitude, mapReady, autoFitBounds, hasRouteGeometry]);

  useEffect(() => {
    if (!mapRef.current || !mapReady) return;
    mapRef.current.setZoom(zoom, { animate: true });
  }, [mapReady, zoom]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !onMapClick) return;
    const handleMapClick = (event: L.LeafletMouseEvent) => {
      onMapClick({ latitude: event.latlng.lat, longitude: event.latlng.lng });
    };
    map.on('click', handleMapClick);
    return () => { map.off('click', handleMapClick); };
  }, [mapReady, onMapClick]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !onMapDragEnd) return;
    const handleMapDragEnd = () => {
      const location = map.getCenter();
      onMapDragEnd({ latitude: location.lat, longitude: location.lng });
    };
    map.on('dragend', handleMapDragEnd);
    return () => { map.off('dragend', handleMapDragEnd); };
  }, [mapReady, onMapDragEnd]);

  // Recenter helper
  const recenter = useCallback(() => {
    onRecenter?.();
    if (!mapRef.current) return;
    const target = isValidCoordinate(userLocation) ? userLocation : fallbackCenter;
    mapRef.current.setView([target.latitude, target.longitude], 15, { animate: true });
  }, [onRecenter, userLocation, fallbackCenter]);

  const previousRecenterTriggerRef = useRef<number | undefined>(recenterTrigger);
  useEffect(() => {
    if (recenterTrigger === undefined || previousRecenterTriggerRef.current === recenterTrigger) return;
    previousRecenterTriggerRef.current = recenterTrigger;
    recenter();
  }, [recenter, recenterTrigger]);

  // Zoom control helpers
  const changeZoom = useCallback((delta: number) => {
    if (!mapRef.current) return;
    mapRef.current.setZoom(mapRef.current.getZoom() + delta);
  }, []);

  // Render Markers and Polylines
  useEffect(() => {
    const map = mapRef.current;
    const markersLayer = markersLayerRef.current;
    const routeLayer = routeLayerRef.current;
    if (!map || !markersLayer || !routeLayer || !mapReady) return;

    markersLayer.clearLayers();
    routeLayer.clearLayers();

    const bounds = L.latLngBounds([]);

    // 1. User Location Marker (Pulsing Blue Ring)
    if (isValidCoordinate(userLocation)) {
      const userLatLng = L.latLng(userLocation.latitude, userLocation.longitude);
      bounds.extend(userLatLng);

      const userIcon = L.divIcon({
        className: 'custom-user-leaflet-icon',
        html: `
          <div style="position: relative; width: 24px; height: 24px; display: flex; align-items: center; justify-content: center; transform: translate(-50%, -50%);">
            <span style="position: absolute; width: 36px; height: 36px; border-radius: 9999px; background: rgba(59, 130, 246, 0.25); animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;"></span>
            <span style="position: absolute; width: 24px; height: 24px; border-radius: 9999px; background: rgba(96, 165, 250, 0.3); border: 1px solid rgba(96, 165, 250, 0.5);"></span>
            <div style="position: relative; width: 14px; height: 14px; border-radius: 9999px; background: #2563eb; border: 2px solid #ffffff; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.5);"></div>
          </div>
        `,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });

      L.marker(userLatLng, { icon: userIcon, title: 'Your Location' }).addTo(markersLayer);
    }

    // 2. Map Markers (Ambulances, Hospitals, Default)
    for (const item of markers) {
      if (item.type === 'AMBULANCE') {
        if (isValidCoordinate(item)) bounds.extend(L.latLng(item.latitude, item.longitude));
        continue;
      }
      if (isValidCoordinate(item)) {
        const itemLatLng = L.latLng(item.latitude, item.longitude);
        bounds.extend(itemLatLng);

        const isAmb = item.id === 'me' || item.title.toLowerCase().includes('ambulance') || item.title.toLowerCase().includes('rj-');
        const isHosp = item.type === 'HOSPITAL' || item.title.toLowerCase().includes('hospital') || item.title.toLowerCase().includes('clinic');

        let markerHtml: string;
        if (isAmb) {
          markerHtml = `
            <div style="display: flex; flex-direction: column; align-items: center; transform: translate(-50%, -100%); cursor: pointer;">
              <div style="background: rgba(9, 9, 11, 0.95); color: #ffffff; padding: 2px 8px; border-radius: 9999px; font-size: 10px; font-weight: 700; border: 1px solid rgba(244, 63, 94, 0.4); box-shadow: 0 4px 10px rgba(0,0,0,0.5); white-space: nowrap; margin-bottom: 2px;">
                🚨 ${item.title || 'Ambulance'}
              </div>
              <div style="width: 34px; height: 34px; border-radius: 12px; background: linear-gradient(135deg, #e11d48, #f43f5e); display: flex; align-items: center; justify-content: center; border: 2px solid #ffffff; box-shadow: 0 8px 16px rgba(225, 29, 72, 0.5);">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M10 17h4V5H2v12h3m9 0h4l3 3v-7h-7v4z"/>
                  <circle cx="7" cy="17" r="2"/>
                  <circle cx="17" cy="17" r="2"/>
                </svg>
              </div>
              <div style="width: 0; height: 0; border-left: 5px solid transparent; border-right: 5px solid transparent; border-top: 6px solid #e11d48; margin-top: -1px;"></div>
            </div>
          `;
        } else if (isHosp) {
          markerHtml = `
            <div style="display: flex; flex-direction: column; align-items: center; transform: translate(-50%, -100%); cursor: pointer;">
              <div style="background: rgba(9, 9, 11, 0.95); color: #ffffff; padding: 3px 8px; border-radius: 8px; font-size: 11px; font-weight: 700; border: 1px solid rgba(16, 185, 129, 0.4); box-shadow: 0 4px 10px rgba(0,0,0,0.5); white-space: nowrap; margin-bottom: 2px;">
                🏥 ${item.title}
              </div>
              <div style="width: 32px; height: 32px; border-radius: 12px; background: linear-gradient(135deg, #059669, #10b981); display: flex; align-items: center; justify-content: center; border: 2px solid #ffffff; box-shadow: 0 8px 16px rgba(16, 185, 129, 0.5);">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M12 4v16m-8-8h16"/>
                </svg>
              </div>
              <div style="width: 0; height: 0; border-left: 5px solid transparent; border-right: 5px solid transparent; border-top: 6px solid #059669; margin-top: -1px;"></div>
            </div>
          `;
        } else {
          markerHtml = `
            <div style="display: flex; flex-direction: column; align-items: center; transform: translate(-50%, -100%); cursor: pointer;">
              <div style="background: rgba(9, 9, 11, 0.9); color: #ffffff; padding: 2px 6px; border-radius: 9999px; font-size: 10px; font-weight: 600; border: 1px solid rgba(255,255,255,0.2); white-space: nowrap; margin-bottom: 2px;">
                📍 ${item.title}
              </div>
              <div style="width: 24px; height: 24px; border-radius: 9999px; background: #e11d48; display: flex; align-items: center; justify-content: center; border: 2px solid #ffffff;">
                <div style="width: 6px; height: 6px; border-radius: 9999px; background: white;"></div>
              </div>
            </div>
          `;
        }

        const icon = L.divIcon({
          className: 'custom-marker-leaflet-icon',
          html: markerHtml,
          iconSize: [36, 48],
          iconAnchor: [18, 48],
        });

        const m = L.marker(itemLatLng, { icon, title: item.title });
        if (item.onClick) {
          m.on('click', item.onClick);
        }
        m.addTo(markersLayer);
      }
    }

    // 3. Destination Marker (Patient Pickup vs Hospital)
    if (isValidCoordinate(destination)) {
      const destLatLng = L.latLng(destination.latitude, destination.longitude);
      bounds.extend(destLatLng);

      const isPickupDest = Boolean(destination.isEmergency);
      const destHtml = isPickupDest
        ? `
          <div style="display: flex; flex-direction: column; align-items: center; transform: translate(-50%, -100%); cursor: pointer;">
            <div style="background: rgba(9, 9, 11, 0.95); color: #ffffff; padding: 3px 8px; border-radius: 8px; font-size: 11px; font-weight: 700; border: 1px solid rgba(244, 63, 94, 0.5); box-shadow: 0 4px 10px rgba(0,0,0,0.5); white-space: nowrap; margin-bottom: 2px;">
              📍 ${destination.name}
            </div>
            <div style="width: 32px; height: 32px; border-radius: 9999px; background: linear-gradient(135deg, #e11d48, #f43f5e); display: flex; align-items: center; justify-content: center; border: 2px solid #ffffff; box-shadow: 0 8px 16px rgba(244, 63, 94, 0.5);">
              <div style="width: 10px; height: 10px; border-radius: 9999px; background: #ffffff;"></div>
            </div>
            <div style="width: 0; height: 0; border-left: 5px solid transparent; border-right: 5px solid transparent; border-top: 6px solid #e11d48; margin-top: -1px;"></div>
          </div>
        `
        : `
          <div style="display: flex; flex-direction: column; align-items: center; transform: translate(-50%, -100%); cursor: pointer;">
            <div style="background: rgba(9, 9, 11, 0.95); color: #ffffff; padding: 3px 8px; border-radius: 8px; font-size: 11px; font-weight: 700; border: 1px solid rgba(16, 185, 129, 0.4); box-shadow: 0 4px 10px rgba(0,0,0,0.5); white-space: nowrap; margin-bottom: 2px;">
              🏥 ${destination.name}
            </div>
            <div style="width: 32px; height: 32px; border-radius: 12px; background: linear-gradient(135deg, #059669, #10b981); display: flex; align-items: center; justify-content: center; border: 2px solid #ffffff; box-shadow: 0 8px 16px rgba(16, 185, 129, 0.5);">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 4v16m-8-8h16"/>
              </svg>
            </div>
            <div style="width: 0; height: 0; border-left: 5px solid transparent; border-right: 5px solid transparent; border-top: 6px solid #059669; margin-top: -1px;"></div>
          </div>
        `;

      const destIcon = L.divIcon({
        className: 'custom-dest-leaflet-icon',
        html: destHtml,
        iconSize: [36, 48],
        iconAnchor: [18, 48],
      });

      L.marker(destLatLng, { icon: destIcon, title: destination.name }).addTo(markersLayer);
    }

    // 4. Primary Active Route Polyline (support both mapPath and polylinePoints)
    const primaryPoints = activeRoute?.mapPath?.length
      ? activeRoute.mapPath
      : activeRoute?.polylinePoints;
    if (primaryPoints && primaryPoints.length > 0) {
      const latLngs = primaryPoints
        .filter((p) => isValidCoordinate(p))
        .map((p) => L.latLng(p.latitude, p.longitude));

      if (latLngs.length > 0) {
        latLngs.forEach((p) => bounds.extend(p));

        // Layer 1: Aura
        L.polyline(latLngs, {
          color: 'rgba(244, 63, 94, 0.35)',
          weight: 10,
          opacity: 0.8,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(routeLayer);

        // Layer 2: Core Crimson Emergency Route
        L.polyline(latLngs, {
          color: '#f43f5e',
          weight: 4,
          opacity: 1,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(routeLayer);
      }
    } else if (isValidCoordinate(userLocation) && isValidCoordinate(destination)) {
      // Fallback straight-line emergency path if no intermediate polyline
      const direct = [
        L.latLng(userLocation.latitude, userLocation.longitude),
        L.latLng(destination.latitude, destination.longitude),
      ];
      L.polyline(direct, {
        color: '#f43f5e',
        weight: 3,
        opacity: 0.85,
        dashArray: '8, 8',
      }).addTo(routeLayer);
    }

    // 5. Alternative Routes (traffic-colored & clickable to select)
    for (const alt of alternativeRoutes) {
      const altSource = alt.mapPath?.length ? alt.mapPath : alt.polylinePoints;
      if (altSource && altSource.length > 0) {
        const altPoints = altSource
          .filter((p) => isValidCoordinate(p))
          .map((p) => L.latLng(p.latitude, p.longitude));
        if (altPoints.length > 0) {
          const altColor = alt.trafficCondition === 'heavy'
            ? '#f59e0b'
            : alt.trafficCondition === 'moderate'
              ? '#eab308'
              : '#38bdf8';
          const altLine = L.polyline(altPoints, {
            color: altColor,
            weight: 4,
            opacity: 0.75,
            dashArray: '6, 6',
          }).addTo(routeLayer);
          altLine.on('click', () => onSelectRouteRef.current?.(alt.id));
        }
      }
    }

    // Auto-fit bounds if multiple points exist (and fit once when a new route arrives even in navigation mode)
    const routeSignature = `${activeRoute?.id ?? 'none'}:${primaryPoints?.length ?? 0}:${destination?.latitude ?? ''}:${destination?.longitude ?? ''}:${markers.length}`;
    const isNewRoute = routeSignature !== lastFittedKeyRef.current;
    if (autoFitBounds && bounds.isValid() && bounds.getNorthEast() && (!isNavigating || isNewRoute)) {
      lastFittedKeyRef.current = routeSignature;
      map.invalidateSize({ animate: false });
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 16 });
    }
  }, [markers, userLocation, destination, activeRoute, alternativeRoutes, mapReady, isNavigating, autoFitBounds]);

  useEffect(() => {
    const map = mapRef.current;
    const ambulanceLayer = ambulanceMarkersLayerRef.current;
    if (!map || !ambulanceLayer || !mapReady) return;

    const activeIds = new Set<string>();
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    for (const item of markers) {
      if (item.type !== 'AMBULANCE' || !isValidCoordinate(item)) continue;

      activeIds.add(item.id);
      const target = L.latLng(item.latitude, item.longitude);
      const details = item.subtitle ? `${item.title}: ${item.subtitle}` : item.title;
      const entry = ambulanceMarkersRef.current.get(item.id);

      if (!entry) {
        const marker = L.marker(target, {
          icon: createAmbulanceIcon(),
          riseOnHover: true,
          zIndexOffset: 1000,
          title: details,
          keyboard: true,
        });
        if (item.onClick) marker.on('click', item.onClick);
        marker.addTo(ambulanceLayer);
        marker.getElement()?.setAttribute('aria-label', details);
        ambulanceMarkersRef.current.set(item.id, { marker, target, animationFrame: null });
        continue;
      }

      entry.marker.options.title = details;
      const element = entry.marker.getElement();
      if (element) {
        element.title = details;
        element.setAttribute('aria-label', details);
      }
      entry.marker.off('click');
      if (item.onClick) entry.marker.on('click', item.onClick);

      if (map.distance(entry.target, target) < 0.5) continue;

      if (entry.animationFrame !== null) {
        window.cancelAnimationFrame(entry.animationFrame);
        entry.animationFrame = null;
      }

      const start = entry.marker.getLatLng();
      entry.target = target;
      if (
        reducedMotion ||
        !mapVisibleRef.current ||
        !documentVisibleRef.current ||
        map.distance(start, target) > 1000
      ) {
        entry.marker.setLatLng(target);
        continue;
      }

      const startedAt = performance.now();
      const duration = 900;
      const animate = (now: number) => {
        if (!mapVisibleRef.current || !documentVisibleRef.current) {
          entry.marker.setLatLng(target);
          entry.animationFrame = null;
          return;
        }

        const progress = Math.min((now - startedAt) / duration, 1);
        const easedProgress = 1 - (1 - progress) ** 3;
        entry.marker.setLatLng([
          start.lat + (target.lat - start.lat) * easedProgress,
          start.lng + (target.lng - start.lng) * easedProgress,
        ]);

        if (progress < 1) {
          entry.animationFrame = window.requestAnimationFrame(animate);
        } else {
          entry.animationFrame = null;
          entry.marker.setLatLng(target);
        }
      };
      entry.animationFrame = window.requestAnimationFrame(animate);
    }

    for (const [id, entry] of ambulanceMarkersRef.current) {
      if (activeIds.has(id)) continue;
      if (entry.animationFrame !== null) window.cancelAnimationFrame(entry.animationFrame);
      entry.marker.remove();
      ambulanceMarkersRef.current.delete(id);
    }
  }, [markers, mapReady]);

  return (
    <div className={`resq-map relative w-full h-full min-h-[300px] overflow-hidden bg-[#070709] select-none ${className}`}>
      {/* Leaflet container */}
      <div ref={containerRef} className="absolute inset-0 w-full h-full z-0" />

      {/* Map Control Buttons */}
      {interactive && (
        <div className="absolute right-3.5 top-3.5 z-20 flex flex-col gap-2">
          {/* Recenter */}
          <button
            type="button"
            aria-label="Move map to my location"
            onClick={recenter}
            className="rounded-2xl bg-zinc-950/85 hover:bg-zinc-900 text-zinc-200 p-2.5 shadow-xl border border-white/10 backdrop-blur-md transition-all active:scale-95 cursor-pointer"
            title="Show my location"
          >
            <LocateFixed className="h-4 w-4 text-rose-500" />
          </button>

          {showZoomControls && (
            <div className="flex flex-col rounded-2xl bg-zinc-950/85 shadow-xl border border-white/10 backdrop-blur-md overflow-hidden divide-y divide-white/10">
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => changeZoom(1)}
                className="p-2.5 hover:bg-white/[0.08] text-zinc-300 transition-colors cursor-pointer"
              >
                <Plus className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => changeZoom(-1)}
                className="p-2.5 hover:bg-white/[0.08] text-zinc-300 transition-colors cursor-pointer"
              >
                <Minus className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Alternative Routes Selector */}
      {alternativeRoutes.length > 0 && !isNavigating && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-wrap max-w-[92%] items-center justify-center gap-2 rounded-2xl bg-zinc-950/90 backdrop-blur-md px-3.5 py-2 shadow-2xl border border-white/10 text-xs text-white">
          <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Routes:</span>
          {activeRoute && (
            <span className="font-bold text-rose-300 px-2.5 py-0.5 rounded-lg bg-rose-500/20 border border-rose-500/30 truncate max-w-[200px]">
              {activeRoute.viaRoute && activeRoute.viaRoute !== 'TomTom route' ? activeRoute.viaRoute : (activeRoute.name || 'Fastest')} ({activeRoute.duration})
            </span>
          )}
          {alternativeRoutes.map((route) => (
            <button
              key={route.id}
              type="button"
              onClick={() => onSelectRoute?.(route.id)}
              className="font-medium text-zinc-300 hover:text-white px-2 py-0.5 rounded-lg hover:bg-white/[0.06] transition cursor-pointer truncate max-w-[200px]"
            >
              {route.viaRoute && route.viaRoute !== 'TomTom route' ? route.viaRoute : route.name} ({route.duration})
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
