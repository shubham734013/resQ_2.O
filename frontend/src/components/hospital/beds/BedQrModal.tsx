import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, Printer, QrCode, RefreshCw, ShieldOff, X } from 'lucide-react';
import { hospitalApi } from '../../../services/hospitalApi';
import { buildBedQrUrl, formatBedCategory, type BedRecord } from './bedTypes';

interface BedQrModalProps {
  bed: BedRecord;
  hospitalName: string;
  onClose: () => void;
  onOpenPrint: (bed: BedRecord) => void;
  onBedUpdated: (bed: BedRecord) => void;
}

export const BedQrModal = ({
  bed,
  hospitalName,
  onClose,
  onOpenPrint,
  onBedUpdated,
}: BedQrModalProps) => {
  const qc = useQueryClient();
  const [pngUrl, setPngUrl] = useState('');
  const [svgMarkup, setSvgMarkup] = useState('');
  const [reason, setReason] = useState('');

  const qrPayload = buildBedQrUrl(bed.qrToken || bed.bedUid || bed.bedCode);

  useEffect(() => {
    let active = true;
    const renderQr = async () => {
      const { default: QRCode } = await import('qrcode');
      const [dataUrl, svg] = await Promise.all([
        QRCode.toDataURL(qrPayload, {
          width: 400,
          margin: 3,
          color: { dark: '#09090b', light: '#ffffff' },
          errorCorrectionLevel: 'M',
        }),
        QRCode.toString(qrPayload, {
          type: 'svg',
          margin: 3,
          color: { dark: '#09090b', light: '#ffffff' },
          errorCorrectionLevel: 'M',
        }),
      ]);
      if (active) {
        setPngUrl(dataUrl);
        setSvgMarkup(svg);
      }
    };
    void renderQr();
    return () => {
      active = false;
    };
  }, [qrPayload]);

  const regenerateMutation = useMutation({
    mutationFn: () => hospitalApi.regenerateBedQr(bed._id, reason.trim() || undefined),
    onSuccess: async (updated) => {
      setReason('');
      onBedUpdated(updated as unknown as BedRecord);
      await qc.invalidateQueries({ queryKey: ['hospital', 'beds'] });
    },
  });

  const revokeMutation = useMutation({
    mutationFn: () => hospitalApi.revokeBedQr(bed._id, reason.trim() || 'QR code revoked'),
    onSuccess: async (updated) => {
      setReason('');
      onBedUpdated(updated as unknown as BedRecord);
      await qc.invalidateQueries({ queryKey: ['hospital', 'beds'] });
    },
  });

  const downloadPng = () => {
    if (!pngUrl) return;
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = `${bed.bedCode}-qr.png`;
    a.click();
  };

  const downloadSvg = () => {
    if (!svgMarkup) return;
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${bed.bedCode}-qr.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isRevoked = bed.qrStatus === 'REVOKED';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/15 bg-zinc-950 text-zinc-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/15 text-rose-300">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">{bed.bedCode} QR Code</h2>
              <p className="text-xs text-zinc-400">
                {formatBedCategory(bed.bedType, bed.customCategory)} • v{bed.qrVersion ?? 1}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close QR dialog"
            onClick={onClose}
            className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto p-5">
          <div className="flex flex-col items-center rounded-2xl border border-white/10 bg-white p-5 text-zinc-950">
            <div className="mb-2 flex w-full items-center justify-between text-xs font-semibold text-zinc-600">
              <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">resQ</span>
              <span className="truncate">{hospitalName}</span>
            </div>
            {pngUrl ? (
              <img
                src={pngUrl}
                alt={`QR code for ${bed.bedCode}`}
                className={`h-52 w-52 object-contain ${isRevoked ? 'opacity-25 grayscale' : ''}`}
              />
            ) : (
              <div className="h-52 w-52 animate-pulse rounded-xl bg-zinc-200" />
            )}
            <p className="mt-2 font-mono text-sm font-bold text-zinc-900">{bed.bedCode}</p>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-600">
              {isRevoked ? 'QR Revoked — Regenerate before printing' : 'Scan to manage bed'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <button
              type="button"
              disabled={!pngUrl || isRevoked}
              onClick={downloadPng}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-3 text-xs font-semibold text-zinc-100 hover:bg-white/10 disabled:opacity-40"
            >
              <Download className="h-4 w-4" />
              PNG
            </button>
            <button
              type="button"
              disabled={!svgMarkup || isRevoked}
              onClick={downloadSvg}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-3 text-xs font-semibold text-zinc-100 hover:bg-white/10 disabled:opacity-40"
            >
              <Download className="h-4 w-4" />
              SVG
            </button>
            <button
              type="button"
              disabled={isRevoked}
              onClick={() => onOpenPrint(bed)}
              className="col-span-2 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-40 sm:col-span-1"
            >
              <Printer className="h-4 w-4" />
              Print Label
            </button>
          </div>

          <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.02] p-4">
            <label className="block text-xs text-zinc-400">
              Reason for QR regeneration or revocation (optional)
              <input
                type="text"
                placeholder="e.g. Damaged sticker or security rotation"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="input-dark mt-1.5 h-11 w-full px-3 text-xs"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={regenerateMutation.isPending}
                onClick={() => regenerateMutation.mutate()}
                className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/20 disabled:opacity-50"
              >
                <RefreshCw className="h-4 w-4" />
                {regenerateMutation.isPending ? 'Regenerating…' : 'Regenerate QR'}
              </button>
              {!isRevoked && (
                <button
                  type="button"
                  disabled={revokeMutation.isPending}
                  onClick={() => revokeMutation.mutate()}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 text-xs font-semibold text-rose-200 hover:bg-rose-500/20 disabled:opacity-50"
                >
                  <ShieldOff className="h-4 w-4" />
                  Revoke
                </button>
              )}
            </div>
          </div>

          {Array.isArray(bed.qrHistory) && bed.qrHistory.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">QR Audit History</h3>
              <div className="max-h-36 space-y-1.5 overflow-y-auto text-xs">
                {[...bed.qrHistory].reverse().map((entry, idx) => (
                  <div key={idx} className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2 text-zinc-300">
                    <span>v{entry.version} • {entry.action}{entry.reason ? ` — ${entry.reason}` : ''}</span>
                    <time className="text-[11px] text-zinc-500">{new Date(entry.changedAt).toLocaleString()}</time>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
