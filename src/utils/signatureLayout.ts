import { SignaturePlacement } from '../types';

export const DEFAULT_SIGNATURE_PLACEMENT: SignaturePlacement = {
  preset: 'bottom-right',
  x: 0.8,
  y: 0.9,
  widthRatio: 0.25,
  pageTarget: 'last',
  pageNumber: 1,
};

export function resolveSignaturePlacement(
  placement?: Partial<SignaturePlacement> | null
): SignaturePlacement {
  if (!placement) return { ...DEFAULT_SIGNATURE_PLACEMENT };
  const widthRatio = Number.isFinite(placement.widthRatio)
    ? Math.max(0.1, Math.min(0.6, placement.widthRatio!))
    : DEFAULT_SIGNATURE_PLACEMENT.widthRatio;
  const x = Number.isFinite(placement.x)
    ? Math.max(0.02, Math.min(0.98, placement.x!))
    : DEFAULT_SIGNATURE_PLACEMENT.x;
  const y = Number.isFinite(placement.y)
    ? Math.max(0.02, Math.min(0.98, placement.y!))
    : DEFAULT_SIGNATURE_PLACEMENT.y;
  const preset =
    placement.preset === 'bottom-left' ||
    placement.preset === 'bottom-center' ||
    placement.preset === 'bottom-right' ||
    placement.preset === 'custom'
      ? placement.preset
      : 'bottom-right';
  const pageTarget =
    placement.pageTarget === 'first' ||
    placement.pageTarget === 'last' ||
    placement.pageTarget === 'all' ||
    placement.pageTarget === 'specific'
      ? placement.pageTarget
      : 'last';
  const pageNumber =
    typeof placement.pageNumber === 'number' && Number.isFinite(placement.pageNumber)
      ? Math.max(1, Math.round(placement.pageNumber))
      : 1;

  return { preset, x, y, widthRatio, pageTarget, pageNumber };
}

export function shouldPlaceSignatureOnPage(
  pageIndexZeroBased: number,
  totalPages: number,
  rawPlacement?: Partial<SignaturePlacement> | null
): boolean {
  if (totalPages <= 0) return false;
  const p = resolveSignaturePlacement(rawPlacement);
  if (p.pageTarget === 'all') return true;
  if (p.pageTarget === 'first') return pageIndexZeroBased === 0;
  if (p.pageTarget === 'specific') {
    const clampedIndex = Math.max(0, Math.min(totalPages - 1, p.pageNumber - 1));
    return pageIndexZeroBased === clampedIndex;
  }
  return pageIndexZeroBased === totalPages - 1;
}

export interface ComputedSignatureBox {
  left: number;
  top: number;
  width: number;
  height: number;
  centerXNorm: number;
  centerYNorm: number;
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
}

/**
 * Computes distortion-free, non-clipping signature placement coordinates in page units
 * (mm for jsPDF, pt for pdf-lib, or normalized/pixel dimensions for UI previews).
 */
export function computeSignatureBox(params: {
  pageW: number;
  pageH: number;
  imgW: number;
  imgH: number;
  placement?: Partial<SignaturePlacement> | null;
  marginUnits?: number;
  hasPageNumbers?: boolean;
}): ComputedSignatureBox {
  const pageW = Math.max(1, params.pageW);
  const pageH = Math.max(1, params.pageH);
  const ratio =
    params.imgW > 0 && params.imgH > 0 ? Math.max(0.2, Math.min(14, params.imgW / params.imgH)) : 2.6;
  const p = resolveSignaturePlacement(params.placement);
  const margin = Math.max(0, params.marginUnits ?? 0);

  const safeEdgeX = pageW * 0.015;
  const safeEdgeY = pageH * 0.015;
  const maxWidth = Math.max(1, pageW - safeEdgeX * 2);
  const maxHeight = Math.max(1, pageH * 0.42);

  let width = Math.min(maxWidth, pageW * p.widthRatio);
  let height = width / ratio;
  if (height > maxHeight) {
    height = maxHeight;
    width = Math.min(maxWidth, height * ratio);
  }

  const presetPadX = Math.max(pageW * 0.055, margin);
  const footerPad = params.hasPageNumbers ? pageH * 0.032 : 0;
  const presetPadY = Math.max(pageH * 0.042, margin) + footerPad;

  let centerX: number;
  let centerY: number;

  if (p.preset === 'custom') {
    centerX = p.x * pageW;
    centerY = p.y * pageH;
  } else if (p.preset === 'bottom-left') {
    centerX = presetPadX + width / 2;
    centerY = pageH - presetPadY - height / 2;
  } else if (p.preset === 'bottom-center') {
    centerX = pageW / 2;
    centerY = pageH - presetPadY - height / 2;
  } else {
    centerX = pageW - presetPadX - width / 2;
    centerY = pageH - presetPadY - height / 2;
  }

  const left = Math.max(safeEdgeX, Math.min(pageW - width - safeEdgeX, centerX - width / 2));
  const top = Math.max(safeEdgeY, Math.min(pageH - height - safeEdgeY, centerY - height / 2));

  return {
    left,
    top,
    width,
    height,
    centerXNorm: (left + width / 2) / pageW,
    centerYNorm: (top + height / 2) / pageH,
    leftPct: (left / pageW) * 100,
    topPct: (top / pageH) * 100,
    widthPct: (width / pageW) * 100,
    heightPct: (height / pageH) * 100,
  };
}
