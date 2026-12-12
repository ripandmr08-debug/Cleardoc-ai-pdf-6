import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  FileType,
  Loader2,
  RotateCcw,
  Sparkles,
  Square,
  Upload,
} from 'lucide-react';
import { AppLanguage, HistoryItem } from '../types';
import { TranslationDict } from '../i18n/translations';
import { AiServiceError, streamOcrFromDataUrl } from '../utils/aiClient';
import { forEachPdfPageForText, isPdfFile } from '../utils/pdfToolkit';
import { downloadCleanTypedPdf } from '../utils/pdfEngine';
import {
  copyTextToClipboard,
  downloadUtf8TextFile,
  formatBytes,
  sanitizeFilename,
} from '../utils/fileHelpers';

interface PdfToTextTabProps {
  t: TranslationDict;
  lang: AppLanguage;
  onRecordHistory: (
    name: string,
    sizeBytes: number,
    pages: number,
    source: HistoryItem['source'],
    pdfBlob?: Blob
  ) => void;
  onNotify: (text: string, type: 'success' | 'error' | 'info') => void;
}

type ExtractStrategy = 'auto' | 'ai_ocr' | 'local_ocr';

const OCR_LANG_OPTIONS: Array<{ code: AppLanguage; label: string }> = [
  { code: 'en', label: 'English' },
  { code: 'bn', label: 'বাংলা' },
  { code: 'hi', label: 'हिन्दी' },
];

export const PdfToTextTab: React.FC<PdfToTextTabProps> = ({
  t,
  lang,
  onRecordHistory,
  onNotify,
}) => {
  const abortRef = useRef<AbortController | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [ocrLang, setOcrLang] = useState<AppLanguage>(lang);
  const [strategy, setStrategy] = useState<ExtractStrategy>('auto');
  const [extracting, setExtracting] = useState(false);
  const [progress, setProgress] = useState<{
    current: number;
    total: number;
    mode: 'text' | 'ocr';
  } | null>(null);
  const [outputText, setOutputText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [usedLocalOcr, setUsedLocalOcr] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  useEffect(() => {
    setOcrLang(lang);
  }, [lang]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const runExtraction = async (
    file: File,
    selectedLang: AppLanguage = ocrLang,
    selectedStrategy: ExtractStrategy = strategy
  ) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setExtracting(true);
    setErrorMsg(null);
    setOutputText('');
    setCopied(false);
    setUsedLocalOcr(selectedStrategy === 'local_ocr');
    setProgress({ current: 0, total: 0, mode: 'text' });

    let notifiedLocal = false;

    const completedSections: string[] = [];
    let processedPages = 0;

    try {
      const totalPages = await forEachPdfPageForText(
        file,
        async ({ pageNumber, totalPages: total, embeddedText, renderImageDataUrl }) => {
          const header = total > 1 ? `--- ${t.common.page} ${pageNumber} ---\n` : '';
          const nonSpaceLen = embeddedText.replace(/\s+/g, '').length;
          const useEmbedded = selectedStrategy === 'auto' && nonSpaceLen >= 24;

          if (useEmbedded) {
            setProgress({ current: pageNumber, total, mode: 'text' });
            completedSections.push(`${header}${embeddedText}`);
            setOutputText(completedSections.join('\n\n'));
            processedPages = pageNumber;
            return;
          }

          setProgress({ current: pageNumber, total, mode: 'ocr' });
          const pageDataUrl = await renderImageDataUrl();
          if (controller.signal.aborted) {
            throw new DOMException('Aborted', 'AbortError');
          }
          const prefix = completedSections.length > 0 ? `${completedSections.join('\n\n')}\n\n` : '';
          setOutputText(`${prefix}${header}`);

          const streamed = await streamOcrFromDataUrl(
            pageDataUrl,
            selectedLang,
            (partial) => {
              if (!controller.signal.aborted) {
                setOutputText(`${prefix}${header}${partial}`);
              }
            },
            controller.signal,
            {
              preferLocal: selectedStrategy === 'local_ocr',
              onFallbackLocal: () => {
                if (!controller.signal.aborted) {
                  setUsedLocalOcr(true);
                  if (!notifiedLocal) {
                    notifiedLocal = true;
                    onNotify(t.pwa.localOcrFallback, 'info');
                  }
                }
              },
            }
          );

          const finalPageText = streamed.trim() || embeddedText;
          if (finalPageText) {
            completedSections.push(`${header}${finalPageText}`);
          } else {
            completedSections.push(`${header}[${t.pdfToText.emptyPage}]`);
          }
          setOutputText(completedSections.join('\n\n'));
          processedPages = pageNumber;
        },
        controller.signal
      );

      if (controller.signal.aborted) return;
      const finalCombined = completedSections.join('\n\n').trim();
      setOutputText(finalCombined);

      if (!finalCombined) {
        setErrorMsg(t.pdfToText.noTextFound);
      } else {
        const outBytes = new Blob(['\uFEFF' + finalCombined]).size;
        onRecordHistory(
          `${sanitizeFilename(file.name, 'Document')}.txt`,
          outBytes,
          totalPages,
          'ocr'
        );
        onNotify(t.pdfToText.doneToast, 'success');
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        if (processedPages > 0) {
          onNotify(t.pdfToText.stoppedToast, 'info');
        }
        return;
      }
      const message =
        err instanceof AiServiceError && err.code === 'LOCAL_OCR_UNAVAILABLE'
          ? t.pwa.localOcrUnavailable
          : err instanceof AiServiceError && (err.status === 400 || err.status === 403)
          ? t.toasts.apiKeyError
          : err instanceof AiServiceError && err.status === 429
          ? t.toasts.quotaError
          : err instanceof AiServiceError
          ? err.message
          : t.toasts.pdfReadError;
      setErrorMsg(message);
      onNotify(message, 'error');
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setExtracting(false);
        setProgress(null);
      }
    }
  };

  const handleFilePicked = (file?: File) => {
    if (!file) return;
    if (!isPdfFile(file)) {
      const msg = t.toasts.pdfReadError;
      setErrorMsg(msg);
      onNotify(msg, 'error');
      return;
    }
    setPdfFile(file);
    void runExtraction(file, ocrLang, strategy);
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleCopy = async () => {
    if (!outputText.trim()) return;
    const ok = await copyTextToClipboard(outputText);
    if (ok) {
      setCopied(true);
      onNotify(t.common.copied, 'success');
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopied(false);
      }, 2400);
    } else {
      onNotify(t.pdfToText.copyFailed, 'error');
    }
  };

  const handleDownloadTxt = () => {
    if (!outputText.trim()) return;
    const base = pdfFile ? sanitizeFilename(pdfFile.name, 'ClearDoc_Text') : 'ClearDoc_Text';
    downloadUtf8TextFile(outputText, `${base}.txt`);
    onNotify(t.pdfToText.downloadedTxt, 'success');
  };

  const handleDownloadPdf = async () => {
    if (!outputText.trim() || exportingPdf) return;
    setExportingPdf(true);
    try {
      const base = pdfFile ? sanitizeFilename(pdfFile.name, 'ClearDoc_Text') : 'ClearDoc_Text';
      const generated = await downloadCleanTypedPdf(outputText, `${base}_Typed.pdf`, base);
      onRecordHistory(generated.name, generated.size, 1, 'ocr', generated);
      onNotify(t.pdfToText.pdfDownloadedToast, 'success');
    } catch {
      onNotify(t.toasts.pdfGenerateError, 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleReset = () => {
    abortRef.current?.abort();
    setPdfFile(null);
    setOutputText('');
    setErrorMsg(null);
    setProgress(null);
    setExtracting(false);
    setCopied(false);
    setUsedLocalOcr(false);
  };

  const pct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.current / progress.total) * 100))
      : 0;

  return (
    <div className="space-y-5">
      {/* Header Card */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <FileType className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {t.pdfToText.title}
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                {t.pdfToText.subtitle}
              </p>
            </div>
          </div>

          <label className="relative overflow-hidden min-h-[46px] px-5 rounded-xl bg-[#4C1D95] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#5B21B6] active:scale-[0.98] transition-all cursor-pointer shrink-0">
            <input
              type="file"
              accept="application/pdf,.pdf"
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                e.target.value = '';
                handleFilePicked(picked);
              }}
            />
            <Upload className="w-4 h-4" />
            <span>{pdfFile ? t.pdfToText.changePdf : t.pdfToText.uploadPdf}</span>
          </label>
        </div>

        {/* Language & Mode Options */}
        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              {t.pdfToText.langHint}:
            </span>
            <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
              {OCR_LANG_OPTIONS.map((item) => (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => setOcrLang(item.code)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    ocrLang === item.code
                      ? 'bg-white dark:bg-slate-900 text-[#4C1D95] dark:text-amber-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setStrategy('auto')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                strategy === 'auto'
                  ? 'bg-white dark:bg-slate-900 text-[#4C1D95] dark:text-amber-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.pdfToText.modeAuto}
            </button>
            <button
              type="button"
              onClick={() => setStrategy('ai_ocr')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                strategy === 'ai_ocr'
                  ? 'bg-white dark:bg-slate-900 text-[#4C1D95] dark:text-amber-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t.pdfToText.modeAiOcr}</span>
            </button>
            <button
              type="button"
              onClick={() => setStrategy('local_ocr')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                strategy === 'local_ocr'
                  ? 'bg-white dark:bg-slate-900 text-[#4C1D95] dark:text-amber-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.pdfToText.freeLocalMode}
            </button>
          </div>
        </div>
      </section>

      {/* Drop Zone when no PDF is selected */}
      {!pdfFile ? (
        <label className="relative overflow-hidden rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 hover:border-[#4C1D95] dark:hover:border-amber-400 p-10 sm:p-14 flex flex-col items-center justify-center text-center cursor-pointer transition-colors">
          <input
            type="file"
            accept="application/pdf,.pdf"
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            onChange={(e) => {
              const picked = e.target.files?.[0];
              e.target.value = '';
              handleFilePicked(picked);
            }}
          />
          <span className="w-14 h-14 rounded-2xl bg-[#4C1D95]/10 dark:bg-purple-500/15 text-[#4C1D95] dark:text-amber-400 flex items-center justify-center mb-4">
            <FileText className="w-7 h-7" />
          </span>
          <span className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            {t.pdfToText.dropTitle}
          </span>
          <span className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-md">
            {t.pdfToText.dropHint}
          </span>
        </label>
      ) : (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          {/* Active File Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <FileText className="w-4 h-4 text-[#4C1D95] dark:text-amber-400 shrink-0" />
              <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                {pdfFile.name}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                ({formatBytes(pdfFile.size)})
              </span>
            </div>
            <div className="flex items-center gap-2">
              {extracting ? (
                <button
                  type="button"
                  onClick={handleStop}
                  className="min-h-[36px] px-3 rounded-lg bg-rose-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-rose-700"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>{t.pdfToText.stop}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void runExtraction(pdfFile, ocrLang, strategy)}
                  className="min-h-[36px] px-3 rounded-lg bg-[#4C1D95] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#5B21B6]"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{t.pdfToText.reExtract}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleReset}
                className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t.common.reset}</span>
              </button>
            </div>
          </div>

          {/* Streaming Progress */}
          {extracting && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4C1D95] dark:text-amber-400" />
                  <span>
                    {progress && progress.total > 0
                      ? `${
                          progress.mode === 'ocr'
                            ? t.pdfToText.ocrPageStatus
                            : t.pdfToText.readingPageStatus
                        } ${progress.current} / ${progress.total}`
                      : t.common.processing}
                  </span>
                </span>
                {progress && progress.total > 0 && (
                  <span className="font-mono tabular-nums">{pct}%</span>
                )}
              </div>
              <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-[#4C1D95] dark:bg-amber-400 transition-all duration-200"
                  style={{ width: `${Math.max(8, pct)}%` }}
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          {/* Toolbar for output text */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t.pdfToText.outputLabel}
              </span>
              {usedLocalOcr && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                  {t.pdfToText.localOcrBadge}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!outputText.trim()}
                onClick={() => void handleCopy()}
                className="min-h-[40px] px-4 rounded-xl bg-amber-500 text-slate-950 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-amber-400 disabled:opacity-40 transition-colors"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? t.common.copied : t.pdfToText.copyText}</span>
              </button>
              <button
                type="button"
                disabled={!outputText.trim() || exportingPdf}
                onClick={() => void handleDownloadPdf()}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#4C1D95] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-[#5B21B6] disabled:opacity-40 transition-colors"
              >
                {exportingPdf ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileText className="w-4 h-4" />
                )}
                <span>{t.pdfToText.downloadPdf}</span>
              </button>
              <button
                type="button"
                disabled={!outputText.trim()}
                onClick={handleDownloadTxt}
                className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>{t.pdfToText.downloadTxt}</span>
              </button>
            </div>
          </div>

          <textarea
            value={outputText}
            onChange={(e) => setOutputText(e.target.value)}
            rows={14}
            placeholder={extracting ? t.pdfToText.streamingPlaceholder : t.pdfToText.emptyPlaceholder}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4 text-sm leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#4C1D95] dark:focus:border-amber-400 resize-y"
          />
        </section>
      )}
    </div>
  );
};
