import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Download, FileText, Link2, Loader2, Share2, X } from 'lucide-react';
import { TranslationDict } from '../i18n/translations';
import { copyTextToClipboard, downloadPdfFile, formatBytes } from '../utils/fileHelpers';
import { createShareablePdfLink, ShareablePdfLinkResult } from '../utils/pdfShare';

interface SharePdfFallbackModalProps {
  t: TranslationDict;
  file: File;
  onDownloaded?: (file: File) => void;
  onNotify: (text: string, type: 'success' | 'error' | 'info') => void;
  onClose: () => void;
}

export const SharePdfFallbackModal: React.FC<SharePdfFallbackModalProps> = ({
  t,
  file,
  onDownloaded,
  onNotify,
  onClose,
}) => {
  const [creatingLink, setCreatingLink] = useState(false);
  const [linkResult, setLinkResult] = useState<ShareablePdfLinkResult | null>(null);
  const [copied, setCopied] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);
  const linkResultRef = useRef<ShareablePdfLinkResult | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      linkResultRef.current?.revoke?.();
    };
  }, []);

  const handleDownload = () => {
    downloadPdfFile(file);
    onDownloaded?.(file);
    onNotify(t.toasts.pdfDownloaded, 'success');
  };

  const handleCopyShareableLink = async () => {
    if (creatingLink) return;
    setCreatingLink(true);
    try {
      let current = linkResult;
      if (!current) {
        current = await createShareablePdfLink(file);
        linkResultRef.current = current;
        setLinkResult(current);
      }
      const ok = await copyTextToClipboard(current.url);
      if (ok) {
        setCopied(true);
        onNotify(t.shareModal.linkCopied, 'success');
        if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = window.setTimeout(() => {
          copiedTimerRef.current = null;
          setCopied(false);
        }, 3000);
      } else {
        onNotify(t.shareModal.linkCopyFailed, 'info');
      }
    } catch {
      onNotify(t.shareModal.linkCopyFailed, 'error');
    } finally {
      setCreatingLink(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-fallback-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#4C1D95]/10 dark:bg-purple-500/20 text-[#4C1D95] dark:text-purple-300 flex items-center justify-center shrink-0">
              <Share2 className="w-4 h-4" />
            </div>
            <h3
              id="share-fallback-title"
              className="text-base font-bold text-slate-900 dark:text-white truncate"
            >
              {t.shareModal.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {t.shareModal.subtitle}
          </p>

          {/* File Summary */}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 py-3 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#4C1D95]/10 dark:bg-purple-500/15 text-[#4C1D95] dark:text-purple-300 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {file.name}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                PDF · {formatBytes(file.size)}
              </div>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleDownload}
              className="min-h-[46px] px-4 rounded-xl bg-[#4C1D95] dark:bg-purple-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#5B21B6] dark:hover:bg-purple-600 active:scale-[0.98] transition-all cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{t.shareModal.downloadPdf}</span>
            </button>

            <button
              type="button"
              onClick={handleCopyShareableLink}
              disabled={creatingLink}
              className={`min-h-[46px] px-4 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-60 transition-all cursor-pointer ${
                copied
                  ? 'border-emerald-600/60 bg-emerald-600 text-white'
                  : 'border-amber-600/70 bg-amber-500/15 text-amber-950 dark:text-amber-200 dark:border-amber-400/50 dark:bg-amber-500/20 hover:bg-amber-500/25 dark:hover:bg-amber-500/30'
              }`}
            >
              {creatingLink ? (
                <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
              ) : copied ? (
                <Check className="w-4 h-4 shrink-0" />
              ) : (
                <Link2 className="w-4 h-4 shrink-0" />
              )}
              <span>
                {creatingLink
                  ? t.shareModal.creatingLink
                  : copied
                  ? t.shareModal.linkCopiedShort
                  : t.shareModal.copyLink}
              </span>
            </button>
          </div>

          {/* Generated Link Readout */}
          {linkResult && (
            <div className="space-y-1.5 pt-1">
              <label
                htmlFor="shareable-pdf-link-input"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-400"
              >
                {t.shareModal.linkReadyLabel}
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="shareable-pdf-link-input"
                  type="text"
                  readOnly
                  value={linkResult.url}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 min-w-0 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-800 dark:text-slate-200 font-mono"
                />
                <button
                  type="button"
                  onClick={handleCopyShareableLink}
                  aria-label={t.common.copy}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? t.common.copied : t.common.copy}</span>
                </button>
              </div>
              {!linkResult.isRemote && (
                <p className="text-[11px] text-amber-800 dark:text-amber-300">
                  {t.shareModal.localLinkNote}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
