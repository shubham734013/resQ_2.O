import { useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, XCircle, AlertTriangle, Share2 } from 'lucide-react';
import { LiveAmbulanceTracking } from '../../components/LiveAmbulanceTracking';
import { Button } from '../../components/common/Button';
import { ROUTES } from '../../routes/routePaths';
import { emergencyApi, emergencyCancellationErrorMessage } from '../../services/emergencyApi';
import { clearCachedUserRecord } from '../../services/userOfflineStore';
import { userApi } from '../../services/userApi';

export const UserTrackingPage = () => {
  const { requestId } = useParams<{ requestId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [shareLink, setShareLink] = useState<string | null>(null);

  const handleShareTracking = async () => {
    if (!requestId) return;
    try {
      const res = await userApi.createTrackingShare(requestId, { expiresInMinutes: 120 });
      const url = `${window.location.origin}/track/${res.shareToken}`;
      setShareLink(url);
      if (navigator.clipboard) {
        void navigator.clipboard.writeText(url);
      }
    } catch {
      setCancelError('Could not create live tracking share link.');
    }
  };

  const handleCancelRequest = async () => {
    if (!requestId) return;
    if (!window.confirm('Cancel this emergency request?')) return;
    setIsCancelling(true);
    setCancelError(null);
    try {
      await emergencyApi.cancel(requestId);
      await clearCachedUserRecord('active_sos');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['emergency-requests'] }),
        queryClient.invalidateQueries({ queryKey: ['user', 'emergencies'] }),
        queryClient.invalidateQueries({ queryKey: ['emergency-requests', 'dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['tracking', 'emergency', requestId] }),
      ]);
      navigate(ROUTES.USER.DASHBOARD);
    } catch (error) {
      setCancelError(emergencyCancellationErrorMessage(error));
      setIsCancelling(false);
    }
  };

  if (!requestId) {
    return (
      <div className="min-h-[60svh] p-4 sm:p-8 text-center max-w-md mx-auto flex flex-col items-center justify-center">
        <div className="w-full rounded-2xl border border-white/10 bg-white/[0.03] p-8 backdrop-blur-xl shadow-2xl">
          <h2 className="text-lg font-bold text-white">Choose an emergency request</h2>
          <p className="mt-2 text-sm text-zinc-400">Choose an open request to see ambulance updates.</p>
          <Link to={ROUTES.USER.EMERGENCY} className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-rose-600 to-rose-500 px-5 text-xs font-semibold text-white shadow-lg shadow-rose-950/50 transition hover:from-rose-500 hover:to-rose-400">
            Return to Emergency
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100svh] p-4 sm:p-6 lg:p-8 pb-[calc(1rem+env(safe-area-inset-bottom))] max-w-6xl mx-auto w-full space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-start sm:items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate(ROUTES.USER.DASHBOARD)}
            icon={<ArrowLeft className="h-4 w-4" />}
            className="min-h-12 shrink-0"
          >
            Dashboard
          </Button>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-white">Live Ambulance Tracking</h1>
            <p className="break-all text-[11px] sm:text-xs font-mono text-zinc-400">Request ID: {requestId}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-3">
          <button
            type="button"
            onClick={() => void handleShareTracking()}
            className="inline-flex min-h-12 items-center justify-center gap-1.5 px-3 rounded-xl text-xs font-bold text-sky-300 bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 shadow-xs transition cursor-pointer"
          >
            <Share2 className="h-4 w-4 text-sky-400" />
            <span>Share Live Link</span>
          </button>
          <button
            type="button"
            onClick={handleCancelRequest}
            disabled={isCancelling}
            className="inline-flex min-h-12 items-center justify-center gap-1.5 px-3 rounded-xl text-xs font-bold text-rose-300 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 shadow-xs transition cursor-pointer disabled:opacity-50"
          >
            <XCircle className="h-4 w-4 text-rose-400" />
            <span>{isCancelling ? 'Cancelling…' : 'Cancel Request'}</span>
          </button>
        </div>
      </div>

      {shareLink && (
        <div className="p-4 rounded-xl bg-sky-500/10 border border-sky-500/30 text-sky-200 text-xs break-all">
          Temporary live tracking link (expires in 2 hours): <span className="font-mono font-semibold">{shareLink}</span>
        </div>
      )}

      {cancelError && (
        <div role="alert" className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{cancelError}</span>
        </div>
      )}

      <LiveAmbulanceTracking emergencyRequestId={requestId} />
    </div>
  );
};
