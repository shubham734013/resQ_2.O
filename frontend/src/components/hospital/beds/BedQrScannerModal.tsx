import { useEffect, useRef, useState } from 'react';
import { Camera, Keyboard, QrCode, X } from 'lucide-react';
import { hospitalApi } from '../../../services/hospitalApi';
import type { BedRecord } from './bedTypes';

interface BedQrScannerModalProps {
  onClose: () => void;
  onBedResolved: (bed: BedRecord) => void;
}

export const BedQrScannerModal = ({ onClose, onBedResolved }: BedQrScannerModalProps) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [mode, setMode] = useState<'camera' | 'manual'>('camera');
  const [manualInput, setManualInput] = useState('');
  const [error, setError] = useState('');
  const [resolving, setResolving] = useState(false);
  const resolvingRef = useRef(false);

  const resolveCode = async (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed || resolvingRef.current) return;
    setError('');
    resolvingRef.current = true;
    setResolving(true);
    try {
      const bed = await hospitalApi.resolveBedByQr(trimmed);
      onBedResolved(bed as unknown as BedRecord);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not validate this bed QR code.');
    } finally {
      resolvingRef.current = false;
      setResolving(false);
    }
  };
  const resolveCodeRef = useRef(resolveCode);
  useEffect(() => {
    resolveCodeRef.current = resolveCode;
  });

  useEffect(() => {
    if (mode !== 'camera') return;
    let cancelled = false;
    let controls: { stop: () => void } | null = null;
    let stream: MediaStream | null = null;
    let rafId = 0;

    const startScanner = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setError('Camera is not available in this browser. Use manual entry below.');
          return;
        }

        // Prefer native BarcodeDetector if available, otherwise fall back to @zxing/browser
        const BarcodeDetectorCtor = (window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => {
            detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
          };
        }).BarcodeDetector;

        if (BarcodeDetectorCtor && videoRef.current) {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'environment' },
          });
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });

          const tick = async () => {
            if (cancelled || !videoRef.current) return;
            try {
              const codes = await detector.detect(videoRef.current);
              const hit = codes.find((c) => c.rawValue)?.rawValue;
              if (hit) {
                await resolveCodeRef.current(hit);
                return;
              }
            } catch {
              // ignore single-frame detection errors
            }
            rafId = requestAnimationFrame(() => {
              void tick();
            });
          };
          rafId = requestAnimationFrame(() => {
            void tick();
          });
          return;
        }

        const { BrowserQRCodeReader } = await import('@zxing/browser');
        const reader = new BrowserQRCodeReader();
        if (!videoRef.current) return;
        controls = await reader.decodeFromVideoDevice(undefined, videoRef.current, (result) => {
          if (cancelled || !result) return;
          void resolveCodeRef.current(result.getText());
        });
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? `${err.message}. You can switch to Manual Entry.`
              : 'Camera permission denied or unavailable. Use Manual Entry.',
          );
        }
      }
    };

    void startScanner();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (controls) controls.stop();
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [mode]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-white/15 bg-zinc-950 text-zinc-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/15 text-rose-300">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">Scan Bed QR</h2>
              <p className="text-xs text-zinc-400">Validate bed and open authorized management controls</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close scanner"
            onClick={onClose}
            className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-1">
            <button
              type="button"
              onClick={() => { setError(''); setMode('camera'); }}
              className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg text-xs font-semibold ${
                mode === 'camera' ? 'bg-rose-600 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Camera className="h-4 w-4" />
              Camera Scan
            </button>
            <button
              type="button"
              onClick={() => { setError(''); setMode('manual'); }}
              className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg text-xs font-semibold ${
                mode === 'manual' ? 'bg-rose-600 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Keyboard className="h-4 w-4" />
              Manual Bed ID
            </button>
          </div>

          {mode === 'camera' ? (
            <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-black">
              <video ref={videoRef} muted playsInline className="aspect-square w-full object-cover" />
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="h-48 w-48 rounded-2xl border-2 border-rose-400/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
              </div>
              {resolving && (
                <div className="absolute inset-x-0 bottom-3 mx-auto w-fit rounded-full bg-zinc-900/90 px-4 py-1.5 text-xs font-semibold text-white">
                  Validating bed QR…
                </div>
              )}
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void resolveCode(manualInput);
              }}
              className="space-y-3"
            >
              <label className="block text-xs text-zinc-400">
                Enter Bed Code (e.g. RSQ-H001-ICU-001) or QR Token
                <input
                  required
                  type="text"
                  placeholder="RSQ-H001-ICU-001 or rsq_bed_..."
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  className="input-dark mt-1.5 h-12 w-full px-3 text-sm"
                />
              </label>
              <button
                type="submit"
                disabled={resolving || !manualInput.trim()}
                className="min-h-12 w-full rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {resolving ? 'Validating…' : 'Open Bed Management'}
              </button>
            </form>
          )}

          {error && (
            <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
