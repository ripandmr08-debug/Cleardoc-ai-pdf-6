import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  Check,
  Copy,
  Crop,
  Eraser,
  Loader2,
  Move,
  PenTool,
  RotateCcw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { CropRect } from '../types';
import { TranslationDict } from '../i18n/translations';
import {
  extractCleanSignatureCanvas,
  fileToDataUrl,
  loadImage,
  SignatureInkTone,
  trimTransparentCanvas,
} from '../utils/imageProcessor';
import { aiDetectSignature, AiServiceError } from '../utils/aiClient';
import { copyTransparentPngDataUrl } from '../utils/fileHelpers';
import { CameraModal } from './CameraModal';

interface SignatureModalProps {
  t: TranslationDict;
  initialMode?: 'draw' | 'upload';
  onSave: (dataUrl: string) => void;
  onSaveAndPlace?: (dataUrl: string) => void;
  placeActionLabel?: string;
  onClose: () => void;
}

type SignatureMode = 'draw' | 'upload';
type CropHandle = 'nw' | 'ne' | 'sw' | 'se' | 'move';
type AiStatus =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'applied' }
  | { kind: 'not_found' }
  | { kind: 'error'; message: string };

const FULL_CROP: CropRect = { x: 0, y: 0, w: 1, h: 1 };
const MIN_CROP = 0.08;

const PEN_COLORS = [
  { id: 'black', hex: '#0f172a', label: 'Black', swatchClass: 'bg-[#0f172a]' },
  { id: 'blue', hex: '#143AA2', label: 'Blue', swatchClass: 'bg-[#143AA2]' },
  { id: 'purple', hex: '#4C1D95', label: 'Purple', swatchClass: 'bg-[#4C1D95]' },
];

export const SignatureModal: React.FC<SignatureModalProps> = ({
  t,
  initialMode = 'draw',
  onSave,
  onSaveAndPlace,
  placeActionLabel,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const uploadedImgRef = useRef<HTMLImageElement | null>(null);
  const drawingPointerRef = useRef<number | null>(null);
  const hasStrokeRef = useRef(false);
  const aiAbortRef = useRef<AbortController | null>(null);
  const userAdjustedRef = useRef(false);
  const copyTimerRef = useRef<number | null>(null);

  const cropStageRef = useRef<HTMLDivElement | null>(null);
  const cropDragRef = useRef<{
    pointerId: number;
    handle: CropHandle;
    startX: number;
    startY: number;
    startCrop: CropRect;
    captureEl: HTMLElement | null;
  } | null>(null);

  const [mode, setMode] = useState<SignatureMode>(initialMode);
  const [penColor, setPenColor] = useState('#0f172a');
  const [isDrawEmpty, setIsDrawEmpty] = useState(true);

  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceDims, setSourceDims] = useState<{ w: number; h: number }>({ w: 4, h: 2 });
  const [cropRect, setCropRect] = useState<CropRect>(FULL_CROP);
  const [cropping, setCropping] = useState(false);

  const [inkDarkness, setInkDarkness] = useState(58);
  const [inkTone, setInkTone] = useState<SignatureInkTone>('original');
  const [removeRuledLines, setRemoveRuledLines] = useState(false);
  const [cleanedUrl, setCleanedUrl] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [aiStatus, setAiStatus] = useState<AiStatus>({ kind: 'idle' });
  const [copyFeedback, setCopyFeedback] = useState<'copied' | 'downloaded' | null>(null);
  const [showCamera, setShowCamera] = useState(false);

  useEffect(() => {
    const drawCanvas = canvasRef.current;
    return () => {
      document.body.classList.remove('select-none');
      aiAbortRef.current?.abort();
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (drawCanvas) {
        drawCanvas.width = 0;
        drawCanvas.height = 0;
      }
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showCamera) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showCamera, onClose]);

  useEffect(() => {
    if (mode !== 'draw') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const targetW = Math.round(640 * dpr);
    const targetH = Math.round(260 * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.scale(dpr, dpr);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
      }
    }
  }, [mode]);

  const cropX = cropRect.x;
  const cropY = cropRect.y;
  const cropW = cropRect.w;
  const cropH = cropRect.h;

  // Debounced high-resolution transparent signature extraction whenever controls or crop change
  useEffect(() => {
    const img = uploadedImgRef.current;
    if (!img || !sourceUrl || cropping) return;
    let active = true;
    const timer = window.setTimeout(() => {
      const hasCustomCrop = cropX > 0.005 || cropY > 0.005 || cropW < 0.995 || cropH < 0.995;
      const cleanCanvas = extractCleanSignatureCanvas(img, {
        inkDarkness,
        inkTone,
        removeRuledLines,
        crop: hasCustomCrop ? { x: cropX, y: cropY, w: cropW, h: cropH } : undefined,
      });
      try {
        if (active) {
          setCleanedUrl(cleanCanvas.toDataURL('image/png'));
        }
      } finally {
        cleanCanvas.width = 0;
        cleanCanvas.height = 0;
      }
    }, 45);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [sourceUrl, inkDarkness, inkTone, removeRuledLines, cropping, cropX, cropY, cropW, cropH]);

  const runAiDetect = useCallback(
    async (dataUrl: string, forceApply = false) => {
      aiAbortRef.current?.abort();
      const controller = new AbortController();
      aiAbortRef.current = controller;
      if (forceApply) {
        userAdjustedRef.current = false;
      }
      setAiStatus({ kind: 'loading' });
      try {
        const result = await aiDetectSignature(dataUrl, controller.signal);
        if (controller.signal.aborted) return;
        if (!forceApply && userAdjustedRef.current) {
          setAiStatus({ kind: 'idle' });
          return;
        }
        if (!result.found) {
          setAiStatus({ kind: 'not_found' });
          return;
        }
        setCropRect(result.crop);
        setInkDarkness(result.inkDarkness);
        setInkTone(result.recommendedTone);
        setRemoveRuledLines(result.removeRuledLines);
        setCropping(false);
        setAiStatus({ kind: 'applied' });
      } catch (err) {
        if (controller.signal.aborted) return;
        const message =
          err instanceof AiServiceError && (err.status === 400 || err.status === 403)
            ? t.toasts.apiKeyError
            : err instanceof AiServiceError && err.status === 429
            ? t.toasts.quotaError
            : t.pdf.sigAiError;
        setAiStatus({ kind: 'error', message });
      }
    },
    [t.pdf.sigAiError, t.toasts.apiKeyError, t.toasts.quotaError]
  );

  const exportCurrentSignatureDataUrl = (): string | null => {
    if (mode === 'upload') {
      return cleanedUrl;
    }
    const canvas = canvasRef.current;
    if (!canvas || !hasStrokeRef.current) return null;
    const trimmed = trimTransparentCanvas(canvas, 14);
    try {
      return trimmed.toDataURL('image/png');
    } finally {
      if (trimmed !== canvas) {
        trimmed.width = 0;
        trimmed.height = 0;
      }
    }
  };

  const handleCopyTransparentPng = async () => {
    const dataUrl = exportCurrentSignatureDataUrl();
    if (!dataUrl) return;
    const outcome = await copyTransparentPngDataUrl(dataUrl, 'ClearDoc_Signature.png');
    setCopyFeedback(outcome);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopyFeedback(null);
    }, 2800);
  };

  const getDrawPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * 640,
      y: ((e.clientY - rect.top) / rect.height) * 260,
    };
  };

  const handleDrawDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (drawingPointerRef.current !== null) return;
    const pt = getDrawPoint(e);
    const ctx = canvasRef.current?.getContext('2d');
    if (!pt || !ctx) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors in restricted WebViews
    }
    drawingPointerRef.current = e.pointerId;
    hasStrokeRef.current = true;
    setIsDrawEmpty(false);
    setCopyFeedback(null);
    ctx.strokeStyle = penColor;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineTo(pt.x + 0.01, pt.y + 0.01);
    ctx.stroke();
  };

  const handleDrawMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (drawingPointerRef.current !== e.pointerId) return;
    const pt = getDrawPoint(e);
    const ctx = canvasRef.current?.getContext('2d');
    if (!pt || !ctx) return;
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handleDrawUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (drawingPointerRef.current !== e.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    drawingPointerRef.current = null;
  };

  const startCropDrag = (handle: CropHandle, e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (cropDragRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    document.body.classList.add('select-none');
    window.getSelection?.()?.removeAllRanges();
    userAdjustedRef.current = true;
    const captureEl = e.currentTarget as HTMLElement;
    try {
      captureEl.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    cropDragRef.current = {
      pointerId: e.pointerId,
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: { ...cropRect },
      captureEl,
    };
  };

  const moveCropDrag = (e: React.PointerEvent) => {
    const drag = cropDragRef.current;
    const stage = cropStageRef.current;
    if (!drag || drag.pointerId !== e.pointerId || !stage) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dx = (e.clientX - drag.startX) / rect.width;
    const dy = (e.clientY - drag.startY) / rect.height;
    const sc = drag.startCrop;
    let { x, y, w, h } = sc;

    if (drag.handle === 'move') {
      x = Math.max(0, Math.min(1 - w, sc.x + dx));
      y = Math.max(0, Math.min(1 - h, sc.y + dy));
    } else if (drag.handle === 'nw') {
      const right = sc.x + sc.w;
      const bottom = sc.y + sc.h;
      x = Math.max(0, Math.min(right - MIN_CROP, sc.x + dx));
      y = Math.max(0, Math.min(bottom - MIN_CROP, sc.y + dy));
      w = right - x;
      h = bottom - y;
    } else if (drag.handle === 'ne') {
      const bottom = sc.y + sc.h;
      y = Math.max(0, Math.min(bottom - MIN_CROP, sc.y + dy));
      w = Math.max(MIN_CROP, Math.min(1 - sc.x, sc.w + dx));
      h = bottom - y;
    } else if (drag.handle === 'sw') {
      const right = sc.x + sc.w;
      x = Math.max(0, Math.min(right - MIN_CROP, sc.x + dx));
      w = right - x;
      h = Math.max(MIN_CROP, Math.min(1 - sc.y, sc.h + dy));
    } else if (drag.handle === 'se') {
      w = Math.max(MIN_CROP, Math.min(1 - sc.x, sc.w + dx));
      h = Math.max(MIN_CROP, Math.min(1 - sc.y, sc.h + dy));
    }
    setCropRect({ x, y, w, h });
  };

  const endCropDrag = (e: React.PointerEvent) => {
    const drag = cropDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    document.body.classList.remove('select-none');
    try {
      if (drag.captureEl?.hasPointerCapture?.(e.pointerId)) {
        drag.captureEl.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    cropDragRef.current = null;
  };

  const processSignatureDataUrl = async (dataUrl: string) => {
    setUploadError(null);
    setCopyFeedback(null);
    userAdjustedRef.current = false;
    try {
      const img = await loadImage(dataUrl);
      uploadedImgRef.current = img;
      setSourceDims({ w: Math.max(1, img.naturalWidth), h: Math.max(1, img.naturalHeight) });
      setCropRect(FULL_CROP);
      setCropping(false);
      setInkDarkness(58);
      setInkTone('original');
      setRemoveRuledLines(false);
      setSourceUrl(dataUrl);
      // Show an immediate high-res local extraction while fast AI refines crop & cleanup settings
      const cleanCanvas = extractCleanSignatureCanvas(img, {
        inkDarkness: 58,
        inkTone: 'original',
        removeRuledLines: false,
      });
      try {
        setCleanedUrl(cleanCanvas.toDataURL('image/png'));
      } finally {
        cleanCanvas.width = 0;
        cleanCanvas.height = 0;
      }
      void runAiDetect(dataUrl, false);
    } catch {
      setUploadError(t.toasts.filterError);
    }
  };

  const handlePhotoSelected = async (file: File | undefined) => {
    if (!file) return;
    const hasMime = Boolean(file.type && file.type.trim().length > 0);
    const isImage = hasMime
      ? file.type.startsWith('image/') && file.type !== 'image/svg+xml'
      : /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name);
    if (!isImage) {
      setUploadError(t.toasts.invalidImageFile);
      return;
    }
    try {
      const dataUrl = await fileToDataUrl(file);
      await processSignatureDataUrl(dataUrl);
    } catch {
      setUploadError(t.toasts.filterError);
    }
  };

  const handleClear = () => {
    setCopyFeedback(null);
    if (mode === 'draw') {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      hasStrokeRef.current = false;
      setIsDrawEmpty(true);
    } else if (cropping) {
      userAdjustedRef.current = true;
      setCropRect(FULL_CROP);
    } else {
      aiAbortRef.current?.abort();
      uploadedImgRef.current = null;
      userAdjustedRef.current = false;
      setSourceUrl(null);
      setCleanedUrl(null);
      setCropRect(FULL_CROP);
      setCropping(false);
      setUploadError(null);
      setAiStatus({ kind: 'idle' });
      setInkDarkness(58);
      setInkTone('original');
      setRemoveRuledLines(false);
    }
  };

  const handleSave = (andPlace = false) => {
    if (mode === 'upload' && cropping) {
      setCropping(false);
      return;
    }
    const dataUrl = exportCurrentSignatureDataUrl();
    if (!dataUrl) return;
    if (andPlace && onSaveAndPlace) {
      onSaveAndPlace(dataUrl);
      onClose();
      return;
    }
    onSave(dataUrl);
    onClose();
  };

  const inkToneOptions: Array<{ id: SignatureInkTone; label: string }> = [
    { id: 'original', label: t.pdf.signatureToneOriginal },
    { id: 'black', label: t.pdf.signatureToneBlack },
    { id: 'blue', label: t.pdf.signatureToneBlue },
  ];

  const hasReadySignature = mode === 'draw' ? !isDrawEmpty : !cropping && Boolean(cleanedUrl);
  const canSave = cropping ? Boolean(sourceUrl) : hasReadySignature;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[92vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {t.pdf.signatureModalTitle}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label={t.common.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="inline-flex w-full items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setMode('draw')}
              className={`flex-1 min-h-[40px] px-3 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                mode === 'draw'
                  ? 'bg-white dark:bg-slate-900 text-[#4C1D95] dark:text-amber-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <PenTool className="w-4 h-4" />
              <span>{t.pdf.signatureDrawTab}</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('upload')}
              className={`flex-1 min-h-[40px] px-3 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                mode === 'upload'
                  ? 'bg-white dark:bg-slate-900 text-[#4C1D95] dark:text-amber-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>{t.pdf.signatureUploadTab}</span>
            </button>
          </div>

          <div className={mode === 'draw' ? 'space-y-3' : 'hidden'}>
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-slate-600 dark:text-slate-400">{t.pdf.signatureHint}</p>
              <div className="flex items-center gap-2 shrink-0">
                {PEN_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setPenColor(c.hex)}
                    aria-label={c.label}
                    className={`w-7 h-7 rounded-full border-2 transition-transform ${c.swatchClass} ${
                      penColor === c.hex
                        ? 'border-[#F59E0B] scale-110'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white overflow-hidden">
              <canvas
                ref={canvasRef}
                onPointerDown={handleDrawDown}
                onPointerMove={handleDrawMove}
                onPointerUp={handleDrawUp}
                onPointerCancel={handleDrawUp}
                onLostPointerCapture={handleDrawUp}
                className="w-full h-52 touch-none cursor-crosshair block"
              />
            </div>

            {!isDrawEmpty && (
              <button
                type="button"
                onClick={() => void handleCopyTransparentPng()}
                className="w-full min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {copyFeedback ? (
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <Copy className="w-4 h-4 text-[#4C1D95] dark:text-amber-400 shrink-0" />
                )}
                <span>
                  {copyFeedback === 'copied'
                    ? t.pdf.sigCopiedPng
                    : copyFeedback === 'downloaded'
                    ? t.pdf.sigCopiedFallback
                    : t.pdf.sigCopyPng}
                </span>
              </button>
            )}
          </div>

          {mode === 'upload' && (
            <div className="space-y-3.5">
              <p className="text-xs text-slate-600 dark:text-slate-400">{t.pdf.signatureUploadHint}</p>

              {sourceUrl && cropping ? (
                <div className="space-y-3">
                  <div className="rounded-xl bg-slate-900/95 p-5 flex items-center justify-center overflow-hidden select-none touch-none min-h-[200px]">
                    <div
                      ref={cropStageRef}
                      onPointerMove={moveCropDrag}
                      onPointerUp={endCropDrag}
                      onPointerCancel={endCropDrag}
                      onLostPointerCapture={endCropDrag}
                      className="relative touch-none max-w-full"
                      style={{
                        aspectRatio: `${sourceDims.w} / ${sourceDims.h}`,
                        maxWidth: '100%',
                        maxHeight: '260px',
                        width: `min(100%, calc(260px * ${sourceDims.w} / ${sourceDims.h}))`,
                      }}
                    >
                      <img
                        src={sourceUrl}
                        alt={t.pdf.signatureCropArea}
                        draggable={false}
                        className="w-full h-full object-fill block pointer-events-none select-none"
                      />
                      <div
                        className="absolute inset-x-0 top-0 bg-black/55 pointer-events-none"
                        style={{ height: `${cropRect.y * 100}%` }}
                      />
                      <div
                        className="absolute inset-x-0 bottom-0 bg-black/55 pointer-events-none"
                        style={{ height: `${(1 - cropRect.y - cropRect.h) * 100}%` }}
                      />
                      <div
                        className="absolute left-0 bg-black/55 pointer-events-none"
                        style={{
                          top: `${cropRect.y * 100}%`,
                          height: `${cropRect.h * 100}%`,
                          width: `${cropRect.x * 100}%`,
                        }}
                      />
                      <div
                        className="absolute right-0 bg-black/55 pointer-events-none"
                        style={{
                          top: `${cropRect.y * 100}%`,
                          height: `${cropRect.h * 100}%`,
                          width: `${(1 - cropRect.x - cropRect.w) * 100}%`,
                        }}
                      />
                      <div
                        onMouseDown={(e) => e.preventDefault()}
                        onDragStart={(e) => e.preventDefault()}
                        onPointerDown={(e) => startCropDrag('move', e)}
                        className="absolute border-2 border-[#F59E0B] cursor-move touch-none select-none"
                        style={{
                          left: `${cropRect.x * 100}%`,
                          top: `${cropRect.y * 100}%`,
                          width: `${cropRect.w * 100}%`,
                          height: `${cropRect.h * 100}%`,
                        }}
                      >
                        {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => {
                          const posClass =
                            corner === 'nw'
                              ? '-top-3 -left-3 cursor-nwse-resize'
                              : corner === 'ne'
                              ? '-top-3 -right-3 cursor-nesw-resize'
                              : corner === 'sw'
                              ? '-bottom-3 -left-3 cursor-nesw-resize'
                              : '-bottom-3 -right-3 cursor-nwse-resize';
                          return (
                            <button
                              key={corner}
                              type="button"
                              aria-label={`Resize ${corner}`}
                              onMouseDown={(e) => e.preventDefault()}
                              onDragStart={(e) => e.preventDefault()}
                              onPointerDown={(e) => startCropDrag(corner, e)}
                              className={`absolute ${posClass} w-6 h-6 rounded-full bg-[#F59E0B] border-2 border-white shadow-md touch-none select-none`}
                            />
                          );
                        })}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        userAdjustedRef.current = true;
                        setCropRect(FULL_CROP);
                      }}
                      className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{t.scan.resetCrop}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCropping(false)}
                      className="min-h-[38px] px-4 rounded-xl bg-[#4C1D95] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#5B21B6]"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{t.common.done}</span>
                    </button>
                  </div>
                </div>
              ) : cleanedUrl ? (
                <div className="space-y-3">
                  {/* Transparent checkerboard preview */}
                  <div className="relative rounded-xl border border-slate-300 dark:border-slate-700 bg-[repeating-conic-gradient(#e2e8f0_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px] p-4 flex items-center justify-center min-h-[164px]">
                    <img
                      src={cleanedUrl}
                      alt={t.pdf.signatureModalTitle}
                      className="max-h-36 max-w-full object-contain"
                    />
                    {aiStatus.kind === 'loading' && (
                      <div className="absolute inset-x-3 bottom-2.5 flex items-center justify-center">
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900/90 text-white text-[11px] font-semibold px-3 py-1.5 shadow-md">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                          <span>{t.pdf.sigAiDetecting}</span>
                        </span>
                      </div>
                    )}
                  </div>

                  {/* AI feedback line */}
                  {aiStatus.kind === 'applied' && (
                    <div className="flex items-center gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-200">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.pdf.sigAiApplied}</span>
                    </div>
                  )}
                  {aiStatus.kind === 'not_found' && (
                    <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-3 py-2 text-xs font-medium text-amber-800 dark:text-amber-200">
                      {t.pdf.sigAiNotFound}
                    </div>
                  )}
                  {aiStatus.kind === 'error' && (
                    <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
                      {aiStatus.message}
                    </div>
                  )}

                  {/* One-tap Copy Transparent PNG button */}
                  <button
                    type="button"
                    onClick={() => void handleCopyTransparentPng()}
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#4C1D95]/30 dark:border-amber-400/40 bg-[#4C1D95]/5 dark:bg-amber-400/10 text-xs sm:text-sm font-semibold text-[#4C1D95] dark:text-amber-300 inline-flex items-center justify-center gap-2 hover:bg-[#4C1D95]/10 dark:hover:bg-amber-400/15 transition-colors"
                  >
                    {copyFeedback ? (
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <Copy className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {copyFeedback === 'copied'
                        ? t.pdf.sigCopiedPng
                        : copyFeedback === 'downloaded'
                        ? t.pdf.sigCopiedFallback
                        : t.pdf.sigCopyPng}
                    </span>
                  </button>

                  {/* Ink Darkness / Cleanup slider + Ink tone + Remove Lines toggle */}
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3 space-y-3">
                    <div>
                      <div className="flex justify-between text-xs font-semibold mb-1">
                        <span className="text-slate-800 dark:text-slate-200">
                          {t.pdf.signatureInkThreshold}
                        </span>
                        <span className="font-mono tabular-nums text-[#4C1D95] dark:text-amber-400">
                          {inkDarkness}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={inkDarkness}
                        onChange={(e) => {
                          userAdjustedRef.current = true;
                          setInkDarkness(Number(e.target.value));
                        }}
                        className="w-full accent-[#4C1D95] cursor-pointer"
                      />
                      <div className="flex justify-between text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                        <span>{t.pdf.signatureCleanerBg}</span>
                        <span>{t.pdf.signatureDarkerInk}</span>
                      </div>
                    </div>

                    {/* Ink color tone */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-700/80">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {t.pdf.signatureInkColor}
                      </span>
                      <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-900">
                        {inkToneOptions.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              userAdjustedRef.current = true;
                              setInkTone(opt.id);
                            }}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                              inkTone === opt.id
                                ? 'bg-white dark:bg-slate-800 text-[#4C1D95] dark:text-amber-400 shadow-xs'
                                : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Remove ruled notebook lines & border frames */}
                    <label className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-700/80 cursor-pointer">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {t.pdf.sigRemoveLines}
                      </span>
                      <input
                        type="checkbox"
                        checked={removeRuledLines}
                        onChange={(e) => {
                          userAdjustedRef.current = true;
                          setRemoveRuledLines(e.target.checked);
                        }}
                        className="w-4 h-4 accent-[#4C1D95] rounded cursor-pointer"
                      />
                    </label>
                  </div>

                  {/* Quick tools */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <button
                      type="button"
                      disabled={!sourceUrl || aiStatus.kind === 'loading'}
                      onClick={() => sourceUrl && void runAiDetect(sourceUrl, true)}
                      className="min-h-[38px] px-2.5 rounded-xl border border-[#4C1D95]/30 dark:border-amber-400/35 text-xs font-semibold text-[#4C1D95] dark:text-amber-300 inline-flex items-center justify-center gap-1.5 hover:bg-[#4C1D95]/5 dark:hover:bg-amber-400/10 disabled:opacity-50"
                    >
                      {aiStatus.kind === 'loading' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="truncate">{t.pdf.sigAiAutoExtract}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCropping(true)}
                      className="min-h-[38px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Crop className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{t.pdf.signatureCropArea}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCamera(true)}
                      className="min-h-[38px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Camera className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{t.pdf.signatureTakePhoto}</span>
                    </button>
                    <label className="relative overflow-hidden min-h-[38px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                      <input
                        type="file"
                        accept="image/*"
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        onChange={(e) => {
                          const picked = e.target.files?.[0];
                          e.target.value = '';
                          void handlePhotoSelected(picked);
                        }}
                      />
                      <Upload className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{t.pdf.signatureChangePhoto}</span>
                    </label>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setShowCamera(true)}
                    className="min-h-[156px] rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 hover:border-[#4C1D95] dark:hover:border-amber-400 transition-colors flex flex-col items-center justify-center gap-2.5 p-5 text-center"
                  >
                    <span className="w-11 h-11 rounded-xl bg-[#4C1D95]/10 dark:bg-purple-500/15 text-[#4C1D95] dark:text-amber-400 flex items-center justify-center">
                      <Camera className="w-5 h-5" />
                    </span>
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {t.pdf.signatureTakePhoto}
                    </span>
                  </button>
                  <label className="relative overflow-hidden min-h-[156px] rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 hover:border-[#4C1D95] dark:hover:border-amber-400 transition-colors flex flex-col items-center justify-center gap-2.5 p-5 text-center cursor-pointer">
                    <input
                      type="file"
                      accept="image/*"
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      onChange={(e) => {
                        const picked = e.target.files?.[0];
                        e.target.value = '';
                        void handlePhotoSelected(picked);
                      }}
                    />
                    <span className="w-11 h-11 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center">
                      <Upload className="w-5 h-5" />
                    </span>
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {t.pdf.signatureChoosePhoto}
                    </span>
                  </label>
                </div>
              )}

              {uploadError && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{uploadError}</p>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 shrink-0">
          <button
            type="button"
            onClick={handleClear}
            className="min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Eraser className="w-4 h-4" />
            <span>{t.common.clear}</span>
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-3.5 rounded-xl text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {t.common.cancel}
            </button>
            {onSaveAndPlace && !cropping && (
              <button
                type="button"
                disabled={!hasReadySignature}
                onClick={() => handleSave(true)}
                className="min-h-[42px] px-3.5 rounded-xl bg-amber-500 text-slate-950 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-amber-400 disabled:opacity-40 transition-colors"
              >
                <Move className="w-4 h-4" />
                <span>{placeActionLabel || t.pdf.sigSaveAndPlace}</span>
              </button>
            )}
            <button
              type="button"
              disabled={!canSave}
              onClick={() => handleSave(false)}
              className="min-h-[42px] px-4 rounded-xl bg-[#4C1D95] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-[#5B21B6] disabled:opacity-40 transition-colors"
            >
              <Check className="w-4 h-4" />
              <span>{cropping ? t.common.done : t.pdf.saveSignature}</span>
            </button>
          </div>
        </div>
      </div>
      {showCamera && (
        <CameraModal
          t={t}
          onCapture={(dataUrl) => {
            setShowCamera(false);
            void processSignatureDataUrl(dataUrl);
          }}
          onClose={() => setShowCamera(false)}
        />
      )}
    </div>,
    document.body
  );
};
