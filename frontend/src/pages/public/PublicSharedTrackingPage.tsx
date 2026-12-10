import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Ambulance, Building2, Clock, ShieldCheck } from 'lucide-react';
import { userApi } from '../../services/userApi';

export const PublicSharedTrackingPage = () => {
  const { token } = useParams<{ token: string }>();

  const tracking = useQuery({
    queryKey: ['public', 'track', token],
    queryFn: () => userApi.publicSharedTracking(token!),
    enabled: Boolean(token),
    refetchInterval: 5000,
  });

  if (tracking.isLoading) {
    return (
      <main className="min-h-screen bg-[#070709] text-zinc-100 flex items-center justify-center p-6">
        <p className="text-sm text-zinc-400">Loading shared live tracking…</p>
      </main>
    );
  }

  if (tracking.isError || !tracking.data) {
    return (
      <main className="min-h-screen bg-[#070709] text-zinc-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white/[0.03] border border-white/10 rounded-2xl p-6 text-center space-y-2">
          <h1 className="text-lg font-semibold text-white">Tracking Link Unavailable</h1>
          <p className="text-xs text-zinc-400">
            This live tracking link has expired, been revoked, or is invalid.
          </p>
        </div>
      </main>
    );
  }

  const d = tracking.data;

  return (
    <main className="min-h-screen bg-[#070709] text-zinc-100 p-4 sm:p-8 font-sans">
      <div className="max-w-xl mx-auto bg-white/[0.03] border border-white/10 rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-mono text-rose-300">SHARED LIVE STATUS</p>
            <h1 className="text-xl font-semibold text-white mt-0.5">{d.requestCode}</h1>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-mono">
            <ShieldCheck className="h-3.5 w-3.5" />
            {d.tripStatus ?? d.emergencyStatus}
          </span>
        </div>

        <div className="space-y-3 text-sm">
          <div className="rounded-xl bg-white/[0.02] border border-white/10 p-4 flex items-start gap-3">
            <Building2 className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs text-zinc-400">Destination Hospital</p>
              <p className="font-medium text-white">{d.hospitalName ?? 'Coordinating'}</p>
              {d.hospitalAddress && <p className="text-xs text-zinc-400">{d.hospitalAddress}</p>}
            </div>
          </div>

          <div className="rounded-xl bg-white/[0.02] border border-white/10 p-4 flex items-start gap-3">
            <Ambulance className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs text-zinc-400">Assigned Ambulance</p>
              {d.ambulance ? (
                <>
                  <p className="font-medium text-white">
                    {d.ambulance.vehicleNumber} ({d.ambulance.ambulanceType})
                  </p>
                  {d.ambulance.latitude !== null && d.ambulance.longitude !== null && (
                    <p className="text-xs font-mono text-zinc-400 mt-1">
                      Coords: {d.ambulance.latitude.toFixed(4)}, {d.ambulance.longitude.toFixed(4)}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-xs text-amber-300">Dispatching nearest available ambulance…</p>
              )}
            </div>
          </div>

          <div className="rounded-xl bg-white/[0.02] border border-white/10 p-4 flex items-center justify-between text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4" />
              {typeof d.etaMinutes === 'number' ? `Estimated ETA: ${d.etaMinutes} min` : 'ETA pending route update'}
            </span>
            <span>Expires {new Date(d.expiresAt).toLocaleTimeString()}</span>
          </div>
        </div>
      </div>
    </main>
  );
};
