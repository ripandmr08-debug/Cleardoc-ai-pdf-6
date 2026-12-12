import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  FilePlus2,
  Layers,
  Loader2,
  Pencil,
  PenTool,
  Redo2,
  RotateCw,
  Save,
  Scissors,
  TextCursorInput,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import { AppLanguage, HistoryItem } from '../types';
import { TranslationDict } from '../i18n/translations';
import { downloadPdfFile } from '../utils/fileHelpers';
import { getLibraryPdf } from '../utils/pdfLibraryStore';
import { isPdfFile } from '../utils/pdfToolkit';
import {
  buildEditedFilename,
  buildEditedPdfBytes,
  canRedo,
  canUndo,
  clampFontSize,
  clampNorm,
  cloneEditorSnapshot,
  CoverPatch,
  createEmptySnapshot,
  createHistoryState,
  deleteEditorPage,
  DrawPoint,
  DrawStroke,
  EditorHistoryState,
  EditorPageItem,
  EditorSnapshot,
  EditTextSubMode,
  getEffectivePageMetrics,
  inspectPdfSource,
  NormalizedRotation,
  PdfEditorTool,
  pushHistorySnapshot,
  redoHistory,
  reorderEditorPage,
  replaceHistoryPresent,
  rotateEditorPage,
  TextAnnotation,
  TextFontStyle,
  TextFontWeight,
  transformNormRectForAddedRotation,
  undoHistory,
} from '../utils/pdfEditorModel';
import {
  PdfTextSpan,
  renderPdfSourcePagesWithText,
  renderUnicodeTextToPngBytes,
  samplePageBackgroundColor,
} from '../utils/pdfEditorRenderer';
import { PdfEditorToolbarDrawer } from './PdfEditorToolbarDrawer';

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

type ResizeCorner = 'nw' | 'ne' | 'sw' | 'se';

function getFontFamilyClass(style: TextFontStyle | undefined): string {
  if (style === 'serif') return 'font-serif';
  if (style === 'mono') return 'font-mono';
  return 'font-sans';
}

/**
 * Renders a PDF page preview image rotated clockwise by 0/90/180/270 degrees.
 * Uses a direct <img> when addedRotation === 0 so initial load paints immediately with zero flash.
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
  const [pageTextSpansMap, setPageTextSpansMap] = useState<Record<string, PdfTextSpan[]>>({});
  const [activePageIndex, setActivePageIndex] = useState(0);

  // Unified Undo / Redo history state covering all document mutations
  const [editorHistory, setEditorHistory] = useState<EditorHistoryState>(() =>
    createHistoryState(createEmptySnapshot())
  );
  const typingCheckpointRef = useRef<{ boxId: string; timestamp: number } | null>(null);

  const { pages, textAnnotations, drawStrokes, coverPatches, whiteoutStrokes } = editorHistory.present;

  const [activeTool, setActiveTool] = useState<PdfEditorTool>('editText');
  const [editTextSubMode, setEditTextSubMode] = useState<EditTextSubMode>('select');
  const [drawerOpen, setDrawerOpen] = useState(true);

  // Text selection (existing PDF text layer) state
  const [selectedSpanIds, setSelectedSpanIds] = useState<string[]>([]);
  const [marqueeBox, setMarqueeBox] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);
  const marqueeStartRef = useRef<{ xNorm: number; yNorm: number; dragged: boolean } | null>(null);

  // Whiteout box drag preview state
  const [whiteoutDraftBox, setWhiteoutDraftBox] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);
  const whiteoutBoxStartRef = useRef<{ xNorm: number; yNorm: number } | null>(null);

  // Whiteout brush stroke state
  const [whiteoutBrushWidth, setWhiteoutBrushWidth] = useState(18);
  const activeWhiteoutStrokeRef = useRef<{ points: DrawPoint[]; colorHex: string } | null>(null);
  const [liveWhiteoutStroke, setLiveWhiteoutStroke] = useState<{
    points: DrawPoint[];
    colorHex: string;
  } | null>(null);

  // Text annotations creation & customization defaults
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState('');
  const [textFontSize, setTextFontSize] = useState(18);
  const [textColor, setTextColor] = useState('#111827');
  const [textWeight, setTextWeight] = useState<TextFontWeight>('normal');
  const [textStyle, setTextStyle] = useState<TextFontStyle>('sans');
  const [textBgColor, setTextBgColor] = useState<string | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);

  // Freehand ink drawing state
  const [drawColor, setDrawColor] = useState('#1E3A8A');
  const [drawWidth, setDrawWidth] = useState(4);
  const activeStrokeRef = useRef<DrawPoint[] | null>(null);
  const [liveStroke, setLiveStroke] = useState<DrawPoint[] | null>(null);

  // Stage sizing & pointer drag/resize refs
  const stageRef = useRef<HTMLDivElement | null>(null);
  const whiteoutCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [stageWidthPx, setStageWidthPx] = useState(520);

  const draggingTextRef = useRef<{
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
    preSnapshot: EditorSnapshot;
  } | null>(null);

  const resizingTextRef = useRef<{
    id: string;
    corner: ResizeCorner;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origWidthNorm: number;
    origFontSize: number;
    resized: boolean;
    preSnapshot: EditorSnapshot;
  } | null>(null);

  // Commit a full undoable step to the unified history stack
  const commitSnapshot = useCallback((updater: (prev: EditorSnapshot) => EditorSnapshot) => {
    typingCheckpointRef.current = null;
    setEditorHistory((prevHist) => {
      const nextPresent = updater(cloneEditorSnapshot(prevHist.present));
      return pushHistorySnapshot(prevHist, nextPresent);
    });
    setSavedOnce(false);
  }, []);

  // Live preview mutation (e.g. mid-drag / mid-resize) without pushing intermediate undo frames
  const updatePresentLive = useCallback((updater: (prev: EditorSnapshot) => EditorSnapshot) => {
    setEditorHistory((prevHist) => {
      const nextPresent = updater(cloneEditorSnapshot(prevHist.present));
      return replaceHistoryPresent(prevHist, nextPresent);
    });
  }, []);

  const handleUndo = useCallback(() => {
    typingCheckpointRef.current = null;
    setEditorHistory((prev) => {
      if (!canUndo(prev)) return prev;
      const next = undoHistory(prev);
      setActivePageIndex((idx) => Math.min(idx, Math.max(0, next.present.pages.length - 1)));
      return next;
    });
    setSelectedSpanIds([]);
    setSavedOnce(false);
  }, []);

  const handleRedo = useCallback(() => {
    typingCheckpointRef.current = null;
    setEditorHistory((prev) => {
      if (!canRedo(prev)) return prev;
      const next = redoHistory(prev);
      setActivePageIndex((idx) => Math.min(idx, Math.max(0, next.present.pages.length - 1)));
      return next;
    });
    setSelectedSpanIds([]);
    setSavedOnce(false);
  }, []);

  // Keyboard shortcuts: Ctrl/Cmd+Z for Undo, Ctrl/Cmd+Shift+Z or Ctrl+Y for Redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (isInput) return;

      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((mod && e.key.toLowerCase() === 'z' && e.shiftKey) || (mod && e.key.toLowerCase() === 'y')) {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRedo, handleUndo]);

  // Initial load of the chosen PDF (images + selectable pdf.js text layer)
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
        const rendered = await renderPdfSourcePagesWithText(rawBytes, 1180);
        if (cancelled) return;

        // Pre-decode the first page preview so the stage paints immediately with no white flash
        if (rendered[0]?.imageUrl) {
          await new Promise<void>((resolve) => {
            const preload = new Image();
            preload.onload = () => resolve();
            preload.onerror = () => resolve();
            preload.src = rendered[0].imageUrl;
          });
          if (cancelled) return;
        }

        const imgMap: Record<string, string> = {};
        const spanMap: Record<string, PdfTextSpan[]> = {};
        rendered.forEach((pg, idx) => {
          imgMap[`0:${idx}`] = pg.imageUrl;
          spanMap[`0:${idx}`] = pg.textSpans;
        });

        setSources([rawBytes]);
        setRenderedImages(imgMap);
        setPageTextSpansMap(spanMap);
        setEditorHistory(
          createHistoryState({
            pages: inspected,
            textAnnotations: [],
            drawStrokes: [],
            coverPatches: [],
            whiteoutStrokes: [],
          })
        );
        setActivePageIndex(0);
        setSelectedSpanIds([]);
        setSelectedTextId(null);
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
    () =>
      activePage
        ? getEffectivePageMetrics(activePage)
        : { width: 595, height: 842, totalRotation: 0 as NormalizedRotation },
    [activePage]
  );

  const activeImageSrc = activePage
    ? renderedImages[`${activePage.sourceDocIndex}:${activePage.sourcePageIndex}`]
    : undefined;

  const activePageCoverPatches = useMemo(
    () => (activePage ? coverPatches.filter((c) => c.pageId === activePage.id) : []),
    [activePage, coverPatches]
  );

  const activePageWhiteoutStrokes = useMemo(
    () => (activePage ? whiteoutStrokes.filter((s) => s.pageId === activePage.id) : []),
    [activePage, whiteoutStrokes]
  );

  const activePageTexts = useMemo(
    () => (activePage ? textAnnotations.filter((a) => a.pageId === activePage.id) : []),
    [activePage, textAnnotations]
  );

  const activePageStrokes = useMemo(
    () => (activePage ? drawStrokes.filter((s) => s.pageId === activePage.id) : []),
    [activePage, drawStrokes]
  );

  // Transform selectable PDF text spans for any addedRotation and exclude spans already covered by a CoverPatch
  const activePageSpans = useMemo(() => {
    if (!activePage) return [];
    const raw = pageTextSpansMap[`${activePage.sourceDocIndex}:${activePage.sourcePageIndex}`] || [];
    return raw
      .map((sp) => {
        const mapped = transformNormRectForAddedRotation(
          { xNorm: sp.xNorm, yNorm: sp.yNorm, wNorm: sp.wNorm, hNorm: sp.hNorm },
          activePage.addedRotation
        );
        return { ...sp, ...mapped };
      })
      .filter((sp) => {
        const cx = sp.xNorm + sp.wNorm / 2;
        const cy = sp.yNorm + sp.hNorm / 2;
        return !activePageCoverPatches.some(
          (p) => cx >= p.xNorm && cx <= p.xNorm + p.wNorm && cy >= p.yNorm && cy <= p.yNorm + p.hNorm
        );
      });
  }, [activePage, activePageCoverPatches, pageTextSpansMap]);

  const selectedSpans = useMemo(
    () => activePageSpans.filter((sp) => selectedSpanIds.includes(sp.id)),
    [activePageSpans, selectedSpanIds]
  );

  const selectedSpanBounds = useMemo(() => {
    if (selectedSpans.length === 0) return null;
    let minX = 1;
    let minY = 1;
    let maxX = 0;
    let maxY = 0;
    for (const sp of selectedSpans) {
      minX = Math.min(minX, sp.xNorm);
      minY = Math.min(minY, sp.yNorm);
      maxX = Math.max(maxX, sp.xNorm + sp.wNorm);
      maxY = Math.max(maxY, sp.yNorm + sp.hNorm);
    }
    const sorted = [...selectedSpans].sort((a, b) =>
      Math.abs(a.yNorm - b.yNorm) > 0.012 ? a.yNorm - b.yNorm : a.xNorm - b.xNorm
    );
    const combinedText = sorted.map((s) => s.text).join(' ');
    const avgFontPt =
      sorted.reduce((sum, s) => sum + s.fontSizePt, 0) / Math.max(1, sorted.length);
    const first = sorted[0];
    return {
      xNorm: minX,
      yNorm: minY,
      wNorm: Math.max(0.01, maxX - minX),
      hNorm: Math.max(0.012, maxY - minY),
      text: combinedText,
      fontSizePt: clampFontSize(avgFontPt),
      isBold: first?.isBold ?? false,
      fontStyle: first?.fontStyle ?? ('sans' as TextFontStyle),
    };
  }, [selectedSpans]);

  const selectedText = useMemo(
    () => activePageTexts.find((item) => item.id === selectedTextId) || null,
    [activePageTexts, selectedTextId]
  );

  // Clear span selection when switching pages or tools
  useEffect(() => {
    setSelectedSpanIds([]);
  }, [activePage?.id, activeTool, editTextSubMode]);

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

  // Helper to paint vector stroke lists onto a transparent overlay canvas
  const paintStrokeLayer = useCallback(
    (
      canvas: HTMLCanvasElement | null,
      strokes: DrawStroke[],
      live: { points: DrawPoint[]; colorHex: string; strokeWidth: number } | null
    ) => {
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

      for (const stroke of strokes) {
        drawSingleStroke(stroke.points, stroke.colorHex, stroke.strokeWidth);
      }
      if (live && live.points.length > 0) {
        drawSingleStroke(live.points, live.colorHex, live.strokeWidth);
      }
    },
    [activeMetrics.width, activePage]
  );

  useEffect(() => {
    paintStrokeLayer(
      whiteoutCanvasRef.current,
      activePageWhiteoutStrokes,
      liveWhiteoutStroke
        ? {
            points: liveWhiteoutStroke.points,
            colorHex: liveWhiteoutStroke.colorHex,
            strokeWidth: whiteoutBrushWidth,
          }
        : null
    );
  }, [activePageWhiteoutStrokes, liveWhiteoutStroke, paintStrokeLayer, stageWidthPx, whiteoutBrushWidth]);

  useEffect(() => {
    paintStrokeLayer(
      drawCanvasRef.current,
      activePageStrokes,
      liveStroke ? { points: liveStroke, colorHex: drawColor, strokeWidth: drawWidth } : null
    );
  }, [activePageStrokes, drawColor, drawWidth, liveStroke, paintStrokeLayer, stageWidthPx]);

  // === Selectable PDF Text: Cut / Erase & Edit / Replace ===
  const handleCutSelectedPdfText = async () => {
    if (!activePage || !selectedSpanBounds) return;
    const padX = 0.004;
    const padY = 0.003;
    const xNorm = Math.max(0, selectedSpanBounds.xNorm - padX);
    const yNorm = Math.max(0, selectedSpanBounds.yNorm - padY);
    const wNorm = Math.min(1 - xNorm, selectedSpanBounds.wNorm + padX * 2);
    const hNorm = Math.min(1 - yNorm, selectedSpanBounds.hNorm + padY * 2);

    const sampledHex = await samplePageBackgroundColor(
      activeImageSrc,
      xNorm,
      yNorm,
      wNorm,
      hNorm,
      activePage.addedRotation
    );

    const newPatch: CoverPatch = {
      id: `cov_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      pageId: activePage.id,
      xNorm,
      yNorm,
      wNorm,
      hNorm,
      colorHex: sampledHex,
    };

    commitSnapshot((prev) => ({
      ...prev,
      coverPatches: [...prev.coverPatches, newPatch],
    }));
    setSelectedSpanIds([]);
  };

  const handleReplaceSelectedPdfText = async () => {
    if (!activePage || !selectedSpanBounds) return;
    const padX = 0.004;
    const padY = 0.003;
    const xNorm = Math.max(0, selectedSpanBounds.xNorm - padX);
    const yNorm = Math.max(0, selectedSpanBounds.yNorm - padY);
    const wNorm = Math.min(1 - xNorm, selectedSpanBounds.wNorm + padX * 2);
    const hNorm = Math.min(1 - yNorm, selectedSpanBounds.hNorm + padY * 2);

    const sampledHex = await samplePageBackgroundColor(
      activeImageSrc,
      xNorm,
      yNorm,
      wNorm,
      hNorm,
      activePage.addedRotation
    );

    const newPatch: CoverPatch = {
      id: `cov_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      pageId: activePage.id,
      xNorm,
      yNorm,
      wNorm,
      hNorm,
      colorHex: sampledHex,
    };

    const newTextId = `txt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const matchedSize = clampFontSize(selectedSpanBounds.fontSizePt);
    const matchedWeight: TextFontWeight = selectedSpanBounds.isBold ? 'bold' : 'normal';
    const matchedStyle: TextFontStyle = selectedSpanBounds.fontStyle;
    const boxWidthNorm = Math.max(0.18, Math.min(0.92, selectedSpanBounds.wNorm + 0.08));

    const newBox: TextAnnotation = {
      id: newTextId,
      pageId: activePage.id,
      text: selectedSpanBounds.text,
      xNorm: clampNorm(selectedSpanBounds.xNorm, 0.01, 0.9),
      yNorm: clampNorm(selectedSpanBounds.yNorm, 0.01, 0.94),
      widthNorm: boxWidthNorm,
      fontSize: matchedSize,
      colorHex: '#111827',
      fontWeight: matchedWeight,
      fontStyle: matchedStyle,
      bgColorHex: null,
    };

    commitSnapshot((prev) => ({
      ...prev,
      coverPatches: [...prev.coverPatches, newPatch],
      textAnnotations: [...prev.textAnnotations, newBox],
    }));

    setSelectedSpanIds([]);
    setSelectedTextId(newTextId);
    setTextFontSize(matchedSize);
    setTextColor('#111827');
    setTextWeight(matchedWeight);
    setTextStyle(matchedStyle);
    setTextBgColor(null);
    setActiveTool('text');
    setDrawerOpen(true);

    window.setTimeout(() => {
      textInputRef.current?.focus();
      textInputRef.current?.select();
    }, 30);
  };

  // === Select Text Marquee Drag on Stage ===
  const getStageNormFromEvent = (e: React.PointerEvent | React.MouseEvent): DrawPoint | null => {
    const stage = stageRef.current;
    if (!stage) return null;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      xNorm: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      yNorm: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleSelectOverlayPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeTool !== 'editText' || editTextSubMode !== 'select') return;
    if ((e.target as HTMLElement).closest('[data-floating-menu="true"]')) return;
    if ((e.target as HTMLElement).closest('[data-text-annotation="true"]')) return;
    const pt = getStageNormFromEvent(e);
    if (!pt) return;
    marqueeStartRef.current = { xNorm: pt.xNorm, yNorm: pt.yNorm, dragged: false };
    setMarqueeBox(null);
  };

  const handleSelectOverlayPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = marqueeStartRef.current;
    if (!start) return;
    const pt = getStageNormFromEvent(e);
    if (!pt) return;
    const dx = Math.abs(pt.xNorm - start.xNorm);
    const dy = Math.abs(pt.yNorm - start.yNorm);
    if (!start.dragged && dx < 0.012 && dy < 0.012) return;
    start.dragged = true;

    const x = Math.min(start.xNorm, pt.xNorm);
    const y = Math.min(start.yNorm, pt.yNorm);
    const w = Math.abs(pt.xNorm - start.xNorm);
    const h = Math.abs(pt.yNorm - start.yNorm);
    setMarqueeBox({ x, y, w, h });

    const matchedIds = activePageSpans
      .filter((sp) => {
        const intersects =
          sp.xNorm < x + w && sp.xNorm + sp.wNorm > x && sp.yNorm < y + h && sp.yNorm + sp.hNorm > y;
        return intersects;
      })
      .map((sp) => sp.id);
    setSelectedSpanIds(matchedIds);
  };

  const handleSelectOverlayPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = marqueeStartRef.current;
    marqueeStartRef.current = null;
    if (start && !start.dragged) {
      if (!(e.target as HTMLElement).closest('[data-pdf-text-span="true"]')) {
        setSelectedSpanIds([]);
        setSelectedTextId(null);
      }
    }
    setMarqueeBox(null);
  };

  // === Whiteout Box & Whiteout Brush Handlers ===
  const handleWhiteoutBoxPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeTool !== 'editText' || editTextSubMode !== 'whiteoutBox' || !activePage) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getStageNormFromEvent(e);
    if (!pt) return;
    whiteoutBoxStartRef.current = pt;
    setWhiteoutDraftBox({ x: pt.xNorm, y: pt.yNorm, w: 0, h: 0 });
  };

  const handleWhiteoutBoxPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = whiteoutBoxStartRef.current;
    if (!start) return;
    const pt = getStageNormFromEvent(e);
    if (!pt) return;
    setWhiteoutDraftBox({
      x: Math.min(start.xNorm, pt.xNorm),
      y: Math.min(start.yNorm, pt.yNorm),
      w: Math.abs(pt.xNorm - start.xNorm),
      h: Math.abs(pt.yNorm - start.yNorm),
    });
  };

  const handleWhiteoutBoxPointerUp = async () => {
    const box = whiteoutDraftBox;
    whiteoutBoxStartRef.current = null;
    setWhiteoutDraftBox(null);
    if (!box || !activePage || box.w < 0.008 || box.h < 0.008) return;

    const sampledHex = await samplePageBackgroundColor(
      activeImageSrc,
      box.x,
      box.y,
      box.w,
      box.h,
      activePage.addedRotation
    );

    const newPatch: CoverPatch = {
      id: `cov_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      pageId: activePage.id,
      xNorm: box.x,
      yNorm: box.y,
      wNorm: box.w,
      hNorm: box.h,
      colorHex: sampledHex,
    };

    commitSnapshot((prev) => ({
      ...prev,
      coverPatches: [...prev.coverPatches, newPatch],
    }));
  };

  const handleWhiteoutBrushPointerDown = async (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activeTool !== 'editText' || editTextSubMode !== 'whiteoutBrush' || !activePage) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getStageNormFromEvent(e);
    if (!pt) return;

    // Start immediately with white fallback and refine with sampled surrounding color
    const initial = { points: [pt], colorHex: '#ffffff' };
    activeWhiteoutStrokeRef.current = initial;
    setLiveWhiteoutStroke({ points: [pt], colorHex: '#ffffff' });

    const sampledHex = await samplePageBackgroundColor(
      activeImageSrc,
      Math.max(0, pt.xNorm - 0.025),
      Math.max(0, pt.yNorm - 0.025),
      0.05,
      0.05,
      activePage.addedRotation
    );
    if (activeWhiteoutStrokeRef.current) {
      activeWhiteoutStrokeRef.current.colorHex = sampledHex;
      setLiveWhiteoutStroke({
        points: [...activeWhiteoutStrokeRef.current.points],
        colorHex: sampledHex,
      });
    }
  };

  const handleWhiteoutBrushPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const active = activeWhiteoutStrokeRef.current;
    if (!active || activeTool !== 'editText' || editTextSubMode !== 'whiteoutBrush') return;
    e.preventDefault();
    const pt = getStageNormFromEvent(e);
    if (!pt) return;
    const last = active.points[active.points.length - 1];
    if (last && Math.hypot(pt.xNorm - last.xNorm, pt.yNorm - last.yNorm) < 0.0025) return;
    active.points = [...active.points, pt];
    setLiveWhiteoutStroke({ points: active.points, colorHex: active.colorHex });
  };

  const finishWhiteoutBrushStroke = () => {
    const active = activeWhiteoutStrokeRef.current;
    activeWhiteoutStrokeRef.current = null;
    setLiveWhiteoutStroke(null);
    if (!active || active.points.length === 0 || !activePage) return;
    const stroke: DrawStroke = {
      id: `wht_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      pageId: activePage.id,
      points: active.points,
      colorHex: active.colorHex,
      strokeWidth: whiteoutBrushWidth,
    };
    commitSnapshot((prev) => ({
      ...prev,
      whiteoutStrokes: [...prev.whiteoutStrokes, stroke],
    }));
  };

  // === Text Box CRUD, Move, Resize & Delete ===
  const updateSelectedText = useCallback(
    (patch: Partial<TextAnnotation>, commitNow = true) => {
      if (!selectedTextId) return;
      if (commitNow) {
        commitSnapshot((prev) => ({
          ...prev,
          textAnnotations: prev.textAnnotations.map((item) =>
            item.id === selectedTextId ? { ...item, ...patch } : item
          ),
        }));
      } else {
        // Coalesce continuous typing on the same text box into a single Undo step
        const now = Date.now();
        const cp = typingCheckpointRef.current;
        const shouldPush = !cp || cp.boxId !== selectedTextId || now - cp.timestamp > 750;
        typingCheckpointRef.current = { boxId: selectedTextId, timestamp: now };
        if (shouldPush) {
          setEditorHistory((prevHist) => {
            const nextPresent = {
              ...cloneEditorSnapshot(prevHist.present),
              textAnnotations: prevHist.present.textAnnotations.map((item) =>
                item.id === selectedTextId ? { ...item, ...patch } : item
              ),
            };
            return pushHistorySnapshot(prevHist, nextPresent);
          });
        } else {
          updatePresentLive((prev) => ({
            ...prev,
            textAnnotations: prev.textAnnotations.map((item) =>
              item.id === selectedTextId ? { ...item, ...patch } : item
            ),
          }));
        }
        setSavedOnce(false);
      }
    },
    [commitSnapshot, selectedTextId, updatePresentLive]
  );

  const handleAddTextAt = (xNorm = 0.14, yNorm = 0.28, customInitialText?: string) => {
    if (!activePage) return;
    const textContent = (customInitialText ?? draftText).trim() || 'New Text';
    const newItem: TextAnnotation = {
      id: `txt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      pageId: activePage.id,
      text: textContent,
      xNorm: clampNorm(xNorm, 0.02, 0.86),
      yNorm: clampNorm(yNorm, 0.02, 0.92),
      widthNorm: 0.42,
      fontSize: clampFontSize(textFontSize),
      colorHex: textColor,
      fontWeight: textWeight,
      fontStyle: textStyle,
      bgColorHex: textBgColor,
    };
    commitSnapshot((prev) => ({
      ...prev,
      textAnnotations: [...prev.textAnnotations, newItem],
    }));
    setSelectedTextId(newItem.id);
    setDraftText('');
  };

  const handleStageTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if (activeTool !== 'text' || !activePage) return;
    if ((e.target as HTMLElement).closest('[data-text-annotation="true"]')) return;
    const pt = getStageNormFromEvent(e);
    if (!pt) return;
    handleAddTextAt(
      clampNorm(pt.xNorm, 0.02, 0.84),
      clampNorm(pt.yNorm, 0.02, 0.9),
      draftText.trim() || 'New Text'
    );
  };

  const selectTextBox = (ann: TextAnnotation) => {
    setSelectedTextId(ann.id);
    setTextFontSize(clampFontSize(ann.fontSize));
    setTextColor(ann.colorHex);
    setTextWeight(ann.fontWeight ?? 'normal');
    setTextStyle(ann.fontStyle ?? 'sans');
    setTextBgColor(ann.bgColorHex ?? null);
    setSelectedSpanIds([]);
    if (activeTool !== 'text') {
      setActiveTool('text');
      setDrawerOpen(true);
    } else if (!drawerOpen) {
      setDrawerOpen(true);
    }
  };

  const handleTextPointerDown = (e: React.PointerEvent<HTMLDivElement>, ann: TextAnnotation) => {
    if ((e.target as HTMLElement).closest('[data-resize-handle]')) return;
    if ((e.target as HTMLElement).closest('[data-delete-box="true"]')) return;
    e.stopPropagation();
    selectTextBox(ann);
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingTextRef.current = {
      id: ann.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: ann.xNorm,
      origY: ann.yNorm,
      moved: false,
      preSnapshot: cloneEditorSnapshot(editorHistory.present),
    };
  };

  const handleTextPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = draggingTextRef.current;
    if (!drag || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dx = (e.clientX - drag.startClientX) / rect.width;
    const dy = (e.clientY - drag.startClientY) / rect.height;
    if (Math.abs(dx) > 0.002 || Math.abs(dy) > 0.002) {
      drag.moved = true;
    }
    const nextX = clampNorm(drag.origX + dx, 0.01, 0.9);
    const nextY = clampNorm(drag.origY + dy, 0.01, 0.94);
    updatePresentLive((prev) => ({
      ...prev,
      textAnnotations: prev.textAnnotations.map((item) =>
        item.id === drag.id ? { ...item, xNorm: nextX, yNorm: nextY } : item
      ),
    }));
  };

  const handleTextPointerUp = () => {
    const drag = draggingTextRef.current;
    draggingTextRef.current = null;
    if (drag && drag.moved) {
      typingCheckpointRef.current = null;
      setEditorHistory((prevHist) =>
        pushHistorySnapshot(
          { ...prevHist, present: drag.preSnapshot },
          cloneEditorSnapshot(prevHist.present)
        )
      );
      setSavedOnce(false);
    }
  };

  // Corner Resize Handles (scales box width & font size smoothly in 4pt..96pt)
  const handleResizePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    ann: TextAnnotation,
    corner: ResizeCorner
  ) => {
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const boxEl = e.currentTarget.closest('[data-text-annotation="true"]') as HTMLElement | null;
    const stageRect = stageRef.current?.getBoundingClientRect();
    const measuredWidthNorm =
      ann.widthNorm ??
      (boxEl && stageRect && stageRect.width > 0
        ? Math.max(0.14, Math.min(0.92, boxEl.getBoundingClientRect().width / stageRect.width))
        : 0.36);

    resizingTextRef.current = {
      id: ann.id,
      corner,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: ann.xNorm,
      origY: ann.yNorm,
      origWidthNorm: measuredWidthNorm,
      origFontSize: clampFontSize(ann.fontSize),
      resized: false,
      preSnapshot: cloneEditorSnapshot(editorHistory.present),
    };
  };

  const handleResizePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const rz = resizingTextRef.current;
    if (!rz || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dxNorm = (e.clientX - rz.startClientX) / rect.width;
    const dyNorm = (e.clientY - rz.startClientY) / rect.height;
    if (Math.abs(dxNorm) < 0.002 && Math.abs(dyNorm) < 0.002) return;
    rz.resized = true;

    const signX = rz.corner === 'ne' || rz.corner === 'se' ? 1 : -1;
    const signY = rz.corner === 'sw' || rz.corner === 'se' ? 1 : -1;

    const nextWidthNorm = clampNorm(rz.origWidthNorm + signX * dxNorm, 0.08, 0.94);
    let nextX = rz.origX;
    if (signX === -1) {
      const rightEdge = rz.origX + rz.origWidthNorm;
      nextX = clampNorm(rightEdge - nextWidthNorm, 0.01, 0.9);
    }

    // Scale font size naturally based on combined horizontal/vertical corner drag
    const widthRatio = nextWidthNorm / Math.max(0.08, rz.origWidthNorm);
    const verticalBoost = 1 + signY * dyNorm * 2.2;
    const combinedScale = Math.max(0.25, Math.min(4.5, widthRatio * 0.65 + verticalBoost * 0.35));
    const nextFontSize = clampFontSize(rz.origFontSize * combinedScale);

    setTextFontSize(nextFontSize);
    updatePresentLive((prev) => ({
      ...prev,
      textAnnotations: prev.textAnnotations.map((item) =>
        item.id === rz.id
          ? { ...item, xNorm: nextX, widthNorm: nextWidthNorm, fontSize: nextFontSize }
          : item
      ),
    }));
  };

  const handleResizePointerUp = () => {
    const rz = resizingTextRef.current;
    resizingTextRef.current = null;
    if (rz && rz.resized) {
      typingCheckpointRef.current = null;
      setEditorHistory((prevHist) =>
        pushHistorySnapshot(
          { ...prevHist, present: rz.preSnapshot },
          cloneEditorSnapshot(prevHist.present)
        )
      );
      setSavedOnce(false);
    }
  };

  const handleDeleteTextBoxById = (boxId: string) => {
    commitSnapshot((prev) => ({
      ...prev,
      textAnnotations: prev.textAnnotations.filter((item) => item.id !== boxId),
    }));
    if (selectedTextId === boxId) setSelectedTextId(null);
  };

  // === Freehand Signature / Draw Ink Handlers ===
  const handleDrawPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activeTool !== 'draw' || !activePage) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getStageNormFromEvent(e);
    if (!pt) return;
    activeStrokeRef.current = [pt];
    setLiveStroke([pt]);
  };

  const handleDrawPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeStrokeRef.current || activeTool !== 'draw') return;
    e.preventDefault();
    const pt = getStageNormFromEvent(e);
    if (!pt) return;
    const last = activeStrokeRef.current[activeStrokeRef.current.length - 1];
    if (last && Math.hypot(pt.xNorm - last.xNorm, pt.yNorm - last.yNorm) < 0.0025) return;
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
    commitSnapshot((prev) => ({
      ...prev,
      drawStrokes: [...prev.drawStrokes, stroke],
    }));
  };

  const handleClearPageStrokes = () => {
    if (!activePage) return;
    commitSnapshot((prev) => ({
      ...prev,
      drawStrokes: prev.drawStrokes.filter((s) => s.pageId !== activePage.id),
    }));
  };

  // === Page Management Handlers (all tracked in Undo/Redo) ===
  const handleRotatePage = (pageId: string) => {
    commitSnapshot((prev) => ({
      ...prev,
      pages: rotateEditorPage(prev.pages, pageId, 90),
    }));
  };

  const handleReorderPage = (fromIndex: number, toIndex: number) => {
    commitSnapshot((prev) => ({
      ...prev,
      pages: reorderEditorPage(prev.pages, fromIndex, toIndex),
    }));
    if (activePageIndex === fromIndex) setActivePageIndex(toIndex);
    else if (activePageIndex === toIndex) setActivePageIndex(fromIndex);
  };

  const handleDeletePage = (pageId: string) => {
    if (pages.length <= 1) {
      onNotify(t.pdfEditor.pagesPanel.cannotDeleteLast, 'info');
      return;
    }
    commitSnapshot((prev) => {
      const nextPages = deleteEditorPage(prev.pages, pageId);
      setActivePageIndex((curr) => Math.min(curr, Math.max(0, nextPages.length - 1)));
      return {
        pages: nextPages,
        textAnnotations: prev.textAnnotations.filter((item) => item.pageId !== pageId),
        drawStrokes: prev.drawStrokes.filter((item) => item.pageId !== pageId),
        coverPatches: prev.coverPatches.filter((item) => item.pageId !== pageId),
        whiteoutStrokes: prev.whiteoutStrokes.filter((item) => item.pageId !== pageId),
      };
    });
  };

  // === Merge PDF Handlers ===
  const appendPdfBytes = async (rawBytes: Uint8Array) => {
    const newDocIdx = sources.length;
    const newPages = await inspectPdfSource(rawBytes, newDocIdx);
    if (newPages.length === 0) throw new Error('Appended PDF has no pages');
    const rendered = await renderPdfSourcePagesWithText(rawBytes, 1180);

    setSources((prev) => [...prev, rawBytes]);
    setRenderedImages((prev) => {
      const next = { ...prev };
      rendered.forEach((pg, idx) => {
        next[`${newDocIdx}:${idx}`] = pg.imageUrl;
      });
      return next;
    });
    setPageTextSpansMap((prev) => {
      const next = { ...prev };
      rendered.forEach((pg, idx) => {
        next[`${newDocIdx}:${idx}`] = pg.textSpans;
      });
      return next;
    });

    const prevCount = pages.length;
    commitSnapshot((prev) => ({
      ...prev,
      pages: [...prev.pages, ...newPages],
    }));
    setActivePageIndex(prevCount);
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

  // === Save Edited PDF via pdf-lib -> Export download + save directly to Document Library ===
  const handleSaveEditedPdf = async () => {
    if (saving || pages.length === 0) return;
    setSaving(true);
    try {
      const { bytes, pageCount } = await buildEditedPdfBytes({
        sources,
        pages,
        textAnnotations,
        drawStrokes,
        coverPatches,
        whiteoutStrokes,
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
  const undoAvailable = canUndo(editorHistory);
  const redoAvailable = canRedo(editorHistory);

  const bottomTools: Array<{
    id: PdfEditorTool;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'editText', label: t.pdfEditor.tools.editText, icon: TextCursorInput },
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
      {/* Top Bar: Back, Editable Name, Prominent Circular Undo/Redo Arrows & Top-Right Save */}
      <header className="shrink-0 h-14 bg-white dark:bg-[#0F172A] border-b border-slate-200 dark:border-slate-800 px-2 sm:px-4 flex items-center justify-between gap-1.5 sm:gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="min-h-[40px] min-w-[40px] rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0 flex-1 max-w-[140px] sm:max-w-xs md:max-w-md">
            <input
              type="text"
              value={docName}
              onChange={(e) => {
                setDocName(e.target.value);
                setSavedOnce(false);
              }}
              aria-label={t.pdf.fileName}
              className="w-full bg-transparent text-xs sm:text-base font-bold text-slate-900 dark:text-white truncate focus:outline-none focus:bg-slate-100 dark:focus:bg-slate-800 rounded-lg px-1.5 py-0.5"
            />
            {pages.length > 0 && (
              <div className="px-1.5 text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                {t.common.page} {activePageIndex + 1} {t.common.of} {pages.length}
              </div>
            )}
          </div>
        </div>

        {/* Prominent Circular Curved-Arrow Undo (↶) & Redo (↷) Controls + Save Edited PDF */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="flex items-center gap-1" role="group" aria-label="History">
            <button
              type="button"
              disabled={loading || !undoAvailable}
              onClick={handleUndo}
              aria-label={t.pdfEditor.undo}
              title={`${t.pdfEditor.undo} (Ctrl+Z)`}
              data-testid="pdf-editor-undo-btn"
              className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full border-2 flex items-center justify-center transition-colors shrink-0 ${
                undoAvailable && !loading
                  ? 'border-[#4C1D95]/30 bg-[#4C1D95]/8 text-[#4C1D95] hover:bg-[#4C1D95] hover:text-white dark:border-amber-400/45 dark:bg-amber-400/12 dark:text-amber-300 dark:hover:bg-amber-400 dark:hover:text-slate-950 active:scale-95 shadow-xs'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-400 dark:text-slate-600 opacity-45 cursor-not-allowed'
              }`}
            >
              <Undo2 className="w-4 h-4 sm:w-[18px] sm:h-[18px] stroke-[2.25]" />
            </button>
            <button
              type="button"
              disabled={loading || !redoAvailable}
              onClick={handleRedo}
              aria-label={t.pdfEditor.redo}
              title={`${t.pdfEditor.redo} (Ctrl+Y)`}
              data-testid="pdf-editor-redo-btn"
              className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full border-2 flex items-center justify-center transition-colors shrink-0 ${
                redoAvailable && !loading
                  ? 'border-[#4C1D95]/30 bg-[#4C1D95]/8 text-[#4C1D95] hover:bg-[#4C1D95] hover:text-white dark:border-amber-400/45 dark:bg-amber-400/12 dark:text-amber-300 dark:hover:bg-amber-400 dark:hover:text-slate-950 active:scale-95 shadow-xs'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-400 dark:text-slate-600 opacity-45 cursor-not-allowed'
              }`}
            >
              <Redo2 className="w-4 h-4 sm:w-[18px] sm:h-[18px] stroke-[2.25]" />
            </button>
          </div>

          <button
            type="button"
            disabled={loading || saving || pages.length === 0}
            onClick={() => void handleSaveEditedPdf()}
            className="min-h-[40px] px-2.5 sm:px-4 rounded-xl bg-[#4C1D95] text-white hover:bg-[#5B21B6] dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-sm active:scale-[0.98] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : savedOnce ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : (
              <Save className="w-4 h-4 shrink-0" />
            )}
            <span className="hidden xs:inline sm:inline">
              {saving ? t.pdfEditor.savingButton : t.pdfEditor.saveButton}
            </span>
            <span className="xs:hidden sm:hidden">
              {saving ? t.pdfEditor.savingButton : t.common.save}
            </span>
          </button>
        </div>
      </header>

      {/* Main Workspace Stage */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 sm:px-6 sm:py-4">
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
                onClick={() => setActiveTool('editText')}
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
                        setActiveTool('editText');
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
          <div className="max-w-3xl mx-auto flex flex-col items-center gap-2.5">
            {pages.length > 1 && (
              <div className="inline-flex items-center gap-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-2 py-1 shadow-xs">
                <button
                  type="button"
                  disabled={activePageIndex <= 0}
                  onClick={() => setActivePageIndex((i) => Math.max(0, i - 1))}
                  aria-label="Previous page"
                  className="min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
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
                  className="min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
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
              className={`relative w-full max-w-[580px] bg-white rounded-xl shadow-md border border-slate-200 dark:border-slate-700 overflow-visible select-none ${
                activeTool === 'text' ? 'cursor-text' : ''
              }`}
            >
              {/* Clipped Inner Layer for Page Image, Cover Patches, Whiteout, Selectable Text, Ink */}
              <div className="absolute inset-0 rounded-xl overflow-hidden">
                {/* 1. Rendered PDF Page Image */}
                {activeImageSrc && (
                  <RotatedPageCanvas
                    src={activeImageSrc}
                    addedRotation={activePage.addedRotation}
                    className="w-full h-full block pointer-events-none"
                  />
                )}

                {/* 2. Background-Matched Cover Patches (Cut / Erase + Whiteout Box) */}
                {activePageCoverPatches.map((patch) => (
                  <div
                    key={patch.id}
                    data-cover-patch="true"
                    style={{
                      left: `${patch.xNorm * 100}%`,
                      top: `${patch.yNorm * 100}%`,
                      width: `${patch.wNorm * 100}%`,
                      height: `${patch.hNorm * 100}%`,
                      backgroundColor: patch.colorHex,
                    }}
                    className="absolute pointer-events-none z-[5]"
                  />
                ))}

                {/* 3. Whiteout Eraser Brush Canvas Layer */}
                <canvas
                  ref={whiteoutCanvasRef}
                  data-testid="pdf-editor-whiteout-canvas"
                  onPointerDown={(e) => void handleWhiteoutBrushPointerDown(e)}
                  onPointerMove={handleWhiteoutBrushPointerMove}
                  onPointerUp={finishWhiteoutBrushStroke}
                  onPointerCancel={finishWhiteoutBrushStroke}
                  className={`absolute inset-0 w-full h-full touch-none ${
                    activeTool === 'editText' && editTextSubMode === 'whiteoutBrush'
                      ? 'pointer-events-auto cursor-crosshair z-25'
                      : 'pointer-events-none z-[6]'
                  }`}
                />

                {/* 4. Whiteout Box Drag Surface */}
                {activeTool === 'editText' && editTextSubMode === 'whiteoutBox' && (
                  <div
                    data-testid="pdf-editor-whiteout-box-layer"
                    onPointerDown={handleWhiteoutBoxPointerDown}
                    onPointerMove={handleWhiteoutBoxPointerMove}
                    onPointerUp={() => void handleWhiteoutBoxPointerUp()}
                    onPointerCancel={() => {
                      whiteoutBoxStartRef.current = null;
                      setWhiteoutDraftBox(null);
                    }}
                    className="absolute inset-0 z-25 cursor-crosshair touch-none"
                  >
                    {whiteoutDraftBox && (
                      <div
                        style={{
                          left: `${whiteoutDraftBox.x * 100}%`,
                          top: `${whiteoutDraftBox.y * 100}%`,
                          width: `${whiteoutDraftBox.w * 100}%`,
                          height: `${whiteoutDraftBox.h * 100}%`,
                        }}
                        className="absolute border-2 border-dashed border-[#4C1D95] bg-white/75 rounded-xs pointer-events-none"
                      />
                    )}
                  </div>
                )}

                {/* 5. Interactive Selectable PDF Text Layer (Edit / Cut Text -> Select Text) */}
                {activeTool === 'editText' && editTextSubMode === 'select' && (
                  <div
                    data-testid="pdf-editor-text-layer"
                    onPointerDown={handleSelectOverlayPointerDown}
                    onPointerMove={handleSelectOverlayPointerMove}
                    onPointerUp={handleSelectOverlayPointerUp}
                    className="absolute inset-0 z-20 cursor-text touch-none"
                  >
                    {activePageSpans.map((sp) => {
                      const isSel = selectedSpanIds.includes(sp.id);
                      return (
                        <button
                          key={sp.id}
                          type="button"
                          data-pdf-text-span="true"
                          data-span-text={sp.text}
                          aria-label={`Select text: ${sp.text}`}
                          aria-pressed={isSel}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTextId(null);
                            if (e.shiftKey) {
                              setSelectedSpanIds((prev) =>
                                prev.includes(sp.id)
                                  ? prev.filter((id) => id !== sp.id)
                                  : [...prev, sp.id]
                              );
                            } else {
                              setSelectedSpanIds([sp.id]);
                            }
                          }}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            const sameLine = activePageSpans
                              .filter((item) => Math.abs(item.lineGroup - sp.lineGroup) <= 1)
                              .map((item) => item.id);
                            setSelectedSpanIds(sameLine);
                          }}
                          style={{
                            left: `${sp.xNorm * 100}%`,
                            top: `${sp.yNorm * 100}%`,
                            width: `${sp.wNorm * 100}%`,
                            height: `${sp.hNorm * 100}%`,
                          }}
                          className={`absolute rounded-[3px] transition-colors focus:outline-none ${
                            isSel
                              ? 'bg-[#4C1D95]/22 ring-1.5 ring-[#4C1D95]'
                              : 'hover:bg-amber-400/25 hover:ring-1 hover:ring-amber-500/50'
                          }`}
                        />
                      );
                    })}

                    {marqueeBox && (
                      <div
                        style={{
                          left: `${marqueeBox.x * 100}%`,
                          top: `${marqueeBox.y * 100}%`,
                          width: `${marqueeBox.w * 100}%`,
                          height: `${marqueeBox.h * 100}%`,
                        }}
                        className="absolute border border-[#4C1D95] bg-[#4C1D95]/15 pointer-events-none"
                      />
                    )}
                  </div>
                )}

                {/* 6. Freehand Signature / Draw Ink Canvas Layer */}
                <canvas
                  ref={drawCanvasRef}
                  data-testid="pdf-editor-draw-canvas"
                  onPointerDown={handleDrawPointerDown}
                  onPointerMove={handleDrawPointerMove}
                  onPointerUp={finishDrawStroke}
                  onPointerCancel={finishDrawStroke}
                  className={`absolute inset-0 w-full h-full touch-none ${
                    activeTool === 'draw'
                      ? 'pointer-events-auto cursor-crosshair z-25'
                      : 'pointer-events-none z-10'
                  }`}
                />
              </div>

              {/* Floating Action Menu for Selected Existing PDF Text (sits outside overflow-hidden so never clipped!) */}
              {activeTool === 'editText' &&
                editTextSubMode === 'select' &&
                selectedSpanBounds && (
                  <div
                    data-floating-menu="true"
                    data-testid="pdf-text-floating-menu"
                    style={{
                      left: `${Math.max(12, Math.min(88, (selectedSpanBounds.xNorm + selectedSpanBounds.wNorm / 2) * 100))}%`,
                      top:
                        selectedSpanBounds.yNorm < 0.14
                          ? `${(selectedSpanBounds.yNorm + selectedSpanBounds.hNorm) * 100}%`
                          : `${selectedSpanBounds.yNorm * 100}%`,
                      transform:
                        selectedSpanBounds.yNorm < 0.14
                          ? 'translate(-50%, 8px)'
                          : 'translate(-50%, calc(-100% - 8px))',
                    }}
                    className="absolute z-40 inline-flex items-center gap-1 rounded-xl bg-slate-900 dark:bg-slate-800 text-white p-1 shadow-xl border border-slate-700/80"
                  >
                    <button
                      type="button"
                      data-testid="floating-cut-btn"
                      onClick={() => void handleCutSelectedPdfText()}
                      className="min-h-[34px] px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <Scissors className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.pdfEditor.editTextPanel.cutEraseBtn}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="floating-replace-btn"
                      onClick={() => void handleReplaceSelectedPdfText()}
                      className="min-h-[34px] px-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.pdfEditor.editTextPanel.editReplaceBtn}</span>
                    </button>
                  </div>
                )}

              {/* 7. Placed & Replaced Text Boxes (with Drag-to-Move, Corner Resize Handles & Quick Delete Button) */}
              {activePageTexts.map((ann) => {
                const isSelected = ann.id === selectedTextId;
                const interactive = activeTool === 'text' || activeTool === 'editText';
                const displayFontPx = Math.max(4, clampFontSize(ann.fontSize) * pxPerPt);
                const fontWeightCls = ann.fontWeight === 'bold' ? 'font-bold' : 'font-normal';
                const fontStyleCls = getFontFamilyClass(ann.fontStyle);

                return (
                  <div
                    key={ann.id}
                    data-text-annotation="true"
                    data-text-box-id={ann.id}
                    onPointerDown={(e) => {
                      if (!interactive) return;
                      handleTextPointerDown(e, ann);
                    }}
                    onPointerMove={handleTextPointerMove}
                    onPointerUp={handleTextPointerUp}
                    onPointerCancel={handleTextPointerUp}
                    style={{
                      left: `${ann.xNorm * 100}%`,
                      top: `${ann.yNorm * 100}%`,
                      width: ann.widthNorm ? `${ann.widthNorm * 100}%` : undefined,
                      maxWidth: `${Math.max(10, (0.98 - ann.xNorm) * 100)}%`,
                      color: ann.colorHex,
                      backgroundColor: ann.bgColorHex || undefined,
                      fontSize: `${displayFontPx}px`,
                      lineHeight: 1.24,
                    }}
                    className={`absolute whitespace-pre-wrap break-words px-1 py-0.5 rounded-[4px] touch-none ${fontWeightCls} ${fontStyleCls} ${
                      interactive ? 'z-30 cursor-move' : 'z-15 pointer-events-none'
                    } ${
                      isSelected && interactive
                        ? 'ring-2 ring-[#4C1D95] dark:ring-amber-400 shadow-sm'
                        : interactive
                        ? 'hover:ring-1 hover:ring-[#4C1D95]/60'
                        : ''
                    }`}
                  >
                    {ann.text}

                    {isSelected && interactive && (
                      <>
                        {/* Quick Individual Delete Box Button (X) */}
                        <button
                          type="button"
                          data-delete-box="true"
                          data-testid="inline-delete-text-box"
                          aria-label={t.pdfEditor.textPanel.deleteSelected}
                          title={t.pdfEditor.textPanel.deleteSelected}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteTextBoxById(ann.id);
                          }}
                          className="absolute -top-3 -right-3 w-6 h-6 rounded-full bg-rose-600 hover:bg-rose-500 text-white shadow-md flex items-center justify-center z-40"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>

                        {/* 4 Corner Resize Handles */}
                        {(
                          [
                            { corner: 'nw' as const, pos: '-top-1.5 -left-1.5 cursor-nwse-resize' },
                            { corner: 'sw' as const, pos: '-bottom-1.5 -left-1.5 cursor-nesw-resize' },
                            { corner: 'se' as const, pos: '-bottom-1.5 -right-1.5 cursor-nwse-resize' },
                          ] as const
                        ).map((h) => (
                          <button
                            key={h.corner}
                            type="button"
                            data-resize-handle={h.corner}
                            aria-label={`Resize text box ${h.corner}`}
                            onPointerDown={(e) => handleResizePointerDown(e, ann, h.corner)}
                            onPointerMove={handleResizePointerMove}
                            onPointerUp={handleResizePointerUp}
                            onPointerCancel={handleResizePointerUp}
                            className={`absolute ${h.pos} w-3.5 h-3.5 rounded-full bg-white border-2 border-[#4C1D95] dark:border-amber-400 shadow-xs z-40 touch-none`}
                          />
                        ))}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Contextual Tool Controls Drawer */}
      {!loading && !loadError && activePage && drawerOpen && activeTool !== 'pages' && (
        <PdfEditorToolbarDrawer
          t={t}
          activeTool={activeTool}
          onCloseDrawer={() => setDrawerOpen(false)}
          editTextSubMode={editTextSubMode}
          onEditTextSubModeChange={setEditTextSubMode}
          hasSelectableTextOnPage={activePageSpans.length > 0}
          whiteoutBrushWidth={whiteoutBrushWidth}
          onWhiteoutBrushWidthChange={setWhiteoutBrushWidth}
          textInputRef={textInputRef}
          selectedText={selectedText}
          draftText={draftText}
          onDraftTextChange={setDraftText}
          textFontSize={textFontSize}
          onTextFontSizeChange={setTextFontSize}
          textColor={textColor}
          onTextColorChange={setTextColor}
          textWeight={textWeight}
          onTextWeightChange={setTextWeight}
          textStyle={textStyle}
          onTextStyleChange={setTextStyle}
          textBgColor={textBgColor}
          onTextBgColorChange={setTextBgColor}
          onUpdateSelectedText={updateSelectedText}
          onAddTextBox={() =>
            handleAddTextAt(
              0.14 + (activePageTexts.length % 4) * 0.05,
              0.28 + (activePageTexts.length % 5) * 0.08,
              selectedText ? 'New Text' : draftText.trim() || 'New Text'
            )
          }
          onDeleteSelectedText={() => {
            if (selectedTextId) handleDeleteTextBoxById(selectedTextId);
          }}
          drawColor={drawColor}
          onDrawColorChange={setDrawColor}
          drawWidth={drawWidth}
          onDrawWidthChange={setDrawWidth}
          activePageStrokeCount={activePageStrokes.length}
          onClearPageStrokes={handleClearPageStrokes}
          merging={merging}
          mergingLibraryId={mergingLibraryId}
          libraryPdfItems={libraryPdfItems}
          onMergeDeviceFile={(files) => void handleMergeDeviceFile(files)}
          onMergeLibraryItem={(item) => void handleMergeLibraryItem(item)}
        />
      )}

      {/* Mobile-Friendly 5-Tool Bottom Toolbar */}
      <nav
        aria-label="PDF Editor Tools"
        className="shrink-0 bg-white dark:bg-[#0F172A] border-t border-slate-200 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-5 h-[62px] max-w-2xl mx-auto">
          {bottomTools.map((tool) => {
            const Icon = tool.icon;
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectTool(tool.id)}
                className={`relative flex flex-col items-center justify-center gap-1 px-0.5 transition-colors ${
                  active
                    ? 'text-[#4C1D95] dark:text-amber-400 font-bold'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-medium'
                }`}
              >
                <Icon className="w-[19px] h-[19px] shrink-0" />
                <span className="text-[10px] sm:text-xs leading-tight whitespace-nowrap truncate max-w-full">
                  {tool.label}
                </span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-2.5 h-0.5 rounded-b-full bg-[#4C1D95] dark:bg-amber-400"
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
