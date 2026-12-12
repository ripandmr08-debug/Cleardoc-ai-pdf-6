import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Loader2, Move, RotateCcw, X } from 'lucide-react';
import {
  MarginOption,
  OrientationOption,
  PageSizeOption,
  ScannedPage,
  SignaturePageTarget,
  SignaturePlacement,
  SignaturePresetPosition,
} from '../types';
import { TranslationDict } from '../i18n/translations';
import {
  computeSignatureBox,
  DEFAULT_SIGNATURE_PLACEMENT,
  resolveSignaturePlacement,
} from '../utils/signatureLayout';

interface SignaturePlacementModalProps {
  t: TranslationDict;
  signatureDataUrl: string;
  initialPlacement?: SignaturePlacement;
  totalPages: number;
  /** Used when placing on scanned pages inside Create PDF */
  scannedPages?: ScannedPage[];
  pageSize?: PageSizeOption;
  orientation?: OrientationOption;
  margin?: MarginOption;
  pageNumbers?: boolean;
  /** Used when placing on an existing uploaded PDF inside PDF Toolkit */
  renderPdfPage?: (
    pageNumber: number
  ) => Promise<{ objectUrl: string; width: number; height: number }>;
  onApply: (placement: SignaturePlacement) => void;
  onClose: () => void;
}

const MARGIN_MM: Record<MarginOption, number> = {
  none: 0,
  small: 8,
  normal: 15,
};

export const SignaturePlacementModal: React.FC<SignaturePlacementModalProps> = ({
  t,
  signatureDataUrl,
  initialPlacement,
  totalPages,
  scannedPages,
  pageSize = 'a4',
  orientation = 'portrait',
  margin = 'small',
  pageNumbers = false,
  renderPdfPage,
  onApply,
  onClose,
}) => {
  const safeTotal = Math.max(1, totalPages);
  const [placement, setPlacement] = useState<SignaturePlacement>(() => {
    const resolved = resolveSignaturePlacement(initialPlacement);
    return {
      ...resolved,
      pageNumber: Math.max(1, Math.min(safeTotal, resolved.pageNumber)),
    };
  });
  const [sigDims, setSigDims] = useState<{ w: number; h: number }>({ w: 260, h: 100 });
  const [pageDims, setPageDims] = useState<{ w: number; h: number }>({ w: 210, h: 297 });
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [loadingPage, setLoadingPage] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const ownedObjectUrlRef = useRef<string | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    offsetX: number;
    offsetY: number;
    captureEl: HTMLElement | null;
  } | null>(null);

  const previewPageNumber =
    placement.pageTarget === 'first'
      ? 1
      : placement.pageTarget === 'specific'
      ? Math.max(1, Math.min(safeTotal, placement.pageNumber))
      : safeTotal;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.classList.remove('select-none');
    };
  }, [onClose]);

  useEffect(() => {
    let active = true;
    const img = new Image();
    img.onload = () => {
      if (active && img.naturalWidth > 0 && img.naturalHeight > 0) {
        setSigDims({ w: img.naturalWidth, h: img.naturalHeight });
      }
    };
    img.src = signatureDataUrl;
    return () => {
      active = false;
    };
  }, [signatureDataUrl]);

  const renderPdfPageRef = useRef(renderPdfPage);
  renderPdfPageRef.current = renderPdfPage;
  const hasPdfRenderer = Boolean(renderPdfPage);

  useEffect(() => {
    let active = true;

    const releaseOwned = () => {
      if (ownedObjectUrlRef.current) {
        URL.revokeObjectURL(ownedObjectUrlRef.current);
        ownedObjectUrlRef.current = null;
      }
    };

    const renderer = renderPdfPageRef.current;
    if (renderer) {
      setLoadingPage(true);
      renderer(previewPageNumber)
        .then((res) => {
          if (!active) {
            URL.revokeObjectURL(res.objectUrl);
            return;
          }
          releaseOwned();
          ownedObjectUrlRef.current = res.objectUrl;
          setPreviewUrl(res.objectUrl);
          setPageDims({ w: Math.max(1, res.width), h: Math.max(1, res.height) });
        })
        .catch(() => {
          if (active) setPreviewUrl('');
        })
        .finally(() => {
          if (active) setLoadingPage(false);
        });
      return () => {
        active = false;
        releaseOwned();
      };
    }

    const scanned = scannedPages?.[previewPageNumber - 1];
    if (!scanned) {
      setPreviewUrl('');
      return;
    }
    setPreviewUrl(scanned.processedUrl);

    if (pageSize === 'a4') {
      setPageDims(orientation === 'landscape' ? { w: 297, h: 210 } : { w: 210, h: 297 });
    } else if (pageSize === 'letter') {
      setPageDims(orientation === 'landscape' ? { w: 279.4, h: 215.9 } : { w: 215.9, h: 279.4 });
    } else {
      const img = new Image();
      img.onload = () => {
        if (active && img.naturalWidth > 0 && img.naturalHeight > 0) {
          setPageDims({ w: img.naturalWidth, h: img.naturalHeight });
        }
      };
      img.src = scanned.processedUrl;
    }

    return () => {
      active = false;
    };
  }, [hasPdfRenderer, scannedPages, previewPageNumber, pageSize, orientation]);

  const marginUnits = hasPdfRenderer ? 0 : MARGIN_MM[margin];
  const box = computeSignatureBox({
    pageW: pageDims.w,
    pageH: pageDims.h,
    imgW: sigDims.w,
    imgH: sigDims.h,
    placement,
    marginUnits,
    hasPageNumbers: !renderPdfPage && pageNumbers,
  });

  const padPctX = renderPdfPage ? 0 : (marginUnits / pageDims.w) * 100;
  const padPctY = renderPdfPage ? 0 : (marginUnits / pageDims.h) * 100;

  const updateCustomCenter = (normX: number, normY: number) => {
    const next = computeSignatureBox({
      pageW: pageDims.w,
      pageH: pageDims.h,
      imgW: sigDims.w,
      imgH: sigDims.h,
      placement: { ...placement, preset: 'custom', x: normX, y: normY },
      marginUnits,
      hasPageNumbers: !renderPdfPage && pageNumbers,
    });
    setPlacement((prev) => ({
      ...prev,
      preset: 'custom',
      x: next.centerXNorm,
      y: next.centerYNorm,
    }));
  };

  const handleStageDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    e.preventDefault();
    document.body.classList.add('select-none');
    window.getSelection?.()?.removeAllRanges();
    const normX = (e.clientX - rect.left) / rect.width;
    const normY = (e.clientY - rect.top) / rect.height;
    try {
      stage.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    dragRef.current = { pointerId: e.pointerId, offsetX: 0, offsetY: 0, captureEl: stage };
    updateCustomCenter(normX, normY);
  };

  const handleSigDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    e.preventDefault();
    e.stopPropagation();
    document.body.classList.add('select-none');
    window.getSelection?.()?.removeAllRanges();
    const pointerX = (e.clientX - rect.left) / rect.width;
    const pointerY = (e.clientY - rect.top) / rect.height;
    const captureEl = e.currentTarget;
    try {
      captureEl.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    dragRef.current = {
      pointerId: e.pointerId,
      offsetX: box.centerXNorm - pointerX,
      offsetY: box.centerYNorm - pointerY,
      captureEl,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    const stage = stageRef.current;
    if (!drag || drag.pointerId !== e.pointerId || !stage) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const normX = (e.clientX - rect.left) / rect.width + drag.offsetX;
    const normY = (e.clientY - rect.top) / rect.height + drag.offsetY;
    updateCustomCenter(normX, normY);
  };

  const handlePointerEnd = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    document.body.classList.remove('select-none');
    try {
      if (drag.captureEl?.hasPointerCapture?.(e.pointerId)) {
        drag.captureEl.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    dragRef.current = null;
  };

  const presets: Array<{ id: Exclude<SignaturePresetPosition, 'custom'>; label: string }> = [
    { id: 'bottom-left', label: t.pdf.sigPosBottomLeft },
    { id: 'bottom-center', label: t.pdf.sigPosBottomCenter },
    { id: 'bottom-right', label: t.pdf.sigPosBottomRight },
  ];

  const pageTargets: Array<{ id: SignaturePageTarget; label: string }> = [
    { id: 'last', label: t.pdf.sigPageLast },
    { id: 'first', label: t.pdf.sigPageFirst },
    { id: 'all', label: t.pdf.sigPageAll },
    { id: 'specific', label: t.pdf.sigPageSpecific },
  ];

  const sizePct = Math.round(placement.widthRatio * 100);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[94vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {t.pdf.sigPlaceTitle}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t.pdf.sigPlaceHint}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label={t.common.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Interactive Page Preview */}
          <div className="rounded-xl bg-slate-900/95 p-3 sm:p-4 flex items-center justify-center min-h-[280px] sm:min-h-[380px] select-none touch-none">
            {loadingPage ? (
              <div className="flex items-center gap-2 text-sm text-slate-300">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{t.common.processing}</span>
              </div>
            ) : (
              <div
                ref={stageRef}
                onMouseDown={(e) => e.preventDefault()}
                onDragStart={(e) => e.preventDefault()}
                onPointerDown={handleStageDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerEnd}
                onPointerCancel={handlePointerEnd}
                onLostPointerCapture={handlePointerEnd}
                className="relative bg-white shadow-xl overflow-hidden touch-none select-none cursor-crosshair max-w-full"
                style={{
                  aspectRatio: `${pageDims.w} / ${pageDims.h}`,
                  maxWidth: '100%',
                  maxHeight: '380px',
                  width: `min(100%, calc(380px * ${pageDims.w} / ${pageDims.h}))`,
                }}
              >
                {previewUrl && (
                  <div
                    className="w-full h-full flex items-center justify-center pointer-events-none select-none"
                    style={{
                      paddingLeft: `${padPctX}%`,
                      paddingRight: `${padPctX}%`,
                      paddingTop: `${padPctY}%`,
                      paddingBottom: `${padPctY + (!renderPdfPage && pageNumbers ? 2.8 : 0)}%`,
                    }}
                  >
                    <img
                      src={previewUrl}
                      alt={`${t.common.page} ${previewPageNumber}`}
                      draggable={false}
                      className="w-full h-full object-contain block"
                    />
                  </div>
                )}

                {/* Draggable Signature Box */}
                <div
                  onPointerDown={handleSigDown}
                  className="absolute border-2 border-dashed border-[#4C1D95] bg-[#4C1D95]/5 rounded cursor-grab active:cursor-grabbing touch-none flex items-center justify-center shadow-xs"
                  style={{
                    left: `${box.leftPct}%`,
                    top: `${box.topPct}%`,
                    width: `${box.widthPct}%`,
                    height: `${box.heightPct}%`,
                  }}
                >
                  <img
                    src={signatureDataUrl}
                    alt="Signature"
                    draggable={false}
                    className="w-full h-full object-contain block pointer-events-none select-none"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-amber-500/90 pointer-events-none"
                  />
                  <span className="absolute -top-2.5 -right-2.5 w-5 h-5 rounded-full bg-[#4C1D95] text-white flex items-center justify-center shadow pointer-events-none">
                    <Move className="w-2.5 h-2.5" />
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Controls */}
          <div className="space-y-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5">
            {/* Quick Position Presets */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                <span>{t.pdf.sigPositionLabel}</span>
                {placement.preset === 'custom' && (
                  <span className="text-[#4C1D95] dark:text-amber-400 font-semibold">
                    {t.pdf.sigPosCustom}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {presets.map((pr) => (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => setPlacement((prev) => ({ ...prev, preset: pr.id }))}
                    className={`min-h-[38px] px-2.5 rounded-lg text-xs font-semibold border transition-colors ${
                      placement.preset === pr.id
                        ? 'bg-[#4C1D95] text-white border-[#4C1D95]'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {pr.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Size / Scale Slider */}
            <div>
              <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                <label htmlFor="sig-size-slider">{t.pdf.sigSizeLabel}</label>
                <span className="font-mono tabular-nums font-semibold text-[#4C1D95] dark:text-amber-400">
                  {sizePct}%
                </span>
              </div>
              <input
                id="sig-size-slider"
                type="range"
                min={10}
                max={55}
                step={1}
                value={sizePct}
                onChange={(e) =>
                  setPlacement((prev) => ({ ...prev, widthRatio: Number(e.target.value) / 100 }))
                }
                className="w-full accent-[#4C1D95] cursor-pointer"
              />
            </div>

            {/* Target Page Selector */}
            {safeTotal > 1 && (
              <div className="space-y-1.5 pt-1 border-t border-slate-200/80 dark:border-slate-700/80">
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t.pdf.sigTargetPageLabel}
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {pageTargets.map((pt) => (
                    <button
                      key={pt.id}
                      type="button"
                      onClick={() => setPlacement((prev) => ({ ...prev, pageTarget: pt.id }))}
                      className={`min-h-[36px] px-2 rounded-lg text-xs font-semibold border transition-colors ${
                        placement.pageTarget === pt.id
                          ? 'bg-slate-900 text-white border-slate-900 dark:bg-amber-400 dark:text-slate-950 dark:border-amber-400'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {pt.label}
                    </button>
                  ))}
                </div>
                {placement.pageTarget === 'specific' && (
                  <div className="flex items-center gap-2 pt-1">
                    <span className="text-xs text-slate-600 dark:text-slate-300">{t.common.page}:</span>
                    <input
                      type="number"
                      min={1}
                      max={safeTotal}
                      value={placement.pageNumber}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        if (Number.isFinite(n)) {
                          setPlacement((prev) => ({
                            ...prev,
                            pageNumber: Math.max(1, Math.min(safeTotal, Math.round(n))),
                          }));
                        }
                      }}
                      className="w-20 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-sm font-mono text-slate-900 dark:text-white"
                    />
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      / {safeTotal}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => setPlacement({ ...DEFAULT_SIGNATURE_PLACEMENT })}
            className="min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{t.common.reset}</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {t.common.cancel}
            </button>
            <button
              type="button"
              onClick={() => {
                onApply(placement);
                onClose();
              }}
              className="min-h-[42px] px-5 rounded-xl bg-[#4C1D95] text-white text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-[#5B21B6]"
            >
              <Check className="w-4 h-4" />
              <span>{t.common.apply}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
