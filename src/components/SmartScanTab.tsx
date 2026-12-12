import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Camera,
  Check,
  Copy,
  CreditCard,
  Crop,
  Download,
  Eye,
  EyeOff,
  FileDown,
  FilePenLine,
  FileStack,
  FileText,
  FileType,
  Focus,
  ImagePlus,
  Layers,
  Loader2,
  Mic,
  PenTool,
  RotateCcw,
  RotateCw,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { AppLanguage, CropRect, FilterMode, RedactionBox, ScannedPage } from '../types';
import { TranslationDict } from '../i18n/translations';
import {
  fileToDataUrl,
  generateFilterPreviews,
  normalizeUploadedImage,
  renderPageToDataUrl,
  renderRotatedCanvas,
} from '../utils/imageProcessor';
import { aiAutoCropDocument, AiServiceError, streamOcrFromDataUrl } from '../utils/aiClient';
import { copyTextToClipboard, downloadUtf8TextFile } from '../utils/fileHelpers';
import { downloadCleanTypedPdf } from '../utils/pdfEngine';
import { CameraModal } from './CameraModal';
import { IdCardModal } from './IdCardModal';
import { CropStraightenCanvas } from './CropStraightenCanvas';
import { RedactCanvas } from './RedactCanvas';
import { getWorkspaceLayoutClasses } from '../utils/viewMode';

interface SmartScanTabProps {
  t: TranslationDict;
  lang: AppLanguage;
  desktopMode?: boolean;
  pages: ScannedPage[];
  selectedPageId: string | null;
  onSelectPage: (id: string) => void;
  onAddPages: (newPages: ScannedPage[]) => void;
  onUpdatePage: (id: string, patch: Partial<ScannedPage>) => void;
  onReplaceAllPages: (updater: (prev: ScannedPage[]) => ScannedPage[]) => void;
  onDeletePage: (id: string) => void;
  onMovePage: (id: string, dir: -1 | 1) => void;
  onGoToPdfToText: () => void;
  onGoToSignature: () => void;
  onGoToPdfCreate: (presetUnder200?: boolean) => void;
  onGoToPdfToolkit: () => void;
  onGoToAiOcr: () => void;
  onGoToVoice: () => void;
  onOpenEditPdf: () => void;
  onRecordHistory: (
    name: string,
    sizeBytes: number,
    pages: number,
    source: 'idcard',
    pdfBlob?: Blob
  ) => void;
  onSharePdfFile: (file: File) => Promise<'shared' | 'cancelled' | 'fallback'>;
  onNotify: (text: string, type: 'success' | 'error' | 'info') => void;
}

type StudioMode = 'enhance' | 'crop' | 'text' | 'redact';

const AUTO_CROP_PREF_KEY = 'cleardoc_autocrop_v1';

const OCR_LANGS: Array<{ code: AppLanguage; label: string }> = [
  { code: 'en', label: 'EN' },
  { code: 'bn', label: 'বাংলা' },
  { code: 'hi', label: 'हिन्दी' },
];

export const SmartScanTab: React.FC<SmartScanTabProps> = ({
  t,
  lang,
  desktopMode = false,
  pages,
  selectedPageId,
  onSelectPage,
  onAddPages,
  onUpdatePage,
  onReplaceAllPages,
  onDeletePage,
  onMovePage,
  onGoToPdfToText,
  onGoToSignature,
  onGoToPdfCreate,
  onGoToPdfToolkit,
  onGoToAiOcr,
  onGoToVoice,
  onOpenEditPdf,
  onRecordHistory,
  onSharePdfFile,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cropAbortsRef = useRef<Map<string, AbortController>>(new Map());
  const manualCropTouchedRef = useRef<Set<string>>(new Set());
  const ocrAbortRef = useRef<AbortController | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const cameraShotSeqRef = useRef<number>(0);

  const [studioMode, setStudioMode] = useState<StudioMode>('enhance');
  const [defaultFilter, setDefaultFilter] = useState<FilterMode>('original');
  const [showCamera, setShowCamera] = useState(false);
  const [showIdModal, setShowIdModal] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [isRendering, setIsRendering] = useState(false);
  const [isApplyingCurrent, setIsApplyingCurrent] = useState(false);
  const [isApplyingAll, setIsApplyingAll] = useState(false);
  const [deblurBanner, setDeblurBanner] = useState(false);
  const [filterThumbs, setFilterThumbs] = useState<Partial<Record<FilterMode, string>>>({});
  const [autoCroppingIds, setAutoCroppingIds] = useState<string[]>([]);
  const [autoCropEnabled, setAutoCropEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(AUTO_CROP_PREF_KEY) !== 'off';
    } catch {
      return true;
    }
  });
  const autoCropEnabledRef = useRef(autoCropEnabled);
  autoCropEnabledRef.current = autoCropEnabled;

  const toggleAutoCropEnabled = () => {
    setAutoCropEnabled((prev) => {
      const next = !prev;
      autoCropEnabledRef.current = next;
      try {
        localStorage.setItem(AUTO_CROP_PREF_KEY, next ? 'on' : 'off');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  // Inline Auto Text (fast streaming OCR per page with local offline fallback)
  const [autoTextLang, setAutoTextLang] = useState<AppLanguage>(lang);
  const [autoTextByPage, setAutoTextByPage] = useState<Record<string, string>>({});
  const [autoTextLoading, setAutoTextLoading] = useState(false);
  const [autoTextUsingLocal, setAutoTextUsingLocal] = useState(false);
  const [autoTextError, setAutoTextError] = useState<string | null>(null);
  const [autoTextCopied, setAutoTextCopied] = useState(false);
  const [autoTextExportingPdf, setAutoTextExportingPdf] = useState(false);

  const activePage = pages.find((p) => p.id === selectedPageId) || pages[0] || null;
  const activePageId = activePage?.id ?? null;
  const isActiveAutoCropping = activePageId ? autoCroppingIds.includes(activePageId) : false;

  useEffect(() => {
    setAutoTextLang(lang);
  }, [lang]);

  // Abort active OCR stream cleanly when switching pages so text never leaks across pages
  useEffect(() => {
    ocrAbortRef.current?.abort();
    ocrAbortRef.current = null;
    setAutoTextLoading(false);
    setAutoTextUsingLocal(false);
    setAutoTextError(null);
    setAutoTextCopied(false);
  }, [activePageId]);

  useEffect(() => {
    const cropAborts = cropAbortsRef.current;
    return () => {
      cropAborts.forEach((ctrl) => ctrl.abort());
      cropAborts.clear();
      ocrAbortRef.current?.abort();
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const runAutoCropForPage = useCallback(
    async (page: ScannedPage, manualTrigger: boolean) => {
      const prevCtrl = cropAbortsRef.current.get(page.id);
      prevCtrl?.abort();
      const controller = new AbortController();
      cropAbortsRef.current.set(page.id, controller);
      if (manualTrigger) {
        manualCropTouchedRef.current.delete(page.id);
      }
      setAutoCroppingIds((prev) => (prev.includes(page.id) ? prev : [...prev, page.id]));

      let sourceForDetect = page.originalUrl;
      let rotatedCanvas: HTMLCanvasElement | null = null;
      try {
        if (page.rotation !== 0 || page.tilt !== 0) {
          rotatedCanvas = await renderRotatedCanvas(page.originalUrl, page.rotation, page.tilt, 1280);
          sourceForDetect = rotatedCanvas.toDataURL('image/jpeg', 0.8);
        }
        const result = await aiAutoCropDocument(sourceForDetect, controller.signal);
        if (controller.signal.aborted) return;
        if (!manualTrigger && manualCropTouchedRef.current.has(page.id)) return;

        if (result.found) {
          onUpdatePage(page.id, { crop: result.crop });
          onNotify(
            result.source === 'local' ? t.scan.autoCroppedLocalToast : t.scan.autoCroppedToast,
            'success'
          );
        } else if (manualTrigger) {
          onNotify(t.scan.autoCropAlreadyClean, 'info');
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const msg =
          err instanceof AiServiceError && (err.status === 400 || err.status === 403)
            ? t.toasts.apiKeyError
            : err instanceof AiServiceError && err.status === 429
            ? t.toasts.quotaError
            : t.scan.autoCropError;
        onNotify(msg, manualTrigger ? 'error' : 'info');
      } finally {
        if (rotatedCanvas) {
          rotatedCanvas.width = 0;
          rotatedCanvas.height = 0;
        }
        if (cropAbortsRef.current.get(page.id) === controller) {
          cropAbortsRef.current.delete(page.id);
        }
        setAutoCroppingIds((prev) => prev.filter((id) => id !== page.id));
      }
    },
    [
      onNotify,
      onUpdatePage,
      t.scan.autoCropAlreadyClean,
      t.scan.autoCropError,
      t.scan.autoCroppedLocalToast,
      t.scan.autoCroppedToast,
      t.toasts.apiKeyError,
      t.toasts.quotaError,
    ]
  );

  const runInlineAutoText = useCallback(
    async (page: ScannedPage, targetLang: AppLanguage = autoTextLang) => {
      ocrAbortRef.current?.abort();
      const controller = new AbortController();
      ocrAbortRef.current = controller;
      setAutoTextLoading(true);
      setAutoTextUsingLocal(false);
      setAutoTextError(null);
      setAutoTextCopied(false);
      setAutoTextByPage((prev) => ({ ...prev, [page.id]: '' }));

      try {
        const finalText = await streamOcrFromDataUrl(
          page.processedUrl,
          targetLang,
          (partial) => {
            if (!controller.signal.aborted) {
              setAutoTextByPage((prev) => ({ ...prev, [page.id]: partial }));
            }
          },
          controller.signal,
          {
            onFallbackLocal: () => {
              if (!controller.signal.aborted) {
                setAutoTextUsingLocal(true);
                onNotify(t.pwa.localOcrFallback, 'info');
              }
            },
          }
        );
        if (!controller.signal.aborted) {
          setAutoTextByPage((prev) => ({ ...prev, [page.id]: finalText }));
          if (!finalText.trim()) {
            setAutoTextError(t.pdfToText.noTextFound);
          }
        }
      } catch (err) {
        if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        const msg =
          err instanceof AiServiceError && err.code === 'LOCAL_OCR_UNAVAILABLE'
            ? t.pwa.localOcrUnavailable
            : err instanceof AiServiceError && (err.status === 400 || err.status === 403)
            ? t.toasts.apiKeyError
            : err instanceof AiServiceError && err.status === 429
            ? t.toasts.quotaError
            : err instanceof AiServiceError
            ? err.message
            : t.toasts.filterError;
        setAutoTextError(msg);
      } finally {
        if (ocrAbortRef.current === controller) {
          ocrAbortRef.current = null;
          setAutoTextLoading(false);
        }
      }
    },
    [
      autoTextLang,
      onNotify,
      t.pdfToText.noTextFound,
      t.pwa.localOcrFallback,
      t.pwa.localOcrUnavailable,
      t.toasts.apiKeyError,
      t.toasts.filterError,
      t.toasts.quotaError,
    ]
  );

  const runAutoCropBatch = useCallback(
    async (batch: ScannedPage[]) => {
      const queue = [...batch];
      const concurrency = 2;
      const worker = async () => {
        while (queue.length > 0) {
          const next = queue.shift();
          if (!next || !autoCropEnabledRef.current) continue;
          await runAutoCropForPage(next, false);
        }
      };
      await Promise.all(
        Array.from({ length: Math.min(concurrency, queue.length) }, () => worker())
      );
    },
    [runAutoCropForPage]
  );

  const handleDownloadAutoTextPdf = async () => {
    if (!activePage || autoTextExportingPdf) return;
    const text = (autoTextByPage[activePage.id] || '').trim();
    if (!text) return;
    setAutoTextExportingPdf(true);
    try {
      const base = activePage.name.replace(/\.[^.]+$/, '') || 'ClearDoc_Page';
      await downloadCleanTypedPdf(text, `${base}_Typed.pdf`, base);
      onNotify(t.pdfToText.pdfDownloadedToast, 'success');
    } catch {
      onNotify(t.toasts.pdfGenerateError, 'error');
    } finally {
      setAutoTextExportingPdf(false);
    }
  };

  const handleOpenAutoText = () => {
    if (!activePage) return;
    setStudioMode('text');
    const existing = autoTextByPage[activePage.id];
    if (!existing && !autoTextLoading) {
      void runInlineAutoText(activePage, autoTextLang);
    }
  };

  const handleCopyAutoText = async () => {
    if (!activePage) return;
    const text = (autoTextByPage[activePage.id] || '').trim();
    if (!text) return;
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setAutoTextCopied(true);
      onNotify(t.common.copied, 'success');
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setAutoTextCopied(false);
      }, 2400);
    } else {
      onNotify(t.pdfToText.copyFailed, 'error');
    }
  };

  const handleResetCropOnly = () => {
    if (!activePage) return;
    cropAbortsRef.current.get(activePage.id)?.abort();
    manualCropTouchedRef.current.add(activePage.id);
    onUpdatePage(activePage.id, { crop: { x: 0, y: 0, w: 1, h: 1 }, tilt: 0 });
    onNotify(t.scan.cropResetToast, 'info');
  };

  const handleDeleteWithCleanup = (id: string) => {
    cropAbortsRef.current.get(id)?.abort();
    cropAbortsRef.current.delete(id);
    manualCropTouchedRef.current.delete(id);
    setAutoCroppingIds((prev) => prev.filter((item) => item !== id));
    setAutoTextByPage((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    onDeletePage(id);
  };

  const createPageFromDataUrl = async (
    rawUrl: string,
    name: string,
    filterOverride?: FilterMode
  ): Promise<ScannedPage> => {
    const normalized = await normalizeUploadedImage(rawUrl, 2000);
    const filter = filterOverride ?? defaultFilter;
    const base: ScannedPage = {
      id: `pg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name,
      originalUrl: normalized,
      processedUrl: normalized,
      rotation: 0,
      tilt: 0,
      crop: { x: 0, y: 0, w: 1, h: 1 },
      filter,
      bwSensitivity: 50,
      brightness: 0,
      contrast: 0,
      sharpness: filter === 'crisp' ? 35 : 0,
      redactions: [],
    };
    base.processedUrl = await renderPageToDataUrl(base, 1100, 0.88);
    return base;
  };

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const selectedFiles = Array.from(files);
    setIsRendering(true);
    try {
      const created: ScannedPage[] = [];
      let unsupportedCount = 0;
      let failedCount = 0;
      for (const file of selectedFiles) {
        const hasMime = Boolean(file.type && file.type.trim().length > 0);
        const isImage = hasMime
          ? file.type.startsWith('image/') && file.type !== 'image/svg+xml'
          : /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name);
        if (!isImage) {
          unsupportedCount++;
          continue;
        }
        try {
          const dataUrl = await fileToDataUrl(file);
          const page = await createPageFromDataUrl(dataUrl, file.name);
          created.push(page);
          if (selectedFiles.length > 3) {
            await new Promise((resolve) => window.setTimeout(resolve, 0));
          }
        } catch {
          failedCount++;
        }
      }
      if (created.length > 0) {
        onAddPages(created);
        setDeblurBanner(false);
        setStudioMode('enhance');
        onNotify(`${created.length} ${t.toasts.pagesAdded}`, 'success');
        if (autoCropEnabledRef.current) {
          void runAutoCropBatch(created);
        }
      }
      if (unsupportedCount > 0) {
        onNotify(t.toasts.invalidImageFile, 'error');
      } else if (failedCount > 0) {
        onNotify(t.toasts.filterError, 'error');
      }
    } finally {
      setIsRendering(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCameraCapture = async (dataUrl: string) => {
    setIsRendering(true);
    try {
      cameraShotSeqRef.current += 1;
      const page = await createPageFromDataUrl(dataUrl, `Scan_${cameraShotSeqRef.current}.jpg`);
      onAddPages([page]);
      setDeblurBanner(false);
      setStudioMode('enhance');
      onNotify(t.toasts.pagesAdded, 'success');
      if (autoCropEnabledRef.current) {
        void runAutoCropForPage(page, false);
      }
    } catch {
      onNotify(t.toasts.filterError, 'error');
    } finally {
      setIsRendering(false);
    }
  };

  // Generate compact live preview thumbnails for each of the 6 scanner filters
  useEffect(() => {
    if (!activePage) {
      setFilterThumbs({});
      return;
    }
    let cancelled = false;
    generateFilterPreviews(activePage, 168)
      .then((thumbs) => {
        if (!cancelled) setFilterThumbs(thumbs);
      })
      .catch(() => {
        if (!cancelled) setFilterThumbs({});
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activePage?.id,
    activePage?.originalUrl,
    activePage?.rotation,
    activePage?.tilt,
    activePage?.crop.x,
    activePage?.crop.y,
    activePage?.crop.w,
    activePage?.crop.h,
  ]);

  // Re-render active page preview whenever its edit properties change
  useEffect(() => {
    if (!activePage) {
      setIsRendering(false);
      return;
    }
    let cancelled = false;
    setIsRendering(true);
    const timer = window.setTimeout(async () => {
      try {
        const url = await renderPageToDataUrl(activePage, 1100, 0.88);
        if (!cancelled && url !== activePage.processedUrl) {
          onUpdatePage(activePage.id, { processedUrl: url });
        }
      } catch {
        if (!cancelled) onNotify(t.toasts.filterError, 'error');
      } finally {
        if (!cancelled) setIsRendering(false);
      }
    }, 55);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activePage?.id,
    activePage?.rotation,
    activePage?.tilt,
    activePage?.crop.x,
    activePage?.crop.y,
    activePage?.crop.w,
    activePage?.crop.h,
    activePage?.filter,
    activePage?.bwSensitivity,
    activePage?.brightness,
    activePage?.contrast,
    activePage?.sharpness,
    activePage?.redactions,
  ]);

  const handleShortcutDeblur = () => {
    setDefaultFilter('crisp');
    setStudioMode('enhance');
    if (activePage) {
      onUpdatePage(activePage.id, { filter: 'crisp', sharpness: Math.max(35, activePage.sharpness) });
      onNotify(t.scan.deblurModeActive, 'info');
    } else {
      setDeblurBanner(true);
      fileInputRef.current?.click();
    }
  };

  const handleShortcutUnder200 = () => {
    onNotify(t.toasts.under200Preset, 'info');
    onGoToPdfCreate(true);
  };

  const handleApplyToCurrent = async () => {
    if (!activePage) return;
    setIsApplyingCurrent(true);
    try {
      const processedUrl = await renderPageToDataUrl(activePage, 1100, 0.88);
      onUpdatePage(activePage.id, { processedUrl });
      onNotify(t.toasts.appliedToCurrent, 'success');
    } catch {
      onNotify(t.toasts.filterError, 'error');
    } finally {
      setIsApplyingCurrent(false);
    }
  };

  const handleApplyToAll = async () => {
    if (!activePage) return;
    if (pages.length < 2) {
      onNotify(t.toasts.needTwoPages, 'info');
      return;
    }
    setIsApplyingAll(true);
    try {
      const { filter, bwSensitivity, brightness, contrast, sharpness } = activePage;
      const updated: ScannedPage[] = [];
      for (const p of pages) {
        const next: ScannedPage = {
          ...p,
          filter,
          bwSensitivity: bwSensitivity ?? 50,
          brightness,
          contrast,
          sharpness,
        };
        next.processedUrl = await renderPageToDataUrl(next, 1100, 0.88);
        updated.push(next);
      }
      onReplaceAllPages(() => updated);
      onNotify(t.toasts.appliedToAll, 'success');
    } catch {
      onNotify(t.toasts.filterError, 'error');
    } finally {
      setIsApplyingAll(false);
    }
  };

  const handleResetEdits = () => {
    if (!activePage) return;
    cropAbortsRef.current.get(activePage.id)?.abort();
    manualCropTouchedRef.current.add(activePage.id);
    onUpdatePage(activePage.id, {
      filter: 'original',
      bwSensitivity: 50,
      brightness: 0,
      contrast: 0,
      sharpness: 0,
      rotation: 0,
      tilt: 0,
      crop: { x: 0, y: 0, w: 1, h: 1 },
      redactions: [],
    });
    onNotify(t.toasts.editsReset, 'info');
  };

  const handleApplyCrop = (crop: CropRect, tilt: number) => {
    if (!activePage) return;
    cropAbortsRef.current.get(activePage.id)?.abort();
    manualCropTouchedRef.current.add(activePage.id);
    onUpdatePage(activePage.id, { crop, tilt });
    setStudioMode('enhance');
  };

  const handleRedactionsChange = (redactions: RedactionBox[]) => {
    if (!activePage) return;
    onUpdatePage(activePage.id, { redactions });
  };

  const handleAddIdSheet = async (sheetUrl: string) => {
    try {
      const page = await createPageFromDataUrl(sheetUrl, 'ID_Card_A4.jpg', 'original');
      onAddPages([page]);
    } catch {
      onNotify(t.toasts.filterError, 'error');
    }
  };

  const filters: Array<{ id: FilterMode; label: string }> = [
    { id: 'original', label: t.scan.filters.original },
    { id: 'magic', label: t.scan.filters.magic },
    { id: 'bw', label: t.scan.filters.bw },
    { id: 'crisp', label: t.scan.filters.crisp },
    { id: 'grayscale', label: t.scan.filters.grayscale },
    { id: 'vivid', label: t.scan.filters.vivid },
  ];

  const shortcuts = [
    {
      key: 'edit-pdf',
      title: t.pdfEditor.buttonLabel,
      sub: t.pdfEditor.quickSub,
      icon: FilePenLine,
      featured: true,
      accent: 'text-slate-950 bg-amber-500 dark:bg-amber-400',
      onClick: onOpenEditPdf,
    },
    {
      key: 'deblur',
      title: t.scan.shortcuts.deblur,
      sub: t.scan.shortcuts.deblurSub,
      icon: Focus,
      featured: false,
      accent: 'text-[#4C1D95] dark:text-purple-300 bg-[#4C1D95]/10 dark:bg-purple-500/15',
      onClick: handleShortcutDeblur,
    },
    {
      key: 'id',
      title: t.scan.shortcuts.idCard,
      sub: t.scan.shortcuts.idCardSub,
      icon: CreditCard,
      accent: 'text-amber-700 dark:text-amber-300 bg-amber-500/15',
      onClick: () => setShowIdModal(true),
    },
    {
      key: '200kb',
      title: t.scan.shortcuts.under200,
      sub: t.scan.shortcuts.under200Sub,
      icon: FileDown,
      accent: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/12',
      onClick: handleShortcutUnder200,
    },
    {
      key: 'merge',
      title: t.scan.shortcuts.mergeSplit,
      sub: t.scan.shortcuts.mergeSplitSub,
      icon: FileStack,
      accent: 'text-slate-700 dark:text-slate-200 bg-slate-200/80 dark:bg-slate-800',
      onClick: onGoToPdfToolkit,
    },
    {
      key: 'voice',
      title: t.scan.shortcuts.voicePdf,
      sub: t.scan.shortcuts.voicePdfSub,
      icon: Mic,
      accent: 'text-amber-700 dark:text-amber-300 bg-amber-500/15',
      onClick: onGoToVoice,
    },
  ];

  const layout = getWorkspaceLayoutClasses(desktopMode);

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          handleFilesSelected(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Compact Action Hero + Step Progress */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <div className={layout.heroLayout}>
          <div className="max-w-2xl flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                <span className={pages.length === 0 ? 'text-[#4C1D95] dark:text-amber-400 font-semibold' : ''}>
                  {t.scan.stepCapture}
                </span>
                <span aria-hidden="true">·</span>
                <span className={pages.length > 0 ? 'text-[#4C1D95] dark:text-amber-400 font-semibold' : ''}>
                  {t.scan.stepEnhance}
                </span>
                <span aria-hidden="true">·</span>
                <span>{t.scan.stepExport}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoCropEnabled}
                onClick={toggleAutoCropEnabled}
                className={`min-h-[32px] px-2.5 rounded-lg border text-[11.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  autoCropEnabled
                    ? 'border-[#4C1D95]/35 bg-[#4C1D95]/8 text-[#4C1D95] dark:border-amber-400/40 dark:bg-amber-400/12 dark:text-amber-300'
                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Crop className="w-3.5 h-3.5" />
                <span>
                  {t.scan.autoCropToggleLabel}:{' '}
                  {autoCropEnabled ? t.scan.autoCropOn : t.scan.autoCropOff}
                </span>
              </button>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
              {t.scan.heroTitle}
            </h1>
            <p className="mt-1.5 text-sm sm:text-base text-slate-600 dark:text-slate-400">
              {t.scan.heroSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setShowCamera(true)}
              className="min-h-[48px] px-3.5 sm:px-5 rounded-xl bg-[#4C1D95] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#5B21B6] active:scale-[0.98] transition-all whitespace-nowrap"
            >
              <Camera className="w-4 h-4 shrink-0" />
              <span>{t.scan.captureCamera}</span>
            </button>
            <label className="relative overflow-hidden min-h-[48px] px-3.5 sm:px-5 rounded-xl border-2 border-slate-500 dark:border-slate-400 bg-white dark:bg-slate-800 text-slate-950 dark:text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-xs hover:bg-slate-100 hover:border-[#4C1D95] dark:hover:bg-slate-700 dark:hover:border-amber-400 focus-within:ring-2 focus-within:ring-[#4C1D95] dark:focus-within:ring-amber-400 active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer">
              <input
                type="file"
                accept="image/*"
                multiple
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                onChange={(e) => {
                  handleFilesSelected(e.target.files);
                  e.target.value = '';
                }}
              />
              <Upload className="w-4 h-4 text-[#4C1D95] dark:text-amber-400 shrink-0" />
              <span>{t.scan.uploadGallery}</span>
            </label>
            <button
              type="button"
              onClick={onOpenEditPdf}
              data-testid="hero-edit-pdf-btn"
              className="col-span-2 sm:col-span-1 min-h-[48px] px-4 sm:px-5 rounded-xl bg-[#F59E0B] text-slate-950 border-2 border-amber-600/35 hover:bg-amber-400 dark:bg-amber-400 dark:text-slate-950 dark:border-amber-300 dark:hover:bg-amber-300 text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4C1D95] dark:focus-visible:ring-amber-300 active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
            >
              <FilePenLine className="w-4 h-4 stroke-[2.25] shrink-0" />
              <span>{t.pdfEditor.buttonLabel}</span>
            </button>
          </div>
        </div>

        {deblurBanner && (
          <div className="mt-4 rounded-xl bg-[#4C1D95]/8 dark:bg-purple-500/15 px-4 py-2.5 text-sm font-medium text-[#4C1D95] dark:text-purple-200 flex items-center gap-2">
            <Focus className="w-4 h-4 shrink-0" />
            <span>{t.scan.deblurModeActive}</span>
          </div>
        )}
      </section>

      {/* 3 Primary Front-Page Tool Icons: Photo Auto Crop, PDF to Text, Signature */}
      <section aria-label={t.scan.coreToolsTitle} className="space-y-3">
        <div className={layout.coreToolsGrid}>
          {/* 1. Photo Auto Crop */}
          <label
            className={`group relative overflow-hidden text-left rounded-2xl bg-white dark:bg-slate-900 border-2 border-[#4C1D95]/25 dark:border-purple-400/30 ${
              desktopMode ? 'p-3.5 sm:p-5 flex-col sm:flex-row items-start sm:items-center gap-2.5 sm:gap-4' : 'p-4 sm:p-5 flex-row items-center gap-4'
            } hover:border-[#4C1D95] dark:hover:border-amber-400 active:scale-[0.99] transition-all flex cursor-pointer shadow-xs`}
          >
            <input
              type="file"
              accept="image/*"
              multiple
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              onChange={(e) => {
                handleFilesSelected(e.target.files);
                e.target.value = '';
              }}
            />
            <span className="w-12 h-12 rounded-2xl bg-[#4C1D95] text-white flex items-center justify-center shrink-0 shadow-sm">
              <Crop className="w-6 h-6" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-tight">
                {t.tabs.scan}
              </span>
              <span className="mt-1 block text-xs text-slate-600 dark:text-slate-400 leading-snug">
                {t.scan.coreAutoCropSub}
              </span>
            </span>
            <ArrowRight className="hidden sm:block w-4 h-4 text-slate-400 group-hover:text-[#4C1D95] dark:group-hover:text-amber-400 transition-colors shrink-0" />
          </label>

          {/* 2. PDF to Text */}
          <button
            type="button"
            onClick={onGoToPdfToText}
            className={`group text-left rounded-2xl bg-white dark:bg-slate-900 border-2 border-amber-500/30 dark:border-amber-400/25 ${
              desktopMode ? 'p-3.5 sm:p-5 flex-col sm:flex-row items-start sm:items-center gap-2.5 sm:gap-4' : 'p-4 sm:p-5 flex-row items-center gap-4'
            } hover:border-amber-500 dark:hover:border-amber-400 active:scale-[0.99] transition-all flex shadow-xs`}
          >
            <span className="w-12 h-12 rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0 shadow-sm">
              <FileType className="w-6 h-6" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-tight">
                {t.tabs.pdf2text}
              </span>
              <span className="mt-1 block text-xs text-slate-600 dark:text-slate-400 leading-snug">
                {t.scan.corePdfToTextSub}
              </span>
            </span>
            <ArrowRight className="hidden sm:block w-4 h-4 text-slate-400 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors shrink-0" />
          </button>

          {/* 3. Signature */}
          <button
            type="button"
            onClick={onGoToSignature}
            className={`group text-left rounded-2xl bg-white dark:bg-slate-900 border-2 border-emerald-500/30 dark:border-emerald-400/25 p-4 sm:p-5 hover:border-emerald-600 dark:hover:border-emerald-400 active:scale-[0.99] transition-all flex items-center gap-4 shadow-xs ${layout.coreToolThirdCard}`}
          >
            <span className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <PenTool className="w-6 h-6" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-tight">
                {t.tabs.signature}
              </span>
              <span className="mt-1 block text-xs text-slate-600 dark:text-slate-400 leading-snug">
                {t.scan.coreSignatureSub}
              </span>
            </span>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors shrink-0" />
          </button>
        </div>

        {/* Secondary Quick Shortcuts */}
        <div className={layout.shortcutsGrid}>
          {shortcuts.map((item) => {
            const Icon = item.icon;
            const isFeatured = 'featured' in item && item.featured;
            return (
              <button
                key={item.key}
                type="button"
                onClick={item.onClick}
                data-testid={item.key === 'edit-pdf' ? 'quick-edit-pdf-btn' : undefined}
                className={`group text-left rounded-xl px-3 py-2.5 active:scale-[0.98] transition-all flex items-center gap-2.5 ${
                  isFeatured
                    ? 'bg-amber-50 dark:bg-amber-400/12 border-2 border-amber-500/70 dark:border-amber-400/60 hover:bg-amber-100/80 dark:hover:bg-amber-400/20 shadow-xs'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#4C1D95]/50 dark:hover:border-amber-400/50'
                }`}
              >
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${item.accent}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div
                    className={`text-xs truncate ${
                      isFeatured
                        ? 'font-bold text-slate-950 dark:text-amber-200'
                        : 'font-semibold text-slate-900 dark:text-white'
                    }`}
                  >
                    {item.title}
                  </div>
                  <div className="text-[10.5px] text-slate-600 dark:text-slate-400 truncate">
                    {item.sub}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Document Studio */}
      {activePage ? (
        <section className={layout.studioSplitGrid}>
          {/* Left / Main Canvas Preview */}
          <div className={`${layout.studioMainCol} rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 overflow-x-auto max-w-full">
                {(
                  [
                    { id: 'enhance', label: t.scan.studioModes.enhance, icon: Sliders },
                    { id: 'crop', label: t.scan.studioModes.crop, icon: Crop },
                    { id: 'text', label: t.scan.studioModes.autoText, icon: FileText },
                    { id: 'redact', label: t.scan.studioModes.redact, icon: EyeOff },
                  ] as const
                ).map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        if (m.id === 'text') handleOpenAutoText();
                        else setStudioMode(m.id);
                      }}
                      className={`min-h-[40px] px-3 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                        studioMode === m.id
                          ? 'bg-white dark:bg-slate-900 text-[#4C1D95] dark:text-amber-400 shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>

              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                {t.common.page} {pages.findIndex((p) => p.id === activePage.id) + 1} {t.common.of}{' '}
                {pages.length}
              </span>
            </div>

            {studioMode === 'crop' && (
              <CropStraightenCanvas
                originalUrl={activePage.originalUrl}
                rotation={activePage.rotation}
                initialTilt={activePage.tilt}
                initialCrop={activePage.crop}
                t={t}
                autoCropping={isActiveAutoCropping}
                onAutoCrop={() => void runAutoCropForPage(activePage, true)}
                onApply={handleApplyCrop}
              />
            )}

            {studioMode === 'text' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-2.5">
                  <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-900">
                    {OCR_LANGS.map((item) => (
                      <button
                        key={item.code}
                        type="button"
                        onClick={() => {
                          setAutoTextLang(item.code);
                          void runInlineAutoText(activePage, item.code);
                        }}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                          autoTextLang === item.code
                            ? 'bg-white dark:bg-slate-800 text-[#4C1D95] dark:text-amber-400 shadow-xs'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {autoTextLoading ? (
                      <button
                        type="button"
                        onClick={() => ocrAbortRef.current?.abort()}
                        className="min-h-[36px] px-3 rounded-lg bg-rose-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-rose-700"
                      >
                        <Square className="w-3 h-3 fill-current" />
                        <span>{t.pdfToText.stop}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void runInlineAutoText(activePage, autoTextLang)}
                        className="min-h-[36px] px-3 rounded-lg bg-[#4C1D95] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#5B21B6]"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{t.scan.extractAgain}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!(autoTextByPage[activePage.id] || '').trim()}
                      onClick={() => void handleCopyAutoText()}
                      className="min-h-[36px] px-3 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-amber-400 disabled:opacity-40"
                    >
                      {autoTextCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{autoTextCopied ? t.common.copied : t.pdfToText.copyText}</span>
                    </button>
                    <button
                      type="button"
                      disabled={!(autoTextByPage[activePage.id] || '').trim() || autoTextExportingPdf}
                      onClick={() => void handleDownloadAutoTextPdf()}
                      className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                    >
                      {autoTextExportingPdf ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <FileText className="w-3.5 h-3.5" />
                      )}
                      <span>{t.pdfToText.downloadPdf}</span>
                    </button>
                    <button
                      type="button"
                      disabled={!(autoTextByPage[activePage.id] || '').trim()}
                      onClick={() =>
                        downloadUtf8TextFile(
                          autoTextByPage[activePage.id] || '',
                          `${activePage.name.replace(/\.[^.]+$/, '') || 'Page'}.txt`
                        )
                      }
                      aria-label={t.pdfToText.downloadTxt}
                      title={t.pdfToText.downloadTxt}
                      className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {autoTextLoading && (
                  <div className="flex items-center gap-2 text-xs font-medium text-[#4C1D95] dark:text-amber-300">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>
                      {autoTextUsingLocal ? t.pwa.localOcrRunning : t.scan.autoTextStreaming}
                    </span>
                  </div>
                )}

                {!autoTextLoading && autoTextUsingLocal && (autoTextByPage[activePage.id] || '').trim() && (
                  <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                    {t.pdfToText.localOcrBadge}
                  </div>
                )}

                {autoTextError && (
                  <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
                    {autoTextError}
                  </div>
                )}

                <textarea
                  value={autoTextByPage[activePage.id] ?? ''}
                  onChange={(e) =>
                    setAutoTextByPage((prev) => ({ ...prev, [activePage.id]: e.target.value }))
                  }
                  rows={13}
                  placeholder={
                    autoTextLoading ? t.pdfToText.streamingPlaceholder : t.pdfToText.emptyPlaceholder
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3.5 text-sm leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#4C1D95] dark:focus:border-amber-400 resize-y"
                />
              </div>
            )}

            {studioMode === 'redact' && (
              <RedactCanvas
                previewUrl={activePage.processedUrl}
                redactions={activePage.redactions}
                t={t}
                onChange={handleRedactionsChange}
              />
            )}

            {studioMode === 'enhance' && (
              <div className="space-y-3">
                <div className="relative rounded-xl bg-slate-100 dark:bg-slate-950 p-3 sm:p-4 flex items-center justify-center min-h-[320px] sm:min-h-[460px] overflow-hidden">
                  <img
                    src={comparing ? activePage.originalUrl : activePage.processedUrl}
                    alt={activePage.name}
                    className="max-h-[460px] w-auto max-w-full object-contain rounded shadow-sm transition-opacity duration-150"
                    style={{ opacity: isRendering ? 0.65 : 1 }}
                  />
                  {comparing && (
                    <div className="absolute top-3 left-3 rounded-lg bg-slate-900/85 text-white text-xs font-semibold px-3 py-1.5">
                      {t.scan.showingOriginal}
                    </div>
                  )}
                  {isActiveAutoCropping && (
                    <div className="absolute inset-x-3 bottom-3 flex items-center justify-center pointer-events-none">
                      <span className="inline-flex items-center gap-2 rounded-xl bg-slate-900/90 text-white text-xs font-semibold px-3.5 py-2 shadow-lg">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                        <span>{t.scan.autoCropping}</span>
                      </span>
                    </div>
                  )}
                </div>

                {/* Combined Auto Crop + Manual Crop + Reset + Auto Text bar */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoCropEnabled}
                    onClick={toggleAutoCropEnabled}
                    className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                      autoCropEnabled
                        ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                        : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    <span>
                      {t.scan.autoCropToggleLabel}:{' '}
                      {autoCropEnabled ? t.scan.autoCropOn : t.scan.autoCropOff}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={isActiveAutoCropping}
                    onClick={() => void runAutoCropForPage(activePage, true)}
                    className="min-h-[40px] px-3 rounded-xl border border-[#4C1D95]/30 dark:border-amber-400/35 bg-[#4C1D95]/5 dark:bg-amber-400/10 text-xs font-semibold text-[#4C1D95] dark:text-amber-300 inline-flex items-center gap-1.5 hover:bg-[#4C1D95]/10 dark:hover:bg-amber-400/15 disabled:opacity-50"
                  >
                    {isActiveAutoCropping ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>{t.scan.rerunAutoCrop}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudioMode('crop')}
                    className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Crop className="w-3.5 h-3.5" />
                    <span>{t.scan.studioModes.crop}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetCropOnly}
                    className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t.common.reset}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenAutoText}
                    className="min-h-[40px] px-3 rounded-xl bg-amber-500/15 text-amber-800 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-amber-500/25"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{t.scan.studioModes.autoText}</span>
                  </button>

                  <div className="flex items-center gap-2 ml-auto">
                    <button
                      type="button"
                      onPointerDown={() => setComparing(true)}
                      onPointerUp={() => setComparing(false)}
                      onPointerLeave={() => setComparing(false)}
                      onPointerCancel={() => setComparing(false)}
                      onKeyDown={(e) => {
                        if (e.key === ' ' || e.key === 'Enter') setComparing(true);
                      }}
                      onKeyUp={() => setComparing(false)}
                      className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 select-none"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{t.scan.holdCompare}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdatePage(activePage.id, { rotation: (activePage.rotation + 90) % 360 })
                      }
                      aria-label={t.scan.rotate90}
                      title={t.scan.rotate90}
                      className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{t.scan.rotate90}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right Inspector: Filters, Sliders, Actions */}
          <div className={`${layout.studioSideCol} space-y-5`}>
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-5">
              {/* 6 Professional Scanner Filters with Live Thumbnails */}
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2.5">
                  {t.scan.studioModes.enhance}
                </h3>
                <div className="grid grid-cols-3 gap-2">
                  {filters.map((f) => {
                    const active = activePage.filter === f.id;
                    const thumbSrc = filterThumbs[f.id] || activePage.originalUrl;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          setStudioMode('enhance');
                          onUpdatePage(activePage.id, { filter: f.id });
                        }}
                        className={`group rounded-xl p-1.5 border transition-all text-center flex flex-col gap-1.5 ${
                          active
                            ? 'bg-[#4C1D95]/8 dark:bg-purple-500/15 border-[#4C1D95] dark:border-amber-400 ring-1 ring-[#4C1D95] dark:ring-amber-400'
                            : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:border-[#4C1D95]/50 dark:hover:border-amber-400/50'
                        }`}
                      >
                        <div className="relative w-full aspect-[4/3] rounded-lg overflow-hidden bg-white dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                          <img
                            src={thumbSrc}
                            alt={f.label}
                            className="w-full h-full object-cover"
                          />
                          {active && (
                            <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#4C1D95] dark:bg-amber-400 text-white dark:text-slate-950 flex items-center justify-center shadow-sm">
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-[11px] font-semibold leading-tight line-clamp-2 px-0.5 ${
                            active
                              ? 'text-[#4C1D95] dark:text-amber-300'
                              : 'text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {f.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Fine sliders */}
              <div className="space-y-3.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                {activePage.filter === 'bw' && (
                  <div className="rounded-xl bg-[#4C1D95]/6 dark:bg-purple-500/12 border border-[#4C1D95]/20 dark:border-purple-400/25 p-3">
                    <div className="flex justify-between text-xs font-semibold mb-1">
                      <span className="text-[#4C1D95] dark:text-amber-300">{t.scan.bwSensitivity}</span>
                      <span className="font-mono tabular-nums text-[#4C1D95] dark:text-amber-300">
                        {activePage.bwSensitivity ?? 50}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={activePage.bwSensitivity ?? 50}
                      onChange={(e) =>
                        onUpdatePage(activePage.id, { bwSensitivity: Number(e.target.value) })
                      }
                      className="w-full accent-[#4C1D95] cursor-pointer"
                    />
                    <div className="flex justify-between text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                      <span>{t.scan.bwLighter}</span>
                      <span>{t.scan.bwBolder}</span>
                    </div>
                  </div>
                )}

                <div>
                  <div className="flex justify-between text-xs font-medium mb-1">
                    <span className="text-slate-700 dark:text-slate-300">{t.scan.brightness}</span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {activePage.brightness}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    value={activePage.brightness}
                    onChange={(e) => onUpdatePage(activePage.id, { brightness: Number(e.target.value) })}
                    className="w-full accent-[#4C1D95] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-medium mb-1">
                    <span className="text-slate-700 dark:text-slate-300">{t.scan.contrast}</span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {activePage.contrast}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    value={activePage.contrast}
                    onChange={(e) => onUpdatePage(activePage.id, { contrast: Number(e.target.value) })}
                    className="w-full accent-[#4C1D95] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-medium mb-1">
                    <span className="text-slate-700 dark:text-slate-300">{t.scan.sharpness}</span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {activePage.sharpness}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={activePage.sharpness}
                    onChange={(e) => onUpdatePage(activePage.id, { sharpness: Number(e.target.value) })}
                    className="w-full accent-[#4C1D95] cursor-pointer"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  disabled={isApplyingCurrent || isRendering}
                  onClick={handleApplyToCurrent}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-slate-800 dark:hover:bg-amber-300 disabled:opacity-50 transition-colors"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{isApplyingCurrent ? t.common.processing : t.scan.applyCurrent}</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isApplyingAll}
                    aria-disabled={pages.length < 2}
                    onClick={handleApplyToAll}
                    className={`flex-1 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors ${
                      pages.length < 2 ? 'opacity-55' : ''
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>{isApplyingAll ? t.common.processing : t.scan.applyAll}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetEdits}
                    className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t.scan.resetEdits}</span>
                  </button>
                </div>
              </div>

              {/* Next step CTAs */}
              <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => onGoToPdfCreate(false)}
                  className="w-full min-h-[48px] px-5 rounded-xl bg-[#4C1D95] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#5B21B6] active:scale-[0.98] transition-all"
                >
                  <span>{t.scan.goExportPdf}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onGoToAiOcr}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-amber-500/15 text-amber-800 dark:text-amber-300 text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-amber-500/25 transition-colors"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{t.scan.openInAi}</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section className="rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 p-10 sm:p-14 text-center">
          <div className="w-14 h-14 rounded-2xl bg-[#4C1D95]/10 dark:bg-purple-500/15 text-[#4C1D95] dark:text-amber-400 flex items-center justify-center mx-auto mb-4">
            <ImagePlus className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t.scan.emptyTitle}</h3>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            {t.scan.emptyBody}
          </p>
        </section>
      )}

      {/* Multi-Page Manager */}
      {pages.length > 0 && (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="flex items-baseline gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.scan.pageManager}</h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {pages.length} {t.common.pages}
              </span>
            </div>
            <label className="relative overflow-hidden min-h-[40px] px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer">
              <input
                type="file"
                accept="image/*"
                multiple
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                onChange={(e) => {
                  handleFilesSelected(e.target.files);
                  e.target.value = '';
                }}
              />
              <ImagePlus className="w-4 h-4" />
              <span>{t.scan.addMore}</span>
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {pages.map((pg, idx) => {
              const isSelected = pg.id === activePage?.id;
              return (
                <div
                  key={pg.id}
                  className={`rounded-xl border p-2 flex flex-col gap-2 transition-colors ${
                    isSelected
                      ? 'border-[#4C1D95] dark:border-amber-400 bg-[#4C1D95]/5 dark:bg-amber-400/5'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectPage(pg.id)}
                    className="relative aspect-[3/4] w-full rounded-lg overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                  >
                    <img
                      src={pg.processedUrl}
                      alt={`${t.common.page} ${idx + 1}`}
                      className="w-full h-full object-contain"
                    />
                  </button>
                  <div className="flex items-center justify-between text-xs px-0.5">
                    <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                      {idx + 1}
                    </span>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onMovePage(pg.id, -1)}
                        title={t.scan.moveUp}
                        aria-label={t.scan.moveUp}
                        className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === pages.length - 1}
                        onClick={() => onMovePage(pg.id, 1)}
                        title={t.scan.moveDown}
                        aria-label={t.scan.moveDown}
                        className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdatePage(pg.id, { rotation: (pg.rotation + 90) % 360 })}
                        title={t.scan.rotate90}
                        aria-label={t.scan.rotate90}
                        className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteWithCleanup(pg.id)}
                        title={t.scan.deletePage}
                        aria-label={t.scan.deletePage}
                        className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/60"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {showCamera && (
        <CameraModal
          t={t}
          onCapture={handleCameraCapture}
          onClose={() => setShowCamera(false)}
        />
      )}

      {showIdModal && (
        <IdCardModal
          t={t}
          onAddSheetToScanner={handleAddIdSheet}
          onRecordHistory={(name, sizeBytes, pdfBlob) =>
            onRecordHistory(name, sizeBytes, 1, 'idcard', pdfBlob)
          }
          onSharePdfFile={onSharePdfFile}
          onNotify={onNotify}
          onClose={() => setShowIdModal(false)}
        />
      )}
    </div>
  );
};
