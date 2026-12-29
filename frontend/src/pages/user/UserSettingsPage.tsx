import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Shield, HeartHandshake, CheckCircle2, Accessibility, ArrowRight, ShieldOff, Trash2 } from 'lucide-react';
import { userApi, type UserPreferences } from '../../services/userApi';
import { useAuth } from '../../context/AuthContext';
import { ROUTES } from '../../routes/routePaths';

const DEFAULT_USER_PREFS: UserPreferences = {
  language: 'en',
  textSize: 'normal',
  highContrast: false,
  reducedMotion: false,
  simplifiedMode: false,
  locationSharingEnabled: false,
  medicalSharingEnabled: false,
  smsAlertsEnabled: false,
  pushAlertsEnabled: false,
};

export const UserSettingsPage = () => {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [saved, setSaved] = useState(false);
  const [consentNotice, setConsentNotice] = useState('');
  const [erasureError, setErasureError] = useState('');

  const prefsQuery = useQuery({
    queryKey: ['user', 'preferences'],
    queryFn: userApi.getPreferences,
  });

  const [draft, setDraft] = useState<UserPreferences | null>(null);
  const prefs = draft ?? prefsQuery.data ?? DEFAULT_USER_PREFS;
  const setPrefs = (next: UserPreferences | ((prev: UserPreferences) => UserPreferences)) => {
    setDraft((prev) => {
      const current = prev ?? prefsQuery.data ?? DEFAULT_USER_PREFS;
      return typeof next === 'function' ? next(current) : next;
    });
  };

  const withdrawMutation = useMutation({
    mutationFn: userApi.withdrawConsent,
    onSuccess: async () => {
      setConsentNotice('Consent withdrawn. All active sharing toggles and share tokens have been revoked.');
      await qc.invalidateQueries({ queryKey: ['user', 'preferences'] });
    },
  });

  const eraseMutation = useMutation({
    mutationFn: userApi.eraseAccount,
    onSuccess: async () => {
      await logout();
      navigate(ROUTES.PUBLIC.HOME, { replace: true });
    },
    onError: (err) => {
      setErasureError(err instanceof Error ? err.message : 'Account could not be deleted.');
    },
  });

  const saveMutation = useMutation({
    mutationFn: (next: UserPreferences) => userApi.updatePreferences(next),
    onSuccess: async () => {
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
      await qc.invalidateQueries({ queryKey: ['user', 'preferences'] });
    },
  });

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto w-full space-y-6 font-sans">
      <div>
        <h1 className="text-2xl font-light text-zinc-100">Account, Accessibility & Privacy Settings</h1>
        <p className="text-xs text-zinc-400 mt-1">All preferences are persisted to your account and applied across emergency workflows.</p>
      </div>

      {saved && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex items-center gap-3 text-xs text-emerald-300">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>Your privacy, accessibility, and alert preferences have been saved.</span>
        </div>
      )}

      <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <HeartHandshake className="h-5 w-5 text-rose-400" />
          <div>
            <h2 className="text-sm font-semibold text-white">Trusted Emergency Contacts</h2>
            <p className="text-xs text-zinc-400">Manage MongoDB-backed emergency contacts and primary notification preferences.</p>
          </div>
        </div>
        <Link
          to={ROUTES.USER.EMERGENCY_CONTACTS}
          className="h-10 px-4 rounded-xl bg-white/[0.06] border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5"
        >
          Manage Contacts
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveMutation.mutate(prefs);
        }}
        className="space-y-6"
      >
        <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-zinc-100 font-semibold">
            <Accessibility className="h-5 w-5 text-rose-400" />
            <h2>Accessibility & Language</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-xs text-zinc-300 space-y-1.5">
              <span>Preferred Language</span>
              <select
                value={prefs.language}
                onChange={(e) => setPrefs({ ...prefs, language: e.target.value as 'en' | 'hi' })}
                className="input-dark h-11 w-full px-3 text-sm"
              >
                <option value="en">English</option>
                <option value="hi">हिन्दी (Hindi)</option>
              </select>
            </label>
            <label className="text-xs text-zinc-300 space-y-1.5">
              <span>Text Size</span>
              <select
                value={prefs.textSize}
                onChange={(e) => setPrefs({ ...prefs, textSize: e.target.value as 'normal' | 'large' | 'xlarge' })}
                className="input-dark h-11 w-full px-3 text-sm"
              >
                <option value="normal">Standard</option>
                <option value="large">Large (Elderly-friendly)</option>
                <option value="xlarge">Extra Large</option>
              </select>
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-3 pt-2">
            {[
              { key: 'highContrast', label: 'High-contrast mode' },
              { key: 'reducedMotion', label: 'Reduced motion' },
              { key: 'simplifiedMode', label: 'Simplified emergency UI' },
            ].map((item) => (
              <label key={item.key} className="flex items-center gap-2.5 text-xs text-zinc-200 cursor-pointer p-3 rounded-xl border border-white/10 bg-white/[0.02]">
                <input
                  type="checkbox"
                  checked={Boolean(prefs[item.key as keyof UserPreferences])}
                  onChange={(e) => setPrefs({ ...prefs, [item.key]: e.target.checked })}
                  className="h-4 w-4 accent-rose-600"
                />
                {item.label}
              </label>
            ))}
          </div>
        </div>

        <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-zinc-100 font-semibold">
            <Shield className="h-5 w-5 text-emerald-400" />
            <h2>Privacy & Emergency Sharing</h2>
          </div>
          {[
            { key: 'locationSharingEnabled', label: 'Share live GPS location with assigned ambulance & hospital during active SOS' },
            { key: 'medicalSharingEnabled', label: 'Allow emergency responders to view consent-enabled Medical ID' },
            { key: 'smsAlertsEnabled', label: 'Notify primary emergency contact when SOS is confirmed' },
            { key: 'pushAlertsEnabled', label: 'Enable browser emergency notifications when permitted' },
          ].map((item) => (
            <label key={item.key} className="flex items-center gap-3 text-xs text-zinc-200 cursor-pointer p-3 rounded-xl border border-white/10 bg-white/[0.02]">
              <input
                type="checkbox"
                checked={Boolean(prefs[item.key as keyof UserPreferences])}
                onChange={(e) => setPrefs({ ...prefs, [item.key]: e.target.checked })}
                className="h-4 w-4 accent-rose-600"
              />
              {item.label}
            </label>
          ))}
        </div>

        <button
          type="submit"
          disabled={saveMutation.isPending}
          className="h-12 px-6 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-50"
        >
          {saveMutation.isPending ? 'Saving…' : 'Save Preferences'}
        </button>
      </form>

      {/* DPDP Consent Withdrawal & Right to Erasure */}
      <section className="bg-white/[0.03] border border-rose-500/20 rounded-2xl p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-white">Your Data Rights (DPDP Act, 2023)</h2>
          <p className="text-xs text-zinc-400">
            Withdraw sharing consent at any time or permanently erase your account, Medical ID, family profiles, and uploaded documents. Review our{' '}
            <Link to={ROUTES.PUBLIC.PRIVACY} className="text-rose-300 underline">Privacy Policy</Link>.
          </p>
        </div>

        {consentNotice && (
          <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
            {consentNotice}
          </p>
        )}
        {erasureError && (
          <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            {erasureError}
          </p>
        )}

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={withdrawMutation.isPending}
            onClick={() => {
              setConsentNotice('');
              withdrawMutation.mutate();
            }}
            className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 text-xs font-semibold text-amber-200 hover:bg-amber-500/20 disabled:opacity-50"
          >
            <ShieldOff className="h-4 w-4" />
            {withdrawMutation.isPending ? 'Withdrawing…' : 'Withdraw All Sharing Consent'}
          </button>

          <button
            type="button"
            disabled={eraseMutation.isPending}
            onClick={() => {
              setErasureError('');
              if (window.confirm('Permanently delete your ResQ account and all stored personal/medical data? This cannot be undone.')) {
                eraseMutation.mutate();
              }
            }}
            className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 text-xs font-semibold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
            {eraseMutation.isPending ? 'Deleting Account…' : 'Delete My Account & Data'}
          </button>
        </div>
      </section>
    </div>
  );
};
