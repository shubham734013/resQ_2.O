import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, BellRing } from 'lucide-react';
import { hospitalApi } from '../../services/hospitalApi';

export const HospitalSettingsPage = () => {
  const qc = useQueryClient();
  const [saved, setSaved] = useState(false);

  const settingsQuery = useQuery({
    queryKey: ['hospital', 'settings'],
    queryFn: hospitalApi.getSettings,
  });

  const serverSettings = useMemo(() => {
    const d = settingsQuery.data;
    return {
      audioAlerts: Boolean(d?.audioAlerts ?? true),
      traumaPreAlertNotification: Boolean(d?.traumaPreAlertNotification ?? true),
      autoAcknowledgeNotification: Boolean(d?.autoAcknowledgeNotification ?? false),
      capacityThresholdPercent: Number(d?.capacityThresholdPercent ?? 90),
      escalationMinutes: Number(d?.escalationMinutes ?? 5),
      language: (d?.language === 'hi' ? 'hi' : 'en') as 'en' | 'hi',
      highContrast: Boolean(d?.highContrast ?? false),
      theme: (d?.theme === 'light' ? 'light' : 'dark') as 'dark' | 'light',
      emergencyEntranceLabel: String(d?.emergencyEntranceLabel ?? ''),
    };
  }, [settingsQuery.data]);

  const [draft, setDraft] = useState<Partial<typeof serverSettings>>({});
  const settings = { ...serverSettings, ...draft };
  const setSettings = (next: typeof serverSettings) => setDraft(next);

  const saveMutation = useMutation({
    mutationFn: () => hospitalApi.updateSettings(settings),
    onSuccess: async () => {
      setDraft({});
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
      await qc.invalidateQueries({ queryKey: ['hospital', 'settings'] });
    },
  });

  return (
    <div className="mx-auto w-full max-w-4xl p-4 sm:p-6 lg:p-8 space-y-6 font-sans">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-100">Hospital Command Centre Settings</h1>
        <p className="text-xs text-zinc-400 mt-1">Configure pre-arrival emergency alerts, entrance instructions, and bed capacity warning thresholds</p>
      </div>

      {saved && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 backdrop-blur-xl p-4 flex items-center gap-3 text-xs text-emerald-300 font-mono">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>Hospital settings persisted to server.</span>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveMutation.mutate();
        }}
        className="space-y-6"
      >
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-white/5 pb-3">
            <BellRing className="w-4 h-4 text-rose-400" />
            <h2 className="text-base font-semibold text-zinc-100">Emergency Alerts & Entrance</h2>
          </div>

          <label className="flex items-center gap-3 text-xs text-zinc-200 cursor-pointer">
            <input type="checkbox" checked={settings.audioAlerts} onChange={(e) => setSettings({ ...settings, audioAlerts: e.target.checked })} className="h-4 w-4 accent-rose-600" />
            Play audio alert for incoming emergencies
          </label>
          <label className="flex items-center gap-3 text-xs text-zinc-200 cursor-pointer">
            <input type="checkbox" checked={settings.traumaPreAlertNotification} onChange={(e) => setSettings({ ...settings, traumaPreAlertNotification: e.target.checked })} className="h-4 w-4 accent-rose-600" />
            Prioritize trauma & critical pre-arrival notifications
          </label>
          <label className="flex items-center gap-3 text-xs text-zinc-200 cursor-pointer">
            <input type="checkbox" checked={settings.autoAcknowledgeNotification} onChange={(e) => setSettings({ ...settings, autoAcknowledgeNotification: e.target.checked })} className="h-4 w-4 accent-rose-600" />
            Auto-acknowledge receipt of notification delivery (does not perform clinical triage)
          </label>

          <div className="grid gap-4 sm:grid-cols-2 pt-2">
            <label className="text-xs text-zinc-300 space-y-1.5">
              <span>Emergency Entrance Label</span>
              <input
                type="text"
                placeholder="e.g., Gate 2 — Trauma & Emergency Bay"
                value={settings.emergencyEntranceLabel}
                onChange={(e) => setSettings({ ...settings, emergencyEntranceLabel: e.target.value })}
                className="input-dark h-11 w-full px-3 text-sm"
              />
            </label>
            <label className="text-xs text-zinc-300 space-y-1.5">
              <span>Capacity Warning Threshold (%)</span>
              <input
                type="number"
                min={10}
                max={100}
                value={settings.capacityThresholdPercent}
                onChange={(e) => setSettings({ ...settings, capacityThresholdPercent: Number(e.target.value) })}
                className="input-dark h-11 w-full px-3 text-sm"
              />
            </label>
          </div>
        </div>

        <button
          type="submit"
          disabled={saveMutation.isPending}
          className="min-h-[48px] px-6 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-50"
        >
          {saveMutation.isPending ? 'Saving…' : 'Save Settings'}
        </button>
      </form>
    </div>
  );
};
