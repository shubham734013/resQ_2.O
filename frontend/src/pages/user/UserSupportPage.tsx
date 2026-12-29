import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { HelpCircle, LifeBuoy } from 'lucide-react';
import { userApi } from '../../services/userApi';

const TICKET_CATEGORIES = [
  { value: 'POST_TRIP_FEEDBACK', label: 'Post-Trip Feedback' },
  { value: 'SERVICE_ISSUE', label: 'Service Issue' },
  { value: 'INCORRECT_HOSPITAL_INFO', label: 'Incorrect Hospital Information' },
  { value: 'DRIVER_CONDUCT', label: 'Driver Conduct Report' },
  { value: 'TECHNICAL_ISSUE', label: 'Technical Issue' },
  { value: 'GENERAL', label: 'General Question' },
] as const;

export const UserSupportPage = () => {
  const qc = useQueryClient();
  const [category, setCategory] = useState('POST_TRIP_FEEDBACK');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [rating, setRating] = useState('5');
  const [submitted, setSubmitted] = useState(false);

  const tickets = useQuery({
    queryKey: ['user', 'support-tickets'],
    queryFn: userApi.listSupportTickets,
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      userApi.createSupportTicket({
        category,
        subject: subject.trim(),
        description: description.trim(),
        ...(category === 'POST_TRIP_FEEDBACK' ? { rating: Number(rating) } : {}),
      }),
    onSuccess: async () => {
      setSubmitted(true);
      setSubject('');
      setDescription('');
      await qc.invalidateQueries({ queryKey: ['user', 'support-tickets'] });
    },
  });

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto w-full space-y-6 font-sans">
      <div>
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs font-mono mb-2">
          <LifeBuoy className="h-3.5 w-3.5" />
          <span>Non-Emergency Support</span>
        </div>
        <h1 className="text-2xl md:text-3xl font-light text-zinc-100 tracking-tight">Support & Feedback</h1>
      </div>

      {submitted && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-300">
          Your support ticket has been recorded.
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!subject.trim() || !description.trim()) return;
          submitMutation.mutate();
        }}
        className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <select aria-label="Ticket category" value={category} onChange={(e) => setCategory(e.target.value)} className="input-dark h-11 px-3 text-sm">
            {TICKET_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
          {category === 'POST_TRIP_FEEDBACK' && (
            <select aria-label="Trip rating" value={rating} onChange={(e) => setRating(e.target.value)} className="input-dark h-11 px-3 text-sm">
              <option value="5">Rating: 5 / 5</option>
              <option value="4">Rating: 4 / 5</option>
              <option value="3">Rating: 3 / 5</option>
              <option value="2">Rating: 2 / 5</option>
              <option value="1">Rating: 1 / 5</option>
            </select>
          )}
        </div>
        <input required type="text" aria-label="Subject" placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="input-dark h-11 w-full px-3 text-sm" />
        <textarea required rows={3} aria-label="Describe your feedback or issue" placeholder="Describe your feedback or issue..." value={description} onChange={(e) => setDescription(e.target.value)} className="input-dark w-full p-3 text-sm" />
        <button type="submit" disabled={submitMutation.isPending} className="h-11 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold">
          {submitMutation.isPending ? 'Submitting…' : 'Submit Ticket'}
        </button>
      </form>

      <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 space-y-3">
        <div className="flex items-center gap-2 text-zinc-200">
          <HelpCircle className="h-4 w-4 text-rose-400" />
          <h2 className="text-base font-semibold">Your Tickets</h2>
        </div>
        {(tickets.data?.items ?? []).length === 0 ? (
          <p className="text-xs text-zinc-400">No support tickets submitted.</p>
        ) : (
          <div className="space-y-2">
            {(tickets.data?.items ?? []).map((t, idx) => (
              <div key={String(t._id ?? idx)} className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-white">{String(t.subject)}</p>
                  <p className="text-xs text-zinc-400">{String(t.category)}</p>
                </div>
                <span className="px-2.5 py-1 rounded-full text-xs font-mono border border-white/15 text-zinc-200">{String(t.status)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
