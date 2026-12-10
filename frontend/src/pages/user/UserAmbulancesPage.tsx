import { ShieldCheck, Clock, AlertTriangle, Ambulance, Phone, Activity, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ROUTES } from '../../routes/routePaths';
import { userApi } from '../../services/userApi';

export const UserAmbulancesPage = () => {
  const ambulancesQuery = useQuery({
    queryKey: ['user', 'ambulances'],
    queryFn: userApi.ambulances,
    refetchInterval: 30_000,
  });

  const ambulances = ambulancesQuery.data?.items ?? [];

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6 font-sans">
      {/* ── Header Banner ─────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs font-mono mb-2">
            <Ambulance className="h-3.5 w-3.5 text-rose-400" />
            <span>Emergency ambulances</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-light text-zinc-100 tracking-tight">
            Active ambulance units
          </h1>
        </div>

        <Link
          to={ROUTES.USER.EMERGENCY}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-rose-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-rose-950/60 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer shrink-0"
        >
          <AlertTriangle className="h-4 w-4 animate-pulse" />
          <span>Ask for emergency help</span>
        </Link>
      </div>

      {/* ── Content ───────────────────────────────────────────────────── */}
      {ambulancesQuery.isLoading ? (
        <div className="py-16 text-center text-sm font-mono text-zinc-400 space-y-3">
          <RefreshCw className="h-6 w-6 animate-spin text-rose-400 mx-auto" />
          <p>Loading active ambulances…</p>
        </div>
      ) : ambulancesQuery.isError ? (
        <div className="bg-white/[0.02] border border-rose-500/30 rounded-2xl p-8 text-center space-y-4">
          <p className="text-sm text-rose-200">Could not load active ambulance units.</p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void ambulancesQuery.refetch()}
              className="px-4 py-2 rounded-xl border border-white/15 bg-white/[0.05] hover:bg-white/[0.1] text-xs font-semibold text-white cursor-pointer"
            >
              Retry
            </button>
            <a
              href="tel:108"
              className="inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl px-4 py-2 text-xs font-bold"
            >
              <Phone className="h-3.5 w-3.5" />
              <span>Call 108</span>
            </a>
          </div>
        </div>
      ) : ambulances.length === 0 ? (
        <div className="bg-white/[0.02] backdrop-blur-xl border border-white/10 rounded-2xl p-12 text-center space-y-4">
          <div className="bg-rose-500/10 text-rose-400 p-4 rounded-2xl border border-rose-500/20 inline-flex">
            <Ambulance className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-light text-zinc-100">No verified ambulances are currently active</h2>
          <p className="text-xs text-zinc-400 max-w-md mx-auto">
            You can still submit an emergency SOS request or call 108 / 112 directly for immediate dispatch.
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <Link
              to={ROUTES.USER.EMERGENCY}
              className="inline-flex items-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-700 px-5 py-2.5 text-xs font-bold text-white"
            >
              Request Emergency SOS
            </Link>
            <a
              href="tel:108"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] hover:bg-white/[0.1] px-4 py-2.5 text-xs font-semibold text-zinc-100"
            >
              <Phone className="h-3.5 w-3.5" />
              <span>Call 108</span>
            </a>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-3">
          {ambulances.map((unit) => (
            <div
              key={unit.id}
              className="bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-6 hover:border-white/20 hover:bg-white/[0.05] transition-all space-y-5 shadow-2xl flex flex-col justify-between group"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-rose-300 bg-rose-500/10 px-2.5 py-1 rounded-full border border-rose-500/20">
                    {unit.ambulanceType}
                  </span>
                  <span
                    className={`text-xs px-2.5 py-0.5 rounded-full font-mono flex items-center gap-1.5 border ${
                      unit.isAvailable
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                        : 'bg-amber-500/10 text-amber-300 border-amber-500/20'
                    }`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>{unit.isAvailable ? 'Available' : unit.currentStatus.replaceAll('_', ' ')}</span>
                  </span>
                </div>

                <div>
                  <h2 className="text-base font-semibold text-zinc-100 tracking-tight group-hover:text-rose-200 transition-colors">
                    {unit.vehicleNumber}
                  </h2>
                  <p className="text-xs text-zinc-400 mt-1 flex items-center gap-1.5">
                    <Activity className="h-3.5 w-3.5 text-rose-400/80 shrink-0" />
                    <span>{unit.serviceArea || 'Active regional coverage'}</span>
                  </p>
                </div>

                {unit.capabilities.length > 0 && (
                  <div className="pt-3 border-t border-white/5 space-y-2">
                    <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">Equipment:</p>
                    <div className="flex flex-wrap gap-1.5">
                      {unit.capabilities.map((cap, ci) => (
                        <span
                          key={ci}
                          className="bg-white/[0.04] text-zinc-300 border border-white/5 text-xs px-2.5 py-1 rounded-lg font-mono"
                        >
                          {cap}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 text-xs text-zinc-400 font-mono">
                  <Clock className="h-3.5 w-3.5 text-rose-400" />
                  <span>
                    {unit.locationUpdatedAt
                      ? `Updated ${new Date(unit.locationUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                      : 'Verified unit'}
                  </span>
                </div>

                <Link
                  to={ROUTES.USER.EMERGENCY}
                  className="inline-flex items-center gap-1.5 bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-rose-600 text-white rounded-xl px-4 py-2 text-xs font-bold shadow-lg shadow-rose-950/40 hover:scale-[1.02] active:scale-[0.98] transition cursor-pointer"
                >
                  <span>Request SOS</span>
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
