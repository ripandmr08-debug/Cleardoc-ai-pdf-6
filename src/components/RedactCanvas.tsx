import React, { useCallback, useEffect, useRef, useState } from 'react';
import { EyeOff, Grid2X2, Trash2, Undo2 } from 'lucide-react';
import { RedactMode, RedactionBox } from '../types';
import { TranslationDict } from '../i18n/translations';

interface RedactCanvasProps {
  previewUrl: string;
  redactions: RedactionBox[];
  t: TranslationDict;
  onChange: (next: RedactionBox[]) => void;
}

export const RedactCanvas: React.FC<RedactCanvasProps> = ({
  previewUrl,
  redactions,
  t,
  onChange,
}) => {
  const [mode, setMode] = useState<RedactMode>('black');
  const [draft, setDraft] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const draftRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const startPtRef = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const clearDraft = useCallback(() => {
    document.body.classList.remove('select-none');
    startPtRef.current = null;
    draftRef.current = null;
    setDraft(null);
  }, []);

  useEffect(() => {
    clearDraft();
  }, [previewUrl, clearDraft]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && startPtRef.current) {
        clearDraft();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.classList.remove('select-none');
    };
  }, [clearDraft]);

  const getNormPoint = (e: React.PointerEvent) => {
    const el = wrapRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
      rectW: rect.width,
      rectH: rect.height,
    };
  };

  const handleDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // Cancel if a second finger touches mid-drag (e.g. accidental pinch/palm gesture)
    if (startPtRef.current) {
      clearDraft();
      return;
    }
    const pt = getNormPoint(e);
    if (!pt) return;
    e.preventDefault();
    document.body.classList.add('select-none');
    window.getSelection?.()?.removeAllRanges();
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture failures on restricted touch WebViews
    }
    startPtRef.current = { x: pt.x, y: pt.y, pointerId: e.pointerId };
    const initial = { x: pt.x, y: pt.y, w: 0, h: 0 };
    draftRef.current = initial;
    setDraft(initial);
  };

  const handleMove = (e: React.PointerEvent) => {
    const s = startPtRef.current;
    if (!s || s.pointerId !== e.pointerId) return;
    const pt = getNormPoint(e);
    if (!pt) return;
    const next = {
      x: Math.min(s.x, pt.x),
      y: Math.min(s.y, pt.y),
      w: Math.abs(pt.x - s.x),
      h: Math.abs(pt.y - s.y),
    };
    draftRef.current = next;
    setDraft(next);
  };

  const handleUp = (e: React.PointerEvent) => {
    const s = startPtRef.current;
    if (!s || s.pointerId !== e.pointerId) return;
    const el = wrapRef.current;
    const rect = el?.getBoundingClientRect();
    const current = draftRef.current;
    try {
      const target = e.currentTarget as HTMLElement;
      if (target.hasPointerCapture?.(e.pointerId)) {
        target.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore if pointer capture already ended
    }
    clearDraft();

    if (!current || !rect || rect.width <= 0 || rect.height <= 0) return;
    const pixelW = current.w * rect.width;
    const pixelH = current.h * rect.height;
    if (current.w > 0.015 && current.h > 0.015 && pixelW >= 8 && pixelH >= 8) {
      const box: RedactionBox = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        x: current.x,
        y: current.y,
        w: current.w,
        h: current.h,
        mode,
      };
      onChange([...redactions, box]);
    }
  };

  const handleCancel = (e: React.PointerEvent) => {
    if (startPtRef.current && startPtRef.current.pointerId !== e.pointerId) return;
    try {
      const target = e.currentTarget as HTMLElement;
      if (target.hasPointerCapture?.(e.pointerId)) {
        target.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore if pointer capture already ended
    }
    clearDraft();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setMode('black')}
            className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              mode === 'black'
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <EyeOff className="w-3.5 h-3.5" />
            <span>{t.scan.redactBlack}</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('blur')}
            className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              mode === 'blur'
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Grid2X2 className="w-3.5 h-3.5" />
            <span>{t.scan.redactBlur}</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={redactions.length === 0}
            onClick={() => onChange(redactions.slice(0, -1))}
            className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>{t.scan.undoRedact}</span>
          </button>
          <button
            type="button"
            disabled={redactions.length === 0}
            onClick={() => onChange([])}
            className="min-h-[40px] px-3 rounded-xl border border-rose-200 dark:border-rose-900/60 text-xs font-medium text-rose-700 dark:text-rose-300 inline-flex items-center gap-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-40"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t.scan.clearRedacts}</span>
          </button>
        </div>
      </div>

      <div className="rounded-xl bg-slate-900/95 p-4 flex items-center justify-center min-h-[320px] sm:min-h-[420px] select-none touch-none">
        <div
          ref={wrapRef}
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerCancel={handleCancel}
          onLostPointerCapture={handleCancel}
          className="relative inline-block touch-none cursor-crosshair max-w-full"
        >
          <img
            src={previewUrl}
            alt="Privacy redact canvas"
            draggable={false}
            className="max-h-[420px] w-auto max-w-full block pointer-events-none select-none rounded"
          />

          {draft && (
            <div
              className={`absolute border-2 border-[#F59E0B] pointer-events-none ${
                mode === 'black' ? 'bg-black/85' : 'bg-white/40 backdrop-blur-md'
              }`}
              style={{
                left: `${draft.x * 100}%`,
                top: `${draft.y * 100}%`,
                width: `${draft.w * 100}%`,
                height: `${draft.h * 100}%`,
              }}
            />
          )}
        </div>
      </div>

      <p className="text-xs text-slate-600 dark:text-slate-400">{t.scan.redactHint}</p>
    </div>
  );
};
