import React, { useState } from 'react';
import { Download, Loader2, Share2 } from 'lucide-react';
import { downloadPdfFile, sharePdfFile } from '../utils/fileHelpers';

interface PdfActionButtonsProps {
  buildPdf: () => Promise<File | null>;
  downloadLabel?: string;
  shareLabel?: string;
  busy?: boolean;
  muted?: boolean;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  onShareFile?: (file: File) => Promise<'shared' | 'cancelled' | 'fallback'>;
  onResult?: (outcome: 'downloaded' | 'shared' | 'fallback-downloaded', file: File) => void;
  onStatus?: (msg: string) => void;
  onError?: (err: unknown) => void;
}

export const PdfActionButtons: React.FC<PdfActionButtonsProps> = ({
  buildPdf,
  downloadLabel = 'Download PDF',
  shareLabel = 'Share PDF',
  busy = false,
  muted = false,
  size = 'md',
  fullWidth = false,
  onShareFile,
  onResult,
  onStatus,
  onError,
}) => {
  const [activeAction, setActiveAction] = useState<'download' | 'share' | null>(null);
  const isBusy = busy || activeAction !== null;

  const onDownloadClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isBusy) return;
    setActiveAction('download');
    try {
      const file = await buildPdf();
      if (!file) return;
      downloadPdfFile(file);
      onResult?.('downloaded', file);
      onStatus?.(`Downloaded ${file.name}`);
    } catch (err) {
      onError?.(err);
    } finally {
      setActiveAction(null);
    }
  };

  const onShareClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isBusy) return;
    setActiveAction('share');
    try {
      const file = await buildPdf();
      if (!file) return;
      if (onShareFile) {
        const outcome = await onShareFile(file);
        if (outcome === 'shared') {
          onStatus?.(`Shared ${file.name}`);
        }
        return;
      }
      const outcome = await sharePdfFile(file, file.name);
      if (outcome === 'shared') {
        onResult?.('shared', file);
        onStatus?.(`Shared ${file.name}`);
      } else {
        onResult?.('fallback-downloaded', file);
        onStatus?.(`Downloaded ${file.name}`);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      onError?.(err);
    } finally {
      setActiveAction(null);
    }
  };

  const heightClass = size === 'sm' ? 'min-h-[36px] px-3 py-1.5 text-xs rounded-lg' : 'min-h-[44px] px-4 py-2 text-xs sm:text-sm rounded-xl';
  const iconClass = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';
  const mutedClass = muted ? 'opacity-55' : '';
  const flexItemClass = fullWidth ? 'flex-1' : '';

  return (
    <div className={fullWidth ? 'flex flex-wrap sm:flex-nowrap items-center gap-2 w-full' : 'flex flex-wrap items-center gap-2'}>
      <button
        type="button"
        disabled={isBusy}
        aria-disabled={muted || isBusy}
        onClick={onDownloadClick}
        className={`${flexItemClass} ${heightClass} ${mutedClass} inline-flex items-center justify-center gap-1.5 font-semibold bg-[#4C1D95] dark:bg-purple-700 text-white hover:bg-[#5B21B6] dark:hover:bg-purple-600 active:scale-[0.98] disabled:opacity-50 transition-all whitespace-nowrap cursor-pointer`}
      >
        {activeAction === 'download' ? (
          <Loader2 className={`${iconClass} animate-spin`} />
        ) : (
          <Download className={iconClass} />
        )}
        <span>{downloadLabel}</span>
      </button>

      <button
        type="button"
        disabled={isBusy}
        aria-disabled={muted || isBusy}
        onClick={onShareClick}
        className={`${flexItemClass} ${heightClass} ${mutedClass} inline-flex items-center justify-center gap-1.5 font-semibold border border-amber-600/70 bg-amber-500/15 text-amber-950 dark:text-amber-200 dark:border-amber-400/50 dark:bg-amber-500/20 hover:bg-amber-500/25 dark:hover:bg-amber-500/30 active:scale-[0.98] disabled:opacity-50 transition-all whitespace-nowrap cursor-pointer`}
      >
        {activeAction === 'share' ? (
          <Loader2 className={`${iconClass} animate-spin`} />
        ) : (
          <Share2 className={iconClass} />
        )}
        <span>{shareLabel}</span>
      </button>
    </div>
  );
};
