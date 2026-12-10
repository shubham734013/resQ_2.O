import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Bell, CheckCircle2, Clock, MapPin, MessageSquare, Radio, Send, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ambulanceDriverApi, type DispatchOffer } from '../../services/ambulanceDriverApi';
import { emergencyApi } from '../../services/emergencyApi';
import { usePickupAddress } from '../../hooks/usePickupAddress';
import { ROUTES } from '../../routes/routePaths';

const formatDistance = (distanceMeters?: number) => {
  if (typeof distanceMeters !== 'number') return null;
  return distanceMeters >= 1000
    ? `${(distanceMeters / 1000).toFixed(1)} km`
    : `${Math.round(distanceMeters)} m`;
};

const DispatchPickupAddress = ({ request }: { request: DispatchOffer['request'] }) => {
  const pickupAddress = usePickupAddress(request?.pickup ?? null);
  return <span>{pickupAddress.address}</span>;
};

export const DriverNotificationsPage = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState<string | null>(null);
  const [messageDraft, setMessageDraft] = useState('');
  const status = useQuery({
    queryKey: ['ambulance-driver', 'status'],
    queryFn: ambulanceDriverApi.getStatus,
    refetchInterval: 5000,
    refetchOnWindowFocus: true,
  });
  const emergencyRequestId = status.data?.activeTrip?.emergencyRequestId;
  const messages = useQuery({
    queryKey: ['emergency-messages', emergencyRequestId],
    queryFn: () => emergencyApi.listMessages(emergencyRequestId!),
    enabled: Boolean(emergencyRequestId),
    refetchInterval: 3000,
    refetchOnWindowFocus: true,
  });
  const offers = useQuery({
    queryKey: ['ambulance-driver', 'dispatch-offers'],
    queryFn: ambulanceDriverApi.getDispatchOffers,
    refetchInterval: 2000,
    refetchOnWindowFocus: true,
  });

  const acceptOffer = useMutation({
    mutationFn: (id: string) => ambulanceDriverApi.acceptDispatchOffer(id),
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['ambulance-driver'] });
      navigate(ROUTES.DRIVER.NAVIGATION('active'));
    },
    onError: (error: unknown) => {
      setActionError(error instanceof Error ? error.message : 'Could not accept the dispatch offer.');
    },
  });

  const rejectOffer = useMutation({
    mutationFn: (id: string) => ambulanceDriverApi.rejectDispatchOffer(id),
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['ambulance-driver', 'dispatch-offers'] });
    },
    onError: (error: unknown) => {
      setActionError(error instanceof Error ? error.message : 'Could not decline the dispatch offer.');
    },
  });

  const sendMessage = useMutation({
    mutationFn: (body: string) => emergencyApi.sendMessage(emergencyRequestId!, body),
    onSuccess: async () => {
      setMessageDraft('');
      await queryClient.invalidateQueries({ queryKey: ['emergency-messages', emergencyRequestId] });
    },
  });

  const isActing = acceptOffer.isPending || rejectOffer.isPending;

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 p-4 font-sans sm:p-6 lg:p-8">
      <div>
        <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-rose-500/20 bg-rose-500/10 px-3 py-1 text-xs font-mono text-rose-300">
          <Radio className="h-3.5 w-3.5" />
          <span>Dispatch offers</span>
        </div>
        <h1 className="text-2xl font-light tracking-tight text-zinc-100 md:text-3xl">Driver alerts</h1>
      </div>

      {actionError && (
        <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
          {actionError}
        </p>
      )}

      {offers.isPending ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center text-sm text-zinc-400">
          Loading dispatch offers…
        </div>
      ) : offers.isError ? (
        <div role="alert" className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center">
          <AlertTriangle className="mx-auto mb-2 h-6 w-6 text-rose-400" />
          <p className="text-sm font-semibold text-rose-200">Could not load dispatch offers</p>
          <p className="mt-1 text-xs text-rose-200/70">
            {offers.error instanceof Error ? offers.error.message : 'Check your connection and try again.'}
          </p>
          <button
            type="button"
            onClick={() => void offers.refetch()}
            className="mt-4 rounded-lg border border-rose-500/30 px-4 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/10"
          >
            Try again
          </button>
        </div>
      ) : offers.data.length === 0 ? (
        <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-10 text-center shadow-xl">
          <div className="inline-flex items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-emerald-400">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <h2 className="text-base font-semibold text-zinc-100">No active dispatch offers</h2>
        </div>
      ) : (
        <div className="space-y-4">
          {offers.data.map((offer) => {
            const distance = formatDistance(offer.route?.distanceMeters);
            return (
              <article
                key={offer.dispatchJobId}
                className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5 shadow-xl"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-mono uppercase tracking-wider text-rose-300">
                      {offer.request?.requestCode ?? 'Emergency dispatch'}
                    </p>
                    <h2 className="mt-1 text-base font-semibold text-white">
                      {offer.request?.situationType ?? 'Emergency request'}
                    </h2>
                  </div>
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/20 bg-amber-500/10 px-2.5 py-1 text-[10px] text-amber-200">
                    <Clock className="h-3 w-3" />
                    Respond by {new Date(offer.deadlineAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>

                <div className="grid gap-3 text-xs text-zinc-300 sm:grid-cols-2">
                  <p className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                    <DispatchPickupAddress request={offer.request} />
                  </p>
                  <p className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    <span>{offer.hospital?.name ?? 'Destination hospital unavailable'}</span>
                  </p>
                </div>

                {(distance || offer.route?.etaSeconds) && (
                  <p className="text-[11px] text-zinc-400">
                    {distance}
                    {distance && offer.route?.etaSeconds ? ' · ' : ''}
                    {offer.route?.etaSeconds ? `${Math.ceil(offer.route.etaSeconds / 60)} min estimated` : ''}
                  </p>
                )}

                <div className="flex flex-col-reverse gap-2 border-t border-white/10 pt-4 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setActionError(null);
                      rejectOffer.mutate(offer.dispatchJobId);
                    }}
                    disabled={isActing}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-xs font-semibold text-zinc-300 transition hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" />
                    Decline
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActionError(null);
                      acceptOffer.mutate(offer.dispatchJobId);
                    }}
                    disabled={isActing}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-600 to-rose-500 px-4 py-2.5 text-xs font-bold text-white transition hover:from-rose-500 hover:to-rose-600 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Bell className="h-3.5 w-3.5" />
                    Accept offer
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <section className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5 shadow-xl">
        <div className="flex items-center gap-3 border-b border-white/10 pb-4">
          <div className="rounded-xl border border-blue-500/20 bg-blue-500/10 p-2.5 text-blue-300">
            <MessageSquare className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">Customer messages</h2>
            <p className="text-xs text-zinc-400">Reply to the customer on your active trip.</p>
          </div>
        </div>

        {!emergencyRequestId ? (
          <p className="rounded-xl bg-white/[0.02] p-4 text-xs text-zinc-400">
            Customer messaging will be available when you have an active assigned trip.
          </p>
        ) : messages.isPending ? (
          <p className="p-4 text-xs text-zinc-400">Loading conversation…</p>
        ) : messages.isError ? (
          <div role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-4">
            <p className="text-xs text-rose-200">
              {messages.error instanceof Error ? messages.error.message : 'Could not load the conversation.'}
            </p>
            <button
              type="button"
              onClick={() => void messages.refetch()}
              className="mt-2 text-xs font-semibold text-rose-300 hover:text-rose-200"
            >
              Try again
            </button>
          </div>
        ) : (
          <>
            <div className="max-h-80 space-y-3 overflow-y-auto rounded-xl bg-black/20 p-3">
              {messages.data.items.length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-500">No messages yet. Send the customer an update.</p>
              ) : (
                messages.data.items.map((message) => (
                  <div
                    key={message.id}
                    className={`flex ${message.senderRole === 'AMBULANCE_DRIVER' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 ${
                        message.senderRole === 'AMBULANCE_DRIVER'
                          ? 'bg-rose-500/15 text-rose-100'
                          : 'bg-white/[0.07] text-zinc-200'
                      }`}
                    >
                      <p className="mb-1 text-[9px] font-semibold uppercase tracking-wide text-zinc-400">
                        {message.senderRole === 'AMBULANCE_DRIVER' ? 'You' : 'Customer'}
                      </p>
                      <p className="whitespace-pre-wrap break-words text-xs leading-relaxed">{message.body}</p>
                      <time className="mt-1 block text-right text-[9px] text-zinc-500">
                        {new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </time>
                    </div>
                  </div>
                ))
              )}
            </div>

            {sendMessage.isError && (
              <p role="alert" className="text-xs text-rose-300">
                {sendMessage.error instanceof Error ? sendMessage.error.message : 'Could not send your reply.'}
              </p>
            )}
            <form
              className="flex items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const body = messageDraft.trim();
                if (!body || sendMessage.isPending) return;
                sendMessage.mutate(body);
              }}
            >
              <label className="sr-only" htmlFor="driver-customer-message">Reply to customer</label>
              <textarea
                id="driver-customer-message"
                value={messageDraft}
                onChange={(event) => setMessageDraft(event.target.value)}
                maxLength={1000}
                rows={2}
                placeholder="Write a reply…"
                className="min-h-11 flex-1 resize-y rounded-xl border border-white/10 bg-zinc-950/70 px-3 py-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500/50 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!messageDraft.trim() || sendMessage.isPending}
                className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-rose-600 px-4 text-xs font-bold text-white transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {sendMessage.isPending ? 'Sending' : 'Send'}
              </button>
            </form>
          </>
        )}
      </section>
    </div>
  );
};
