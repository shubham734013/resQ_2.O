import { useQuery } from '@tanstack/react-query';
import { ambulanceDriverApi } from '../../services/ambulanceDriverApi';
import { useAuth } from '../../context/AuthContext';
import { Phone, FileText, Truck, Building2, UserCheck } from 'lucide-react';

export const DriverProfilePage = () => {
  const { user } = useAuth();
  const profile = useQuery({
    queryKey: ['ambulance-driver', 'profile'],
    queryFn: ambulanceDriverApi.getProfile,
  });
  const status = useQuery({
    queryKey: ['ambulance-driver', 'status'],
    queryFn: ambulanceDriverApi.getStatus,
  });

  const p = profile.data;
  const fullName = p?.fullName || user?.name || '—';
  const initials = fullName === '—'
    ? 'DR'
    : fullName
        .split(' ')
        .filter(Boolean)
        .map((w: string) => w[0])
        .slice(0, 2)
        .join('')
        .toUpperCase() || 'DR';
  const licenseStatus = p?.licenseVerificationStatus || status.data?.licenseVerificationStatus || 'PENDING';
  const accountStatus = p?.accountStatus || status.data?.accountStatus || 'PENDING';

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto w-full space-y-6 font-sans">
      {/* Header */}
      <div>
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs font-mono mb-2">
          <UserCheck className="h-3.5 w-3.5" />
          <span>Driver details</span>
        </div>
        <h1 className="text-2xl md:text-3xl font-light text-zinc-100 tracking-tight">Driver profile</h1>
      </div>

      {/* Credentials Card */}
      <div className="bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-6 sm:p-8 space-y-6 shadow-xl">
        {/* Avatar and Identity */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="bg-rose-500/10 text-rose-300 border border-rose-500/20 text-xl font-bold p-5 rounded-2xl inline-flex items-center justify-center shrink-0 w-16 h-16 shadow-lg shadow-rose-950/40">
            {initials}
          </div>
          <div className="space-y-1.5 flex-1 min-w-0">
            <h2 className="text-xl font-semibold text-zinc-100 tracking-tight truncate">{fullName}</h2>
            <p className="text-xs font-mono text-zinc-400 truncate">{p?.email || user?.email || '—'}</p>
            
            {/* Verification Badges */}
            <div className="pt-2 flex flex-wrap items-center gap-2.5">
              <span
                className={`px-3 py-1 rounded-full text-xs font-mono flex items-center gap-2 border ${
                  licenseStatus === 'VERIFIED'
                    ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20'
                    : 'bg-amber-500/10 text-amber-300 border-amber-500/20'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${licenseStatus === 'VERIFIED' ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                License: {licenseStatus}
              </span>
              <span
                className={`px-3 py-1 rounded-full text-xs font-mono flex items-center gap-2 border ${
                  accountStatus === 'ACTIVE'
                    ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20'
                    : 'bg-zinc-500/10 text-zinc-300 border-white/10'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${accountStatus === 'ACTIVE' ? 'bg-emerald-400' : 'bg-zinc-400'}`} />
                Account: {accountStatus}
              </span>
            </div>
          </div>
        </div>

        {/* 2-Column Key-Value Grid */}
        <div className="border-t border-white/10 pt-6 grid gap-4 sm:grid-cols-2">
          <div className="p-4 rounded-xl border border-white/5 bg-white/[0.02] flex items-start gap-3">
            <div className="p-2 rounded-lg bg-white/[0.04] text-zinc-400">
              <Phone className="h-4 w-4" />
            </div>
            <div>
              <p className="text-zinc-400 text-xs font-mono">Phone</p>
              <p className="mt-1 text-zinc-100 font-medium text-sm">{p?.phone || user?.phone || '—'}</p>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-white/5 bg-white/[0.02] flex items-start gap-3">
            <div className="p-2 rounded-lg bg-white/[0.04] text-zinc-400">
              <FileText className="h-4 w-4" />
            </div>
            <div>
              <p className="text-zinc-400 text-xs font-mono">License number</p>
              <p className="mt-1 text-zinc-100 font-medium text-sm font-mono">{p?.licenseNumber || user?.licenseNumber || '—'}</p>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-white/5 bg-white/[0.02] flex items-start gap-3">
            <div className="p-2 rounded-lg bg-white/[0.04] text-zinc-400">
              <Building2 className="h-4 w-4" />
            </div>
            <div>
              <p className="text-zinc-400 text-xs font-mono">Company</p>
              <p className="mt-1 text-zinc-100 font-medium text-sm">{user?.providerName || '—'}</p>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-white/5 bg-white/[0.02] flex items-start gap-3">
            <div className="p-2 rounded-lg bg-white/[0.04] text-zinc-400">
              <Truck className="h-4 w-4" />
            </div>
            <div>
              <p className="text-zinc-400 text-xs font-mono">Ambulance number</p>
              <p className="mt-1 text-rose-300 font-medium text-sm font-mono">{status.data?.assignedAmbulance?.registrationNumber || user?.assignedAmbulanceVehicleNumber || 'Unassigned'}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
