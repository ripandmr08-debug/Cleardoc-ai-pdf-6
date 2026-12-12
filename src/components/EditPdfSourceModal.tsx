import React, { useEffect, useState } from 'react';
import {
  FilePenLine,
  FileText,
  FolderOpen,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import { AppLanguage, HistoryItem } from '../types';
import { TranslationDict } from '../i18n/translations';
import { formatBytes } from '../utils/fileHelpers';
import { getLibraryPdf } from '../utils/pdfLibraryStore';
import { isPdfFile } from '../utils/pdfToolkit';

interface EditPdfSourceModalProps {
  t: TranslationDict;
  lang: AppLanguage;
  history: HistoryItem[];
  onSelectFile: (file: File) => void;
  onNotify: (text: string, type: 'success' | 'error' | 'info') => void;
  onClose: () => void;
}

export const EditPdfSourceModal: React.FC<EditPdfSourceModalProps> = ({
  t,
  lang,
  history,
  onSelectFile,
  onNotify,
  onClose,
}) => {
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const pdfLibraryItems = history.filter((item) => item.name.toLowerCase().endsWith('.pdf'));

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleDeviceFileChange = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    if (!isPdfFile(file)) {
      onNotify(t.pdfEditor.invalidPdfError, 'error');
      return;
    }
    onSelectFile(file);
  };

  const handleOpenLibraryItem = async (item: HistoryItem) => {
    if (loadingId) return;
    setLoadingId(item.id);
    try {
      const blob = await getLibraryPdf(item.id);
      if (!blob) {
        onNotify(t.pdfEditor.fileUnavailable, 'info');
        return;
      }
      const name = item.name.toLowerCase().endsWith('.pdf') ? item.name : `${item.name}.pdf`;
      const file = new File([blob], name, { type: 'application/pdf' });
      onSelectFile(file);
    } catch {
      onNotify(t.pdfEditor.loadError, 'error');
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-pdf-picker-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[88vh] flex flex-col">
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <span className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" aria-hidden="true" />
        </div>

        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0 shadow-xs">
              <FilePenLine className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2
                id="edit-pdf-picker-title"
                className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-tight"
              >
                {t.pdfEditor.pickerTitle}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">
                {t.pdfEditor.pickerSubtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="min-h-[40px] min-w-[40px] rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 overflow-y-auto">
          {/* Option 1: Select PDF from Device */}
          <label className="group relative block overflow-hidden rounded-2xl border-2 border-dashed border-[#4C1D95]/40 dark:border-amber-400/45 bg-[#4C1D95]/[0.04] dark:bg-amber-400/[0.06] hover:border-[#4C1D95] dark:hover:border-amber-400 p-5 transition-colors cursor-pointer">
            <input
              type="file"
              accept="application/pdf,.pdf"
              aria-label={t.pdfEditor.chooseDeviceBtn}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              onChange={(e) => {
                handleDeviceFileChange(e.target.files);
                e.target.value = '';
              }}
            />
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-[#4C1D95] text-white flex items-center justify-center shrink-0 shadow-xs">
                <Upload className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  {t.pdfEditor.chooseDeviceTitle}
                </div>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {t.pdfEditor.chooseDeviceDesc}
                </p>
              </div>
              <span className="inline-flex items-center justify-center min-h-[42px] px-4 rounded-xl bg-[#4C1D95] text-white text-xs sm:text-sm font-semibold group-hover:bg-[#5B21B6] transition-colors whitespace-nowrap shrink-0">
                {t.pdfEditor.chooseDeviceBtn}
              </span>
            </div>
          </label>

          {/* Option 2: Pick directly from Document Library */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-[#4C1D95] dark:text-amber-400 shrink-0" />
                <span>{t.pdfEditor.librarySectionTitle}</span>
              </h3>
              {pdfLibraryItems.length > 0 && (
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {pdfLibraryItems.length}
                </span>
              )}
            </div>

            {pdfLibraryItems.length === 0 ? (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 px-4 py-6 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                {t.pdfEditor.libraryEmpty}
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40 overflow-hidden max-h-[280px] overflow-y-auto">
                {pdfLibraryItems.map((item) => {
                  const busy = loadingId === item.id;
                  return (
                    <li key={item.id} className="p-3 flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-[#4C1D95]/10 dark:bg-purple-500/15 text-[#4C1D95] dark:text-purple-300 flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {item.name}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          <span>{t.voice.sourceLabels[item.source]}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {item.pages} {item.pages === 1 ? t.common.page : t.common.pages}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatBytes(item.sizeBytes)}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {new Date(item.createdAt).toLocaleDateString(
                              lang === 'bn' ? 'bn-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN',
                              { day: 'numeric', month: 'short' }
                            )}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={loadingId !== null}
                        onClick={() => void handleOpenLibraryItem(item)}
                        aria-label={`${t.pdfEditor.openInEditor}: ${item.name}`}
                        className="min-h-[40px] px-3.5 rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400 text-xs font-bold inline-flex items-center gap-1.5 active:scale-[0.97] disabled:opacity-50 transition-all whitespace-nowrap shrink-0"
                      >
                        {busy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <FilePenLine className="w-3.5 h-3.5" />
                        )}
                        <span>{t.pdfEditor.openInEditor}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
