import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck, Trash2, Users } from 'lucide-react';
import { userApi } from '../../services/userApi';

export const FamilyCarePage = () => {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('Parent');
  const [age, setAge] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [allergies, setAllergies] = useState('');
  const [conditions, setConditions] = useState('');
  const [medications, setMedications] = useState('');
  const [accessibilityNeeds, setAccessibilityNeeds] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [consentToShareInEmergency, setConsentToShareInEmergency] = useState(false);
  const [guardianConsentConfirmed, setGuardianConsentConfirmed] = useState(false);

  const parsedAge = age.trim() !== '' ? Number(age) : undefined;
  const isMinor = typeof parsedAge === 'number' && !Number.isNaN(parsedAge) && parsedAge < 18;

  const familyQuery = useQuery({
    queryKey: ['user', 'family'],
    queryFn: userApi.listFamily,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      userApi.createFamily({
        name: name.trim(),
        relationship: relationship.trim(),
        ...(age ? { age: Number(age) } : {}),
        ...(bloodGroup.trim() ? { bloodGroup: bloodGroup.trim() } : {}),
        allergies: allergies.split(',').map((s) => s.trim()).filter(Boolean),
        medicalConditions: conditions.split(',').map((s) => s.trim()).filter(Boolean),
        currentMedications: medications.split(',').map((s) => s.trim()).filter(Boolean),
        ...(accessibilityNeeds.trim() ? { accessibilityNeeds: accessibilityNeeds.trim() } : {}),
        ...(emergencyContactPhone.trim() ? { emergencyContactPhone: emergencyContactPhone.trim() } : {}),
        consentToShareInEmergency,
        ...(isMinor && consentToShareInEmergency ? { guardianConsentConfirmed } : {}),
      }),
    onSuccess: async () => {
      setName('');
      setAge('');
      setBloodGroup('');
      setAllergies('');
      setConditions('');
      setMedications('');
      setAccessibilityNeeds('');
      setEmergencyContactPhone('');
      setConsentToShareInEmergency(false);
      setGuardianConsentConfirmed(false);
      await qc.invalidateQueries({ queryKey: ['user', 'family'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => userApi.deleteFamily(id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['user', 'family'] });
    },
  });

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full space-y-6 font-sans">
      <div>
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs font-mono mb-2">
          <Users className="h-3.5 w-3.5" />
          <span>Family & Dependents</span>
        </div>
        <h1 className="text-2xl md:text-3xl font-light text-zinc-100 tracking-tight">Family Care Profiles</h1>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          createMutation.mutate();
        }}
        className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 space-y-4"
      >
        <h2 className="text-base font-semibold text-zinc-100">Add Family Member / Dependent</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <input required aria-label="Full Name" type="text" placeholder="Full Name" value={name} onChange={(e) => setName(e.target.value)} className="input-dark h-11 px-3 text-sm" />
          <input required aria-label="Relationship" type="text" placeholder="Relationship (e.g. Mother)" value={relationship} onChange={(e) => setRelationship(e.target.value)} className="input-dark h-11 px-3 text-sm" />
          <input aria-label="Age (optional)" type="number" min={0} max={120} placeholder="Age (optional)" value={age} onChange={(e) => setAge(e.target.value)} className="input-dark h-11 px-3 text-sm" />
          <input aria-label="Blood Group" type="text" placeholder="Blood Group (e.g. O+)" value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)} className="input-dark h-11 px-3 text-sm" />
          <input aria-label="Phone (optional)" type="tel" placeholder="Phone (optional)" value={emergencyContactPhone} onChange={(e) => setEmergencyContactPhone(e.target.value)} className="input-dark h-11 px-3 text-sm" />
          <input aria-label="Accessibility Needs" type="text" placeholder="Accessibility Needs" value={accessibilityNeeds} onChange={(e) => setAccessibilityNeeds(e.target.value)} className="input-dark h-11 px-3 text-sm" />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <input aria-label="Allergies" type="text" placeholder="Allergies (comma separated)" value={allergies} onChange={(e) => setAllergies(e.target.value)} className="input-dark h-11 px-3 text-sm" />
          <input aria-label="Conditions" type="text" placeholder="Conditions (comma separated)" value={conditions} onChange={(e) => setConditions(e.target.value)} className="input-dark h-11 px-3 text-sm" />
          <input aria-label="Current Medications" type="text" placeholder="Current Medications" value={medications} onChange={(e) => setMedications(e.target.value)} className="input-dark h-11 px-3 text-sm" />
        </div>
        <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs text-zinc-200">
          <label className="flex cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={consentToShareInEmergency}
              onChange={(e) => setConsentToShareInEmergency(e.target.checked)}
              className="h-4 w-4 accent-rose-600"
            />
            <span>I explicitly consent to share this family profile with assigned emergency responders during an SOS.</span>
          </label>
          {isMinor && consentToShareInEmergency && (
            <label className="flex cursor-pointer items-center gap-3 text-amber-200">
              <input
                required
                type="checkbox"
                checked={guardianConsentConfirmed}
                onChange={(e) => setGuardianConsentConfirmed(e.target.checked)}
                className="h-4 w-4 accent-rose-600"
              />
              <span>I confirm that I am the parent or legal guardian providing verifiable consent for this minor (DPDP Act Section 9).</span>
            </label>
          )}
        </div>
        <button
          type="submit"
          disabled={createMutation.isPending || !name.trim() || (isMinor && consentToShareInEmergency && !guardianConsentConfirmed)}
          className="h-11 px-5 rounded-xl text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50"
        >
          {createMutation.isPending ? 'Saving…' : 'Save Family Profile'}
        </button>
      </form>

      <div className="grid gap-4 sm:grid-cols-2">
        {(familyQuery.data?.items ?? []).map((member) => (
          <div key={member._id} className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-white">{member.name}</h3>
                <p className="text-xs text-zinc-400">
                  {member.relationship}
                  {member.age !== undefined ? ` • ${member.age} yrs` : ''}
                  {member.bloodGroup ? ` • ${member.bloodGroup}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-amber-500/15 border border-amber-500/30 text-amber-300">
                  <ShieldCheck className="h-3 w-3" />
                  {member.isVerifiedRecord ? 'Verified' : 'Self-reported'}
                </span>
                <button
                  type="button"
                  onClick={() => deleteMutation.mutate(member._id)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10"
                  aria-label={`Remove ${member.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
            {member.allergies.length > 0 && <p className="text-xs text-zinc-300">Allergies: {member.allergies.join(', ')}</p>}
            {member.medicalConditions.length > 0 && <p className="text-xs text-zinc-300">Conditions: {member.medicalConditions.join(', ')}</p>}
            {member.accessibilityNeeds && <p className="text-xs text-zinc-300">Accessibility: {member.accessibilityNeeds}</p>}
          </div>
        ))}
      </div>
    </div>
  );
};
