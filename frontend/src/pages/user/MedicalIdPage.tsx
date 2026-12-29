import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, HeartPulse, Share2, ShieldOff } from 'lucide-react';
import { userApi } from '../../services/userApi';
import { cacheUserRecord } from '../../services/userOfflineStore';

interface MedicalIdDraft {
  fullName?: string;
  bloodGroup?: string;
  allergies?: string;
  conditions?: string;
  medications?: string;
  contactName?: string;
  contactPhone?: string;
  consentToShare?: boolean;
}

export const MedicalIdPage = () => {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<MedicalIdDraft>({});
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const medQuery = useQuery({
    queryKey: ['user', 'medical-id'],
    queryFn: userApi.getMedicalId,
  });

  useEffect(() => {
    const d = medQuery.data;
    if (!d) return;
    void cacheUserRecord('medical_id', d as unknown as Record<string, unknown>);
  }, [medQuery.data]);

  const fullName = draft.fullName ?? medQuery.data?.fullName ?? '';
  const bloodGroup = draft.bloodGroup ?? medQuery.data?.bloodGroup ?? '';
  const allergies = draft.allergies ?? (medQuery.data?.allergies.join(', ') ?? '');
  const conditions = draft.conditions ?? (medQuery.data?.medicalConditions.join(', ') ?? '');
  const medications = draft.medications ?? (medQuery.data?.currentMedications.join(', ') ?? '');
  const contactName = draft.contactName ?? medQuery.data?.emergencyContactName ?? '';
  const contactPhone = draft.contactPhone ?? medQuery.data?.emergencyContactPhone ?? '';
  const consentToShare = draft.consentToShare ?? medQuery.data?.consentToShare ?? false;

  const setFullName = (value: string) => setDraft((p) => ({ ...p, fullName: value }));
  const setBloodGroup = (value: string) => setDraft((p) => ({ ...p, bloodGroup: value }));
  const setAllergies = (value: string) => setDraft((p) => ({ ...p, allergies: value }));
  const setConditions = (value: string) => setDraft((p) => ({ ...p, conditions: value }));
  const setMedications = (value: string) => setDraft((p) => ({ ...p, medications: value }));
  const setContactName = (value: string) => setDraft((p) => ({ ...p, contactName: value }));
  const setContactPhone = (value: string) => setDraft((p) => ({ ...p, contactPhone: value }));
  const setConsentToShare = (value: boolean) => setDraft((p) => ({ ...p, consentToShare: value }));

  const saveMutation = useMutation({
    mutationFn: () =>
      userApi.upsertMedicalId({
        fullName: fullName.trim(),
        ...(bloodGroup.trim() ? { bloodGroup: bloodGroup.trim() } : {}),
        allergies: allergies.split(',').map((s) => s.trim()).filter(Boolean),
        medicalConditions: conditions.split(',').map((s) => s.trim()).filter(Boolean),
        currentMedications: medications.split(',').map((s) => s.trim()).filter(Boolean),
        ...(contactName.trim() ? { emergencyContactName: contactName.trim() } : {}),
        ...(contactPhone.trim() ? { emergencyContactPhone: contactPhone.trim() } : {}),
        consentToShare,
      }),
    onSuccess: async () => {
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
      await qc.invalidateQueries({ queryKey: ['user', 'medical-id'] });
    },
  });

  const shareMutation = useMutation({
    mutationFn: userApi.shareMedicalId,
    onSuccess: (res) => {
      setShareUrl(`${window.location.origin}/medical-id/${res.shareToken}`);
    },
  });

  const revokeMutation = useMutation({
    mutationFn: userApi.revokeMedicalIdShare,
    onSuccess: () => setShareUrl(null),
  });

  const downloadCard = () => {
    const content = [
      'RESQ DIGITAL EMERGENCY MEDICAL ID (SELF-REPORTED)',
      `Name: ${fullName}`,
      `Blood Group: ${bloodGroup || 'Unknown'}`,
      `Allergies: ${allergies || 'None reported'}`,
      `Conditions: ${conditions || 'None reported'}`,
      `Medications: ${medications || 'None reported'}`,
      `Emergency Contact: ${contactName || 'N/A'} (${contactPhone || 'N/A'})`,
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'resq-medical-id.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto w-full space-y-6 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs font-mono mb-2">
            <HeartPulse className="h-3.5 w-3.5" />
            <span>Self-Reported Emergency Card</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-light text-zinc-100 tracking-tight">Digital Emergency Medical ID</h1>
        </div>
        <button
          type="button"
          onClick={downloadCard}
          className="h-10 px-4 rounded-xl border border-white/15 bg-white/[0.05] hover:bg-white/[0.1] text-xs font-semibold text-zinc-100 inline-flex items-center gap-2"
        >
          <Download className="h-4 w-4" />
          Download Card
        </button>
      </div>

      {saved && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-300">
          Medical ID saved and cached for offline access.
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!fullName.trim()) return;
          saveMutation.mutate();
        }}
        className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <input required aria-label="Full Name" type="text" placeholder="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} className="input-dark h-11 px-3 text-sm" />
          <input aria-label="Blood Group" type="text" placeholder="Blood Group (e.g. B+)" value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)} className="input-dark h-11 px-3 text-sm" />
          <input aria-label="Known Allergies" type="text" placeholder="Known Allergies (comma separated)" value={allergies} onChange={(e) => setAllergies(e.target.value)} className="input-dark h-11 px-3 text-sm" />
          <input aria-label="Medical Conditions" type="text" placeholder="Medical Conditions (comma separated)" value={conditions} onChange={(e) => setConditions(e.target.value)} className="input-dark h-11 px-3 text-sm" />
          <input aria-label="Current Medications" type="text" placeholder="Current Medications" value={medications} onChange={(e) => setMedications(e.target.value)} className="input-dark h-11 px-3 text-sm" />
          <input aria-label="Emergency Contact Name" type="text" placeholder="Emergency Contact Name" value={contactName} onChange={(e) => setContactName(e.target.value)} className="input-dark h-11 px-3 text-sm" />
          <input aria-label="Emergency Contact Phone" type="tel" placeholder="Emergency Contact Phone" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} className="input-dark h-11 px-3 text-sm" />
        </div>

        <label className="flex items-center gap-3 text-xs text-zinc-300 cursor-pointer">
          <input type="checkbox" checked={consentToShare} onChange={(e) => setConsentToShare(e.target.checked)} className="h-4 w-4 accent-rose-600" />
          Allow emergency responders / temporary share links to view this self-reported card
        </label>

        <div className="flex flex-wrap gap-3 pt-2">
          <button type="submit" disabled={saveMutation.isPending || !fullName.trim()} className="h-11 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold">
            {saveMutation.isPending ? 'Saving…' : 'Save Medical ID'}
          </button>
          <button type="button" onClick={() => shareMutation.mutate()} disabled={shareMutation.isPending || !medQuery.data} className="h-11 px-4 rounded-xl border border-white/15 bg-white/[0.05] text-xs font-semibold text-zinc-100 inline-flex items-center gap-2">
            <Share2 className="h-4 w-4" />
            Generate 24h Share Link
          </button>
          <button type="button" onClick={() => revokeMutation.mutate()} className="h-11 px-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs font-semibold text-rose-300 inline-flex items-center gap-2">
            <ShieldOff className="h-4 w-4" />
            Revoke Share Link
          </button>
        </div>

        {shareUrl && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200 break-all">
            Temporary Medical ID Link: {shareUrl}
          </div>
        )}
      </form>
    </div>
  );
};
