import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Download, Loader2, PenTool, Upload, UserSquare2 } from 'lucide-react';
import { TranslationDict } from '../i18n/translations';
import {
  EXAM_PRESETS,
  ExamPresetId,
  fileToDataUrl,
  resizeForExamPreset,
} from '../utils/imageProcessor';
import { downloadBlob, formatBytes } from '../utils/fileHelpers';

interface ExamResizerPanelProps {
  t: TranslationDict;
  onNotify: (text: string, type: 'success' | 'error' | 'info') => void;
}

export const ExamResizerPanel: React.FC<ExamResizerPanelProps> = ({ t, onNotify }) => {
  const [preset, setPreset] = useState<ExamPresetId>('passport');
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceSize, setSourceSize] = useState<number>(0);
  const [result, setResult] = useState<{
    blob: Blob;
    previewUrl: string;
    width: number;
    height: number;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const resultUrlRef = useRef<string | null>(null);

  const handleFile = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
      onNotify(t.toasts.invalidImageFile, 'error');
      return;
    }
    try {
      setSourceSize(file.size);
      const dataUrl = await fileToDataUrl(file);
      setSourceUrl(dataUrl);
    } catch {
      onNotify(t.toasts.filterError, 'error');
    }
  };

  useEffect(() => {
    if (!sourceUrl) {
      if (resultUrlRef.current) {
        URL.revokeObjectURL(resultUrlRef.current);
        resultUrlRef.current = null;
      }
      setResult(null);
      return;
    }

    let cancelled = false;
    setBusy(true);
    resizeForExamPreset(sourceUrl, preset)
      .then((res) => {
        if (cancelled) {
          URL.revokeObjectURL(res.previewUrl);
          return;
        }
        if (resultUrlRef.current) {
          URL.revokeObjectURL(resultUrlRef.current);
        }
        resultUrlRef.current = res.previewUrl;
        setResult(res);
      })
      .catch(() => {
        if (!cancelled) onNotify(t.toasts.filterError, 'error');
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });

    return () => {
      cancelled = true;
    };
  }, [sourceUrl, preset, onNotify, t.toasts.filterError]);

  useEffect(() => {
    return () => {
      if (resultUrlRef.current) {
        URL.revokeObjectURL(resultUrlRef.current);
        resultUrlRef.current = null;
      }
    };
  }, []);

  const cfg = EXAM_PRESETS[preset];

  const handleDownload = () => {
    if (!result) return;
    downloadBlob(result.blob, `${cfg.fileSuffix}.jpg`);
    onNotify(t.toasts.examJpgDone, 'success');
  };

  return (
    <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
      <div className="max-w-2xl mb-6">
        <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
          {t.pdf.resizer.title}
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t.pdf.resizer.desc}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Controls */}
        <div className="lg:col-span-6 space-y-5">
          <div className="space-y-2.5">
            <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
              {t.pdf.resizer.presetLabel}
            </span>
            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                onClick={() => setPreset('passport')}
                className={`min-h-[56px] px-4 py-3 rounded-xl border text-left flex items-center gap-3 transition-colors ${
                  preset === 'passport'
                    ? 'bg-[#4C1D95] text-white border-[#4C1D95]'
                    : 'bg-slate-50 dark:bg-slate-800/60 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:border-[#4C1D95]/50'
                }`}
              >
                <UserSquare2 className="w-5 h-5 shrink-0" />
                <span className="text-sm font-semibold">{t.pdf.resizer.passportLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => setPreset('signature')}
                className={`min-h-[56px] px-4 py-3 rounded-xl border text-left flex items-center gap-3 transition-colors ${
                  preset === 'signature'
                    ? 'bg-[#4C1D95] text-white border-[#4C1D95]'
                    : 'bg-slate-50 dark:bg-slate-800/60 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:border-[#4C1D95]/50'
                }`}
              >
                <PenTool className="w-5 h-5 shrink-0" />
                <span className="text-sm font-semibold">{t.pdf.resizer.signatureLabel}</span>
              </button>
            </div>
          </div>

          <label className="relative overflow-hidden min-h-[124px] rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#4C1D95] dark:hover:border-amber-400 bg-slate-50 dark:bg-slate-950/60 p-5 flex flex-col items-center justify-center gap-2 text-center cursor-pointer transition-colors">
            <input
              type="file"
              accept="image/*"
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                e.target.value = '';
                void handleFile(picked);
              }}
            />
            <Upload className="w-6 h-6 text-[#4C1D95] dark:text-amber-400" />
            <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {sourceUrl ? t.pdf.resizer.changePhoto : t.pdf.resizer.uploadPrompt}
            </span>
          </label>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            {preset === 'passport'
              ? t.pdf.resizer.autoCropNotePassport
              : t.pdf.resizer.autoCropNoteSignature}
          </p>
        </div>

        {/* Live Resized Preview + Specs */}
        <div className="lg:col-span-6 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-5 flex flex-col items-center justify-between gap-5 min-h-[290px]">
          <div className="flex-1 w-full flex items-center justify-center">
            {busy ? (
              <div className="inline-flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>{t.common.processing}</span>
              </div>
            ) : result ? (
              <img
                src={result.previewUrl}
                alt={preset === 'passport' ? 'Resized passport photo' : 'Resized signature'}
                className={`bg-white border border-slate-300 dark:border-slate-700 shadow-sm rounded ${
                  preset === 'passport' ? 'max-h-[240px] w-auto' : 'w-full max-w-[360px] h-auto'
                }`}
              />
            ) : (
              <div
                className={`rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center text-center p-4 text-xs text-slate-400 ${
                  preset === 'passport' ? 'w-36 aspect-[3.5/4.5]' : 'w-64 aspect-[3.5/1.5]'
                }`}
              >
                {t.pdf.resizer.emptyPreview}
              </div>
            )}
          </div>

          {result && (
            <div className="w-full space-y-3">
              <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                <span>
                  {t.pdf.resizer.printSizeLabel}: <strong>{cfg.widthCm}×{cfg.heightCm} cm</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {t.pdf.resizer.dimensionsLabel}: <strong>{result.width}×{result.height} px</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {t.pdf.resizer.originalLabel}: {formatBytes(sourceSize)}
                </span>
                <span aria-hidden="true">→</span>
                <span className="text-emerald-700 dark:text-emerald-400 font-bold inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {t.pdf.resizer.outputLabel}: {formatBytes(result.blob.size)}
                </span>
              </div>

              <button
                type="button"
                onClick={handleDownload}
                className="w-full min-h-[48px] px-5 rounded-xl bg-[#4C1D95] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#5B21B6] active:scale-[0.98] transition-all"
              >
                <Download className="w-4 h-4" />
                <span>{t.pdf.resizer.downloadJpg}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
