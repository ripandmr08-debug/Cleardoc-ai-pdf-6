import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  FilePlus2,
  FileText,
  Layers,
  Loader2,
  Minus,
  Palette,
  PenTool,
  Plus,
  RotateCw,
  Save,
  Trash2,
  Type,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { AppLanguage, HistoryItem } from '../types';
import { TranslationDict } from '../i18n/translations';
import { downloadPdfFile, formatBytes } from '../utils/fileHelpers';
import { getLibraryPdf } from '../utils/pdfLibraryStore';
import { isPdfFile } from '../utils/pdfToolkit';
import {
  buildEditedFilename,
  buildEditedPdfBytes,
  clampNorm,
  deleteEditorPage,
  DrawPoint,
  DrawStroke,
  EditorPageItem,
  getEffectivePageMetrics,
  inspectPdfSource,
  NormalizedRotation,
  PdfEditorTool,
  reorderEditorPage,
  rotateEditorPage,
  TextAnnotation,
} from '../utils/pdfEditorModel';
import { renderPdfSourcePages, renderUnicodeTextToPngBytes } from '../utils/pdfEditorRenderer';

interface PdfEditorModalProps {
  t: TranslationDict;
  lang: AppLanguage;
  initialFile: File;
  history: HistoryItem[];
  onRecordHistory: (
    name: string,
    sizeBytes: number,
    pages: number,
    source: HistoryItem['source'],
    pdfBlob?: Blob
  ) => void;
  onNotify: (text: string, type: 'success' | 'error' | 'info') => void;
  onClose: () => void;
}

const COLOR_SWATCHES = [
  { hex: '#111827', name: 'Black' },
  { hex: '#1E3A8A', name: 'Navy Blue' },
  { hex: '#4C1D95', name: 'Royal Purple' },
  { hex: '#DC2626', name: 'Crimson Red' },
  { hex: '#047857', name: 'Forest Green' },
  { hex: '#B45309', name: 'Amber' },
];

const STROKE_SIZES = [
  { id: 'thin', width: 2 },
  { id: 'medium', width: 4 },
  { id: 'bold', width: 7 },
] as const;

/**
 * Draws a base JPEG data URL rotated clockwise by 0/90/180/270 degrees onto a canvas so the
 * rendered page fills its effective aspect ratio cleanly without CSS transform overflow.
 */
const RotatedPageCanvas: React.FC<{
  src: string;
  addedRotation: NormalizedRotation;
  className?: string;
}> = ({ src, addedRotation, className }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    if (addedRotation === 0) return;
    let cancelled = false;
    setDrawn(false);
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const w = img.naturalWidth || 1;
      const h = img.naturalHeight || 1;
      const swapped = addedRotation === 90 || addedRotation === 270;
      canvas.width = swapped ? h : w;
      canvas.height = swapped ? w : h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((addedRotation * Math.PI) / 180);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      ctx.restore();
      setDrawn(true);
    };
    img.src = src;
    return () => {
      cancelled = true;
    };
  }, [src, addedRotation]);

  if (addedRotation === 0) {
    return (
      <img
        src={src}
        alt=""
        draggable={false}
        data-page-rendered="true"
        className={className}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      data-page-rendered={drawn ? 'true' : 'false'}
      className={className}
    />
  );
};

export const PdfEditorModal: React.FC<PdfEditorModalProps> = ({
  t,
  lang,
  initialFile,
  history,
  onRecordHistory,
  onNotify,
  onClose,
}) => {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedOnce, setSavedOnce] = useState(false);
  const [merging, setMerging] = useState(false);
  const [mergingLibraryId, setMergingLibraryId] = useState<string | null>(null);

  const [docName, setDocName] = useState(() => initialFile.name.replace(/\.pdf$/i, '') || 'Document');
  const [sources, setSources] = useState<Uint8Array[]>([]);
  const [renderedImages, setRenderedImages] = useState<Record<string, string>>({});
  const [pages, setPages] = useState<EditorPageItem[]>([]);
  const [activePageIndex, setActivePageIndex] = useState(0);

  const [activeTool, setActiveTool] = useState<PdfEditorTool>('text');
  const [drawerOpen, setDrawerOpen] = useState(true);

  // Text annotations state
  const [textAnnotations, setTextAnnotations] = useState<TextAnnotation[]>([]);
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState('');
  const [textFontSize, setTextFontSize] = useState(18);
  const [textColor, setTextColor] = useState('#111827');

  // Freehand drawing state
  const [drawStrokes, setDrawStrokes] = useState<DrawStroke[]>([]);
  const [drawColor, setDrawColor] = useState('#1E3A8A');
  const [drawWidth, setDrawWidth] = useState(3.5);
  const activeStrokeRef = useRef<DrawPoint[] | null>(null);
  const [liveStroke, setLiveStroke] = useState<DrawPoint[] | null>(null);

  // Stage sizing & pointer drag state
  const stageRef = useRef<HTMLDivElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [stageWidthPx, setStageWidthPx] = useState(560);
  const draggingTextRef = useRef<{
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  // Initial load of the chosen PDF
  useEffect(() => {
    let cancelled = false;
    const loadInitial = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const rawBytes = new Uint8Array(await initialFile.arrayBuffer());
        const inspected = await inspectPdfSource(rawBytes, 0);
        if (inspected.length === 0) {
          throw new Error('PDF contains no pages');
        }
        const previews = await renderPdfSourcePages(rawBytes, 1180);
        if (cancelled) return;

        // Pre-decode the first page preview so the stage paints immediately with no white flash
        if (previews[0]) {
          await new Promise<void>((resolve) => {
            const preload = new Image();
            preload.onload = () => resolve();
            preload.onerror = () => resolve();
            preload.src = previews[0];
          });
          if (cancelled) return;
        }

        const map: Record<string, string> = {};
        previews.forEach((url, idx) => {
          map[`0:${idx}`] = url;
        });

        setSources([rawBytes]);
        setRenderedImages(map);
        setPages(inspected);
        setActivePageIndex(0);
      } catch {
        if (!cancelled) {
          setLoadError(t.pdfEditor.loadError);
          onNotify(t.pdfEditor.loadError, 'error');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void loadInitial();
    return () => {
      cancelled = true;
    };
  }, [initialFile, onNotify, t.pdfEditor.loadError]);

  const activePage = pages[activePageIndex] || pages[0] || null;
  const activeMetrics = useMemo(
    () => (activePage ? getEffectivePageMetrics(activePage) : { width: 595, height: 842, totalRotation: 0 as NormalizedRotation }),
    [activePage]
  );

  const activePageTexts = useMemo(
    () => (activePage ? textAnnotations.filter((a) => a.pageId === activePage.id) : []),
    [activePage, textAnnotations]
  );

  const activePageStrokes = useMemo(
    () => (activePage ? drawStrokes.filter((s) => s.pageId === activePage.id) : []),
    [activePage, drawStrokes]
  );

  const selectedText = useMemo(
    () => activePageTexts.find((item) => item.id === selectedTextId) || null,
    [activePageTexts, selectedTextId]
  );

  // Sync stage container width via ResizeObserver so text sizes and stroke widths match PDF points accurately
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) setStageWidthPx(rect.width);
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [activePage?.id, activePage?.addedRotation, activeTool, loading]);

  // Redraw ink overlay canvas whenever strokes or viewport size change
  const paintInkCanvas = useCallback(() => {
    const canvas = drawCanvasRef.current;
    if (!canvas || !activePage) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.max(1, Math.round(rect.width * dpr));
    const targetH = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    const pxPerPt = rect.width / Math.max(1, activeMetrics.width);

    const drawSingleStroke = (points: DrawPoint[], color: string, widthPt: number) => {
      if (points.length === 0) return;
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = Math.max(1.2, widthPt * pxPerPt);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (points.length === 1) {
        ctx.beginPath();
        ctx.arc(
          points[0].xNorm * rect.width,
          points[0].yNorm * rect.height,
          ctx.lineWidth / 2,
          0,
          Math.PI * 2
        );
        ctx.fill();
        return;
      }

      ctx.beginPath();
      ctx.moveTo(points[0].xNorm * rect.width, points[0].yNorm * rect.height);
      for (let i = 1; i < points.length - 1; i++) {
        const currX = points[i].xNorm * rect.width;
        const currY = points[i].yNorm * rect.height;
        const nextX = points[i + 1].xNorm * rect.width;
        const nextY = points[i + 1].yNorm * rect.height;
        ctx.quadraticCurveTo(currX, currY, (currX + nextX) / 2, (currY + nextY) / 2);
      }
      const last = points[points.length - 1];
      ctx.lineTo(last.xNorm * rect.width, last.yNorm * rect.height);
      ctx.stroke();
    };

    for (const stroke of activePageStrokes) {
      drawSingleStroke(stroke.points, stroke.colorHex, stroke.strokeWidth);
    }
    if (liveStroke && liveStroke.length > 0) {
      drawSingleStroke(liveStroke, drawColor, drawWidth);
    }
  }, [activeMetrics.width, activePage, activePageStrokes, drawColor, drawWidth, liveStroke]);

  useEffect(() => {
    paintInkCanvas();
  }, [paintInkCanvas, stageWidthPx]);

  // Keep selectedText synchronized with font size & color controls
  const updateSelectedText = (patch: Partial<TextAnnotation>) => {
    if (!selectedText) return;
    setTextAnnotations((prev) =>
      prev.map((item) => (item.id === selectedText.id ? { ...item, ...patch } : item))
    );
    setSavedOnce(false);
  };

  const handleAddTextAt = (xNorm = 0.14, yNorm = 0.28, customInitialText?: string) => {
    if (!activePage) return;
    const textContent = (customInitialText ?? draftText).trim() || 'Text';
    const newItem: TextAnnotation = {
      id: `txt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      pageId: activePage.id,
      text: textContent,
      xNorm: clampNorm(xNorm, 0.03, 0.85),
      yNorm: clampNorm(yNorm, 0.03, 0.9),
      fontSize: textFontSize,
      colorHex: textColor,
    };
    setTextAnnotations((prev) => [...prev, newItem]);
    setSelectedTextId(newItem.id);
    setDraftText('');
    setSavedOnce(false);
  };

  const handleStageTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if (activeTool !== 'text' || !activePage) return;
    if ((e.target as HTMLElement).closest('[data-text-annotation="true"]')) return;
    const stageEl = stageRef.current;
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xNorm = clampNorm((e.clientX - rect.left) / rect.width, 0.03, 0.84);
    const yNorm = clampNorm((e.clientY - rect.top) / rect.height, 0.03, 0.9);
    handleAddTextAt(xNorm, yNorm, draftText.trim() || 'New Text');
  };

  const handleTextPointerDown = (e: React.PointerEvent<HTMLDivElement>, ann: TextAnnotation) => {
    e.stopPropagation();
    setSelectedTextId(ann.id);
    setTextFontSize(ann.fontSize);
    setTextColor(ann.colorHex);
    if (activeTool !== 'text') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingTextRef.current = {
      id: ann.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: ann.xNorm,
      origY: ann.yNorm,
    };
  };

  const handleTextPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = draggingTextRef.current;
    if (!drag || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dx = (e.clientX - drag.startClientX) / rect.width;
    const dy = (e.clientY - drag.startClientY) / rect.height;
    const nextX = clampNorm(drag.origX + dx, 0.02, 0.88);
    const nextY = clampNorm(drag.origY + dy, 0.02, 0.92);
    setTextAnnotations((prev) =>
      prev.map((item) => (item.id === drag.id ? { ...item, xNorm: nextX, yNorm: nextY } : item))
    );
    setSavedOnce(false);
  };

  const handleTextPointerUp = () => {
    draggingTextRef.current = null;
  };

  const handleDeleteSelectedText = () => {
    if (!selectedTextId) return;
    setTextAnnotations((prev) => prev.filter((item) => item.id !== selectedTextId));
    setSelectedTextId(null);
    setSavedOnce(false);
  };

  // Freehand drawing handlers
  const getDrawPointFromEvent = (e: React.PointerEvent<HTMLCanvasElement>): DrawPoint | null => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      xNorm: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      yNorm: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleDrawPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activeTool !== 'draw' || !activePage) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getDrawPointFromEvent(e);
    if (!pt) return;
    activeStrokeRef.current = [pt];
    setLiveStroke([pt]);
  };

  const handleDrawPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeStrokeRef.current || activeTool !== 'draw') return;
    e.preventDefault();
    const pt = getDrawPointFromEvent(e);
    if (!pt) return;
    const last = activeStrokeRef.current[activeStrokeRef.current.length - 1];
    if (last && Math.hypot(pt.xNorm - last.xNorm, pt.yNorm - last.yNorm) < 0.0025) {
      return;
    }
    const next = [...activeStrokeRef.current, pt];
    activeStrokeRef.current = next;
    setLiveStroke(next);
  };

  const finishDrawStroke = () => {
    const points = activeStrokeRef.current;
    activeStrokeRef.current = null;
    setLiveStroke(null);
    if (!points || points.length === 0 || !activePage) return;
    const stroke: DrawStroke = {
      id: `str_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      pageId: activePage.id,
      points,
      colorHex: drawColor,
      strokeWidth: drawWidth,
    };
    setDrawStrokes((prev) => [...prev, stroke]);
    setSavedOnce(false);
  };

  const handleUndoPageStroke = () => {
    if (!activePage) return;
    setDrawStrokes((prev) => {
      for (let i = prev.length - 1; i >= 0; i--) {
        if (prev[i].pageId === activePage.id) {
          return [...prev.slice(0, i), ...prev.slice(i + 1)];
        }
      }
      return prev;
    });
    setSavedOnce(false);
  };

  const handleClearPageStrokes = () => {
    if (!activePage) return;
    setDrawStrokes((prev) => prev.filter((s) => s.pageId !== activePage.id));
    setSavedOnce(false);
  };

  // Page management handlers
  const handleRotatePage = (pageId: string) => {
    setPages((prev) => rotateEditorPage(prev, pageId, 90));
    setSavedOnce(false);
  };

  const handleReorderPage = (fromIndex: number, toIndex: number) => {
    setPages((prev) => reorderEditorPage(prev, fromIndex, toIndex));
    if (activePageIndex === fromIndex) {
      setActivePageIndex(toIndex);
    } else if (activePageIndex === toIndex) {
      setActivePageIndex(fromIndex);
    }
    setSavedOnce(false);
  };

  const handleDeletePage = (pageId: string) => {
    if (pages.length <= 1) {
      onNotify(t.pdfEditor.pagesPanel.cannotDeleteLast, 'info');
      return;
    }
    setPages((prev) => {
      const next = deleteEditorPage(prev, pageId);
      setActivePageIndex((curr) => Math.min(curr, Math.max(0, next.length - 1)));
      return next;
    });
    setTextAnnotations((prev) => prev.filter((item) => item.pageId !== pageId));
    setDrawStrokes((prev) => prev.filter((item) => item.pageId !== pageId));
    setSavedOnce(false);
  };

  // Merge PDF handlers (from device or from Document Library)
  const appendPdfBytes = async (rawBytes: Uint8Array) => {
    const newDocIdx = sources.length;
    const newPages = await inspectPdfSource(rawBytes, newDocIdx);
    if (newPages.length === 0) {
      throw new Error('Appended PDF has no pages');
    }
    const previews = await renderPdfSourcePages(rawBytes, 1180);
    setSources((prev) => [...prev, rawBytes]);
    setRenderedImages((prev) => {
      const next = { ...prev };
      previews.forEach((url, idx) => {
        next[`${newDocIdx}:${idx}`] = url;
      });
      return next;
    });
    setPages((prev) => {
      const next = [...prev, ...newPages];
      setActivePageIndex(prev.length);
      return next;
    });
    setSavedOnce(false);
    onNotify(t.pdfEditor.mergedToast, 'success');
  };

  const handleMergeDeviceFile = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    if (!isPdfFile(file)) {
      onNotify(t.pdfEditor.invalidPdfError, 'error');
      return;
    }
    setMerging(true);
    try {
      const rawBytes = new Uint8Array(await file.arrayBuffer());
      await appendPdfBytes(rawBytes);
    } catch {
      onNotify(t.pdfEditor.loadError, 'error');
    } finally {
      setMerging(false);
    }
  };

  const handleMergeLibraryItem = async (item: HistoryItem) => {
    if (merging || mergingLibraryId) return;
    setMergingLibraryId(item.id);
    try {
      const blob = await getLibraryPdf(item.id);
      if (!blob) {
        onNotify(t.pdfEditor.fileUnavailable, 'info');
        return;
      }
      const rawBytes = new Uint8Array(await blob.arrayBuffer());
      await appendPdfBytes(rawBytes);
    } catch {
      onNotify(t.pdfEditor.loadError, 'error');
    } finally {
      setMergingLibraryId(null);
    }
  };

  // Save Edited PDF via pdf-lib -> Export download + save directly into Document Library
  const handleSaveEditedPdf = async () => {
    if (saving || pages.length === 0) return;
    setSaving(true);
    try {
      const { bytes, pageCount } = await buildEditedPdfBytes({
        sources,
        pages,
        textAnnotations,
        drawStrokes,
        renderUnicodeTextPng: renderUnicodeTextToPngBytes,
      });
      const finalName = buildEditedFilename(docName || initialFile.name);
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
      const file = new File([blob], finalName, { type: 'application/pdf' });

      onRecordHistory(file.name, file.size, pageCount, 'edited', file);
      downloadPdfFile(file);
      setSavedOnce(true);
      onNotify(t.pdfEditor.savedToast, 'success');
    } catch {
      onNotify(t.pdfEditor.saveError, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSelectTool = (tool: PdfEditorTool) => {
    if (tool === activeTool && tool !== 'pages') {
      setDrawerOpen((open) => !open);
    } else {
      setActiveTool(tool);
      setDrawerOpen(true);
    }
  };

  const libraryPdfItems = useMemo(
    () => history.filter((item) => item.name.toLowerCase().endsWith('.pdf')),
    [history]
  );

  const pxPerPt = stageWidthPx / Math.max(1, activeMetrics.width);

  const bottomTools: Array<{
    id: PdfEditorTool;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'text', label: t.pdfEditor.tools.text, icon: Type },
    { id: 'draw', label: t.pdfEditor.tools.draw, icon: PenTool },
    { id: 'pages', label: t.pdfEditor.tools.pages, icon: Layers },
    { id: 'merge', label: t.pdfEditor.tools.merge, icon: FilePlus2 },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-100 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100"
      role="dialog"
      aria-modal="true"
      aria-label={t.pdfEditor.pickerTitle}
      data-testid="pdf-editor-screen"
    >
      {/* Top Bar with Back, Editable Title, Page Count & Top-Right "Save Edited PDF" */}
      <header className="shrink-0 h-14 bg-white dark:bg-[#0F172A] border-b border-slate-200 dark:border-slate-800 px-2.5 sm:px-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="min-h-[42px] min-w-[42px] rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0 flex-1 max-w-xs sm:max-w-md">
            <input
              type="text"
              value={docName}
              onChange={(e) => {
                setDocName(e.target.value);
                setSavedOnce(false);
              }}
              aria-label={t.pdf.fileName}
              className="w-full bg-transparent text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate focus:outline-none focus:bg-slate-100 dark:focus:bg-slate-800 rounded-lg px-1.5 py-0.5"
            />
            {pages.length > 0 && (
              <div className="px-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {t.common.page} {activePageIndex + 1} {t.common.of} {pages.length}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={loading || saving || pages.length === 0}
            onClick={() => void handleSaveEditedPdf()}
            className="min-h-[42px] px-3 sm:px-4 rounded-xl bg-[#4C1D95] text-white hover:bg-[#5B21B6] dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-sm active:scale-[0.98] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : savedOnce ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : (
              <Save className="w-4 h-4 shrink-0" />
            )}
            <span>{saving ? t.pdfEditor.savingButton : t.pdfEditor.saveButton}</span>
          </button>
        </div>
      </header>

      {/* Main Workspace Stage */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-4 sm:px-6 sm:py-5">
        {loading ? (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-slate-600 dark:text-slate-300">
            <Loader2 className="w-8 h-8 animate-spin text-[#4C1D95] dark:text-amber-400" />
            <p className="text-sm font-semibold">{t.pdfEditor.loadingDoc}</p>
          </div>
        ) : loadError || !activePage ? (
          <div className="max-w-md mx-auto my-12 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-center space-y-4">
            <p className="text-sm font-medium text-rose-600 dark:text-rose-400">
              {loadError || t.pdfEditor.loadError}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 rounded-xl bg-[#4C1D95] text-white text-sm font-semibold"
            >
              {t.common.back}
            </button>
          </div>
        ) : activeTool === 'pages' ? (
          /* Manage Pages Grid View */
          <div className="max-w-4xl mx-auto space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  {t.pdfEditor.pagesPanel.title}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  {t.pdfEditor.pagesPanel.hint}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTool('text')}
                className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                {t.pdfEditor.pagesPanel.doneViewing}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
              {pages.map((pg, idx) => {
                const imgSrc = renderedImages[`${pg.sourceDocIndex}:${pg.sourcePageIndex}`];
                const isSelected = idx === activePageIndex;
                const metrics = getEffectivePageMetrics(pg);
                return (
                  <div
                    key={pg.id}
                    className={`rounded-2xl border-2 p-2.5 flex flex-col gap-2.5 bg-white dark:bg-slate-900 transition-colors ${
                      isSelected
                        ? 'border-[#4C1D95] dark:border-amber-400 shadow-sm'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActivePageIndex(idx);
                        setActiveTool('text');
                      }}
                      aria-label={`${t.common.page} ${idx + 1}`}
                      className="relative w-full aspect-[3/4] rounded-xl bg-slate-100 dark:bg-slate-950 overflow-hidden flex items-center justify-center border border-slate-200 dark:border-slate-800 p-1.5"
                    >
                      {imgSrc && (
                        <RotatedPageCanvas
                          src={imgSrc}
                          addedRotation={pg.addedRotation}
                          className="max-w-full max-h-full object-contain rounded shadow-xs"
                        />
                      )}
                      <span className="absolute top-1.5 left-1.5 rounded-md bg-slate-900/80 text-white text-[11px] font-bold px-1.5 py-0.5 tabular-nums">
                        {idx + 1}
                      </span>
                      {metrics.totalRotation !== 0 && (
                        <span className="absolute top-1.5 right-1.5 rounded-md bg-[#4C1D95]/85 text-white text-[10px] font-semibold px-1.5 py-0.5 tabular-nums">
                          {metrics.totalRotation}°
                        </span>
                      )}
                    </button>

                    <div className="flex items-center justify-between gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleReorderPage(idx, idx - 1)}
                        aria-label={`${t.pdfEditor.pagesPanel.moveEarlier} ${t.common.page} ${idx + 1}`}
                        title={t.pdfEditor.pagesPanel.moveEarlier}
                        className="flex-1 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 flex items-center justify-center"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === pages.length - 1}
                        onClick={() => handleReorderPage(idx, idx + 1)}
                        aria-label={`${t.pdfEditor.pagesPanel.moveLater} ${t.common.page} ${idx + 1}`}
                        title={t.pdfEditor.pagesPanel.moveLater}
                        className="flex-1 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 flex items-center justify-center"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRotatePage(pg.id)}
                        aria-label={`${t.pdfEditor.pagesPanel.rotate} ${t.common.page} ${idx + 1}`}
                        title={t.pdfEditor.pagesPanel.rotate}
                        className="flex-1 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 text-[#4C1D95] dark:text-amber-300 hover:bg-[#4C1D95]/10 dark:hover:bg-amber-400/15 flex items-center justify-center"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={pages.length <= 1}
                        onClick={() => handleDeletePage(pg.id)}
                        aria-label={`${t.pdfEditor.pagesPanel.deletePage} ${t.common.page} ${idx + 1}`}
                        title={t.pdfEditor.pagesPanel.deletePage}
                        className="flex-1 min-h-[38px] rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 disabled:opacity-30 flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Single-Page Interactive Canvas Stage */
          <div className="max-w-3xl mx-auto flex flex-col items-center gap-3">
            {/* Page Navigation Strip when multiple pages exist */}
            {pages.length > 1 && (
              <div className="inline-flex items-center gap-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-2 py-1 shadow-xs">
                <button
                  type="button"
                  disabled={activePageIndex <= 0}
                  onClick={() => setActivePageIndex((i) => Math.max(0, i - 1))}
                  aria-label="Previous page"
                  className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums px-1.5">
                  {t.common.page} {activePageIndex + 1} / {pages.length}
                </span>
                <button
                  type="button"
                  disabled={activePageIndex >= pages.length - 1}
                  onClick={() => setActivePageIndex((i) => Math.min(pages.length - 1, i + 1))}
                  aria-label="Next page"
                  className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Page Paper Surface */}
            <div
              ref={stageRef}
              onClick={handleStageTap}
              data-testid="pdf-editor-page-stage"
              style={{
                aspectRatio: `${activeMetrics.width} / ${activeMetrics.height}`,
              }}
              className={`relative w-full max-w-[660px] bg-white rounded-xl shadow-md border border-slate-200 dark:border-slate-700 overflow-hidden select-none ${
                activeTool === 'text' ? 'cursor-text' : ''
              }`}
            >
              {/* Rendered PDF Page Image */}
              {renderedImages[`${activePage.sourceDocIndex}:${activePage.sourcePageIndex}`] && (
                <RotatedPageCanvas
                  src={renderedImages[`${activePage.sourceDocIndex}:${activePage.sourcePageIndex}`]}
                  addedRotation={activePage.addedRotation}
                  className="w-full h-full block pointer-events-none"
                />
              )}

              {/* Freehand Signature / Draw Canvas Layer */}
              <canvas
                ref={drawCanvasRef}
                data-testid="pdf-editor-draw-canvas"
                onPointerDown={handleDrawPointerDown}
                onPointerMove={handleDrawPointerMove}
                onPointerUp={finishDrawStroke}
                onPointerCancel={finishDrawStroke}
                className={`absolute inset-0 w-full h-full touch-none ${
                  activeTool === 'draw' ? 'pointer-events-auto cursor-crosshair z-20' : 'pointer-events-none z-10'
                }`}
              />

              {/* Placed Text Annotations Layer */}
              {activePageTexts.map((ann) => {
                const isSelected = ann.id === selectedTextId;
                const displayFontPx = Math.max(9, ann.fontSize * pxPerPt);
                return (
                  <div
                    key={ann.id}
                    data-text-annotation="true"
                    onPointerDown={(e) => handleTextPointerDown(e, ann)}
                    onPointerMove={handleTextPointerMove}
                    onPointerUp={handleTextPointerUp}
                    onPointerCancel={handleTextPointerUp}
                    style={{
                      left: `${ann.xNorm * 100}%`,
                      top: `${ann.yNorm * 100}%`,
                      color: ann.colorHex,
                      fontSize: `${displayFontPx}px`,
                      lineHeight: 1.24,
                    }}
                    className={`absolute max-w-[90%] whitespace-pre-wrap break-words font-semibold px-1.5 py-0.5 rounded-md touch-none ${
                      activeTool === 'text' ? 'z-30 cursor-move' : 'z-10 pointer-events-none'
                    } ${
                      isSelected && activeTool === 'text'
                        ? 'ring-2 ring-[#4C1D95] dark:ring-amber-400 bg-white/80 shadow-sm'
                        : activeTool === 'text'
                        ? 'hover:ring-1 hover:ring-[#4C1D95]/60 bg-white/40'
                        : ''
                    }`}
                  >
                    {ann.text}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Contextual Tool Controls Drawer (sits neatly above bottom toolbar) */}
      {!loading && !loadError && activePage && drawerOpen && activeTool !== 'pages' && (
        <div className="shrink-0 bg-white dark:bg-[#0F172A] border-t border-slate-200 dark:border-slate-800 px-3 sm:px-5 py-3 shadow-[0_-4px_16px_rgba(15,23,42,0.06)]">
          <div className="max-w-3xl mx-auto">
            {activeTool === 'text' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {selectedText ? t.pdfEditor.textPanel.dragHint : t.pdfEditor.textPanel.hint}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    aria-label={t.common.close}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Text input + Add Text Box button */}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={selectedText ? selectedText.text : draftText}
                    onChange={(e) => {
                      if (selectedText) {
                        updateSelectedText({ text: e.target.value });
                      } else {
                        setDraftText(e.target.value);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !selectedText) {
                        e.preventDefault();
                        handleAddTextAt(0.14, 0.28);
                      }
                    }}
                    placeholder={t.pdfEditor.textPanel.placeholder}
                    aria-label={t.pdfEditor.tools.text}
                    className="flex-1 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#4C1D95] dark:focus:border-amber-400"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      handleAddTextAt(
                        0.14 + (activePageTexts.length % 4) * 0.05,
                        0.28 + (activePageTexts.length % 5) * 0.08,
                        selectedText ? 'New Text' : draftText.trim() || 'New Text'
                      )
                    }
                    className="min-h-[42px] px-3.5 rounded-xl bg-[#4C1D95] text-white hover:bg-[#5B21B6] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{t.pdfEditor.textPanel.addBtn}</span>
                  </button>
                  {selectedText && (
                    <button
                      type="button"
                      onClick={handleDeleteSelectedText}
                      aria-label={t.pdfEditor.textPanel.deleteSelected}
                      title={t.pdfEditor.textPanel.deleteSelected}
                      className="min-h-[42px] min-w-[42px] rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 flex items-center justify-center shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Font Size + Color Picker row */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      {t.pdfEditor.textPanel.fontSize}
                    </span>
                    <button
                      type="button"
                      aria-label="Decrease font size"
                      onClick={() => {
                        const next = Math.max(10, (selectedText?.fontSize ?? textFontSize) - 2);
                        setTextFontSize(next);
                        if (selectedText) updateSelectedText({ fontSize: next });
                      }}
                      className="min-h-[34px] min-w-[34px] rounded-lg border border-slate-300 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-10 text-center text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                      {selectedText?.fontSize ?? textFontSize}pt
                    </span>
                    <button
                      type="button"
                      aria-label="Increase font size"
                      onClick={() => {
                        const next = Math.min(60, (selectedText?.fontSize ?? textFontSize) + 2);
                        setTextFontSize(next);
                        if (selectedText) updateSelectedText({ fontSize: next });
                      }}
                      className="min-h-[34px] min-w-[34px] rounded-lg border border-slate-300 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 mr-0.5">
                      {t.pdfEditor.textPanel.color}
                    </span>
                    {COLOR_SWATCHES.map((sw) => {
                      const activeColor = (selectedText?.colorHex ?? textColor).toLowerCase() === sw.hex.toLowerCase();
                      return (
                        <button
                          key={sw.hex}
                          type="button"
                          aria-label={`${t.pdfEditor.textPanel.color}: ${sw.name}`}
                          onClick={() => {
                            setTextColor(sw.hex);
                            if (selectedText) updateSelectedText({ colorHex: sw.hex });
                          }}
                          style={{ backgroundColor: sw.hex }}
                          className={`w-7 h-7 rounded-full border-2 transition-transform ${
                            activeColor
                              ? 'border-amber-400 scale-110 ring-2 ring-[#4C1D95]/30'
                              : 'border-white dark:border-slate-700'
                          }`}
                        />
                      );
                    })}
                    <label
                      title="Custom color"
                      className="relative w-7 h-7 rounded-full p-[2px] overflow-hidden cursor-pointer flex items-center justify-center shadow-xs"
                      style={{
                        background:
                          'conic-gradient(from 0deg, #EF4444, #F59E0B, #10B981, #3B82F6, #8B5CF6, #EC4899, #EF4444)',
                      }}
                    >
                      <span className="w-full h-full rounded-full bg-white dark:bg-slate-900 flex items-center justify-center">
                        <Palette
                          className="w-3.5 h-3.5"
                          style={{ color: selectedText?.colorHex ?? textColor }}
                        />
                      </span>
                      <input
                        type="color"
                        aria-label="Custom text color"
                        value={selectedText?.colorHex ?? textColor}
                        onChange={(e) => {
                          setTextColor(e.target.value);
                          if (selectedText) updateSelectedText({ colorHex: e.target.value });
                        }}
                        className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}

            {activeTool === 'draw' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {t.pdfEditor.drawPanel.hint}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    aria-label={t.common.close}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      {t.pdfEditor.drawPanel.color}
                    </span>
                    {COLOR_SWATCHES.slice(0, 4).map((sw) => {
                      const active = drawColor.toLowerCase() === sw.hex.toLowerCase();
                      return (
                        <button
                          key={sw.hex}
                          type="button"
                          aria-label={`${t.pdfEditor.drawPanel.color}: ${sw.name}`}
                          onClick={() => setDrawColor(sw.hex)}
                          style={{ backgroundColor: sw.hex }}
                          className={`w-7 h-7 rounded-full border-2 transition-transform ${
                            active
                              ? 'border-amber-400 scale-110 ring-2 ring-[#4C1D95]/30'
                              : 'border-white dark:border-slate-700'
                          }`}
                        />
                      );
                    })}
                  </div>

                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                    {STROKE_SIZES.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setDrawWidth(s.width)}
                        className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                          Math.abs(drawWidth - s.width) < 0.6
                            ? 'bg-white dark:bg-slate-900 text-[#4C1D95] dark:text-amber-400 shadow-xs'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {t.pdfEditor.drawPanel[s.id]}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={activePageStrokes.length === 0}
                      onClick={handleUndoPageStroke}
                      className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      <span>{t.pdfEditor.drawPanel.undo}</span>
                    </button>
                    <button
                      type="button"
                      disabled={activePageStrokes.length === 0}
                      onClick={handleClearPageStrokes}
                      className="min-h-[36px] px-3 rounded-xl border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 disabled:opacity-40"
                    >
                      {t.pdfEditor.drawPanel.clearPage}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTool === 'merge' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {t.pdfEditor.mergePanel.title}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {t.pdfEditor.mergePanel.desc}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    aria-label={t.common.close}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <label className="relative overflow-hidden min-h-[44px] w-full sm:w-auto px-4 rounded-xl bg-[#4C1D95] text-white hover:bg-[#5B21B6] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors">
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    disabled={merging}
                    aria-label={t.pdfEditor.mergePanel.appendDeviceBtn}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    onChange={(e) => {
                      void handleMergeDeviceFile(e.target.files);
                      e.target.value = '';
                    }}
                  />
                  {merging ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>
                    {merging ? t.pdfEditor.mergePanel.appending : t.pdfEditor.mergePanel.appendDeviceBtn}
                  </span>
                </label>

                {libraryPdfItems.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      {t.pdfEditor.mergePanel.appendLibraryTitle}
                    </div>
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {libraryPdfItems.slice(0, 8).map((item) => {
                        const busy = mergingLibraryId === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            disabled={merging || mergingLibraryId !== null}
                            onClick={() => void handleMergeLibraryItem(item)}
                            className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-[#4C1D95] dark:hover:border-amber-400 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50"
                          >
                            {busy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4C1D95] dark:text-amber-400" />
                            ) : (
                              <FileText className="w-3.5 h-3.5 text-[#4C1D95] dark:text-amber-400" />
                            )}
                            <span className="max-w-[140px] truncate">{item.name}</span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {formatBytes(item.sizeBytes)}
                            </span>
                            <span className="text-[#4C1D95] dark:text-amber-300 font-bold">
                              + {t.pdfEditor.mergePanel.appendBtn}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mobile-Friendly Bottom Toolbar */}
      <nav
        aria-label="PDF Editor Tools"
        className="shrink-0 bg-white dark:bg-[#0F172A] border-t border-slate-200 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-4 h-[60px] max-w-2xl mx-auto">
          {bottomTools.map((tool) => {
            const Icon = tool.icon;
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectTool(tool.id)}
                className={`relative flex flex-col items-center justify-center gap-1 px-1 transition-colors ${
                  active
                    ? 'text-[#4C1D95] dark:text-amber-400 font-bold'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-medium'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="text-[10.5px] sm:text-xs leading-tight whitespace-nowrap truncate max-w-full">
                  {tool.label}
                </span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-3 h-0.5 rounded-b-full bg-[#4C1D95] dark:bg-amber-400"
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
