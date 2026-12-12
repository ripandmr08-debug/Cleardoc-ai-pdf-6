import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Copy,
  Download,
  Eye,
  FileArchive,
  FileImage,
  FilePenLine,
  FilePlus2,
  FileText,
  Layers,
  Loader2,
  Lock,
  Move,
  PenLine,
  QrCode,
  Scissors,
  Share2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import QRCode from 'qrcode';
import {
  AppLanguage,
  HistoryItem,
  MarginOption,
  OrientationOption,
  PageSizeOption,
  PdfCreateSettings,
  PdfSubTab,
  ScannedPage,
  SignaturePlacement,
  SignaturePresetPosition,
  StampOption,
  TargetKbOption,
} from '../types';
import { TranslationDict } from '../i18n/translations';
import { generatePdfFromPages } from '../utils/pdfEngine';
import {
  compressExistingPdf,
  ConvertedPdfPage,
  convertPdfToJpgs,
  getPdfPageCount,
  isPdfFile,
  mergePdfFiles,
  parsePageRanges,
  PdfToolProgress,
  splitPdfFile,
} from '../utils/pdfToolkit';
import {
  copyTransparentPngDataUrl,
  downloadBlob,
  formatBytes,
  sanitizeFilename,
} from '../utils/fileHelpers';
import { aiAutoName, AiServiceError } from '../utils/aiClient';
import { resolveSignaturePlacement } from '../utils/signatureLayout';
import { SignatureModal } from './SignatureModal';
import { SignaturePlacementModal } from './SignaturePlacementModal';
import { PdfPreviewModal } from './PdfPreviewModal';
import { ExamResizerPanel } from './ExamResizerPanel';
import { ExportActionMenu, ExportOutcome } from './ExportActionMenu';
import { PdfActionButtons } from './PdfActionButtons';

interface PdfStudioTabProps {
  t: TranslationDict;
  lang: AppLanguage;
  desktopMode?: boolean;
  subTab: PdfSubTab;
  onSubTabChange: (tab: PdfSubTab) => void;
  pages: ScannedPage[];
  settings: PdfCreateSettings;
  onSettingsChange: (patch: Partial<PdfCreateSettings>) => void;
  onGoToScan: () => void;
  onGoToSignature?: () => void;
  onOpenEditPdf: () => void;
  onRecordHistory: (
    name: string,
    sizeBytes: number,
    pages: number,
    source: HistoryItem['source'],
    pdfBlob?: Blob
  ) => void;
  onSharePdfFile: (file: File) => Promise<'shared' | 'cancelled' | 'fallback'>;
  onMarkSaved: () => void;
  onNotify: (text: string, type: 'success' | 'error' | 'info') => void;
}

const STAMPS: StampOption[] = ['none', 'PAID', 'APPROVED', 'CONFIDENTIAL', 'VERIFIED'];

function formatQrPayload(raw: string): { payload: string; isUpi: boolean } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^upi:\/\//i.test(trimmed)) {
    return { payload: trimmed, isUpi: true };
  }
  if (/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(trimmed)) {
    return { payload: `upi://pay?pa=${encodeURIComponent(trimmed)}&cu=INR`, isUpi: true };
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return { payload: trimmed, isUpi: false };
  }
  if (/^[a-zA-Z0-9-]+(\.[a-zA-Z]{2,})(\/.*)?$/.test(trimmed)) {
    return { payload: `https://${trimmed}`, isUpi: false };
  }
  return { payload: trimmed, isUpi: false };
}

export const PdfStudioTab: React.FC<PdfStudioTabProps> = ({
  t,
  lang,
  desktopMode = false,
  subTab,
  onSubTabChange,
  pages,
  settings,
  onSettingsChange,
  onGoToScan,
  onGoToSignature,
  onOpenEditPdf,
  onRecordHistory,
  onSharePdfFile,
  onMarkSaved,
  onNotify,
}) => {
  // Lightweight local fileName state so typing never re-renders the parent App shell on each keystroke
  const [fileNameDraft, setFileNameDraft] = useState(settings.fileName);
  const fileNameDraftRef = useRef(settings.fileName);
  const fileNameTimerRef = useRef<number | null>(null);
  const onSettingsChangeRef = useRef(onSettingsChange);
  onSettingsChangeRef.current = onSettingsChange;
  const settingsFileNameRef = useRef(settings.fileName);
  settingsFileNameRef.current = settings.fileName;

  // Sub-tab A state
  const [estimatedBytes, setEstimatedBytes] = useState<number | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [building, setBuilding] = useState(false);
  const [autoNaming, setAutoNaming] = useState(false);
  const [showSigModal, setShowSigModal] = useState(false);
  const [showSigPlaceModal, setShowSigPlaceModal] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  // Sub-tab B: Merge
  const [mergeList, setMergeList] = useState<Array<{ id: string; file: File }>>([]);
  const [mergedFile, setMergedFile] = useState<File | null>(null);
  const [merging, setMerging] = useState(false);

  // Sub-tab B: Split
  const [splitFile, setSplitFile] = useState<File | null>(null);
  const [splitPageCount, setSplitPageCount] = useState<number>(0);
  const [splitRange, setSplitRange] = useState('1');
  const [splitResultFile, setSplitResultFile] = useState<File | null>(null);
  const [splitting, setSplitting] = useState(false);

  // Sub-tab B: PDF to JPG
  const [jpgFile, setJpgFile] = useState<File | null>(null);
  const [jpgPages, setJpgPages] = useState<ConvertedPdfPage[]>([]);
  const [convertingJpg, setConvertingJpg] = useState(false);
  const [jpgProgress, setJpgProgress] = useState<PdfToolProgress | null>(null);
  const jpgPagesRef = useRef<ConvertedPdfPage[]>([]);
  jpgPagesRef.current = jpgPages;
  const jpgAbortRef = useRef<AbortController | null>(null);
  const downloadAllTimersRef = useRef<number[]>([]);

  // Sub-tab B: Compress existing PDF
  const [compFile, setCompFile] = useState<File | null>(null);
  const [compTarget, setCompTarget] = useState<TargetKbOption>('200');
  const [compResultSize, setCompResultSize] = useState<number | null>(null);
  const [compResultFile, setCompResultFile] = useState<File | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [compProgress, setCompProgress] = useState<PdfToolProgress | null>(null);
  const compAbortRef = useRef<AbortController | null>(null);

  const revokeJpgUrls = (items: ConvertedPdfPage[]) => {
    for (const item of items) {
      URL.revokeObjectURL(item.objectUrl);
    }
  };

  useEffect(() => {
    if (settings.fileName !== fileNameDraftRef.current) {
      fileNameDraftRef.current = settings.fileName;
      setFileNameDraft(settings.fileName);
    }
  }, [settings.fileName]);

  useEffect(() => {
    return () => {
      if (fileNameTimerRef.current !== null) {
        window.clearTimeout(fileNameTimerRef.current);
        fileNameTimerRef.current = null;
      }
      if (fileNameDraftRef.current !== settingsFileNameRef.current) {
        onSettingsChangeRef.current({ fileName: fileNameDraftRef.current });
      }
      jpgAbortRef.current?.abort();
      compAbortRef.current?.abort();
      downloadAllTimersRef.current.forEach((id) => window.clearTimeout(id));
      downloadAllTimersRef.current = [];
      revokeJpgUrls(jpgPagesRef.current);
    };
  }, []);

  const handleFileNameChange = (value: string) => {
    fileNameDraftRef.current = value;
    setFileNameDraft(value);
    if (fileNameTimerRef.current !== null) {
      window.clearTimeout(fileNameTimerRef.current);
    }
    fileNameTimerRef.current = window.setTimeout(() => {
      fileNameTimerRef.current = null;
      onSettingsChangeRef.current({ fileName: fileNameDraftRef.current });
    }, 220);
  };

  const flushFileName = () => {
    if (fileNameTimerRef.current !== null) {
      window.clearTimeout(fileNameTimerRef.current);
      fileNameTimerRef.current = null;
    }
    if (fileNameDraftRef.current !== settingsFileNameRef.current) {
      onSettingsChangeRef.current({ fileName: fileNameDraftRef.current });
    }
  };

  // Live debounced KB estimation for Create PDF (excludes fileName and raw qrText to avoid rebuilds while typing)
  const {
    pageSize: estPageSize,
    orientation: estOrientation,
    margin: estMargin,
    pageNumbers: estPageNumbers,
    targetKb: estTargetKb,
    password: estPassword,
    stamp: estStamp,
    watermark: estWatermark,
    signatureDataUrl: estSignatureDataUrl,
    qrDataUrl: estQrDataUrl,
  } = settings;
  const estSigPageTarget = settings.signaturePlacement?.pageTarget ?? 'last';
  const currentSigPlacement = resolveSignaturePlacement(settings.signaturePlacement);
  const updateSigPlacement = (patch: Partial<SignaturePlacement>) => {
    onSettingsChange({
      signaturePlacement: { ...currentSigPlacement, ...patch },
    });
  };

  useEffect(() => {
    if (subTab !== 'create' || pages.length === 0) {
      setEstimatedBytes(null);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    setEstimating(true);
    const estimateSettings: PdfCreateSettings = {
      fileName: 'estimate',
      pageSize: estPageSize,
      orientation: estOrientation,
      margin: estMargin,
      pageNumbers: estPageNumbers,
      targetKb: estTargetKb,
      password: estPassword,
      stamp: estStamp,
      watermark: estWatermark,
      signatureDataUrl: estSignatureDataUrl,
      signaturePlacement: resolveSignaturePlacement({ pageTarget: estSigPageTarget }),
      qrText: '',
      qrDataUrl: estQrDataUrl,
    };
    const timer = window.setTimeout(async () => {
      try {
        const { blob } = await generatePdfFromPages(pages, estimateSettings, 1150, controller.signal);
        if (!cancelled) setEstimatedBytes(blob.size);
      } catch (err) {
        if (!cancelled && !(err instanceof DOMException && err.name === 'AbortError')) {
          setEstimatedBytes(null);
        }
      } finally {
        if (!cancelled) setEstimating(false);
      }
    }, 400);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [
    subTab,
    pages,
    estPageSize,
    estOrientation,
    estMargin,
    estPageNumbers,
    estTargetKb,
    estPassword,
    estStamp,
    estWatermark,
    estSignatureDataUrl,
    estSigPageTarget,
    estQrDataUrl,
  ]);

  // Generate crisp QR code PNG whenever user pastes or edits a UPI ID or URL
  useEffect(() => {
    const info = formatQrPayload(settings.qrText);
    if (!info) {
      if (settings.qrDataUrl !== null) {
        onSettingsChange({ qrDataUrl: null });
      }
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      QRCode.toDataURL(info.payload, {
        width: 320,
        margin: 1,
        errorCorrectionLevel: 'M',
        color: { dark: '#0f172a', light: '#ffffff' },
      })
        .then((url) => {
          if (!cancelled && url !== settings.qrDataUrl) {
            onSettingsChange({ qrDataUrl: url });
          }
        })
        .catch(() => {
          if (!cancelled && settings.qrDataUrl !== null) {
            onSettingsChange({ qrDataUrl: null });
          }
        });
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.qrText]);

  const handleAiAutoName = async () => {
    if (pages.length === 0) return;
    setAutoNaming(true);
    try {
      const { filename } = await aiAutoName(pages[0].processedUrl, lang);
      onSettingsChange({ fileName: filename });
      onNotify(t.toasts.autoNameDone, 'success');
    } catch (err) {
      if (err instanceof AiServiceError) {
        if (err.status === 403 || err.status === 400) onNotify(t.toasts.apiKeyError, 'error');
        else if (err.status === 429) onNotify(t.toasts.quotaError, 'error');
        else onNotify(err.message || t.toasts.apiError, 'error');
      } else {
        onNotify(t.toasts.apiError, 'error');
      }
    } finally {
      setAutoNaming(false);
    }
  };

  const buildPdfFile = async (): Promise<File> => {
    flushFileName();
    const activeName = fileNameDraftRef.current;
    setBuilding(true);
    try {
      const { blob } = await generatePdfFromPages(
        pages,
        { ...settings, fileName: activeName },
        1500
      );
      setEstimatedBytes(blob.size);
      const filename = `${sanitizeFilename(activeName, 'ClearDoc_Document')}.pdf`;
      return new File([blob], filename, { type: 'application/pdf' });
    } finally {
      setBuilding(false);
    }
  };

  const handleExportComplete = (outcome: ExportOutcome, file: File) => {
    if (outcome === 'downloaded') onNotify(t.toasts.pdfDownloaded, 'success');
    else if (outcome === 'shared') onNotify(t.toasts.pdfShared, 'success');
    else if (outcome === 'whatsapp-fallback') onNotify(t.toasts.shareFallback, 'info');
    onRecordHistory(file.name, file.size, pages.length, 'scan', file);
    onMarkSaved();
  };

  const handleExportPdf = async (mode: 'download' | 'share') => {
    if (pages.length === 0) return;
    try {
      const file = await buildPdfFile();
      if (mode === 'download') {
        downloadBlob(file, file.name);
        handleExportComplete('downloaded', file);
      } else {
        onRecordHistory(file.name, file.size, pages.length, 'scan', file);
        onMarkSaved();
        await onSharePdfFile(file);
      }
    } catch (err) {
      console.error('PDF export failed:', err);
      onNotify(t.toasts.pdfGenerateError, 'error');
    }
  };

  // Toolkit handlers
  const handleAddMergeFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const pdfs = Array.from(files)
      .filter((f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'))
      .map((file) => ({ id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, file }));
    if (pdfs.length === 0) {
      onNotify(t.toasts.pdfReadError, 'error');
      return;
    }
    setMergeList((prev) => [...prev, ...pdfs]);
    setMergedFile(null);
  };

  const moveMergeItem = (index: number, dir: -1 | 1) => {
    setMergeList((prev) => {
      const next = [...prev];
      const target = index + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setMergedFile(null);
  };

  const buildMergedPdfFile = async (): Promise<File | null> => {
    if (mergeList.length < 2) {
      onNotify(t.pdf.toolkit.needTwoPdfs, 'error');
      return null;
    }
    if (mergedFile) return mergedFile;
    setMerging(true);
    try {
      const { blob, pageCount } = await mergePdfFiles(mergeList.map((m) => m.file));
      const filename = `Merged_${new Date().toISOString().slice(0, 10)}.pdf`;
      const file = new File([blob], filename, { type: 'application/pdf' });
      setMergedFile(file);
      onRecordHistory(filename, blob.size, pageCount, 'merge', file);
      return file;
    } catch {
      onNotify(t.toasts.pdfReadError, 'error');
      return null;
    } finally {
      setMerging(false);
    }
  };

  const handleSelectSplitPdf = async (file?: File) => {
    if (!file) return;
    try {
      const count = await getPdfPageCount(file);
      setSplitFile(file);
      setSplitPageCount(count);
      setSplitRange(count > 1 ? `1-${Math.min(2, count)}` : '1');
      setSplitResultFile(null);
    } catch {
      onNotify(t.toasts.pdfReadError, 'error');
    }
  };

  const buildSplitPdfFile = async (): Promise<File | null> => {
    if (!splitFile) {
      onNotify(t.toasts.selectPdfFirst, 'error');
      return null;
    }
    const indices = parsePageRanges(splitRange, splitPageCount);
    if (!indices) {
      onNotify(t.pdf.toolkit.invalidRange, 'error');
      return null;
    }
    if (splitResultFile) return splitResultFile;
    setSplitting(true);
    try {
      const { blob, pageCount } = await splitPdfFile(splitFile, indices);
      const base = sanitizeFilename(splitFile.name, 'Document');
      const filename = `${base}_pages.pdf`;
      const file = new File([blob], filename, { type: 'application/pdf' });
      setSplitResultFile(file);
      onRecordHistory(filename, blob.size, pageCount, 'split', file);
      return file;
    } catch {
      onNotify(t.toasts.pdfReadError, 'error');
      return null;
    } finally {
      setSplitting(false);
    }
  };

  const handleConvertJpg = async (file?: File) => {
    const target = file || jpgFile;
    if (!target) {
      onNotify(t.toasts.selectPdfFirst, 'error');
      return;
    }
    if (!isPdfFile(target)) {
      onNotify(t.toasts.pdfReadError, 'error');
      return;
    }
    jpgAbortRef.current?.abort();
    const controller = new AbortController();
    jpgAbortRef.current = controller;

    if (jpgPagesRef.current.length > 0) {
      revokeJpgUrls(jpgPagesRef.current);
      setJpgPages([]);
    }
    if (file) {
      setJpgFile(file);
    }
    setConvertingJpg(true);
    setJpgProgress(null);
    try {
      const results = await convertPdfToJpgs(target, 2, {
        signal: controller.signal,
        onProgress: (progress) => {
          if (!controller.signal.aborted) setJpgProgress(progress);
        },
        onPage: (page) => {
          if (!controller.signal.aborted) {
            setJpgPages((prev) => [...prev, page]);
          }
        },
      });
      if (!controller.signal.aborted) {
        setJpgPages(results);
        onNotify(t.toasts.jpgsDone, 'success');
      } else {
        revokeJpgUrls(results);
      }
    } catch (err) {
      if (jpgAbortRef.current === controller) {
        setJpgPages([]);
      }
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        onNotify(t.toasts.pdfReadError, 'error');
      }
    } finally {
      if (jpgAbortRef.current === controller) {
        setConvertingJpg(false);
        setJpgProgress(null);
        jpgAbortRef.current = null;
      }
    }
  };

  const handleDownloadAllJpgs = () => {
    downloadAllTimersRef.current.forEach((id) => window.clearTimeout(id));
    downloadAllTimersRef.current = [];
    const base = sanitizeFilename(jpgFile?.name || 'PDF_Page', 'PDF_Page');
    jpgPages.forEach((p, idx) => {
      const id = window.setTimeout(() => {
        downloadBlob(p.blob, `${base}_page_${p.pageNumber}.jpg`);
      }, idx * 140);
      downloadAllTimersRef.current.push(id);
    });
  };

  const buildCompressedPdfFile = async (): Promise<File | null> => {
    if (!compFile) {
      onNotify(t.toasts.selectPdfFirst, 'error');
      return null;
    }
    if (!isPdfFile(compFile)) {
      onNotify(t.toasts.pdfReadError, 'error');
      return null;
    }
    if (compResultFile) return compResultFile;
    compAbortRef.current?.abort();
    const controller = new AbortController();
    compAbortRef.current = controller;
    setCompressing(true);
    setCompResultSize(null);
    setCompProgress(null);
    try {
      const { blob, pageCount } = await compressExistingPdf(compFile, compTarget, {
        signal: controller.signal,
        onProgress: (progress) => {
          if (!controller.signal.aborted) setCompProgress(progress);
        },
      });
      if (controller.signal.aborted) return null;
      setCompResultSize(blob.size);
      const base = sanitizeFilename(compFile.name, 'Document');
      const filename = `${base}_under${compTarget}KB.pdf`;
      const file = new File([blob], filename, { type: 'application/pdf' });
      setCompResultFile(file);
      onRecordHistory(filename, blob.size, pageCount, 'compress', file);
      return file;
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        onNotify(t.toasts.pdfReadError, 'error');
      }
      return null;
    } finally {
      if (compAbortRef.current === controller) {
        setCompressing(false);
        setCompProgress(null);
        compAbortRef.current = null;
      }
    }
  };

  const handleCopySavedSignature = async () => {
    if (!settings.signatureDataUrl) return;
    const outcome = await copyTransparentPngDataUrl(
      settings.signatureDataUrl,
      'ClearDoc_Signature.png'
    );
    onNotify(outcome === 'copied' ? t.pdf.sigCopiedPng : t.pdf.sigCopiedFallback, 'success');
  };

  const notifyPdfActionResult = (
    outcome: 'downloaded' | 'shared' | 'fallback-downloaded',
    downloadToast: string
  ) => {
    if (outcome === 'shared') onNotify(t.toasts.pdfShared, 'success');
    else if (outcome === 'fallback-downloaded') onNotify(t.toasts.shareFallback, 'info');
    else onNotify(downloadToast, 'success');
  };

  const kbOptions: Array<{ id: TargetKbOption; label: string }> = [
    { id: 'original', label: t.pdf.originalSize },
    { id: '500', label: t.pdf.under500 },
    { id: '200', label: t.pdf.under200 },
    { id: '100', label: t.pdf.under100 },
  ];

  return (
    <div className="space-y-6">
      {/* Sub-tab segmented switch + Prominent Edit PDF button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-slate-200/70 dark:bg-slate-800/80 overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => onSubTabChange('create')}
            className={`min-h-[44px] px-4 sm:px-5 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'create'
                ? 'bg-white dark:bg-slate-900 text-[#4C1D95] dark:text-amber-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t.pdf.subCreate}
          </button>
          <button
            type="button"
            onClick={() => onSubTabChange('toolkit')}
            className={`min-h-[44px] px-4 sm:px-5 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'toolkit'
                ? 'bg-white dark:bg-slate-900 text-[#4C1D95] dark:text-amber-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t.pdf.subToolkit}
          </button>
          <button
            type="button"
            onClick={() => onSubTabChange('resizer')}
            className={`min-h-[44px] px-4 sm:px-5 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'resizer'
                ? 'bg-white dark:bg-slate-900 text-[#4C1D95] dark:text-amber-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t.pdf.subResizer}
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenEditPdf}
          className="min-h-[44px] px-4 sm:px-5 rounded-xl bg-[#F59E0B] text-slate-950 border-2 border-amber-600/35 hover:bg-amber-400 dark:bg-amber-400 dark:text-slate-950 dark:border-amber-300 dark:hover:bg-amber-300 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-xs active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
        >
          <FilePenLine className="w-4 h-4 stroke-[2.25] shrink-0" />
          <span>{t.pdfEditor.buttonLabel}</span>
        </button>
      </div>

      {subTab === 'resizer' ? (
        <ExamResizerPanel t={t} onNotify={onNotify} />
      ) : subTab === 'create' ? (
        pages.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center">
            <div className="w-14 h-14 rounded-2xl bg-[#4C1D95]/10 dark:bg-purple-500/15 text-[#4C1D95] dark:text-amber-400 flex items-center justify-center mx-auto mb-4">
              <FileText className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.pdf.emptyCreateTitle}</h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              {t.pdf.emptyCreateBody}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onGoToScan}
                className="min-h-[46px] px-5 rounded-xl bg-[#4C1D95] text-white text-sm font-semibold hover:bg-[#5B21B6] transition-colors"
              >
                {t.common.goToScan}
              </button>
              <button
                type="button"
                onClick={onOpenEditPdf}
                className="min-h-[46px] px-5 rounded-xl bg-[#F59E0B] text-slate-950 border-2 border-amber-600/35 hover:bg-amber-400 text-sm font-bold inline-flex items-center gap-2 transition-colors"
              >
                <FilePenLine className="w-4 h-4 stroke-[2.25]" />
                <span>{t.pdfEditor.buttonLabel}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className={desktopMode ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start' : 'grid grid-cols-1 gap-6 items-start'}>
            {/* Configuration column */}
            <div className={`${desktopMode ? 'lg:col-span-7 xl:col-span-8' : ''} space-y-5`}>
              {/* File Name + AI Auto-Name */}
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                <label
                  htmlFor="pdf-filename"
                  className="block text-sm font-semibold text-slate-900 dark:text-white"
                >
                  {t.pdf.fileName}
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="flex-1 flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus-within:border-[#4C1D95] dark:focus-within:border-amber-400 px-3.5">
                    <input
                      id="pdf-filename"
                      type="text"
                      value={fileNameDraft}
                      onChange={(e) => handleFileNameChange(e.target.value)}
                      onBlur={flushFileName}
                      placeholder={t.pdf.fileNamePlaceholder}
                      className="w-full min-h-[46px] bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none"
                    />
                    <span className="text-xs font-mono text-slate-400 pl-2">.pdf</span>
                  </div>
                  <button
                    type="button"
                    disabled={autoNaming}
                    onClick={handleAiAutoName}
                    className="min-h-[46px] px-4 rounded-xl bg-[#F59E0B] text-slate-950 text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-amber-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    {autoNaming ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    <span>{autoNaming ? t.pdf.autoNaming : t.pdf.aiAutoName}</span>
                  </button>
                </div>
              </div>

              {/* Exact KB Target Compressor */}
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {t.pdf.compressTitle}
                  </h3>
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                    {t.pdf.estimatedSize}:{' '}
                    <strong className="text-[#4C1D95] dark:text-amber-400">
                      {estimating
                        ? t.pdf.calculating
                        : estimatedBytes !== null
                        ? formatBytes(estimatedBytes)
                        : '—'}
                    </strong>
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {kbOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSettingsChange({ targetKb: opt.id })}
                      className={`min-h-[46px] px-3 rounded-xl text-xs sm:text-sm font-semibold border transition-colors ${
                        settings.targetKb === opt.id
                          ? 'bg-[#4C1D95] text-white border-[#4C1D95]'
                          : 'bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#4C1D95]/50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Layout Options */}
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {t.pdf.layoutTitle}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                      {t.pdf.pageSize}
                    </label>
                    <select
                      value={settings.pageSize}
                      onChange={(e) => onSettingsChange({ pageSize: e.target.value as PageSizeOption })}
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
                    >
                      <option value="a4">{t.pdf.sizeA4}</option>
                      <option value="letter">{t.pdf.sizeLetter}</option>
                      <option value="fit">{t.pdf.sizeFit}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                      {t.pdf.orientation}
                    </label>
                    <select
                      value={settings.orientation}
                      disabled={settings.pageSize === 'fit'}
                      onChange={(e) =>
                        onSettingsChange({ orientation: e.target.value as OrientationOption })
                      }
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white disabled:opacity-45"
                    >
                      <option value="portrait">{t.pdf.portrait}</option>
                      <option value="landscape">{t.pdf.landscape}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                      {t.pdf.margins}
                    </label>
                    <select
                      value={settings.margin}
                      onChange={(e) => onSettingsChange({ margin: e.target.value as MarginOption })}
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
                    >
                      <option value="none">{t.pdf.marginNone}</option>
                      <option value="small">{t.pdf.marginSmall}</option>
                      <option value="normal">{t.pdf.marginNormal}</option>
                    </select>
                  </div>
                </div>

                <label className="flex items-center gap-3 min-h-[44px] text-sm text-slate-700 dark:text-slate-200 cursor-pointer select-none pt-1">
                  <input
                    type="checkbox"
                    checked={settings.pageNumbers}
                    onChange={(e) => onSettingsChange({ pageNumbers: e.target.checked })}
                    className="w-4 h-4 accent-[#4C1D95] rounded"
                  />
                  <span>{t.pdf.pageNumbers}</span>
                </label>
              </div>

              {/* Security, Stamps & Signature */}
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {t.pdf.securityTitle}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="pdf-password"
                      className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>{t.pdf.passwordLabel}</span>
                    </label>
                    <input
                      id="pdf-password"
                      type="password"
                      autoComplete="new-password"
                      value={settings.password}
                      onChange={(e) => onSettingsChange({ password: e.target.value })}
                      placeholder={t.pdf.passwordPlaceholder}
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="pdf-watermark"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                    >
                      {t.pdf.watermarkLabel}
                    </label>
                    <input
                      id="pdf-watermark"
                      type="text"
                      value={settings.watermark}
                      onChange={(e) => onSettingsChange({ watermark: e.target.value })}
                      placeholder={t.pdf.watermarkPlaceholder}
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* Quick Stamps */}
                <div>
                  <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
                    {t.pdf.stampLabel}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {STAMPS.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => onSettingsChange({ stamp: st })}
                        className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                          settings.stamp === st
                            ? 'bg-slate-900 text-white border-slate-900 dark:bg-amber-400 dark:text-slate-950 dark:border-amber-400'
                            : 'bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {st === 'none' ? t.pdf.stampNone : st}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Digital Signature */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                        {t.pdf.signatureLabel}
                      </div>
                      {settings.signatureDataUrl && (
                        <div className="mt-2 inline-block rounded-lg border border-slate-200 dark:border-slate-700 bg-[repeating-conic-gradient(#e2e8f0_0%_25%,#ffffff_0%_50%)] bg-[length:12px_12px] px-3 py-1.5">
                          <img
                            src={settings.signatureDataUrl}
                            alt="Saved signature"
                            className="h-11 w-auto max-w-[180px] object-contain block"
                          />
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {settings.signatureDataUrl && (
                        <>
                          <button
                            type="button"
                            onClick={() => setShowSigPlaceModal(true)}
                            className="min-h-[42px] px-3.5 rounded-xl bg-[#4C1D95] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-[#5B21B6] transition-colors"
                          >
                            <Move className="w-4 h-4" />
                            <span>{t.pdf.sigPlaceButton}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCopySavedSignature()}
                            className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>{t.pdf.sigCopyShort}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onSettingsChange({ signatureDataUrl: null })}
                            className="min-h-[42px] px-3 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                          >
                            {t.pdf.removeSignature}
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowSigModal(true)}
                        className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <PenLine className="w-4 h-4" />
                        <span>
                          {settings.signatureDataUrl ? t.pdf.changeSignature : t.pdf.drawSignature}
                        </span>
                      </button>
                    </div>
                  </div>

                  {settings.signatureDataUrl && (
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          {t.pdf.sigPositionLabel}
                        </span>
                        {currentSigPlacement.preset === 'custom' && (
                          <span className="text-[11px] font-semibold text-[#4C1D95] dark:text-amber-400">
                            {t.pdf.sigPosCustom}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'bottom-left', label: t.pdf.sigPosBottomLeft },
                            { id: 'bottom-center', label: t.pdf.sigPosBottomCenter },
                            { id: 'bottom-right', label: t.pdf.sigPosBottomRight },
                          ] as Array<{ id: Exclude<SignaturePresetPosition, 'custom'>; label: string }>
                        ).map((pos) => (
                          <button
                            key={pos.id}
                            type="button"
                            onClick={() => updateSigPlacement({ preset: pos.id })}
                            className={`min-h-[34px] px-2 rounded-lg text-[11px] font-semibold border transition-colors ${
                              currentSigPlacement.preset === pos.id
                                ? 'bg-[#4C1D95] text-white border-[#4C1D95]'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {pos.label}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-3 pt-0.5">
                        <label
                          htmlFor="inline-sig-size"
                          className="text-[11px] font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap"
                        >
                          {t.pdf.sigSizeLabel}
                        </label>
                        <input
                          id="inline-sig-size"
                          type="range"
                          min={10}
                          max={55}
                          step={1}
                          value={Math.round(currentSigPlacement.widthRatio * 100)}
                          onChange={(e) =>
                            updateSigPlacement({ widthRatio: Number(e.target.value) / 100 })
                          }
                          className="flex-1 accent-[#4C1D95] cursor-pointer"
                        />
                        <span className="text-[11px] font-mono tabular-nums font-semibold text-[#4C1D95] dark:text-amber-400 w-9 text-right">
                          {Math.round(currentSigPlacement.widthRatio * 100)}%
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Optional Attach QR Code (UPI ID or Website URL) */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                  <label
                    htmlFor="pdf-qr-input"
                    className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>{t.pdf.qrLabel}</span>
                  </label>

                  <div className="flex items-start gap-3">
                    <div className="flex-1 space-y-1.5">
                      <div className="flex items-center gap-2">
                        <input
                          id="pdf-qr-input"
                          type="text"
                          value={settings.qrText}
                          onChange={(e) => onSettingsChange({ qrText: e.target.value })}
                          placeholder={t.pdf.qrPlaceholder}
                          className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#4C1D95] dark:focus:border-amber-400"
                        />
                        {settings.qrText && (
                          <button
                            type="button"
                            onClick={() => onSettingsChange({ qrText: '', qrDataUrl: null })}
                            className="min-h-[44px] px-3 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 shrink-0"
                          >
                            {t.pdf.qrRemove}
                          </button>
                        )}
                      </div>
                      {settings.qrDataUrl && (
                        <p className="text-xs text-emerald-700 dark:text-emerald-400">
                          {formatQrPayload(settings.qrText)?.isUpi
                            ? t.pdf.qrHintUpi
                            : t.pdf.qrHintUrl}
                        </p>
                      )}
                    </div>

                    {settings.qrDataUrl && (
                      <div className="shrink-0 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xs">
                        <img
                          src={settings.qrDataUrl}
                          alt="Generated QR code"
                          className="w-16 h-16 block"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Sticky Export Summary Card */}
            <aside className={`${desktopMode ? 'lg:col-span-5 xl:col-span-4 lg:sticky lg:top-20' : ''} rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4`}>
              <div className="aspect-[3/4] max-h-[260px] mx-auto rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 overflow-hidden p-3 flex items-center justify-center">
                <img
                  src={pages[0].processedUrl}
                  alt="Cover page preview"
                  className="max-h-full w-auto object-contain rounded shadow-sm"
                />
              </div>

              <div className="space-y-1 text-center">
                <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {sanitizeFilename(fileNameDraft, 'ClearDoc_Document')}.pdf
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums flex items-center justify-center gap-2">
                  <span>
                    {pages.length} {t.common.pages}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {estimating
                      ? t.pdf.calculating
                      : estimatedBytes !== null
                      ? formatBytes(estimatedBytes)
                      : '—'}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  disabled={building}
                  onClick={() => setShowPreview(true)}
                  className="w-full min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <Eye className="w-4 h-4" />
                  <span>{t.pdf.previewPdf}</span>
                </button>
                <PdfActionButtons
                  fullWidth
                  busy={building}
                  buildPdf={buildPdfFile}
                  downloadLabel={t.pdf.downloadPdf}
                  shareLabel={t.pdf.sharePdf}
                  onShareFile={async (file) => {
                    onRecordHistory(file.name, file.size, pages.length, 'scan', file);
                    onMarkSaved();
                    return onSharePdfFile(file);
                  }}
                  onResult={(outcome, file) => {
                    if (outcome === 'downloaded') handleExportComplete('downloaded', file);
                    else if (outcome === 'shared') handleExportComplete('shared', file);
                    else handleExportComplete('whatsapp-fallback', file);
                  }}
                  onError={() => onNotify(t.toasts.pdfGenerateError, 'error')}
                />
                <ExportActionMenu
                  fullWidth
                  disabled={building || pages.length === 0}
                  label={building ? t.pdf.buildingPdf : t.pdf.exportSharePdf}
                  labels={t.pdf.exportMenu}
                  getPdfFile={buildPdfFile}
                  onComplete={handleExportComplete}
                  onError={() => onNotify(t.toasts.pdfGenerateError, 'error')}
                />
              </div>
            </aside>
          </div>
        )
      ) : (
        /* Sub-tab B: Existing PDF Toolkit */
        <div className={desktopMode ? 'grid grid-cols-1 lg:grid-cols-2 gap-6' : 'grid grid-cols-1 gap-6'}>
          {/* 1. Merge PDFs */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#4C1D95]/10 dark:bg-purple-500/15 text-[#4C1D95] dark:text-purple-300 flex items-center justify-center shrink-0">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {t.pdf.toolkit.mergeTitle}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                    {t.pdf.toolkit.mergeDesc}
                  </p>
                </div>
              </div>

              <label className="relative overflow-hidden min-h-[46px] px-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-[#4C1D95] flex items-center justify-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer bg-slate-50 dark:bg-slate-950/60">
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  multiple
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  onChange={(e) => {
                    handleAddMergeFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
                <FilePlus2 className="w-4 h-4 shrink-0" />
                <span>{t.pdf.toolkit.selectPdfs}</span>
              </label>

              {mergeList.length > 0 && (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  {mergeList.map((item, idx) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 text-sm bg-white dark:bg-slate-900"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {idx + 1}. {item.file.name}
                        </div>
                        <div className="text-xs text-slate-500 tabular-nums">
                          {formatBytes(item.file.size)}
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveMergeItem(idx, -1)}
                          className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                          aria-label={t.scan.moveUp}
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === mergeList.length - 1}
                          onClick={() => moveMergeItem(idx, 1)}
                          className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                          aria-label={t.scan.moveDown}
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMergeList((prev) => prev.filter((x) => x.id !== item.id));
                            setMergedFile(null);
                          }}
                          className="p-2 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                          aria-label={t.common.delete}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {mergedFile && (
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
                  <span className="font-semibold truncate">{mergedFile.name}</span>
                  <span className="tabular-nums shrink-0">{formatBytes(mergedFile.size)}</span>
                </div>
              )}
            </div>

            <PdfActionButtons
              fullWidth
              busy={merging}
              muted={mergeList.length < 2}
              buildPdf={buildMergedPdfFile}
              downloadLabel={mergedFile ? t.pdf.downloadPdf : t.pdf.toolkit.mergeNow}
              shareLabel={t.pdf.sharePdf}
              onShareFile={onSharePdfFile}
              onResult={(outcome) => notifyPdfActionResult(outcome, t.toasts.mergedDone)}
            />
          </section>

          {/* 2. Split / Extract Pages */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <Scissors className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {t.pdf.toolkit.splitTitle}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                    {t.pdf.toolkit.splitDesc}
                  </p>
                </div>
              </div>

              <label className="relative overflow-hidden min-h-[46px] px-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-[#4C1D95] flex items-center justify-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer bg-slate-50 dark:bg-slate-950/60">
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  onChange={(e) => {
                    handleSelectSplitPdf(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <FileText className="w-4 h-4 shrink-0" />
                <span className="truncate">{splitFile ? splitFile.name : t.pdf.toolkit.selectOnePdf}</span>
              </label>

              {splitFile && (
                <div className="space-y-2.5">
                  <div className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    {t.pdf.toolkit.totalPages}:{' '}
                    <strong className="text-slate-900 dark:text-white">{splitPageCount}</strong>
                  </div>
                  <div>
                    <label
                      htmlFor="split-range"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                    >
                      {t.pdf.toolkit.pageRangeLabel}
                    </label>
                    <input
                      id="split-range"
                      type="text"
                      value={splitRange}
                      onChange={(e) => {
                        setSplitRange(e.target.value);
                        setSplitResultFile(null);
                      }}
                      placeholder={t.pdf.toolkit.pageRangePlaceholder}
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              )}

              {splitResultFile && (
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
                  <span className="font-semibold truncate">{splitResultFile.name}</span>
                  <span className="tabular-nums shrink-0">{formatBytes(splitResultFile.size)}</span>
                </div>
              )}
            </div>

            <PdfActionButtons
              fullWidth
              busy={splitting}
              muted={!splitFile}
              buildPdf={buildSplitPdfFile}
              downloadLabel={splitResultFile ? t.pdf.downloadPdf : t.pdf.toolkit.extractNow}
              shareLabel={t.pdf.sharePdf}
              onShareFile={onSharePdfFile}
              onResult={(outcome) => notifyPdfActionResult(outcome, t.toasts.splitDone)}
            />
          </section>

          {/* 3. Compress Existing PDF */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                  <FileArchive className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {t.pdf.toolkit.compressTitle}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                    {t.pdf.toolkit.compressDesc}
                  </p>
                </div>
              </div>

              <label className="relative overflow-hidden min-h-[46px] px-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-[#4C1D95] flex items-center justify-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer bg-slate-50 dark:bg-slate-950/60">
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    if (!isPdfFile(f)) {
                      onNotify(t.toasts.pdfReadError, 'error');
                      return;
                    }
                    compAbortRef.current?.abort();
                    setCompFile(f);
                    setCompResultSize(null);
                    setCompResultFile(null);
                    setCompProgress(null);
                  }}
                />
                <FileText className="w-4 h-4 shrink-0" />
                <span className="truncate">{compFile ? compFile.name : t.pdf.toolkit.selectOnePdf}</span>
              </label>

              <div>
                <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  {t.pdf.toolkit.targetSize}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(['500', '200', '100'] as const).map((kb) => (
                    <button
                      key={kb}
                      type="button"
                      onClick={() => {
                        setCompTarget(kb);
                        setCompResultFile(null);
                        setCompResultSize(null);
                      }}
                      className={`min-h-[42px] rounded-xl text-xs font-semibold border transition-colors ${
                        compTarget === kb
                          ? 'bg-[#4C1D95] text-white border-[#4C1D95]'
                          : 'bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      &lt; {kb} KB
                    </button>
                  ))}
                </div>
              </div>

              {compFile && (
                <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  <span>
                    {t.pdf.toolkit.originalLabel}: <strong>{formatBytes(compFile.size)}</strong>
                  </span>
                  {compResultSize !== null && (
                    <>
                      <span aria-hidden="true">→</span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                        {t.pdf.toolkit.resultLabel}: {formatBytes(compResultSize)}
                      </span>
                    </>
                  )}
                </div>
              )}

              {compressing && (
                <div className="space-y-1.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4C1D95] dark:text-amber-400" />
                      {compProgress?.phase === 'optimizing'
                        ? t.pdf.toolkit.optimizingPdf
                        : compProgress
                        ? `${t.pdf.toolkit.renderingPage} ${compProgress.current} / ${compProgress.total}…`
                        : t.common.processing}
                    </span>
                    {compProgress && compProgress.total > 0 && (
                      <span className="font-semibold">
                        {Math.round((compProgress.current / compProgress.total) * 100)}%
                      </span>
                    )}
                  </div>
                  {compProgress && compProgress.total > 0 && (
                    <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-[#4C1D95] dark:bg-amber-400 transition-all duration-150"
                        style={{
                          width: `${Math.min(100, Math.round((compProgress.current / compProgress.total) * 100))}%`,
                        }}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            <PdfActionButtons
              fullWidth
              busy={compressing}
              muted={!compFile}
              buildPdf={buildCompressedPdfFile}
              downloadLabel={compResultFile ? t.pdf.downloadPdf : t.pdf.toolkit.compressNow}
              shareLabel={t.pdf.sharePdf}
              onShareFile={onSharePdfFile}
              onResult={(outcome) => notifyPdfActionResult(outcome, t.toasts.compressedDone)}
            />
          </section>

          {/* 4. PDF to JPG Images */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                  <FileImage className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {t.pdf.toolkit.toJpgTitle}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                    {t.pdf.toolkit.toJpgDesc}
                  </p>
                </div>
              </div>

              <label className="relative overflow-hidden min-h-[46px] px-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-[#4C1D95] flex items-center justify-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer bg-slate-50 dark:bg-slate-950/60">
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleConvertJpg(f);
                    e.target.value = '';
                  }}
                />
                <FileImage className="w-4 h-4 shrink-0" />
                <span className="truncate">{jpgFile ? jpgFile.name : t.pdf.toolkit.selectOnePdf}</span>
              </label>

              {convertingJpg && (
                <div className="space-y-1.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4C1D95] dark:text-amber-400" />
                      {jpgProgress
                        ? `${t.pdf.toolkit.renderingPage} ${jpgProgress.current} / ${jpgProgress.total}…`
                        : t.common.processing}
                    </span>
                    {jpgProgress && jpgProgress.total > 0 && (
                      <span className="font-semibold">
                        {Math.round((jpgProgress.current / jpgProgress.total) * 100)}%
                      </span>
                    )}
                  </div>
                  {jpgProgress && jpgProgress.total > 0 && (
                    <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-[#4C1D95] dark:bg-amber-400 transition-all duration-150"
                        style={{
                          width: `${Math.min(100, Math.round((jpgProgress.current / jpgProgress.total) * 100))}%`,
                        }}
                      />
                    </div>
                  )}
                </div>
              )}

              {jpgPages.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-64 overflow-y-auto pr-1">
                  {jpgPages.map((jp) => (
                    <div
                      key={jp.pageNumber}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-1.5 bg-slate-50 dark:bg-slate-950 flex flex-col gap-1.5"
                    >
                      <img
                        src={jp.objectUrl}
                        alt={`Page ${jp.pageNumber}`}
                        loading="lazy"
                        className="w-full aspect-[3/4] object-contain rounded bg-white"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          downloadBlob(
                            jp.blob,
                            `${sanitizeFilename(jpgFile?.name || 'PDF')}_p${jp.pageNumber}.jpg`
                          )
                        }
                        className="min-h-[34px] rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 hover:bg-slate-700"
                      >
                        <Download className="w-3 h-3" />
                        <span>
                          {t.pdf.toolkit.downloadJpg} {jp.pageNumber}
                        </span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {jpgPages.length > 1 && !convertingJpg ? (
              <button
                type="button"
                onClick={handleDownloadAllJpgs}
                className="w-full min-h-[46px] px-4 rounded-xl bg-[#4C1D95] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#5B21B6]"
              >
                <Download className="w-4 h-4" />
                <span>{t.pdf.toolkit.downloadAllJpgs}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={convertingJpg}
                aria-disabled={!jpgFile}
                onClick={() => handleConvertJpg()}
                className={`w-full min-h-[46px] px-4 rounded-xl bg-[#4C1D95] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#5B21B6] disabled:opacity-40 ${
                  !jpgFile ? 'opacity-55' : ''
                }`}
              >
                <FileImage className="w-4 h-4" />
                <span>{t.pdf.toolkit.convertToJpg}</span>
              </button>
            )}
          </section>

          {onGoToSignature && (
            <section className={`${desktopMode ? 'lg:col-span-2' : ''} rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#4C1D95]/10 dark:bg-purple-500/15 text-[#4C1D95] dark:text-amber-400 flex items-center justify-center shrink-0">
                  <PenLine className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {t.signatureHub.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                    {t.signatureHub.subtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onGoToSignature}
                className="min-h-[44px] px-4 rounded-xl bg-[#4C1D95] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#5B21B6] transition-colors shrink-0"
              >
                <span>{t.signatureHub.openHubBtn}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </section>
          )}
        </div>
      )}

      {showSigModal && (
        <SignatureModal
          t={t}
          onSave={(dataUrl) => {
            onSettingsChange({ signatureDataUrl: dataUrl });
          }}
          onSaveAndPlace={
            pages.length > 0
              ? (dataUrl) => {
                  onSettingsChange({ signatureDataUrl: dataUrl });
                  setShowSigPlaceModal(true);
                }
              : undefined
          }
          placeActionLabel={t.pdf.sigSaveAndPlace}
          onClose={() => setShowSigModal(false)}
        />
      )}

      {showSigPlaceModal && settings.signatureDataUrl && pages.length > 0 && (
        <SignaturePlacementModal
          t={t}
          signatureDataUrl={settings.signatureDataUrl}
          initialPlacement={currentSigPlacement}
          totalPages={pages.length}
          scannedPages={pages}
          pageSize={settings.pageSize}
          orientation={settings.orientation}
          margin={settings.margin}
          pageNumbers={settings.pageNumbers}
          onApply={(next) => onSettingsChange({ signaturePlacement: next })}
          onClose={() => setShowSigPlaceModal(false)}
        />
      )}

      {showPreview && (
        <PdfPreviewModal
          t={t}
          pages={pages}
          settings={{ ...settings, fileName: fileNameDraft }}
          estimatedBytes={estimatedBytes}
          busy={building}
          onDownload={() => handleExportPdf('download')}
          onShare={() => handleExportPdf('share')}
          onClose={() => setShowPreview(false)}
        />
      )}
    </div>
  );
};
