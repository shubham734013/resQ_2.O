import type { MapViewProps } from '../../types/route';
import { darkMapStyle, type GoogleMapStyleItem } from './darkMapStyle';
import { LeafletMapView } from './LeafletMapView';

export { darkMapStyle, type GoogleMapStyleItem };
export const DARK_MAP_STYLE = darkMapStyle;

export const MapView = (props: MapViewProps) => <LeafletMapView {...props} />;
