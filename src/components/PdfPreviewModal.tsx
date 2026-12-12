import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Loader2, Lock, Share2, X } from 'lucide-react';
import { PdfCreateSettings, ScannedPage } from '../types';
import { TranslationDict } from '../i18n/translations';
import { formatBytes } from '../utils/fileHelpers';
import { computeSignatureBox, shouldPlaceSignatureOnPage } from '../utils/signatureLayout';

interface PdfPreviewModalProps {
  t: TranslationDict;
  pages: ScannedPage[];
  settings: PdfCreateSettings;
  estimatedBytes: number | null;
  busy: boolean;
  onDownload: () => void;
  onShare: () => void;
  onClose: () => void;
}

export const PdfPreviewModal: React.FC<PdfPreviewModalProps> = ({
  t,
  pages,
  settings,
  estimatedBytes,
  busy,
  onDownload,
  onShare,
  onClose,
}) => {
  const padClass =
    settings.margin === 'none' ? 'p-0' : settings.margin === 'small' ? 'p-3 sm:p-4' : 'p-6 sm:p-8';

  const aspectClass =
    settings.pageSize === 'fit'
      ? ''
      : settings.pageSize === 'letter'
      ? settings.orientation === 'landscape'
        ? 'aspect-[11/8.5]'
        : 'aspect-[8.5/11]'
      : settings.orientation === 'landscape'
      ? 'aspect-[297/210]'
      : 'aspect-[210/297]';

  const today = new Date().toISOString().slice(0, 10);
  const stampColor =
    settings.stamp === 'CONFIDENTIAL'
      ? 'border-red-700 text-red-700'
      : settings.stamp === 'APPROVED'
      ? 'border-[#4C1D95] text-[#4C1D95]'
      : 'border-emerald-700 text-emerald-700';

  const [sigDims, setSigDims] = useState<{ w: number; h: number }>({ w: 260, h: 100 });

  useEffect(() => {
    if (!settings.signatureDataUrl) return;
    let active = true;
    const img = new Image();
    img.onload = () => {
      if (active && img.naturalWidth > 0 && img.naturalHeight > 0) {
        setSigDims({ w: img.naturalWidth, h: img.naturalHeight });
      }
    };
    img.src = settings.signatureDataUrl;
    return () => {
      active = false;
    };
  }, [settings.signatureDataUrl]);

  const previewPageW =
    settings.pageSize === 'letter'
      ? settings.orientation === 'landscape'
        ? 279.4
        : 215.9
      : settings.orientation === 'landscape'
      ? 297
      : 210;
  const previewPageH =
    settings.pageSize === 'letter'
      ? settings.orientation === 'landscape'
        ? 215.9
        : 279.4
      : settings.orientation === 'landscape'
      ? 210
      : 297;
  const previewMarginMm = settings.margin === 'none' ? 0 : settings.margin === 'small' ? 8 : 15;
  const sigBox = computeSignatureBox({
    pageW: previewPageW,
    pageH: previewPageH,
    imgW: sigDims.w,
    imgH: sigDims.h,
    placement: settings.signaturePlacement,
    marginUnits: previewMarginMm,
    hasPageNumbers: settings.pageNumbers,
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3 sm:p-6"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={settings.fileName || t.pdf.fileNamePlaceholder}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col max-h-[92vh]"
      >
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
              {settings.fileName || t.pdf.fileNamePlaceholder}.pdf
            </h3>
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
              <span>
                {pages.length} {t.common.pages}
              </span>
              {estimatedBytes !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{formatBytes(estimatedBytes)}</span>
                </>
              )}
              {settings.password.trim() && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Lock className="w-3 h-3" /> Protected
                  </span>
                </>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label={t.common.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto bg-slate-100 dark:bg-slate-950 p-4 sm:p-6 space-y-6">
          {pages.map((pg, idx) => (
            <div
              key={pg.id}
              className={`relative mx-auto max-w-lg bg-white shadow-md border border-slate-200 overflow-hidden flex items-center justify-center ${aspectClass} ${padClass}`}
            >
              <img
                src={pg.processedUrl}
                alt={`${t.common.page} ${idx + 1}`}
                className="w-full h-full object-contain block"
              />

              {settings.watermark.trim() && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
                  <span className="-rotate-45 text-2xl sm:text-3xl font-bold text-[#4C1D95]/15 whitespace-nowrap px-4">
                    {settings.watermark.trim()}
                  </span>
                </div>
              )}

              {idx === 0 && settings.stamp !== 'none' && (
                <div
                  className={`pointer-events-none absolute top-4 right-4 -rotate-12 rounded-lg border-2 bg-white/85 px-2.5 py-1 text-center ${stampColor}`}
                >
                  <div className="text-xs font-bold tracking-wider leading-tight">{settings.stamp}</div>
                  <div className="text-[9px] font-semibold tabular-nums">{today}</div>
                </div>
              )}

              {idx === pages.length - 1 && settings.qrDataUrl && (
                <div className="pointer-events-none absolute bottom-6 left-5 rounded-md bg-white border border-slate-200 p-1 shadow-xs text-center">
                  <img
                    src={settings.qrDataUrl}
                    alt="QR Code"
                    className="w-14 h-14 sm:w-16 sm:h-16 block"
                  />
                  <div className="text-[7px] font-bold tracking-wide text-slate-700 mt-0.5 leading-none">
                    {/^upi:\/\//i.test(settings.qrText.trim()) ||
                    /^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(settings.qrText.trim())
                      ? t.pdf.qrCaptionUpi
                      : t.pdf.qrCaptionLink}
                  </div>
                </div>
              )}

              {settings.signatureDataUrl &&
                shouldPlaceSignatureOnPage(idx, pages.length, settings.signaturePlacement) && (
                  <img
                    src={settings.signatureDataUrl}
                    alt="Signature"
                    className="pointer-events-none absolute object-contain block"
                    style={{
                      left: `${sigBox.leftPct}%`,
                      top: `${sigBox.topPct}%`,
                      width: `${sigBox.widthPct}%`,
                      height: `${sigBox.heightPct}%`,
                    }}
                  />
                )}

              {settings.pageNumbers && (
                <div className="pointer-events-none absolute bottom-1.5 inset-x-0 text-center text-[10px] text-slate-500 tabular-nums">
                  Page {idx + 1} of {pages.length}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 px-5 py-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onShare}
            disabled={busy}
            className="min-h-[44px] px-4 rounded-xl border border-amber-600/70 bg-amber-500/15 text-amber-950 dark:text-amber-200 dark:border-amber-400/50 dark:bg-amber-500/20 hover:bg-amber-500/25 dark:hover:bg-amber-500/30 text-sm font-semibold inline-flex items-center gap-2 active:scale-[0.98] disabled:opacity-40 transition-all cursor-pointer"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
            <span>{t.pdf.sharePdf}</span>
          </button>
          <button
            type="button"
            onClick={onDownload}
            disabled={busy}
            className="min-h-[44px] px-5 rounded-xl bg-[#4C1D95] dark:bg-purple-700 text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#5B21B6] dark:hover:bg-purple-600 active:scale-[0.98] disabled:opacity-40 transition-all cursor-pointer"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            <span>{busy ? t.pdf.buildingPdf : t.pdf.downloadPdf}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
