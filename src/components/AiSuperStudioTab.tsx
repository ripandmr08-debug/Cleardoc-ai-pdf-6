import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Languages,
  Loader2,
  MessageSquareText,
  Mic,
  MicOff,
  Paperclip,
  Plus,
  RotateCcw,
  ScanText,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { AiToolTab, AppLanguage, ChatTurn, ExtractedTable, HistoryItem, ScannedPage } from '../types';
import { TranslationDict } from '../i18n/translations';
import { fileToDataUrl, normalizeUploadedImage } from '../utils/imageProcessor';
import {
  aiExtractTable,
  AiServiceError,
  prepareFastImageDataUrl,
  streamChatDocument,
  streamOcrFromDataUrl,
  streamTranslateDocument,
} from '../utils/aiClient';
import { exportUnicodeTextToPdf } from '../utils/pdfEngine';
import { copyTextToClipboard, downloadCsvFromTable, sanitizeFilename } from '../utils/fileHelpers';
import { deduplicateAdjacentSpeech, mergeCommittedSpeech } from '../hooks/useTriLingualVoiceInput';
import { PdfActionButtons } from './PdfActionButtons';

interface AiSuperStudioTabProps {
  t: TranslationDict;
  lang: AppLanguage;
  desktopMode?: boolean;
  activeTool: AiToolTab;
  onToolChange: (tool: AiToolTab) => void;
  pages: ScannedPage[];
  selectedPageId: string | null;
  onSelectPage: (id: string) => void;
  chatTurns: ChatTurn[];
  onChatTurnsChange: React.Dispatch<React.SetStateAction<ChatTurn[]>>;
  onRecordHistory: (
    name: string,
    sizeBytes: number,
    pages: number,
    source: HistoryItem['source'],
    pdfBlob?: Blob
  ) => void;
  onSharePdfFile: (file: File) => Promise<'shared' | 'cancelled' | 'fallback'>;
  onNotify: (text: string, type: 'success' | 'error' | 'info') => void;
}

interface ChatSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: {
    resultIndex: number;
    results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
  }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const CHAT_SPEECH_LOCALE: Record<AppLanguage, string> = {
  en: 'en-IN',
  bn: 'bn-IN',
  hi: 'hi-IN',
};

export const AiSuperStudioTab: React.FC<AiSuperStudioTabProps> = ({
  t,
  lang,
  desktopMode = false,
  activeTool,
  onToolChange,
  pages,
  selectedPageId,
  onSelectPage,
  chatTurns,
  onChatTurnsChange,
  onRecordHistory,
  onSharePdfFile,
  onNotify,
}) => {
  const [freshImage, setFreshImage] = useState<string | null>(null);
  const [freshName, setFreshName] = useState<string>('');
  const [useFresh, setUseFresh] = useState(false);

  // OCR state (auto-saved draft in localStorage)
  const [ocrText, setOcrText] = useState(() => {
    try {
      return localStorage.getItem('cleardoc_draft_ocr_v1') || '';
    } catch {
      return '';
    }
  });
  const [ocrBusy, setOcrBusy] = useState(false);

  // Translate state (auto-saved draft in localStorage)
  const [targetLang, setTargetLang] = useState<AppLanguage>(lang);
  const [translatedText, setTranslatedText] = useState(() => {
    try {
      return localStorage.getItem('cleardoc_draft_translate_v1') || '';
    } catch {
      return '';
    }
  });
  const [translateBusy, setTranslateBusy] = useState(false);

  // Table state
  const [tableData, setTableData] = useState<ExtractedTable | null>(null);
  const [tableBusy, setTableBusy] = useState(false);
  const [tableError, setTableError] = useState<string | null>(null);

  // Chat state (history lifted to App for session persistence)
  const [attachImage, setAttachImage] = useState(true);
  const [attachText, setAttachText] = useState(false);
  const [contextText, setContextText] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [chatInterim, setChatInterim] = useState('');
  const [chatListening, setChatListening] = useState(false);
  const [chatBusy, setChatBusy] = useState(false);
  const [explainLang, setExplainLang] = useState<AppLanguage>(lang);
  const [copiedTurnId, setCopiedTurnId] = useState<string | null>(null);
  const chatRecRef = useRef<ChatSpeechRecognition | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const ocrAbortRef = useRef<AbortController | null>(null);
  const translateAbortRef = useRef<AbortController | null>(null);
  const chatAbortRef = useRef<AbortController | null>(null);

  // PDF export busy
  const [exportingPdf, setExportingPdf] = useState(false);

  useEffect(() => {
    setTargetLang(lang);
    setExplainLang(lang);
    if (chatListening) {
      chatRecRef.current?.stop();
      setChatListening(false);
      setChatInterim('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  useEffect(() => {
    return () => {
      chatRecRef.current?.stop();
      ocrAbortRef.current?.abort();
      translateAbortRef.current?.abort();
      chatAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    try {
      if (ocrText) localStorage.setItem('cleardoc_draft_ocr_v1', ocrText);
      else localStorage.removeItem('cleardoc_draft_ocr_v1');
    } catch {
      // Ignore storage quota errors
    }
  }, [ocrText]);

  useEffect(() => {
    try {
      if (translatedText) localStorage.setItem('cleardoc_draft_translate_v1', translatedText);
      else localStorage.removeItem('cleardoc_draft_translate_v1');
    } catch {
      // Ignore storage quota errors
    }
  }, [translatedText]);

  useEffect(() => {
    if (activeTool === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [chatTurns.length, chatBusy, activeTool]);

  const scannedSource = pages.find((p) => p.id === selectedPageId) || pages[0] || null;
  const activeImageUrl = useFresh && freshImage ? freshImage : scannedSource?.processedUrl || freshImage;
  const hasImageContext = attachImage && Boolean(activeImageUrl);
  const hasTextContext = attachText && contextText.trim().length > 0;
  const hasAnyChatContext = hasImageContext || hasTextContext;

  const showAiError = (err: unknown) => {
    if (err instanceof AiServiceError) {
      if (err.code === 'LOCAL_OCR_UNAVAILABLE') onNotify(t.pwa.localOcrUnavailable, 'info');
      else if (err.status === 403 || err.status === 400) onNotify(t.toasts.apiKeyError, 'error');
      else if (err.status === 429) onNotify(t.toasts.quotaError, 'error');
      else onNotify(err.message || t.toasts.apiError, 'error');
    } else {
      onNotify(t.toasts.apiError, 'error');
    }
  };

  const isRasterImageFile = (file: File) => {
    const hasMime = Boolean(file.type && file.type.trim().length > 0);
    return hasMime
      ? file.type.startsWith('image/') && file.type !== 'image/svg+xml'
      : /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name);
  };

  const handleUploadFresh = async (file?: File) => {
    if (!file) return;
    if (!isRasterImageFile(file)) {
      onNotify(t.toasts.invalidImageFile, 'error');
      return;
    }
    try {
      const raw = await fileToDataUrl(file);
      const norm = await normalizeUploadedImage(raw, 1400);
      setFreshImage(norm);
      setFreshName(file.name);
      setUseFresh(true);
    } catch {
      onNotify(t.toasts.filterError, 'error');
    }
  };

  const handleRunOcr = async () => {
    if (!activeImageUrl) {
      onNotify(t.toasts.needImage, 'error');
      return;
    }
    ocrAbortRef.current?.abort();
    const controller = new AbortController();
    ocrAbortRef.current = controller;
    setOcrBusy(true);
    setOcrText('');
    try {
      const finalText = await streamOcrFromDataUrl(
        activeImageUrl,
        lang,
        (partial) => {
          if (!controller.signal.aborted) setOcrText(partial);
        },
        controller.signal,
        {
          onFallbackLocal: () => {
            if (!controller.signal.aborted) onNotify(t.pwa.localOcrFallback, 'info');
          },
        }
      );
      if (controller.signal.aborted) return;
      setOcrText(finalText);
      if (finalText && !contextText.trim()) {
        setContextText(finalText);
        setAttachText(true);
      }
      onNotify(t.toasts.ocrDone, 'success');
    } catch (err) {
      if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        return;
      }
      showAiError(err);
    } finally {
      if (ocrAbortRef.current === controller) {
        ocrAbortRef.current = null;
        setOcrBusy(false);
      }
    }
  };

  const handleRunTranslate = async (
    langOverride?: AppLanguage,
    sourceTextOverride?: string
  ) => {
    const destLang = langOverride ?? targetLang;
    if (langOverride) setTargetLang(langOverride);

    const textToTranslate = sourceTextOverride?.trim();
    if (!textToTranslate && !activeImageUrl && !ocrText.trim()) {
      onNotify(t.toasts.needImage, 'error');
      return;
    }

    translateAbortRef.current?.abort();
    const controller = new AbortController();
    translateAbortRef.current = controller;
    setTranslateBusy(true);
    setTranslatedText('');
    try {
      const payload = textToTranslate
        ? { text: textToTranslate, targetLang: destLang }
        : activeImageUrl
        ? { imageDataUrl: activeImageUrl, targetLang: destLang }
        : { text: ocrText.trim(), targetLang: destLang };

      const finalText = await streamTranslateDocument(
        payload,
        (partial) => {
          if (!controller.signal.aborted) setTranslatedText(partial);
        },
        controller.signal
      );
      if (controller.signal.aborted) return;
      setTranslatedText(finalText);
      onNotify(t.toasts.translateDone, 'success');
    } catch (err) {
      if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        return;
      }
      showAiError(err);
    } finally {
      if (translateAbortRef.current === controller) {
        translateAbortRef.current = null;
        setTranslateBusy(false);
      }
    }
  };

  const handleResetOcrDraft = () => {
    setOcrText('');
    try {
      localStorage.removeItem('cleardoc_draft_ocr_v1');
    } catch {
      // Ignore storage errors
    }
    onNotify(t.toasts.draftReset, 'info');
  };

  const handleResetTranslateDraft = () => {
    setTranslatedText('');
    try {
      localStorage.removeItem('cleardoc_draft_translate_v1');
    } catch {
      // Ignore storage errors
    }
    onNotify(t.toasts.draftReset, 'info');
  };

  const handleRunTable = async () => {
    if (!activeImageUrl) {
      onNotify(t.toasts.needImage, 'error');
      return;
    }
    setTableError(null);
    setTableBusy(true);
    try {
      const res = await aiExtractTable(activeImageUrl, lang);
      setTableData(res);
      onNotify(t.toasts.tableDone, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : t.toasts.apiError;
      setTableError(msg);
      showAiError(err);
    } finally {
      setTableBusy(false);
    }
  };

  const handleUploadAndExtractBill = async (file?: File) => {
    if (!file) return;
    if (!isRasterImageFile(file)) {
      onNotify(t.toasts.invalidImageFile, 'error');
      return;
    }
    setTableError(null);
    setTableBusy(true);
    try {
      const optimized = await prepareFastImageDataUrl(file, 1280, 0.8);
      setFreshImage(optimized);
      setFreshName(file.name);
      setUseFresh(true);
      const res = await aiExtractTable(optimized, lang, true);
      setTableData(res);
      onNotify(t.toasts.tableDone, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : t.toasts.apiError;
      setTableError(msg);
      showAiError(err);
    } finally {
      setTableBusy(false);
    }
  };

  const toggleChatVoice = () => {
    if (chatListening) {
      chatRecRef.current?.stop();
      setChatListening(false);
      setChatInterim('');
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => ChatSpeechRecognition;
      webkitSpeechRecognition?: new () => ChatSpeechRecognition;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      onNotify(t.voice.micUnsupported, 'error');
      return;
    }

    const rec = new Ctor();
    rec.lang = CHAT_SPEECH_LOCALE[explainLang];
    rec.continuous = false;
    rec.interimResults = true;

    rec.onresult = (event) => {
      if (chatRecRef.current !== rec) return;
      let finalChunk = '';
      let interimChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = res[0]?.transcript?.trim() || '';
        if (!transcript) continue;
        if (res.isFinal) finalChunk += (finalChunk ? ' ' : '') + transcript;
        else interimChunk += (interimChunk ? ' ' : '') + transcript;
      }
      if (finalChunk) {
        setChatInput((prev) => mergeCommittedSpeech(prev, finalChunk));
      }
      setChatInterim(interimChunk ? deduplicateAdjacentSpeech(interimChunk) : '');
    };

    rec.onerror = (event) => {
      setChatListening(false);
      setChatInterim('');
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        onNotify(t.voice.micDenied, 'error');
      }
    };

    rec.onend = () => {
      setChatListening(false);
      setChatInterim('');
    };

    chatRecRef.current = rec;
    try {
      rec.start();
      setChatListening(true);
    } catch {
      setChatListening(false);
      onNotify(t.voice.micDenied, 'error');
    }
  };

  const handleSendChat = async (
    preset?: 'summary' | 'keypoints' | 'study' | 'translate' | 'legal'
  ) => {
    if (!hasAnyChatContext) {
      onNotify(t.toasts.needContext, 'error');
      return;
    }
    if (chatListening) {
      chatRecRef.current?.stop();
      setChatListening(false);
      setChatInterim('');
    }
    const labelMap = {
      summary: t.ai.chipSummary,
      keypoints: t.ai.chipKeyPoints,
      study: t.ai.chipStudy,
      translate: t.ai.chipTranslate,
      legal: t.ai.chipLegal,
    };
    const displayMsg = preset ? labelMap[preset] : chatInput.trim();
    if (!displayMsg) return;

    const priorHistory = chatTurns.map((c) => ({ role: c.role, text: c.text }));
    const now = Date.now();
    const userTurn: ChatTurn = {
      id: `u_${now}`,
      role: 'user',
      text: displayMsg,
    };
    const replyId = `m_${now + 1}`;
    onChatTurnsChange((prev) => [...prev, userTurn, { id: replyId, role: 'model', text: '' }]);
    if (!preset) setChatInput('');
    chatAbortRef.current?.abort();
    const controller = new AbortController();
    chatAbortRef.current = controller;
    setChatBusy(true);
    let receivedAny = false;
    try {
      const finalReply = await streamChatDocument(
        {
          imageDataUrl: hasImageContext ? activeImageUrl : null,
          documentText: hasTextContext ? contextText : undefined,
          lang: explainLang,
          history: priorHistory,
          message: preset ? undefined : displayMsg,
          preset,
        },
        (partial) => {
          if (controller.signal.aborted) return;
          receivedAny = true;
          onChatTurnsChange((prev) =>
            prev.map((turn) => (turn.id === replyId ? { ...turn, text: partial } : turn))
          );
        },
        controller.signal
      );
      if (controller.signal.aborted) return;
      onChatTurnsChange((prev) =>
        prev.map((turn) => (turn.id === replyId ? { ...turn, text: finalReply } : turn))
      );
    } catch (err) {
      if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        if (!receivedAny) {
          onChatTurnsChange((prev) => prev.filter((turn) => turn.id !== replyId));
        }
        return;
      }
      if (!receivedAny) {
        onChatTurnsChange((prev) => prev.filter((turn) => turn.id !== replyId));
      }
      showAiError(err);
    } finally {
      if (chatAbortRef.current === controller) {
        chatAbortRef.current = null;
        setChatBusy(false);
      }
    }
  };

  const buildTextPdfFile = async (
    title: string,
    text: string,
    source: 'ocr' | 'translate'
  ): Promise<File | null> => {
    if (!text.trim()) {
      onNotify(t.toasts.needText, 'error');
      return null;
    }
    setExportingPdf(true);
    try {
      const { blob, pageCount } = await exportUnicodeTextToPdf(title, text);
      const filename = `${sanitizeFilename(title)}.pdf`;
      const file = new File([blob], filename, { type: 'application/pdf' });
      onRecordHistory(filename, blob.size, pageCount, source, file);
      return file;
    } catch (err) {
      console.error('Text PDF export failed:', err);
      onNotify(t.toasts.pdfGenerateError, 'error');
      return null;
    } finally {
      setExportingPdf(false);
    }
  };

  const handleTextPdfResult = (outcome: 'downloaded' | 'shared' | 'fallback-downloaded') => {
    if (outcome === 'shared') onNotify(t.toasts.pdfShared, 'success');
    else if (outcome === 'fallback-downloaded') onNotify(t.toasts.shareFallback, 'info');
    else onNotify(t.toasts.pdfDownloaded, 'success');
  };

  const copyText = async (text: string) => {
    if (!text) return;
    const ok = await copyTextToClipboard(text);
    onNotify(ok ? t.toasts.copiedText : t.pdfToText.copyFailed, ok ? 'info' : 'error');
  };

  // Editable table helpers
  const updateHeader = (colIdx: number, val: string) => {
    if (!tableData) return;
    const headers = [...tableData.headers];
    headers[colIdx] = val;
    setTableData({ ...tableData, headers });
  };

  const updateCell = (rowIdx: number, colIdx: number, val: string) => {
    if (!tableData) return;
    const rows = tableData.rows.map((r, i) => (i === rowIdx ? r.map((c, j) => (j === colIdx ? val : c)) : r));
    setTableData({ ...tableData, rows });
  };

  const addTableRow = () => {
    if (!tableData) return;
    setTableData({ ...tableData, rows: [...tableData.rows, tableData.headers.map(() => '')] });
  };

  const removeTableRow = (rowIdx: number) => {
    if (!tableData) return;
    setTableData({ ...tableData, rows: tableData.rows.filter((_, i) => i !== rowIdx) });
  };

  const addTableColumn = () => {
    if (!tableData) return;
    setTableData({
      ...tableData,
      headers: [...tableData.headers, `Col ${tableData.headers.length + 1}`],
      rows: tableData.rows.map((r) => [...r, '']),
    });
  };

  const toolTabs: Array<{ id: AiToolTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'ocr', label: t.ai.tools.ocr, icon: ScanText },
    { id: 'translate', label: t.ai.tools.translate, icon: Languages },
    { id: 'table', label: t.ai.tools.table, icon: FileSpreadsheet },
    { id: 'chat', label: t.ai.tools.chat, icon: MessageSquareText },
  ];

  return (
    <div className="space-y-6">
      <div className="max-w-3xl">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t.ai.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t.ai.subtitle}</p>
      </div>

      {/* Main Responsive Split: Source Picker (Left) + AI Tool Workspace (Right) */}
      <div className={desktopMode ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start' : 'grid grid-cols-1 gap-6 items-start'}>
        {/* Source Image Card */}
        <aside className={`${desktopMode ? 'lg:col-span-4' : ''} rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">{t.ai.sourceTitle}</h2>
            <label className="relative overflow-hidden min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
              <input
                type="file"
                accept="image/*"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                onChange={(e) => {
                  handleUploadFresh(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <Upload className="w-3.5 h-3.5" />
              <span>{t.ai.uploadFresh}</span>
            </label>
          </div>

          <div className="rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 min-h-[210px] flex items-center justify-center">
            {activeImageUrl ? (
              <img
                src={activeImageUrl}
                alt={useFresh ? freshName : scannedSource?.name || 'Document'}
                className="max-h-[300px] w-auto max-w-full object-contain rounded"
              />
            ) : (
              <div className="text-center p-4">
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  {t.ai.noSourceTitle}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t.ai.noSourceBody}</p>
              </div>
            )}
          </div>

          {(pages.length > 0 || freshImage) && (
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t.ai.fromScanned}
              </div>
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {freshImage && (
                  <button
                    type="button"
                    onClick={() => setUseFresh(true)}
                    className={`shrink-0 w-14 h-18 rounded-lg overflow-hidden border-2 bg-white ${
                      useFresh ? 'border-[#F59E0B]' : 'border-slate-200 dark:border-slate-700'
                    }`}
                    title={freshName}
                  >
                    <img src={freshImage} alt="Uploaded" className="w-full h-full object-cover" />
                  </button>
                )}
                {pages.map((pg, idx) => {
                  const selected = !useFresh && pg.id === scannedSource?.id;
                  return (
                    <button
                      key={pg.id}
                      type="button"
                      onClick={() => {
                        setUseFresh(false);
                        onSelectPage(pg.id);
                      }}
                      className={`relative shrink-0 w-14 h-18 rounded-lg overflow-hidden border-2 bg-white ${
                        selected
                          ? 'border-[#4C1D95] dark:border-amber-400'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                      title={`${t.common.page} ${idx + 1}`}
                    >
                      <img
                        src={pg.processedUrl}
                        alt={`${t.common.page} ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-0.5 right-0.5 rounded bg-slate-900/80 text-white text-[10px] px-1 tabular-nums">
                        {idx + 1}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </aside>

        {/* AI Tools Column */}
        <div className={`${desktopMode ? 'lg:col-span-8' : ''} space-y-4`}>
          <div className="flex items-center gap-1 p-1 rounded-2xl bg-slate-200/70 dark:bg-slate-800/80 overflow-x-auto">
            {toolTabs.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onToolChange(item.id)}
                  className={`flex-1 min-h-[44px] px-3.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    activeTool === item.id
                      ? 'bg-white dark:bg-slate-900 text-[#4C1D95] dark:text-amber-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* 1. OCR & Extreme Blur Rebuild */}
          {activeTool === 'ocr' && (
            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">{t.ai.ocrTitle}</h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t.ai.ocrDesc}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={ocrBusy}
                  aria-disabled={!activeImageUrl}
                  onClick={handleRunOcr}
                  className={`min-h-[46px] px-5 rounded-xl bg-[#4C1D95] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#5B21B6] disabled:opacity-40 transition-colors ${
                    !activeImageUrl ? 'opacity-55' : ''
                  }`}
                >
                  {ocrBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanText className="w-4 h-4" />}
                  <span>{ocrBusy ? t.common.processing : t.ai.runOcr}</span>
                </button>

                <div className="flex items-center gap-1.5">
                  {ocrText && (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1 hidden sm:inline">
                      {t.ai.draftSaved}
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={!ocrText}
                    onClick={() => copyText(ocrText)}
                    className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{t.common.copy}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!ocrText}
                    onClick={() => setOcrText('')}
                    className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-40"
                  >
                    {t.common.clear}
                  </button>
                  <button
                    type="button"
                    disabled={!ocrText}
                    onClick={handleResetOcrDraft}
                    title={t.ai.resetDraft}
                    className="min-h-[38px] px-2.5 rounded-xl text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{t.ai.resetDraft}</span>
                  </button>
                </div>
              </div>

              <textarea
                rows={11}
                value={ocrText}
                onChange={(e) => setOcrText(e.target.value)}
                placeholder={t.ai.ocrPlaceholder}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4 text-sm sm:text-base leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#4C1D95] dark:focus:border-amber-400"
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                {/* 1-click translate directly from extracted text */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { code: 'bn', label: t.ai.toBangla },
                      { code: 'hi', label: t.ai.toHindi },
                      { code: 'en', label: t.ai.toEnglish },
                    ] as const
                  ).map((btn) => (
                    <button
                      key={btn.code}
                      type="button"
                      disabled={!ocrText.trim() || translateBusy}
                      onClick={() => {
                        onToolChange('translate');
                        handleRunTranslate(btn.code, ocrText);
                      }}
                      className="min-h-[38px] px-3 rounded-xl border border-[#4C1D95]/30 dark:border-purple-400/35 bg-[#4C1D95]/6 dark:bg-purple-500/12 text-[#4C1D95] dark:text-purple-200 text-xs font-semibold hover:bg-[#4C1D95]/14 disabled:opacity-40 transition-colors whitespace-nowrap"
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>

                <PdfActionButtons
                  busy={exportingPdf}
                  muted={!ocrText.trim()}
                  buildPdf={() =>
                    buildTextPdfFile(
                      `Clean_OCR_${new Date().toISOString().slice(0, 10)}`,
                      ocrText,
                      'ocr'
                    )
                  }
                  downloadLabel={t.ai.downloadCleanPdf}
                  shareLabel={t.ai.sharePdf}
                  onShareFile={onSharePdfFile}
                  onResult={handleTextPdfResult}
                  onError={() => onNotify(t.toasts.pdfGenerateError, 'error')}
                />
              </div>
            </section>
          )}

          {/* 2. Document Translator */}
          {activeTool === 'translate' && (
            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {t.ai.translateTitle}
                </h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  {t.ai.translateDesc}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { code: 'bn', label: t.ai.toBangla },
                      { code: 'hi', label: t.ai.toHindi },
                      { code: 'en', label: t.ai.toEnglish },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      disabled={translateBusy}
                      aria-disabled={!activeImageUrl && !ocrText.trim()}
                      onClick={() => handleRunTranslate(opt.code)}
                      className={`min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-semibold border inline-flex items-center gap-1.5 transition-colors disabled:opacity-40 whitespace-nowrap ${
                        !activeImageUrl && !ocrText.trim() ? 'opacity-55 ' : ''
                      }${
                        targetLang === opt.code
                          ? 'bg-[#4C1D95] text-white border-[#4C1D95]'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 border-slate-300 dark:border-slate-700 hover:border-[#4C1D95]'
                      }`}
                    >
                      {translateBusy && targetLang === opt.code ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Languages className="w-3.5 h-3.5" />
                      )}
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  {translatedText && (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1 hidden sm:inline">
                      {t.ai.draftSaved}
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={!translatedText}
                    onClick={() => copyText(translatedText)}
                    className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{t.common.copy}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!translatedText}
                    onClick={() => setTranslatedText('')}
                    className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-40"
                  >
                    {t.common.clear}
                  </button>
                  <button
                    type="button"
                    disabled={!translatedText}
                    onClick={handleResetTranslateDraft}
                    title={t.ai.resetDraft}
                    className="min-h-[38px] px-2.5 rounded-xl text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{t.ai.resetDraft}</span>
                  </button>
                </div>
              </div>

              <textarea
                rows={11}
                value={translatedText}
                onChange={(e) => setTranslatedText(e.target.value)}
                placeholder={t.ai.translatePlaceholder}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4 text-sm sm:text-base leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#4C1D95] dark:focus:border-amber-400"
              />

              <div className="flex flex-wrap items-center justify-end gap-2.5">
                <PdfActionButtons
                  busy={exportingPdf}
                  muted={!translatedText.trim()}
                  buildPdf={() =>
                    buildTextPdfFile(
                      `Translated_${targetLang.toUpperCase()}_${new Date().toISOString().slice(0, 10)}`,
                      translatedText,
                      'translate'
                    )
                  }
                  downloadLabel={t.ai.downloadTranslatedPdf}
                  shareLabel={t.ai.sharePdf}
                  onShareFile={onSharePdfFile}
                  onResult={handleTextPdfResult}
                  onError={() => onNotify(t.toasts.pdfGenerateError, 'error')}
                />
              </div>
            </section>
          )}

          {/* 3. Bill / Table to Excel CSV */}
          {activeTool === 'table' && (
            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">{t.ai.tableTitle}</h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t.ai.tableDesc}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={tableBusy}
                  aria-disabled={!activeImageUrl}
                  onClick={handleRunTable}
                  className={`min-h-[46px] px-5 rounded-xl bg-[#4C1D95] text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#5B21B6] disabled:opacity-40 cursor-pointer ${
                    !activeImageUrl ? 'opacity-55' : ''
                  }`}
                >
                  {tableBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="w-4 h-4" />
                  )}
                  <span>{tableBusy ? t.common.processing : t.ai.runTable}</span>
                </button>

                <label
                  className={`relative overflow-hidden min-h-[46px] px-4 rounded-xl border border-[#4C1D95]/35 dark:border-purple-400/40 bg-[#4C1D95]/8 dark:bg-purple-500/15 text-[#4C1D95] dark:text-purple-200 text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#4C1D95]/15 transition-colors cursor-pointer ${
                    tableBusy ? 'opacity-50 pointer-events-none' : ''
                  }`}
                >
                  <Upload className="w-4 h-4 shrink-0" />
                  <span>{t.ai.uploadBillPhoto}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={tableBusy}
                    onChange={(e) => {
                      const picked = e.target.files?.[0];
                      e.target.value = '';
                      void handleUploadAndExtractBill(picked);
                    }}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </label>
              </div>

              {tableBusy && (
                <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-[#4C1D95] dark:text-purple-300">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>{t.ai.extractingBill}</span>
                </div>
              )}

              {tableError && (
                <p className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 px-3.5 py-2.5 text-xs sm:text-sm text-rose-700 dark:text-rose-300">
                  {tableError}
                </p>
              )}

              {tableData && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-400 tabular-nums">
                      {tableData.rows.length} {t.ai.rowsDetected}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        downloadCsvFromTable(tableData, tableData.title);
                        onNotify(t.toasts.csvDownloaded, 'success');
                      }}
                      className="min-h-[38px] px-3.5 rounded-xl bg-emerald-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-emerald-800 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>{t.ai.downloadCsv}</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div className="flex-1 min-w-[200px]">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        {t.ai.tableTitleInput}
                      </label>
                      <input
                        type="text"
                        value={tableData.title}
                        onChange={(e) => setTableData({ ...tableData, title: e.target.value })}
                        className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={addTableRow}
                        className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{t.common.addRow}</span>
                      </button>
                      <button
                        type="button"
                        onClick={addTableColumn}
                        className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{t.common.addColumn}</span>
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                    <table className="w-full border-collapse text-sm tabular-nums">
                      <thead>
                        <tr className="bg-slate-100 dark:bg-slate-800">
                          {tableData.headers.map((h, ci) => (
                            <th key={ci} className="p-1.5 border-b border-r border-slate-200 dark:border-slate-700 min-w-[120px]">
                              <input
                                type="text"
                                value={h}
                                onChange={(e) => updateHeader(ci, e.target.value)}
                                className="w-full bg-transparent px-2 py-1.5 font-semibold text-slate-900 dark:text-white focus:outline-none focus:bg-white dark:focus:bg-slate-900 rounded"
                              />
                            </th>
                          ))}
                          <th className="w-10 border-b border-slate-200 dark:border-slate-700" />
                        </tr>
                      </thead>
                      <tbody>
                        {tableData.rows.map((row, ri) => (
                          <tr
                            key={ri}
                            className="border-b last:border-b-0 border-slate-100 dark:border-slate-800"
                          >
                            {row.map((cell, ci) => (
                              <td
                                key={ci}
                                className="p-1 border-r border-slate-100 dark:border-slate-800"
                              >
                                <input
                                  type="text"
                                  value={cell}
                                  onChange={(e) => updateCell(ri, ci, e.target.value)}
                                  className="w-full bg-transparent px-2 py-1.5 text-slate-800 dark:text-slate-200 focus:outline-none focus:bg-slate-50 dark:focus:bg-slate-950 rounded"
                                />
                              </td>
                            ))}
                            <td className="p-1 text-center">
                              <button
                                type="button"
                                onClick={() => removeTableRow(ri)}
                                className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                                aria-label={t.common.delete}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        downloadCsvFromTable(tableData, tableData.title);
                        onNotify(t.toasts.csvDownloaded, 'success');
                      }}
                      className="min-h-[46px] px-5 rounded-xl bg-emerald-700 text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-emerald-800 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>{t.ai.downloadCsv}</span>
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* 4. Explainer & Grounded Chat with Document */}
          {activeTool === 'chat' && (
            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">{t.ai.chatTitle}</h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t.ai.chatDesc}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div
                    role="group"
                    aria-label="Explanation language"
                    className="inline-flex gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-semibold"
                  >
                    {(['bn', 'hi', 'en'] as AppLanguage[]).map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setExplainLang(code)}
                        className={`min-h-[30px] rounded-lg px-2.5 transition-colors cursor-pointer ${
                          explainLang === code
                            ? 'bg-[#4C1D95] text-white'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70'
                        }`}
                      >
                        {code === 'bn' ? 'বাংলা' : code === 'hi' ? 'हिन्दी' : 'EN'}
                      </button>
                    ))}
                  </div>
                  {chatTurns.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onChatTurnsChange([])}
                      className="min-h-[38px] px-3 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0 cursor-pointer"
                    >
                      {t.ai.clearChat}
                    </button>
                  )}
                </div>
              </div>

              {/* Document Context Attachment Controls (Image and/or Extracted Text) */}
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 inline-flex items-center gap-1.5 mr-1">
                    <Paperclip className="w-3.5 h-3.5" />
                    <span>{t.ai.attachContextLabel}:</span>
                  </span>

                  <button
                    type="button"
                    disabled={!activeImageUrl}
                    onClick={() => setAttachImage((v) => !v)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors disabled:opacity-40 whitespace-nowrap ${
                      hasImageContext
                        ? 'bg-[#4C1D95] text-white border-[#4C1D95]'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>{t.ai.attachImage}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAttachText((v) => {
                        const next = !v;
                        if (next && !contextText.trim() && ocrText.trim()) {
                          setContextText(ocrText);
                        }
                        return next;
                      });
                    }}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      attachText
                        ? 'bg-[#4C1D95] text-white border-[#4C1D95]'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{t.ai.attachText}</span>
                  </button>

                  {ocrText.trim() && attachText && contextText !== ocrText && (
                    <button
                      type="button"
                      onClick={() => setContextText(ocrText)}
                      className="min-h-[34px] px-2.5 rounded-lg text-xs font-medium text-[#4C1D95] dark:text-amber-400 hover:underline whitespace-nowrap"
                    >
                      {t.ai.useOcrText}
                    </button>
                  )}
                </div>

                {attachText && (
                  <textarea
                    rows={3}
                    value={contextText}
                    onChange={(e) => setContextText(e.target.value)}
                    placeholder={t.ai.textContextPlaceholder}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#4C1D95] dark:focus:border-amber-400"
                  />
                )}

                {!hasAnyChatContext && (
                  <p className="text-xs text-amber-700 dark:text-amber-400">
                    {t.ai.noContextAttached}
                  </p>
                )}
              </div>

              {/* Conversation transcript */}
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 min-h-[260px] max-h-[420px] overflow-y-auto space-y-3">
                {chatTurns.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-14">
                    {t.ai.chatEmpty}
                  </p>
                ) : (
                  chatTurns.map((turn, idx) => (
                    <div
                      key={turn.id}
                      className={`flex flex-col ${turn.role === 'user' ? 'items-end' : 'items-start'}`}
                    >
                      {(turn.role === 'user' || turn.text.length > 0) && (
                        <div
                          className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                            turn.role === 'user'
                              ? 'bg-[#4C1D95] text-white'
                              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {turn.text}
                        </div>
                      )}
                      {turn.role === 'model' &&
                        turn.text.length > 0 &&
                        !(chatBusy && idx === chatTurns.length - 1) && (
                        <div className="flex flex-wrap items-center gap-2 mt-2 px-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              void copyText(turn.text);
                              setCopiedTurnId(turn.id);
                              window.setTimeout(() => {
                                setCopiedTurnId((cur) => (cur === turn.id ? null : cur));
                              }, 1500);
                            }}
                            className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {copiedTurnId === turn.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>{t.common.copy}</span>
                          </button>
                          <PdfActionButtons
                            size="sm"
                            busy={exportingPdf}
                            buildPdf={() =>
                              buildTextPdfFile(
                                `ClearDoc_Reply_${idx + 1}_${new Date().toISOString().slice(0, 10)}`,
                                turn.text,
                                'ocr'
                              )
                            }
                            downloadLabel={t.ai.exportReplyPdf}
                            shareLabel={t.ai.shareReplyPdf}
                            onShareFile={onSharePdfFile}
                            onResult={handleTextPdfResult}
                            onError={() => onNotify(t.toasts.pdfGenerateError, 'error')}
                          />
                        </div>
                      )}
                    </div>
                  ))
                )}
                {chatBusy && (
                  <div className="inline-flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 px-2 py-1">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{t.common.processing}</span>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              {/* 4 Quick Action Chips directly above input box */}
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'summary', label: t.ai.chipSummary },
                    { id: 'keypoints', label: t.ai.chipKeyPoints },
                    { id: 'study', label: t.ai.chipStudy },
                    { id: 'legal', label: t.ai.chipLegal },
                    { id: 'translate', label: t.ai.chipTranslate },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    disabled={chatBusy}
                    aria-disabled={!hasAnyChatContext}
                    onClick={() => handleSendChat(chip.id)}
                    className={`min-h-[38px] px-3.5 rounded-xl border border-[#4C1D95]/30 dark:border-purple-400/35 bg-[#4C1D95]/6 dark:bg-purple-500/12 text-[#4C1D95] dark:text-purple-200 text-xs sm:text-sm font-semibold hover:bg-[#4C1D95]/14 disabled:opacity-40 transition-colors whitespace-nowrap ${
                      !hasAnyChatContext ? 'opacity-55' : ''
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              {/* Input bar with Web Speech API voice mic */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendChat();
                }}
                className="flex items-center gap-2"
              >
                <button
                  type="button"
                  onClick={toggleChatVoice}
                  disabled={!hasAnyChatContext || chatBusy}
                  title={chatListening ? t.ai.voiceAskStop : t.ai.voiceAskStart}
                  aria-label={chatListening ? t.ai.voiceAskStop : t.ai.voiceAskStart}
                  className={`relative min-w-[46px] min-h-[46px] rounded-xl flex items-center justify-center border transition-colors shrink-0 disabled:opacity-40 ${
                    chatListening
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-[#4C1D95] dark:hover:border-amber-400'
                  }`}
                >
                  {chatListening && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 rounded-xl bg-rose-500/35 animate-ping"
                    />
                  )}
                  {chatListening ? (
                    <MicOff className="relative w-4 h-4" />
                  ) : (
                    <Mic className="w-4 h-4" />
                  )}
                </button>

                <input
                  type="text"
                  value={chatInterim ? `${chatInput}${chatInput ? ' ' : ''}${chatInterim}` : chatInput}
                  onChange={(e) => {
                    setChatInterim('');
                    setChatInput(e.target.value);
                  }}
                  placeholder={chatListening ? t.voice.listening : t.ai.chatPlaceholder}
                  disabled={!hasAnyChatContext || chatBusy}
                  className="flex-1 min-w-0 min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#4C1D95] dark:focus:border-amber-400"
                />
                <button
                  type="submit"
                  disabled={!hasAnyChatContext || !chatInput.trim() || chatBusy}
                  className="min-h-[46px] px-4 sm:px-5 rounded-xl bg-[#4C1D95] text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#5B21B6] disabled:opacity-40 shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">{t.ai.send}</span>
                </button>
              </form>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
