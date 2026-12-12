import React, { useEffect, useState } from 'react';
import {
  Copy,
  FilePenLine,
  FileText,
  Loader2,
  Mic,
  MicOff,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { AppLanguage, HistoryItem } from '../types';
import { TranslationDict } from '../i18n/translations';
import { aiPolishVoiceText, AiServiceError } from '../utils/aiClient';
import { exportUnicodeTextToPdf } from '../utils/pdfEngine';
import { copyTextToClipboard, formatBytes, sanitizeFilename } from '../utils/fileHelpers';
import { getLibraryPdf } from '../utils/pdfLibraryStore';
import { useTriLingualVoiceInput, VoiceLangCode } from '../hooks/useTriLingualVoiceInput';
import { PdfActionButtons } from './PdfActionButtons';

interface VoiceHistoryTabProps {
  t: TranslationDict;
  lang: AppLanguage;
  desktopMode?: boolean;
  history: HistoryItem[];
  onRecordHistory: (
    name: string,
    sizeBytes: number,
    pages: number,
    source: HistoryItem['source'],
    pdfBlob?: Blob
  ) => void;
  onSharePdfFile: (file: File) => Promise<'shared' | 'cancelled' | 'fallback'>;
  onEditLibraryPdf: (file: File) => void;
  onClearHistory: () => void;
  onNotify: (text: string, type: 'success' | 'error' | 'info') => void;
}

const SPEECH_LOCALE: Record<AppLanguage, VoiceLangCode> = {
  en: 'en-IN',
  bn: 'bn-IN',
  hi: 'hi-IN',
};

const LOCALE_TO_LANG: Record<VoiceLangCode, AppLanguage> = {
  'en-IN': 'en',
  'bn-IN': 'bn',
  'hi-IN': 'hi',
};

function loadSavedVoiceText(): string {
  try {
    return localStorage.getItem('cleardoc_draft_voice_text_v1') || '';
  } catch {
    return '';
  }
}

export const VoiceHistoryTab: React.FC<VoiceHistoryTabProps> = ({
  t,
  lang,
  desktopMode = false,
  history,
  onRecordHistory,
  onSharePdfFile,
  onEditLibraryPdf,
  onClearHistory,
  onNotify,
}) => {
  const {
    lang: voiceLocale,
    isListening,
    committedText: text,
    displayText,
    error: voiceError,
    errorCode: voiceErrorCode,
    startListening,
    stopListening,
    changeLanguage,
    clearText,
    setManualText: setText,
  } = useTriLingualVoiceInput(loadSavedVoiceText, SPEECH_LOCALE[lang]);

  const speechLang: AppLanguage = LOCALE_TO_LANG[voiceLocale];

  const [docTitle, setDocTitle] = useState(() => {
    try {
      return localStorage.getItem('cleardoc_draft_voice_title_v1') || 'Voice_Document';
    } catch {
      return 'Voice_Document';
    }
  });
  const [polishingPreset, setPolishingPreset] = useState<'letter' | 'notes' | 'invoice' | null>(null);
  const [exporting, setExporting] = useState(false);
  const [sharingHistoryId, setSharingHistoryId] = useState<string | null>(null);
  const [editingHistoryId, setEditingHistoryId] = useState<string | null>(null);

  useEffect(() => {
    if (!isListening) {
      changeLanguage(SPEECH_LOCALE[lang]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  useEffect(() => {
    if (voiceErrorCode === 'unsupported') {
      onNotify(t.voice.micUnsupported, 'error');
    } else if (voiceErrorCode === 'denied') {
      onNotify(t.voice.micDenied, 'error');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceErrorCode]);

  useEffect(() => {
    try {
      if (text) localStorage.setItem('cleardoc_draft_voice_text_v1', text);
      else localStorage.removeItem('cleardoc_draft_voice_text_v1');
      if (docTitle && docTitle !== 'Voice_Document') {
        localStorage.setItem('cleardoc_draft_voice_title_v1', docTitle);
      } else {
        localStorage.removeItem('cleardoc_draft_voice_title_v1');
      }
    } catch {
      // Ignore storage errors
    }
  }, [text, docTitle]);

  const handleToggleMic = () => {
    if (isListening) stopListening();
    else startListening();
  };

  const activeText = (displayText || text).trim();

  const handlePolish = async (preset: 'letter' | 'notes' | 'invoice') => {
    const sourceText = (displayText || text).trim();
    if (!sourceText) {
      onNotify(t.toasts.needText, 'error');
      return;
    }
    if (isListening) stopListening();
    setPolishingPreset(preset);
    try {
      const res = await aiPolishVoiceText(sourceText, speechLang, preset);
      setText(res.text);
      onNotify(t.toasts.polishDone, 'success');
    } catch (err) {
      if (err instanceof AiServiceError) {
        if (err.status === 403 || err.status === 400) onNotify(t.toasts.apiKeyError, 'error');
        else if (err.status === 429) onNotify(t.toasts.quotaError, 'error');
        else onNotify(err.message || t.toasts.apiError, 'error');
      } else {
        onNotify(t.toasts.apiError, 'error');
      }
    } finally {
      setPolishingPreset(null);
    }
  };

  const buildVoicePdfFile = async (): Promise<File | null> => {
    const sourceText = (displayText || text).trim();
    if (!sourceText) {
      onNotify(t.toasts.needText, 'error');
      return null;
    }
    if (isListening) stopListening();
    setExporting(true);
    try {
      const title = docTitle.trim() || 'Voice_Document';
      const { blob, pageCount } = await exportUnicodeTextToPdf(title, sourceText);
      const filename = `${sanitizeFilename(title, 'Voice_Document')}.pdf`;
      const file = new File([blob], filename, { type: 'application/pdf' });
      onRecordHistory(filename, blob.size, pageCount, 'voice', file);
      return file;
    } catch (err) {
      console.error('Voice PDF export failed:', err);
      onNotify(t.toasts.pdfGenerateError, 'error');
      return null;
    } finally {
      setExporting(false);
    }
  };

  const handleShareLibraryItem = async (item: HistoryItem) => {
    if (sharingHistoryId) return;
    setSharingHistoryId(item.id);
    try {
      const storedBlob = await getLibraryPdf(item.id);
      if (!storedBlob) {
        onNotify(t.shareModal.fileUnavailable, 'info');
        return;
      }
      const finalName = item.name.toLowerCase().endsWith('.pdf') ? item.name : `${item.name}.pdf`;
      const file = new File([storedBlob], finalName, { type: 'application/pdf' });
      await onSharePdfFile(file);
    } catch {
      onNotify(t.toasts.pdfGenerateError, 'error');
    } finally {
      setSharingHistoryId(null);
    }
  };

  const handleEditLibraryItem = async (item: HistoryItem) => {
    if (editingHistoryId) return;
    setEditingHistoryId(item.id);
    try {
      const storedBlob = await getLibraryPdf(item.id);
      if (!storedBlob) {
        onNotify(t.pdfEditor.fileUnavailable, 'info');
        return;
      }
      const finalName = item.name.toLowerCase().endsWith('.pdf') ? item.name : `${item.name}.pdf`;
      const file = new File([storedBlob], finalName, { type: 'application/pdf' });
      onEditLibraryPdf(file);
    } catch {
      onNotify(t.pdfEditor.loadError, 'error');
    } finally {
      setEditingHistoryId(null);
    }
  };

  const wordCount = activeText ? activeText.split(/\s+/).length : 0;

  return (
    <div className={desktopMode ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start' : 'grid grid-cols-1 gap-6 items-start'}>
      {/* Voice to PDF Studio */}
      <section className={`${desktopMode ? 'lg:col-span-7 xl:col-span-8' : ''} rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5`}>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t.voice.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t.voice.subtitle}</p>
        </div>

        {/* Dedicated Speaking Language + Live Mic Button */}
        <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row items-center justify-between gap-5">
          <div className="space-y-2 text-center sm:text-left">
            <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
              {t.voice.dictationLang}
            </span>
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              {(
                [
                  { code: 'en', label: 'English (IN)' },
                  { code: 'bn', label: 'বাংলা (IN)' },
                  { code: 'hi', label: 'हिन्दी (IN)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => changeLanguage(SPEECH_LOCALE[opt.code])}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    speechLang === opt.code
                      ? 'bg-[#4C1D95] text-white'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isListening ? t.voice.listening : t.voice.tapToSpeak}
            </p>
          </div>

          <div className="relative flex items-center justify-center shrink-0">
            {isListening && (
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-full bg-rose-500/30 animate-ping"
              />
            )}
            <button
              type="button"
              onClick={handleToggleMic}
              className={`relative min-h-[56px] px-6 rounded-full text-sm font-bold inline-flex items-center gap-2.5 shadow-md active:scale-[0.97] transition-all whitespace-nowrap ${
                isListening
                  ? 'bg-rose-600 text-white hover:bg-rose-700'
                  : 'bg-[#4C1D95] text-white hover:bg-[#5B21B6]'
              }`}
            >
              {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              <span>{isListening ? t.voice.stopMic : t.voice.startMic}</span>
            </button>
          </div>
        </div>

        {voiceError && (
          <p className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 px-3.5 py-2.5 text-xs sm:text-sm text-rose-700 dark:text-rose-300">
            {voiceErrorCode === 'unsupported'
              ? t.voice.micUnsupported
              : voiceErrorCode === 'denied'
              ? t.voice.micDenied
              : voiceError}
          </p>
        )}

        {/* AI Polish & Format Presets */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#F59E0B]" />
            <span>{t.voice.polishTitle}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'letter', label: t.voice.presetLetter },
                { id: 'notes', label: t.voice.presetNotes },
                { id: 'invoice', label: t.voice.presetInvoice },
              ] as const
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={polishingPreset !== null}
                aria-disabled={!activeText}
                onClick={() => handlePolish(preset.id)}
                className={`min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-2 hover:border-[#4C1D95] dark:hover:border-amber-400 disabled:opacity-40 transition-colors ${
                  !activeText ? 'opacity-55' : ''
                }`}
              >
                {polishingPreset === preset.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{preset.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Editable Document Preview */}
        <div className="space-y-3">
          <div>
            <label
              htmlFor="voice-title"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
            >
              {t.voice.docTitleLabel}
            </label>
            <input
              id="voice-title"
              type="text"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder={t.voice.docTitlePlaceholder}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <textarea
            rows={10}
            value={displayText}
            onChange={(e) => setText(e.target.value)}
            placeholder={t.voice.editorPlaceholder}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4 text-sm sm:text-base leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#4C1D95] dark:focus:border-amber-400"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {wordCount} {t.voice.wordCount}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!activeText}
                onClick={async () => {
                  const ok = await copyTextToClipboard(activeText);
                  onNotify(ok ? t.toasts.copiedText : t.pdfToText.copyFailed, ok ? 'info' : 'error');
                }}
                className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{t.common.copy}</span>
              </button>
              <button
                type="button"
                disabled={!displayText}
                onClick={clearText}
                className="min-h-[42px] px-3 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 disabled:opacity-40 cursor-pointer"
              >
                {t.voice.clearText}
              </button>
              <PdfActionButtons
                buildPdf={buildVoicePdfFile}
                downloadLabel={t.voice.downloadPdf}
                shareLabel={t.voice.sharePdf}
                busy={exporting}
                muted={!activeText}
                onShareFile={onSharePdfFile}
                onResult={(outcome) => {
                  if (outcome === 'shared') onNotify(t.toasts.pdfShared, 'success');
                  else if (outcome === 'fallback-downloaded') onNotify(t.toasts.shareFallback, 'info');
                  else onNotify(t.toasts.pdfDownloaded, 'success');
                }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Local Recent Files History */}
      <aside className={`${desktopMode ? 'lg:col-span-5 xl:col-span-4' : ''} space-y-4`}>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {t.voice.historyTitle}
            </h2>
            {history.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 inline-flex items-center gap-1 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t.voice.clearHistory}</span>
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
              {t.voice.noHistory}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[460px] overflow-y-auto">
              {history.map((item) => {
                const isPdfEntry = item.name.toLowerCase().endsWith('.pdf');
                const isSharingThis = sharingHistoryId === item.id;
                return (
                  <li key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#4C1D95]/10 dark:bg-purple-500/15 text-[#4C1D95] dark:text-purple-300 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {item.name}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>{t.voice.sourceLabels[item.source]}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {item.pages} {t.common.pages}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatBytes(item.sizeBytes)}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {new Date(item.createdAt).toLocaleDateString(
                            lang === 'bn' ? 'bn-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN',
                            { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }
                          )}
                        </span>
                      </div>
                    </div>
                    {isPdfEntry && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={editingHistoryId !== null || sharingHistoryId !== null}
                          onClick={() => void handleEditLibraryItem(item)}
                          aria-label={`${t.pdfEditor.buttonLabel}: ${item.name}`}
                          title={t.pdfEditor.buttonLabel}
                          className="min-h-[38px] px-2.5 rounded-xl bg-[#4C1D95]/10 text-[#4C1D95] border border-[#4C1D95]/30 dark:bg-purple-500/15 dark:text-purple-200 dark:border-purple-400/35 hover:bg-[#4C1D95] hover:text-white text-xs font-semibold inline-flex items-center gap-1 active:scale-[0.97] disabled:opacity-50 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {editingHistoryId === item.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                          ) : (
                            <FilePenLine className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{t.pdfEditor.openInEditor}</span>
                        </button>
                        <button
                          type="button"
                          disabled={sharingHistoryId !== null || editingHistoryId !== null}
                          onClick={() => void handleShareLibraryItem(item)}
                          aria-label={`${t.pdf.sharePdf}: ${item.name}`}
                          title={t.pdf.sharePdf}
                          className="min-h-[38px] px-2.5 rounded-xl border border-amber-600/70 bg-amber-500/15 text-amber-950 dark:text-amber-200 dark:border-amber-400/50 dark:bg-amber-500/20 hover:bg-amber-500/25 dark:hover:bg-amber-500/30 text-xs font-semibold inline-flex items-center gap-1 active:scale-[0.97] disabled:opacity-50 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {isSharingThis ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                          ) : (
                            <Share2 className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{t.pdf.sharePdf}</span>
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {/* Privacy Trust Notice */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{t.common.privacyNote}</span>
          </div>
        </div>
      </aside>
    </div>
  );
};
