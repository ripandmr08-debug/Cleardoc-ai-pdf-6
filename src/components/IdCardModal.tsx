import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CreditCard, PlusCircle, Upload, X } from 'lucide-react';
import { TranslationDict } from '../i18n/translations';
import { composeIdCardA4Canvas, fileToDataUrl, normalizeUploadedImage } from '../utils/imageProcessor';
import { singleCanvasToA4PdfBlob } from '../utils/pdfEngine';
import { PdfActionButtons } from './PdfActionButtons';

interface IdCardModalProps {
  t: TranslationDict;
  onAddSheetToScanner: (sheetDataUrl: string) => void;
  onRecordHistory: (name: string, sizeBytes: number, pdfBlob?: Blob) => void;
  onSharePdfFile: (file: File) => Promise<'shared' | 'cancelled' | 'fallback'>;
  onNotify: (text: string, type: 'success' | 'error' | 'info') => void;
  onClose: () => void;
}

export const IdCardModal: React.FC<IdCardModalProps> = ({
  t,
  onAddSheetToScanner,
  onRecordHistory,
  onSharePdfFile,
  onNotify,
  onClose,
}) => {
  const [frontUrl, setFrontUrl] = useState<string | null>(null);
  const [backUrl, setBackUrl] = useState<string | null>(null);
  const [cutGuide, setCutGuide] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handlePick = async (side: 'front' | 'back', file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
      onNotify(t.toasts.invalidImageFile, 'error');
      return;
    }
    try {
      const raw = await fileToDataUrl(file);
      const norm = await normalizeUploadedImage(raw, 1800);
      if (side === 'front') setFrontUrl(norm);
      else setBackUrl(norm);
    } catch {
      onNotify(t.toasts.filterError, 'error');
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  useEffect(() => {
    let cancelled = false;
    if (!frontUrl || !backUrl) {
      setPreviewUrl(null);
      return;
    }
    composeIdCardA4Canvas(frontUrl, backUrl, cutGuide)
      .then((c) => {
        try {
          if (!cancelled) setPreviewUrl(c.toDataURL('image/jpeg', 0.85));
        } finally {
          c.width = 0;
          c.height = 0;
        }
      })
      .catch(() => {
        if (!cancelled) onNotify(t.toasts.filterError, 'error');
      });
    return () => {
      cancelled = true;
    };
  }, [frontUrl, backUrl, cutGuide, onNotify, t.toasts.filterError]);

  const buildIdCardPdfFile = async (): Promise<File | null> => {
    if (!frontUrl || !backUrl) {
      onNotify(t.scan.idModal.needBoth, 'error');
      return null;
    }
    setBusy(true);
    try {
      const canvas = await composeIdCardA4Canvas(frontUrl, backUrl, cutGuide);
      let blob: Blob;
      try {
        blob = singleCanvasToA4PdfBlob(canvas, 0.92);
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
      const filename = `ID_Card_A4_${new Date().toISOString().slice(0, 10)}.pdf`;
      const file = new File([blob], filename, { type: 'application/pdf' });
      onRecordHistory(filename, blob.size, file);
      return file;
    } catch {
      onNotify(t.toasts.pdfGenerateError, 'error');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleAddToScanner = async () => {
    if (!frontUrl || !backUrl) {
      onNotify(t.scan.idModal.needBoth, 'error');
      return;
    }
    setBusy(true);
    try {
      const canvas = await composeIdCardA4Canvas(frontUrl, backUrl, cutGuide);
      let dataUrl: string;
      try {
        dataUrl = canvas.toDataURL('image/jpeg', 0.94);
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
      onAddSheetToScanner(dataUrl);
      onNotify(t.toasts.idAdded, 'success');
      onClose();
    } catch {
      onNotify(t.toasts.filterError, 'error');
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3 sm:p-6"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.scan.idModal.title}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col max-h-[92vh]"
      >
        <div className="flex items-start justify-between gap-4 p-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-[#4C1D95] dark:text-amber-400 shrink-0" />
              <span>{t.scan.idModal.title}</span>
            </h3>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t.scan.idModal.subtitle}</p>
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

        <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            {/* Front Slot */}
            <div>
              <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-2">
                {t.scan.idModal.frontLabel}
              </label>
              <label className="relative overflow-hidden block cursor-pointer rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#4C1D95] dark:hover:border-amber-400 transition-colors p-3 bg-slate-50 dark:bg-slate-950/60">
                <input
                  type="file"
                  accept="image/*"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  onChange={(e) => {
                    const picked = e.target.files?.[0];
                    e.target.value = '';
                    void handlePick('front', picked);
                  }}
                />
                {frontUrl ? (
                  <img
                    src={frontUrl}
                    alt={t.scan.idModal.frontLabel}
                    className="w-full h-36 object-contain rounded-lg"
                  />
                ) : (
                  <div className="h-36 flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 gap-2">
                    <Upload className="w-6 h-6" />
                    <span className="text-sm font-medium">{t.scan.idModal.uploadFront}</span>
                  </div>
                )}
              </label>
            </div>

            {/* Back Slot */}
            <div>
              <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-2">
                {t.scan.idModal.backLabel}
              </label>
              <label className="relative overflow-hidden block cursor-pointer rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#4C1D95] dark:hover:border-amber-400 transition-colors p-3 bg-slate-50 dark:bg-slate-950/60">
                <input
                  type="file"
                  accept="image/*"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  onChange={(e) => {
                    const picked = e.target.files?.[0];
                    e.target.value = '';
                    void handlePick('back', picked);
                  }}
                />
                {backUrl ? (
                  <img
                    src={backUrl}
                    alt={t.scan.idModal.backLabel}
                    className="w-full h-36 object-contain rounded-lg"
                  />
                ) : (
                  <div className="h-36 flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 gap-2">
                    <Upload className="w-6 h-6" />
                    <span className="text-sm font-medium">{t.scan.idModal.uploadBack}</span>
                  </div>
                )}
              </label>
            </div>

            <label className="flex items-center gap-3 min-h-[44px] text-sm text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={cutGuide}
                onChange={(e) => setCutGuide(e.target.checked)}
                className="w-4 h-4 accent-[#4C1D95] rounded"
              />
              <span>{t.scan.idModal.cutGuide}</span>
            </label>
          </div>

          <div className="flex flex-col items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-950 p-4 min-h-[280px]">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="A4 ID card sheet preview"
                className="max-h-[380px] w-auto rounded-lg shadow-md border border-slate-200 dark:border-slate-800 bg-white"
              />
            ) : (
              <div className="w-44 aspect-[210/297] rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center gap-5 p-4 shadow-sm">
                <div className="w-full aspect-[85.6/54] rounded border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-xs text-slate-400">
                  {t.scan.idModal.frontLabel}
                </div>
                <div className="w-full aspect-[85.6/54] rounded border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-xs text-slate-400">
                  {t.scan.idModal.backLabel}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 p-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {t.common.cancel}
          </button>
          <button
            type="button"
            disabled={busy}
            aria-disabled={!frontUrl || !backUrl}
            onClick={handleAddToScanner}
            className={`min-h-[44px] px-4 rounded-xl border border-[#4C1D95] text-[#4C1D95] dark:border-purple-400 dark:text-purple-200 text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#4C1D95]/5 disabled:opacity-40 transition-colors cursor-pointer ${
              !frontUrl || !backUrl ? 'opacity-55' : ''
            }`}
          >
            <PlusCircle className="w-4 h-4" />
            <span>{t.scan.idModal.addToPages}</span>
          </button>
          <PdfActionButtons
            busy={busy}
            muted={!frontUrl || !backUrl}
            buildPdf={buildIdCardPdfFile}
            downloadLabel={t.scan.idModal.downloadA4}
            shareLabel={t.pdf.sharePdf}
            onShareFile={onSharePdfFile}
            onResult={(outcome) => {
              if (outcome === 'shared') onNotify(t.toasts.pdfShared, 'success');
              else if (outcome === 'fallback-downloaded') onNotify(t.toasts.shareFallback, 'info');
              else onNotify(t.toasts.idDownloaded, 'success');
              onClose();
            }}
            onError={() => onNotify(t.toasts.pdfGenerateError, 'error')}
          />
        </div>
      </div>
    </div>,
    document.body
  );
};
