import type { GoogleMapStyleItem } from '../components/map/darkMapStyle';
import type { UserLocation } from './facility';
import type { MapCoordinate } from './maps';

export type TrafficCondition = 'light' | 'moderate' | 'heavy' | 'unknown';

export type ManeuverType = 'straight' | 'turn-right' | 'turn-left' | 'slight-right' | 'slight-left' | 'u-turn' | 'arrive';

export interface NavigationInstruction {
  id: string;
  stepNumber: number;
  maneuver: ManeuverType;
  instruction: string;
  streetName: string;
  distanceToNext: string;
  remainingTime: string;
  remainingDistance: string;
}

export interface RouteCoordinate { x: number; y: number; latitude?: number; longitude?: number; }

export interface RouteOptionItem {
  id: string;
  name: string;
  distance: string;
  duration: string;
  durationSeconds: number;
  trafficCondition: TrafficCondition;
  summary: string;
  viaRoute: string;
  isRecommended: boolean;
  polylinePoints: RouteCoordinate[];
  mapPath?: MapCoordinate[];
  instructions: NavigationInstruction[];
}

export type NavigationMode = 'preview' | 'navigating' | 'arrived' | 'unavailable';

export interface MapMarker {
  id: string;
  latitude: number;
  longitude: number;
  title: string;
  subtitle?: string;
  isEmergency?: boolean;
  isSelected?: boolean;
  type?: 'USER' | 'AMBULANCE' | 'HOSPITAL' | 'DEFAULT';
  metadata?: {
    emergencyStatus?: string;
    vehiclePlate?: string;
    isAvailable?: boolean;
    hospitalType?: string;
    badgeText?: string;
    subtitle?: string;
    heading?: number;
    rating?: number;
    address?: string;
  };
  onClick?: () => void;
}

export interface MapViewProps {
  center?: { latitude: number; longitude: number };
  zoom?: number;
  mapLayer?: 'street' | 'satellite';
  userLocation?: UserLocation;
  destination?: { latitude: number; longitude: number; name: string; address?: string; isEmergency?: boolean };
  markers?: MapMarker[];
  activeRoute?: RouteOptionItem | null;
  alternativeRoutes?: RouteOptionItem[];
  onSelectRoute?: (routeId: string) => void;
  interactive?: boolean;
  showZoomControls?: boolean;
  scrollWheelZoom?: boolean;
  isNavigating?: boolean;
  currentStepIndex?: number;
  onRecenter?: () => void;
  recenterTrigger?: number;
  onMapClick?: (location: { latitude: number; longitude: number }) => void;
  onMapDragEnd?: (location: { latitude: number; longitude: number }) => void;
  autoFitBounds?: boolean;
  className?: string;
  styles?: GoogleMapStyleItem[];
  options?: Record<string, unknown>;
}
