import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, ExternalLink, Loader2, MessageCircle, Printer, Share2, X } from 'lucide-react';
import { downloadPdfFile, sharePdfFile } from '../utils/fileHelpers';

export interface ExportMenuLabels {
  title: string;
  download: string;
  saving: string;
  whatsapp: string;
  opening: string;
  moreShare: string;
  sharing: string;
  print: string;
  preparing: string;
  whatsappFallbackHint: string;
  openWhatsapp: string;
}

const DEFAULT_LABELS: ExportMenuLabels = {
  title: 'Export Options',
  download: 'Download PDF',
  saving: 'Saving...',
  whatsapp: 'WhatsApp',
  opening: 'Opening...',
  moreShare: 'More Share',
  sharing: 'Sharing...',
  print: 'Print PDF',
  preparing: 'Preparing...',
  whatsappFallbackHint: 'PDF saved to your device. Open WhatsApp to attach and send:',
  openWhatsapp: 'Open WhatsApp',
};

export type ExportOutcome = 'downloaded' | 'shared' | 'printed' | 'whatsapp-fallback';

interface ExportActionMenuProps {
  getPdfFile: () => Promise<File>;
  label?: string;
  labels?: Partial<ExportMenuLabels>;
  disabled?: boolean;
  fullWidth?: boolean;
  onComplete?: (outcome: ExportOutcome, file: File) => void;
  onError?: (err: unknown) => void;
}

function printPdfInHiddenFrame(file: File): Promise<void> {
  return new Promise((resolve, reject) => {
    const blobUrl = URL.createObjectURL(file);
    const iframe = document.createElement('iframe');
    iframe.className = 'fixed -left-[9999px] -top-[9999px] w-0 h-0 border-0 opacity-0 pointer-events-none';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.src = blobUrl;

    let settled = false;
    let cleanedUp = false;
    let fallbackTimer: number | undefined;

    const cleanup = (delayMs = 1500) => {
      if (cleanedUp) return;
      cleanedUp = true;
      if (fallbackTimer !== undefined) {
        window.clearTimeout(fallbackTimer);
        fallbackTimer = undefined;
      }
      window.setTimeout(() => {
        iframe.remove();
        URL.revokeObjectURL(blobUrl);
      }, delayMs);
    };

    const loadTimer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup(0);
      reject(new Error('Timed out preparing PDF for printing'));
    }, 10000);

    iframe.onload = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(loadTimer);
      try {
        const win = iframe.contentWindow;
        if (!win) {
          cleanup(0);
          reject(new Error('Print frame unavailable'));
          return;
        }
        win.addEventListener('afterprint', () => cleanup(1500), { once: true });
        win.focus();
        win.print();
        fallbackTimer = window.setTimeout(() => cleanup(0), 60000);
        resolve();
      } catch (err) {
        cleanup(0);
        reject(err);
      }
    };

    iframe.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(loadTimer);
      cleanup(0);
      reject(new Error('Failed to load PDF for printing'));
    };

    document.body.appendChild(iframe);
  });
}

export const ExportActionMenu: React.FC<ExportActionMenuProps> = ({
  getPdfFile,
  label = 'Export & Share PDF',
  labels,
  disabled = false,
  fullWidth = false,
  onComplete,
  onError,
}) => {
  const [open, setOpen] = useState(false);
  const [loadingAction, setLoadingAction] = useState<'download' | 'whatsapp' | 'system' | 'print' | null>(null);
  const [whatsappFallbackFile, setWhatsappFallbackFile] = useState<string | null>(null);

  const text: ExportMenuLabels = { ...DEFAULT_LABELS, ...labels };

  useEffect(() => {
    if (!open) {
      setWhatsappFallbackFile(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loadingAction) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, loadingAction]);

  const handleDownload = async () => {
    try {
      setLoadingAction('download');
      setWhatsappFallbackFile(null);
      const file = await getPdfFile();
      downloadPdfFile(file);
      onComplete?.('downloaded', file);
      setOpen(false);
    } catch (err) {
      onError?.(err);
    } finally {
      setLoadingAction(null);
    }
  };

  const handleNativeShare = async (channel: 'whatsapp' | 'system') => {
    try {
      setLoadingAction(channel);
      setWhatsappFallbackFile(null);
      const file = await getPdfFile();
      const outcome = await sharePdfFile(file, file.name);
      if (outcome === 'shared') {
        onComplete?.('shared', file);
        setOpen(false);
        return;
      }
      if (channel === 'whatsapp') {
        setWhatsappFallbackFile(file.name);
        onComplete?.('whatsapp-fallback', file);
      } else {
        onComplete?.('downloaded', file);
        setOpen(false);
      }
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return;
      onError?.(err);
    } finally {
      setLoadingAction(null);
    }
  };

  const handlePrint = async () => {
    try {
      setLoadingAction('print');
      setWhatsappFallbackFile(null);
      const file = await getPdfFile();
      await printPdfInHiddenFrame(file);
      onComplete?.('printed', file);
      setOpen(false);
    } catch (err) {
      onError?.(err);
    } finally {
      setLoadingAction(null);
    }
  };

  return (
    <div className={fullWidth ? 'relative block w-full' : 'relative inline-block'}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className={`${
          fullWidth ? 'w-full' : ''
        } min-h-[48px] px-5 rounded-xl bg-[#4C1D95] dark:bg-purple-700 text-white text-sm font-semibold shadow-sm ring-1 ring-white/15 inline-flex items-center justify-center gap-2 hover:bg-[#5B21B6] dark:hover:bg-purple-600 active:scale-[0.98] disabled:opacity-50 transition-all`}
      >
        <Share2 className="w-4 h-4" />
        <span>{label}</span>
      </button>

      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
            onClick={() => {
              if (!loadingAction) setOpen(false);
            }}
          >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={text.title}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-2xl border border-slate-200 dark:border-slate-800"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">{text.title}</h3>
              <button
                type="button"
                disabled={Boolean(loadingAction)}
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-3.5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={Boolean(loadingAction)}
                onClick={handleDownload}
                className="min-h-[88px] flex flex-col items-center justify-center gap-1.5 rounded-xl bg-[#4C1D95]/10 dark:bg-purple-500/15 p-3.5 text-[#4C1D95] dark:text-purple-200 font-semibold hover:bg-[#4C1D95]/15 dark:hover:bg-purple-500/25 disabled:opacity-50 transition-colors"
              >
                {loadingAction === 'download' ? (
                  <Loader2 className="w-6 h-6 animate-spin" />
                ) : (
                  <Download className="w-6 h-6" />
                )}
                <span className="text-xs sm:text-sm text-center">
                  {loadingAction === 'download' ? text.saving : text.download}
                </span>
              </button>

              <button
                type="button"
                disabled={Boolean(loadingAction)}
                onClick={() => handleNativeShare('whatsapp')}
                className="min-h-[88px] flex flex-col items-center justify-center gap-1.5 rounded-xl bg-emerald-500/12 dark:bg-emerald-500/15 p-3.5 text-emerald-800 dark:text-emerald-200 font-semibold hover:bg-emerald-500/20 dark:hover:bg-emerald-500/25 disabled:opacity-50 transition-colors"
              >
                {loadingAction === 'whatsapp' ? (
                  <Loader2 className="w-6 h-6 animate-spin" />
                ) : (
                  <MessageCircle className="w-6 h-6" />
                )}
                <span className="text-xs sm:text-sm text-center">
                  {loadingAction === 'whatsapp' ? text.opening : text.whatsapp}
                </span>
              </button>

              <button
                type="button"
                disabled={Boolean(loadingAction)}
                onClick={() => handleNativeShare('system')}
                className="min-h-[88px] flex flex-col items-center justify-center gap-1.5 rounded-xl bg-[#F59E0B]/15 dark:bg-amber-500/15 p-3.5 text-amber-900 dark:text-amber-200 font-semibold hover:bg-[#F59E0B]/25 dark:hover:bg-amber-500/25 disabled:opacity-50 transition-colors"
              >
                {loadingAction === 'system' ? (
                  <Loader2 className="w-6 h-6 animate-spin" />
                ) : (
                  <Share2 className="w-6 h-6" />
                )}
                <span className="text-xs sm:text-sm text-center">
                  {loadingAction === 'system' ? text.sharing : text.moreShare}
                </span>
              </button>

              <button
                type="button"
                disabled={Boolean(loadingAction)}
                onClick={handlePrint}
                className="min-h-[88px] flex flex-col items-center justify-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 p-3.5 text-slate-900 dark:text-slate-100 font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors"
              >
                {loadingAction === 'print' ? (
                  <Loader2 className="w-6 h-6 animate-spin" />
                ) : (
                  <Printer className="w-6 h-6" />
                )}
                <span className="text-xs sm:text-sm text-center">
                  {loadingAction === 'print' ? text.preparing : text.print}
                </span>
              </button>
            </div>

            {whatsappFallbackFile && (
              <div className="mt-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 p-3 space-y-2">
                <p className="text-xs text-emerald-900 dark:text-emerald-200">
                  {text.whatsappFallbackHint}{' '}
                  <span className="font-semibold break-all">{whatsappFallbackFile}</span>
                </p>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`Here is the PDF: ${whatsappFallbackFile}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setOpen(false)}
                  className="w-full min-h-[40px] px-3 rounded-lg bg-emerald-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-emerald-700 transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{text.openWhatsapp}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </div>
        </div>,
          document.body
        )}
    </div>
  );
};
