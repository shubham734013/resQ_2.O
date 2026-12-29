import type { ComponentProps } from 'react';
import { MapPinned } from 'lucide-react';
import { MapView } from '../map/MapView';

type MapMarkers = ComponentProps<typeof MapView>['markers'];

export const MapOperationsView = ({ markers = [] }: { markers?: MapMarkers }) => {
  const center =
    markers.length > 0
      ? { latitude: markers[0].latitude, longitude: markers[0].longitude }
      : { latitude: 20.5937, longitude: 78.9629 };

  return (
    <div className="relative h-[360px] overflow-hidden bg-zinc-950 sm:h-[430px]">
      <MapView
        center={center}
        zoom={markers.length > 0 ? 11 : 5}
        markers={markers}
        interactive
        className="h-full w-full"
      />
      {markers.length === 0 && (
        <div className="absolute left-4 top-4 z-20 max-w-xs rounded-xl border border-white/10 bg-[#0c0c10]/90 p-3.5 shadow-xl backdrop-blur-xl">
          <div className="flex items-start gap-2.5">
            <MapPinned className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <div>
              <p className="text-xs font-semibold text-white">Operations map</p>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                No live hospital or ambulance locations reported yet.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
