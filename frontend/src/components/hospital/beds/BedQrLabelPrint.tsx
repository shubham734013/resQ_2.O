import { useEffect, useState } from 'react';
import { Printer, X } from 'lucide-react';
import { buildBedQrUrl, formatBedCategory, type BedRecord } from './bedTypes';

interface BedQrLabelPrintProps {
  beds: BedRecord[];
  hospitalName: string;
  onClose: () => void;
}

export const BedQrLabelPrint = ({ beds, hospitalName, onClose }: BedQrLabelPrintProps) => {
  const [layoutMode, setLayoutMode] = useState<'a4' | 'sticker'>(beds.length === 1 ? 'sticker' : 'a4');
  const [qrMap, setQrMap] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    const generateAll = async () => {
      const { default: QRCode } = await import('qrcode');
      const entries = await Promise.all(
        beds.map(async (bed) => {
          const payload = buildBedQrUrl(bed.qrToken || bed.bedUid || bed.bedCode);
          const dataUrl = await QRCode.toDataURL(payload, {
            width: 320,
            margin: 3,
            color: { dark: '#09090b', light: '#ffffff' },
            errorCorrectionLevel: 'M',
          });
          return [bed._id, dataUrl] as const;
        }),
      );
      if (active) {
        setQrMap(Object.fromEntries(entries));
      }
    };
    void generateAll();
    return () => {
      active = false;
    };
  }, [beds]);

  const handlePrint = () => {
    const printWin = window.open('', '_blank', 'width=900,height=700');
    if (!printWin) return;

    const cardsHtml = beds
      .map((bed) => {
        const qrSrc = qrMap[bed._id] ?? '';
        const locationParts = [
          bed.building,
          bed.floor ? `Floor ${bed.floor}` : '',
          bed.ward ? `Ward ${bed.ward}` : '',
          bed.roomNumber ? `Rm ${bed.roomNumber}` : '',
        ].filter(Boolean).join(' • ');

        return `
          <div class="label-card ${layoutMode}">
            <div class="label-header">
              <div class="brand">
                <span class="brand-mark">resQ</span>
                <span class="hospital-name">${escapeHtml(hospitalName)}</span>
              </div>
              <span class="category-pill">${escapeHtml(formatBedCategory(bed.bedType, bed.customCategory))}</span>
            </div>
            <div class="label-body">
              <div class="qr-box">
                ${qrSrc ? `<img src="${qrSrc}" alt="QR ${escapeHtml(bed.bedCode)}" />` : ''}
              </div>
              <div class="meta">
                <div class="bed-code">${escapeHtml(bed.bedCode)}</div>
                ${bed.displayName && bed.displayName !== bed.bedCode ? `<div class="display-name">${escapeHtml(bed.displayName)}</div>` : ''}
                ${bed.departmentName ? `<div class="dept">${escapeHtml(bed.departmentName)}</div>` : ''}
                ${locationParts ? `<div class="loc">${escapeHtml(locationParts)}</div>` : ''}
                <div class="scan-note">Scan to manage bed</div>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    printWin.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>resQ Bed QR Labels</title>
          <style>
            * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
            body { margin: 0; padding: 16px; background: #fff; color: #09090b; }
            .grid.a4 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; }
            .grid.sticker { display: flex; flex-direction: column; gap: 12px; align-items: flex-start; }
            .label-card {
              border: 1.5px solid #18181b;
              border-radius: 10px;
              padding: 12px;
              background: #fff;
              page-break-inside: avoid;
            }
            .label-card.sticker { width: 340px; }
            .label-header { display: flex; justify-content: space-between; align-items: center; gap: 8px; border-bottom: 1px solid #e4e4e7; padding-bottom: 8px; margin-bottom: 10px; }
            .brand { display: flex; align-items: center; gap: 6px; min-width: 0; }
            .brand-mark { background: #e11d48; color: #fff; font-weight: 800; font-size: 11px; padding: 2px 6px; border-radius: 4px; letter-spacing: 0.04em; }
            .hospital-name { font-size: 11px; font-weight: 700; color: #27272a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .category-pill { font-size: 10px; font-weight: 700; text-transform: uppercase; border: 1px solid #d4d4d8; padding: 2px 6px; border-radius: 999px; white-space: nowrap; }
            .label-body { display: flex; align-items: center; gap: 12px; }
            .qr-box { width: 116px; height: 116px; flex-shrink: 0; background: #fff; padding: 4px; border: 1px solid #e4e4e7; border-radius: 6px; }
            .qr-box img { width: 100%; height: 100%; display: block; }
            .meta { min-width: 0; flex: 1; }
            .bed-code { font-size: 16px; font-weight: 800; letter-spacing: 0.02em; font-family: ui-monospace, monospace; }
            .display-name { font-size: 12px; font-weight: 600; color: #3f3f46; margin-top: 2px; }
            .dept { font-size: 11px; font-weight: 600; color: #18181b; margin-top: 4px; }
            .loc { font-size: 11px; color: #52525b; margin-top: 2px; }
            .scan-note { margin-top: 8px; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #e11d48; }
            @media print {
              body { padding: 0; }
            }
          </style>
        </head>
        <body>
          <div class="grid ${layoutMode}">${cardsHtml}</div>
          <script>window.onload = () => { window.print(); };</script>
        </body>
      </html>
    `);
    printWin.document.close();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-zinc-950 text-zinc-100 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-white">Print Bed QR Labels ({beds.length})</h2>
            <p className="text-xs text-zinc-400">High-contrast labels with QR quiet zone for reliable scanning.</p>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Print layout"
              value={layoutMode}
              onChange={(e) => setLayoutMode(e.target.value as 'a4' | 'sticker')}
              className="input-dark h-11 px-3 text-xs"
            >
              <option value="a4">A4 Bulk Sheet (2-col)</option>
              <option value="sticker">Standard Sticker</option>
            </select>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-500"
            >
              <Printer className="h-4 w-4" />
              Print Now
            </button>
            <button
              type="button"
              aria-label="Close print preview"
              onClick={onClose}
              className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 text-zinc-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="grid flex-1 gap-4 overflow-y-auto bg-zinc-900/70 p-5 sm:grid-cols-2">
          {beds.map((bed) => (
            <div key={bed._id} className="rounded-xl border border-zinc-300 bg-white p-4 text-zinc-950 shadow-sm">
              <div className="mb-3 flex items-center justify-between gap-2 border-b border-zinc-200 pb-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-extrabold tracking-wider text-white">
                    resQ
                  </span>
                  <span className="truncate text-xs font-bold text-zinc-800">{hospitalName}</span>
                </div>
                <span className="shrink-0 rounded-full border border-zinc-300 px-2 py-0.5 text-[10px] font-bold uppercase text-zinc-700">
                  {formatBedCategory(bed.bedType, bed.customCategory)}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <div className="h-28 w-28 shrink-0 rounded-lg border border-zinc-200 bg-white p-1">
                  {qrMap[bed._id] && (
                    <img src={qrMap[bed._id]} alt={`QR ${bed.bedCode}`} className="h-full w-full object-contain" />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-mono text-sm font-extrabold text-zinc-950">{bed.bedCode}</p>
                  {bed.displayName && bed.displayName !== bed.bedCode && (
                    <p className="text-xs font-semibold text-zinc-700">{bed.displayName}</p>
                  )}
                  {bed.departmentName && <p className="text-xs font-medium text-zinc-800">{bed.departmentName}</p>}
                  <p className="text-[11px] text-zinc-600">
                    {[
                      bed.building,
                      bed.floor ? `Floor ${bed.floor}` : '',
                      bed.ward ? `Ward ${bed.ward}` : '',
                      bed.roomNumber ? `Rm ${bed.roomNumber}` : '',
                    ]
                      .filter(Boolean)
                      .join(' • ') || 'Location not set'}
                  </p>
                  <p className="pt-1 text-[10px] font-bold uppercase tracking-wider text-rose-600">
                    Scan to manage bed
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
