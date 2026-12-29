import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileText, Trash2, Upload } from 'lucide-react';
import { userApi } from '../../services/userApi';

const CATEGORIES = ['PRESCRIPTION', 'MEDICAL_REPORT', 'DISCHARGE_SUMMARY', 'LAB_REPORT', 'OTHER'] as const;

export const MedicalDocumentsPage = () => {
  const qc = useQueryClient();
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('PRESCRIPTION');
  const [title, setTitle] = useState('');
  const [consent, setConsent] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const docs = useQuery({
    queryKey: ['user', 'medical-documents'],
    queryFn: userApi.listDocuments,
  });

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!selectedFile) throw new Error('Select a file first.');
      if (selectedFile.size > 650_000) throw new Error('File must be under 650 KB.');
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result ?? '');
          resolve(result.includes(',') ? result.split(',')[1] : result);
        };
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(selectedFile);
      });
      return userApi.uploadDocument({
        category,
        title: title.trim() || selectedFile.name,
        fileName: selectedFile.name,
        mimeType: selectedFile.type || 'application/pdf',
        contentBase64: base64,
        consentToShareWithHospital: consent,
      });
    },
    onSuccess: async () => {
      setErrorMsg(null);
      setTitle('');
      setSelectedFile(null);
      await qc.invalidateQueries({ queryKey: ['user', 'medical-documents'] });
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Upload failed.'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => userApi.deleteDocument(id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['user', 'medical-documents'] });
    },
  });

  const handleDownload = async (id: string) => {
    const file = await userApi.downloadDocument(id);
    const link = document.createElement('a');
    link.href = `data:${file.mimeType};base64,${file.contentBase64}`;
    link.download = file.fileName;
    link.click();
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto w-full space-y-6 font-sans">
      <div>
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs font-mono mb-2">
          <FileText className="h-3.5 w-3.5" />
          <span>Health Records (Optional)</span>
        </div>
        <h1 className="text-2xl md:text-3xl font-light text-zinc-100 tracking-tight">Medical Documents</h1>
      </div>

      {errorMsg && <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">{errorMsg}</div>}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          uploadMutation.mutate();
        }}
        className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <select aria-label="Document category" value={category} onChange={(e) => setCategory(e.target.value as (typeof CATEGORIES)[number])} className="input-dark h-11 px-3 text-sm">
            {CATEGORIES.map((c) => <option key={c} value={c}>{c.replace('_', ' ')}</option>)}
          </select>
          <input type="text" aria-label="Document title" placeholder="Document Title" value={title} onChange={(e) => setTitle(e.target.value)} className="input-dark h-11 px-3 text-sm" />
        </div>
        <input
          type="file"
          aria-label="Upload medical document"
          accept=".pdf,.png,.jpg,.jpeg,.txt"
          onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
          className="text-xs text-zinc-300"
        />
        <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="h-4 w-4 accent-rose-600" />
          Consent to share with receiving hospital during active emergencies
        </label>
        <button type="submit" disabled={uploadMutation.isPending || !selectedFile} className="h-11 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50">
          <Upload className="h-4 w-4" />
          {uploadMutation.isPending ? 'Uploading…' : 'Upload Document'}
        </button>
      </form>

      <div className="space-y-3">
        {(docs.data?.items ?? []).map((doc, idx) => (
          <div key={String(doc._id ?? idx)} className="bg-white/[0.03] border border-white/10 rounded-2xl p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-white">{String(doc.title)}</p>
              <p className="text-xs text-zinc-400 font-mono">
                {String(doc.category)} • {String(doc.fileName)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => void handleDownload(String(doc._id))} className="p-2 rounded-xl border border-white/10 text-zinc-200 hover:bg-white/[0.06]" aria-label="Download">
                <Download className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => deleteMutation.mutate(String(doc._id))} className="p-2 rounded-xl text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10" aria-label="Delete">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
