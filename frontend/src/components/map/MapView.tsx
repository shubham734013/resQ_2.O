import { lazy, Suspense, useState } from 'react';
import { MapPin } from 'lucide-react';
import type { MapViewProps } from '../../types/route';

const LazyLeafletMapView = lazy(() =>
  import('./LeafletMapView').then((m) => ({ default: m.LeafletMapView })),
);

export const MapView = ({
  deferInteractive = false,
  ...props
}: MapViewProps & { deferInteractive?: boolean }) => {
  const [mapActivated, setMapActivated] = useState(!deferInteractive);

  if (!mapActivated) {
    const markerCount = (props.markers?.length ?? 0) + (props.destination ? 1 : 0);
    return (
      <div
        className={`relative flex flex-col items-center justify-center gap-3 overflow-hidden bg-[#0a0c12] p-6 text-center ${props.className ?? 'h-full w-full min-h-[240px]'}`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        />
        <div className="relative z-10 flex h-11 w-11 items-center justify-center rounded-2xl border border-rose-500/25 bg-rose-500/10 text-rose-300">
          <MapPin className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="relative z-10 space-y-1">
          <p className="text-xs font-semibold text-zinc-100">
            Interactive telemetry map ({markerCount} pinned {markerCount === 1 ? 'location' : 'locations'})
          </p>
          <p className="text-[11px] text-zinc-400">
            Load the interactive map on demand to keep dashboard startup instant.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMapActivated(true)}
          className="relative z-10 inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-zinc-100 transition hover:border-rose-500/40 hover:bg-rose-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 cursor-pointer"
        >
          Load Interactive Map
        </button>
      </div>
    );
  }

  return (
    <Suspense
      fallback={
        <div
          role="status"
          aria-label="Loading interactive map"
          className={`flex items-center justify-center bg-zinc-950 text-xs text-zinc-400 ${props.className ?? 'h-full w-full min-h-[240px]'}`}
        >
          Loading live map…
        </div>
      }
    >
      <LazyLeafletMapView {...props} />
    </Suspense>
  );
};
