import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { HeartPulse, PhoneCall } from 'lucide-react';
import { userApi } from '../../services/userApi';

export const PublicMedicalIdPage = () => {
  const { token } = useParams<{ token: string }>();

  const query = useQuery({
    queryKey: ['public', 'medical-id', token],
    queryFn: () => userApi.publicMedicalId(token!),
    enabled: Boolean(token),
  });

  if (query.isLoading) {
    return (
      <main className="min-h-screen bg-[#070709] text-zinc-100 flex items-center justify-center p-6">
        <p className="text-sm text-zinc-400">Loading emergency Medical ID…</p>
      </main>
    );
  }

  if (query.isError || !query.data) {
    return (
      <main className="min-h-screen bg-[#070709] text-zinc-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white/[0.03] border border-white/10 rounded-2xl p-6 text-center space-y-2">
          <h1 className="text-lg font-semibold text-white">Medical ID Unavailable</h1>
          <p className="text-xs text-zinc-400">This Medical ID link has expired, been revoked, or consent is disabled.</p>
        </div>
      </main>
    );
  }

  const m = query.data;

  return (
    <main className="min-h-screen bg-[#070709] text-zinc-100 p-4 sm:p-8 font-sans">
      <div className="max-w-lg mx-auto bg-white/[0.03] border border-rose-500/30 rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <HeartPulse className="h-6 w-6 text-rose-400" />
            <div>
              <h1 className="text-xl font-semibold text-white">{m.fullName}</h1>
              <p className="text-xs text-amber-300">Self-reported emergency information</p>
            </div>
          </div>
          {m.bloodGroup && (
            <span className="px-3 py-1 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-200 font-bold text-sm">
              {m.bloodGroup}
            </span>
          )}
        </div>

        <div className="space-y-3 text-sm">
          <div className="rounded-xl bg-white/[0.02] border border-white/10 p-3.5">
            <p className="text-xs text-zinc-400">Allergies</p>
            <p className="text-zinc-100 mt-1">{m.allergies.length ? m.allergies.join(', ') : 'None reported'}</p>
          </div>
          <div className="rounded-xl bg-white/[0.02] border border-white/10 p-3.5">
            <p className="text-xs text-zinc-400">Medical Conditions</p>
            <p className="text-zinc-100 mt-1">{m.medicalConditions.length ? m.medicalConditions.join(', ') : 'None reported'}</p>
          </div>
          <div className="rounded-xl bg-white/[0.02] border border-white/10 p-3.5">
            <p className="text-xs text-zinc-400">Current Medications</p>
            <p className="text-zinc-100 mt-1">{m.currentMedications.length ? m.currentMedications.join(', ') : 'None reported'}</p>
          </div>
          {m.emergencyContactPhone && (
            <div className="rounded-xl bg-white/[0.02] border border-white/10 p-3.5 flex items-center justify-between">
              <div>
                <p className="text-xs text-zinc-400">Emergency Contact</p>
                <p className="text-zinc-100 font-medium">{m.emergencyContactName ?? 'Contact'}</p>
              </div>
              <a
                href={`tel:${m.emergencyContactPhone.replace(/[^0-9+]/g, '')}`}
                className="px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <PhoneCall className="h-3.5 w-3.5" />
                Call
              </a>
            </div>
          )}
        </div>
      </div>
    </main>
  );
};
