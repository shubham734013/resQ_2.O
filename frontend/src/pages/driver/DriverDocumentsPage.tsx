import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, FileBadge2, ShieldAlert } from 'lucide-react';
import { ambulanceDriverApi } from '../../services/ambulanceDriverApi';

const DOC_TYPES = [
  { value: 'DRIVING_LICENSE', label: 'Commercial Driving License' },
  { value: 'EMT_CERTIFICATE', label: 'EMT Certificate' },
  { value: 'BLS_ACLS_TRAINING', label: 'BLS / ACLS Training' },
  { value: 'DEFENSIVE_DRIVING', label: 'Defensive Driving Certificate' },
  { value: 'BACKGROUND_CHECK', label: 'Background Verification' },
] as const;

export const DriverDocumentsPage = () => {
  const qc = useQueryClient();
  const [documentType, setDocumentType] = useState('EMT_CERTIFICATE');
  const [title, setTitle] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const docs = useQuery({
    queryKey: ['ambulance-driver', 'documents'],
    queryFn: ambulanceDriverApi.getDocuments,
  });

  const submit = useMutation({
    mutationFn: () =>
      ambulanceDriverApi.submitDocument({
        documentType,
        title: title.trim(),
        documentNumber: documentNumber.trim(),
        ...(expiresAt ? { expiresAt: new Date(expiresAt).toISOString() } : {}),
      }),
    onSuccess: async () => {
      setFeedback('Document submitted for administrator verification.');
      setTitle('');
      setDocumentNumber('');
      setExpiresAt('');
      await qc.invalidateQueries({ queryKey: ['ambulance-driver', 'documents'] });
    },
  });

  const license = docs.data?.license;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full space-y-6 font-sans">
      <div>
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs font-mono mb-2">
          <FileBadge2 className="h-3.5 w-3.5" />
          <span>Credentials & Compliance</span>
        </div>
        <h1 className="text-2xl md:text-3xl font-light text-zinc-100 tracking-tight">Driver Documents & Certificates</h1>
      </div>

      {feedback && (
        <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-xs text-emerald-300">{feedback}</div>
      )}

      {license && (
        <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-zinc-400 uppercase tracking-wider">Primary Driving License</p>
            <p className="text-lg font-semibold text-zinc-100 mt-1">{license.licenseNumber}</p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono border ${
              license.verificationStatus === 'VERIFIED'
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
            }`}
          >
            {license.verificationStatus === 'VERIFIED' ? <CheckCircle2 className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
            {license.verificationStatus}
          </span>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim() || !documentNumber.trim()) return;
          submit.mutate();
        }}
        className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 space-y-4"
      >
        <h2 className="text-base font-semibold text-zinc-100">Submit Certificate or Renewal</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <select aria-label="Document type" value={documentType} onChange={(e) => setDocumentType(e.target.value)} className="input-dark h-11 px-3 text-sm">
            {DOC_TYPES.map((d) => (
              <option key={d.value} value={d.value}>{d.label}</option>
            ))}
          </select>
          <input
            required
            aria-label="Document or certificate title"
            type="text"
            placeholder="Document / Certificate Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="input-dark h-11 px-3 text-sm"
          />
          <input
            required
            aria-label="License or certificate number"
            type="text"
            placeholder="License / Certificate Number"
            value={documentNumber}
            onChange={(e) => setDocumentNumber(e.target.value)}
            className="input-dark h-11 px-3 text-sm"
          />
          <input
            aria-label="Expiration date"
            type="date"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            className="input-dark h-11 px-3 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={submit.isPending || !title.trim() || !documentNumber.trim()}
          className="h-11 px-5 rounded-xl text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50"
        >
          {submit.isPending ? 'Submitting…' : 'Submit for Verification'}
        </button>
      </form>

      <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 space-y-3">
        <h2 className="text-base font-semibold text-zinc-100">Submitted Records</h2>
        {(docs.data?.documents ?? []).length === 0 ? (
          <p className="text-xs text-zinc-400">No additional documents submitted yet.</p>
        ) : (
          <div className="space-y-2.5">
            {(docs.data?.documents ?? []).map((doc, idx) => (
              <div key={String(doc._id ?? idx)} className="rounded-xl border border-white/10 bg-white/[0.02] p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-zinc-100">{String(doc.title)}</p>
                  <p className="text-xs text-zinc-400 font-mono">
                    {String(doc.documentNumber)}
                    {doc.expiresAt ? ` • Expires ${new Date(String(doc.expiresAt)).toLocaleDateString()}` : ''}
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-mono border border-white/15 text-zinc-200">
                  {String(doc.verificationStatus ?? 'PENDING')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
