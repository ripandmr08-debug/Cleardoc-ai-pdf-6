import React, { useEffect, useRef, useState } from 'react';
import { Check, Loader2, RotateCcw, Sparkles } from 'lucide-react';
import { CropRect } from '../types';
import { TranslationDict } from '../i18n/translations';
import { renderRotatedCanvas } from '../utils/imageProcessor';

interface CropStraightenCanvasProps {
  originalUrl: string;
  rotation: number;
  initialTilt: number;
  initialCrop: CropRect;
  t: TranslationDict;
  autoCropping?: boolean;
  onAutoCrop?: () => void;
  onApply: (crop: CropRect, tilt: number) => void;
}

type DragHandle = 'nw' | 'ne' | 'sw' | 'se' | 'move';

const MIN_SIZE = 0.12;

export const CropStraightenCanvas: React.FC<CropStraightenCanvasProps> = ({
  originalUrl,
  rotation,
  initialTilt,
  initialCrop,
  t,
  autoCropping = false,
  onAutoCrop,
  onApply,
}) => {
  const [tilt, setTilt] = useState(initialTilt);
  const [crop, setCrop] = useState<CropRect>(initialCrop);
  const [previewSrc, setPreviewSrc] = useState<string>('');
  const [dims, setDims] = useState<{ w: number; h: number }>({ w: 3, h: 4 });
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    handle: DragHandle;
    startX: number;
    startY: number;
    startCrop: CropRect;
    captureEl: HTMLElement | null;
  } | null>(null);

  const initCropX = initialCrop.x;
  const initCropY = initialCrop.y;
  const initCropW = initialCrop.w;
  const initCropH = initialCrop.h;

  useEffect(() => {
    setTilt(initialTilt);
    setCrop({ x: initCropX, y: initCropY, w: initCropW, h: initCropH });
  }, [originalUrl, rotation, initialTilt, initCropX, initCropY, initCropW, initCropH]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      let canvas: HTMLCanvasElement | null = null;
      try {
        canvas = await renderRotatedCanvas(originalUrl, rotation, tilt, 1000);
        if (!active) return;
        setDims({ w: Math.max(1, canvas.width), h: Math.max(1, canvas.height) });
        setPreviewSrc(canvas.toDataURL('image/jpeg', 0.85));
      } catch {
        // Ignore cancelled load
      } finally {
        if (canvas) {
          canvas.width = 0;
          canvas.height = 0;
        }
      }
    }, 35);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [originalUrl, rotation, tilt]);

  useEffect(() => {
    return () => {
      document.body.classList.remove('select-none');
    };
  }, []);

  const startDrag = (handle: DragHandle, e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (dragRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    document.body.classList.add('select-none');
    window.getSelection?.()?.removeAllRanges();
    const captureEl = e.currentTarget as HTMLElement;
    try {
      captureEl.setPointerCapture(e.pointerId);
    } catch {
      // Some embedded WebViews throw if pointer cannot be captured
    }
    dragRef.current = {
      pointerId: e.pointerId,
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: { ...crop },
      captureEl,
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    const stage = stageRef.current;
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
      x = Math.max(0, Math.min(right - MIN_SIZE, sc.x + dx));
      y = Math.max(0, Math.min(bottom - MIN_SIZE, sc.y + dy));
      w = right - x;
      h = bottom - y;
    } else if (drag.handle === 'ne') {
      const bottom = sc.y + sc.h;
      y = Math.max(0, Math.min(bottom - MIN_SIZE, sc.y + dy));
      w = Math.max(MIN_SIZE, Math.min(1 - sc.x, sc.w + dx));
      h = bottom - y;
    } else if (drag.handle === 'sw') {
      const right = sc.x + sc.w;
      x = Math.max(0, Math.min(right - MIN_SIZE, sc.x + dx));
      w = right - x;
      h = Math.max(MIN_SIZE, Math.min(1 - sc.y, sc.h + dy));
    } else if (drag.handle === 'se') {
      w = Math.max(MIN_SIZE, Math.min(1 - sc.x, sc.w + dx));
      h = Math.max(MIN_SIZE, Math.min(1 - sc.y, sc.h + dy));
    }

    setCrop({ x, y, w, h });
  };

  const endDrag = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    document.body.classList.remove('select-none');
    try {
      if (drag.captureEl?.hasPointerCapture?.(e.pointerId)) {
        drag.captureEl.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors when pointer capture already ended
    }
    dragRef.current = null;
  };

  const handleReset = () => {
    document.body.classList.remove('select-none');
    dragRef.current = null;
    setTilt(0);
    setCrop({ x: 0, y: 0, w: 1, h: 1 });
  };

  const handleApplyClick = () => {
    const safeX = Number.isFinite(crop.x) ? Math.max(0, Math.min(1 - MIN_SIZE, crop.x)) : 0;
    const safeY = Number.isFinite(crop.y) ? Math.max(0, Math.min(1 - MIN_SIZE, crop.y)) : 0;
    const safeW = Number.isFinite(crop.w) ? Math.max(MIN_SIZE, Math.min(1 - safeX, crop.w)) : 1;
    const safeH = Number.isFinite(crop.h) ? Math.max(MIN_SIZE, Math.min(1 - safeY, crop.h)) : 1;
    onApply({ x: safeX, y: safeY, w: safeW, h: safeH }, Math.max(-15, Math.min(15, tilt)));
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-slate-900/95 p-5 flex items-center justify-center min-h-[300px] sm:min-h-[420px] overflow-hidden select-none touch-none">
        {previewSrc && (
          <div
            ref={stageRef}
            onMouseDown={(e) => e.preventDefault()}
            onDragStart={(e) => e.preventDefault()}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onLostPointerCapture={endDrag}
            className="relative touch-none select-none max-w-full"
            style={{
              aspectRatio: `${dims.w} / ${dims.h}`,
              maxWidth: '100%',
              maxHeight: '420px',
              width: `min(100%, calc(420px * ${dims.w} / ${dims.h}))`,
            }}
          >
            <img
              src={previewSrc}
              alt="Crop workspace"
              draggable={false}
              className="w-full h-full object-fill pointer-events-none select-none block"
            />

            {/* Dimmed outside mask */}
            <div
              className="absolute inset-x-0 top-0 bg-black/55 pointer-events-none"
              style={{ height: `${crop.y * 100}%` }}
            />
            <div
              className="absolute inset-x-0 bottom-0 bg-black/55 pointer-events-none"
              style={{ height: `${(1 - crop.y - crop.h) * 100}%` }}
            />
            <div
              className="absolute left-0 bg-black/55 pointer-events-none"
              style={{
                top: `${crop.y * 100}%`,
                height: `${crop.h * 100}%`,
                width: `${crop.x * 100}%`,
              }}
            />
            <div
              className="absolute right-0 bg-black/55 pointer-events-none"
              style={{
                top: `${crop.y * 100}%`,
                height: `${crop.h * 100}%`,
                width: `${(1 - crop.x - crop.w) * 100}%`,
              }}
            />

            {/* Active crop box */}
            <div
              onMouseDown={(e) => e.preventDefault()}
              onDragStart={(e) => e.preventDefault()}
              onPointerDown={(e) => startDrag('move', e)}
              className="absolute border-2 border-[#F59E0B] cursor-move touch-none select-none"
              style={{
                left: `${crop.x * 100}%`,
                top: `${crop.y * 100}%`,
                width: `${crop.w * 100}%`,
                height: `${crop.h * 100}%`,
              }}
            >
              {/* Rule of thirds grid */}
              <div className="absolute inset-y-0 left-1/3 w-px bg-white/35 pointer-events-none" />
              <div className="absolute inset-y-0 left-2/3 w-px bg-white/35 pointer-events-none" />
              <div className="absolute inset-x-0 top-1/3 h-px bg-white/35 pointer-events-none" />
              <div className="absolute inset-x-0 top-2/3 h-px bg-white/35 pointer-events-none" />

              {/* 4 Corner Touch Handles */}
              {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => {
                const posClass =
                  corner === 'nw'
                    ? '-top-3.5 -left-3.5 cursor-nwse-resize'
                    : corner === 'ne'
                    ? '-top-3.5 -right-3.5 cursor-nesw-resize'
                    : corner === 'sw'
                    ? '-bottom-3.5 -left-3.5 cursor-nesw-resize'
                    : '-bottom-3.5 -right-3.5 cursor-nwse-resize';
                return (
                  <button
                    key={corner}
                    type="button"
                    aria-label={`Resize ${corner}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onDragStart={(e) => e.preventDefault()}
                    onPointerDown={(e) => startDrag(corner, e)}
                    className={`absolute ${posClass} w-7 h-7 rounded-full bg-[#F59E0B] border-2 border-white shadow-md flex items-center justify-center touch-none select-none`}
                  />
                );
              })}
            </div>
          </div>
        )}
      </div>

      <p className="text-xs text-slate-600 dark:text-slate-400">{t.scan.cropHint}</p>

      {/* Tilt straighten slider (-15 to +15 deg) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-sm">
          <label htmlFor="tilt-range" className="font-medium text-slate-800 dark:text-slate-200">
            {t.scan.tiltLabel}
          </label>
          <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
            {tilt > 0 ? `+${tilt.toFixed(1)}°` : `${tilt.toFixed(1)}°`}
          </span>
        </div>
        <input
          id="tilt-range"
          type="range"
          min={-15}
          max={15}
          step={0.5}
          value={tilt}
          onChange={(e) => setTilt(Number(e.target.value))}
          className="w-full accent-[#4C1D95] h-2 cursor-pointer"
        />
      </div>

      {/* Action buttons */}
      <div className="flex flex-wrap items-center gap-2.5">
        {onAutoCrop && (
          <button
            type="button"
            disabled={autoCropping}
            onClick={onAutoCrop}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#4C1D95]/35 dark:border-amber-400/40 bg-[#4C1D95]/5 dark:bg-amber-400/10 text-xs sm:text-sm font-semibold text-[#4C1D95] dark:text-amber-300 inline-flex items-center gap-1.5 hover:bg-[#4C1D95]/10 dark:hover:bg-amber-400/15 disabled:opacity-50 transition-colors"
          >
            {autoCropping ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>{autoCropping ? t.scan.autoCropping : t.scan.rerunAutoCrop}</span>
          </button>
        )}
        <button
          type="button"
          onClick={handleReset}
          className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <RotateCcw className="w-4 h-4" />
          <span>{t.scan.resetCrop}</span>
        </button>
        <button
          type="button"
          onClick={handleApplyClick}
          className="flex-1 min-h-[44px] px-5 rounded-xl bg-[#4C1D95] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#5B21B6] transition-colors"
        >
          <Check className="w-4 h-4" />
          <span>{t.common.apply}</span>
        </button>
      </div>
    </div>
  );
};
