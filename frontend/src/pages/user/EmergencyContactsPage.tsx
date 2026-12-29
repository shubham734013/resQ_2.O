import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { HeartHandshake, Star, Trash2 } from 'lucide-react';
import { userApi } from '../../services/userApi';

export const EmergencyContactsPage = () => {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [relationship, setRelationship] = useState('Family');
  const [isPrimary, setIsPrimary] = useState(false);

  const contacts = useQuery({
    queryKey: ['user', 'emergency-contacts'],
    queryFn: userApi.listContacts,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      userApi.createContact({
        name: name.trim(),
        phone: phone.trim(),
        ...(email.trim() ? { email: email.trim() } : {}),
        relationship: relationship.trim(),
        isPrimary,
        notifyOnSos: true,
        shareLiveTracking: true,
      }),
    onSuccess: async () => {
      setName('');
      setPhone('');
      setEmail('');
      setIsPrimary(false);
      await qc.invalidateQueries({ queryKey: ['user', 'emergency-contacts'] });
    },
  });

  const setPrimaryMutation = useMutation({
    mutationFn: (id: string) => userApi.updateContact(id, { isPrimary: true }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['user', 'emergency-contacts'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => userApi.deleteContact(id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['user', 'emergency-contacts'] });
    },
  });

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto w-full space-y-6 font-sans">
      <div>
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs font-mono mb-2">
          <HeartHandshake className="h-3.5 w-3.5" />
          <span>Trusted Contacts</span>
        </div>
        <h1 className="text-2xl md:text-3xl font-light text-zinc-100 tracking-tight">Emergency Contacts</h1>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim() || !phone.trim()) return;
          createMutation.mutate();
        }}
        className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 space-y-4"
      >
        <h2 className="text-base font-semibold text-zinc-100">Add Trusted Contact</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <input required aria-label="Full Name" type="text" placeholder="Full Name" value={name} onChange={(e) => setName(e.target.value)} className="input-dark h-11 px-3 text-sm" />
          <input required aria-label="Phone Number" type="tel" placeholder="Phone Number" value={phone} onChange={(e) => setPhone(e.target.value)} className="input-dark h-11 px-3 text-sm" />
          <input aria-label="Email (optional)" type="email" placeholder="Email (optional)" value={email} onChange={(e) => setEmail(e.target.value)} className="input-dark h-11 px-3 text-sm" />
          <input required aria-label="Relationship" type="text" placeholder="Relationship" value={relationship} onChange={(e) => setRelationship(e.target.value)} className="input-dark h-11 px-3 text-sm" />
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
          <input type="checkbox" checked={isPrimary} onChange={(e) => setIsPrimary(e.target.checked)} className="h-4 w-4 accent-rose-600" />
          Set as primary emergency contact
        </label>
        <button type="submit" disabled={createMutation.isPending} className="h-11 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold">
          {createMutation.isPending ? 'Adding…' : 'Add Contact'}
        </button>
      </form>

      <div className="space-y-3">
        {(contacts.data?.items ?? []).map((c) => (
          <div key={c._id} className="bg-white/[0.03] border border-white/10 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-white">{c.name}</span>
                {c.isPrimary && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                    PRIMARY
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-400">
                {c.relationship} • {c.phone} {c.email ? `• ${c.email}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {!c.isPrimary && (
                <button
                  type="button"
                  onClick={() => setPrimaryMutation.mutate(c._id)}
                  className="px-3 py-1.5 rounded-xl border border-white/15 bg-white/[0.04] text-xs text-zinc-200 inline-flex items-center gap-1"
                >
                  <Star className="h-3.5 w-3.5 text-amber-400" />
                  Make Primary
                </button>
              )}
              <button
                type="button"
                onClick={() => deleteMutation.mutate(c._id)}
                className="p-2 rounded-xl text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10"
                aria-label={`Delete ${c.name}`}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
