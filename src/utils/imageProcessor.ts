import { CropRect, FilterMode, ScannedPage } from '../types';

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

/**
 * 3x3 unsharp mask convolution kernel on RGB channels.
 */
function applyUnsharpMask(data: Uint8ClampedArray, width: number, height: number, amount: number): void {
  if (amount <= 0.01) return;
  const src = new Uint8ClampedArray(data);
  const k = amount;
  for (let y = 1; y < height - 1; y++) {
    const row = y * width * 4;
    const rowUp = (y - 1) * width * 4;
    const rowDn = (y + 1) * width * 4;
    for (let x = 1; x < width - 1; x++) {
      const i = row + x * 4;
      for (let c = 0; c < 3; c++) {
        const blur =
          (src[rowUp + (x - 1) * 4 + c] +
            src[rowUp + x * 4 + c] * 2 +
            src[rowUp + (x + 1) * 4 + c] +
            src[row + (x - 1) * 4 + c] * 2 +
            src[i + c] * 4 +
            src[row + (x + 1) * 4 + c] * 2 +
            src[rowDn + (x - 1) * 4 + c] +
            src[rowDn + x * 4 + c] * 2 +
            src[rowDn + (x + 1) * 4 + c]) /
          16;
        data[i + c] = clampByte(src[i + c] + (src[i + c] - blur) * k);
      }
    }
  }
}

/**
 * Builds a smooth background illumination map by downscaling and upscaling the source canvas.
 */
function getIlluminationMap(canvas: HTMLCanvasElement, radiusFactor: number): Uint8ClampedArray {
  const w = canvas.width;
  const h = canvas.height;
  const sw = Math.max(8, Math.round(w / radiusFactor));
  const sh = Math.max(8, Math.round(h / radiusFactor));

  const small = document.createElement('canvas');
  small.width = sw;
  small.height = sh;
  const sctx = small.getContext('2d')!;
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = 'medium';
  sctx.drawImage(canvas, 0, 0, sw, sh);

  const up = document.createElement('canvas');
  up.width = w;
  up.height = h;
  const uctx = up.getContext('2d')!;
  uctx.imageSmoothingEnabled = true;
  uctx.imageSmoothingQuality = 'high';
  uctx.drawImage(small, 0, 0, w, h);

  const data = uctx.getImageData(0, 0, w, h).data;
  small.width = 0;
  small.height = 0;
  up.width = 0;
  up.height = 0;
  return data;
}

/**
 * Automatic Black & White document filter using Bradley Adaptive Local Thresholding
 * with a summed-area table (integral image) so text stays crisp under uneven shadows.
 */
export function applyAutoProBlackAndWhite(
  sourceCanvas: HTMLCanvasElement,
  options?: {
    windowSize?: number; // Local neighborhood window size (auto-scaled if omitted)
    bias?: number; // Threshold sensitivity (default 0.12; lower captures fainter ink, higher whitens background)
  }
): HTMLCanvasElement {
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;
  if (width <= 0 || height <= 0) return sourceCanvas;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return sourceCanvas;

  const srcCtx = sourceCanvas.getContext('2d');
  if (!srcCtx) return sourceCanvas;

  const srcData = srcCtx.getImageData(0, 0, width, height).data;
  const numPixels = width * height;

  // 1. Convert source image to grayscale (Rec. 601 luminance)
  const gray = new Float32Array(numPixels);
  for (let i = 0, p = 0; i < srcData.length; i += 4, p++) {
    gray[p] = 0.299 * srcData[i] + 0.587 * srcData[i + 1] + 0.114 * srcData[i + 2];
  }

  // 2. Build Integral Image (Summed-Area Table) for O(1) local mean lookups
  const stride = width + 1;
  const integral = new Float64Array(stride * (height + 1));

  for (let y = 1; y <= height; y++) {
    let rowSum = 0;
    const rowOffset = y * stride;
    const prevRowOffset = (y - 1) * stride;
    const grayRowOffset = (y - 1) * width;

    for (let x = 1; x <= width; x++) {
      rowSum += gray[grayRowOffset + (x - 1)];
      integral[rowOffset + x] = integral[prevRowOffset + x] + rowSum;
    }
  }

  // 3. Auto-adjust odd local window size based on image dimensions (capped for consistent preview vs. PDF export)
  const baseWin =
    options?.windowSize ??
    Math.max(15, Math.min(61, Math.round(Math.min(width, height) * 0.025) | 1));
  const halfWin = Math.max(7, Math.floor(baseWin / 2));
  const bias = options?.bias ?? 0.12;

  const outImageData = outCtx.createImageData(width, height);
  const dstData = outImageData.data;

  for (let y = 0; y < height; y++) {
    const y1 = Math.max(0, y - halfWin);
    const y2 = Math.min(height - 1, y + halfWin);
    const areaY1 = y1 * stride;
    const areaY2 = (y2 + 1) * stride;

    for (let x = 0; x < width; x++) {
      const x1 = Math.max(0, x - halfWin);
      const x2 = Math.min(width - 1, x + halfWin);

      const area = (x2 - x1 + 1) * (y2 - y1 + 1);
      const sum =
        integral[areaY2 + (x2 + 1)] -
        integral[areaY1 + (x2 + 1)] -
        integral[areaY2 + x1] +
        integral[areaY1 + x1];

      const localMean = sum / area;
      const idx = y * width + x;
      const finalVal = gray[idx] < localMean * (1 - bias) ? 0 : 255;

      const outIdx = idx * 4;
      dstData[outIdx] = finalVal;
      dstData[outIdx + 1] = finalVal;
      dstData[outIdx + 2] = finalVal;
      dstData[outIdx + 3] = 255;
    }
  }

  outCtx.putImageData(outImageData, 0, 0);
  return outCanvas;
}

/**
 * Renders the rotated + tilted base image (before crop) onto a canvas for the interactive cropper.
 */
export async function renderRotatedCanvas(
  originalUrl: string,
  rotation: number,
  tilt: number,
  maxDim = 1400
): Promise<HTMLCanvasElement> {
  const img = await loadImage(originalUrl);
  if (!img.naturalWidth || !img.naturalHeight) {
    throw new Error('Image has invalid dimensions');
  }
  const rad90 = (((rotation % 360) + 360) % 360) * (Math.PI / 180);
  const isSwapped = Math.abs(Math.round(Math.sin(rad90))) === 1;

  const baseW = isSwapped ? img.naturalHeight : img.naturalWidth;
  const baseH = isSwapped ? img.naturalWidth : img.naturalHeight;

  const scale = Math.min(1, maxDim / Math.max(baseW, baseH));
  const cw = Math.max(1, Math.round(baseW * scale));
  const ch = Math.max(1, Math.round(baseH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, cw, ch);

  const totalRad = rad90 + (tilt * Math.PI) / 180;
  ctx.translate(cw / 2, ch / 2);
  ctx.rotate(totalRad);
  const drawW = img.naturalWidth * scale;
  const drawH = img.naturalHeight * scale;
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);

  return canvas;
}

export const ALL_FILTER_MODES: readonly FilterMode[] = [
  'original',
  'magic',
  'bw',
  'crisp',
  'grayscale',
  'vivid',
] as const;

export function normalizeFilterMode(mode: string | undefined): FilterMode {
  if (mode === 'magic' || mode === 'bw' || mode === 'crisp' || mode === 'grayscale' || mode === 'vivid') {
    return mode;
  }
  if (mode === 'xerox') return 'bw';
  if (mode === 'deblur') return 'crisp';
  return 'original';
}

interface EnhancementParams {
  filter: FilterMode;
  bwSensitivity?: number;
  brightness?: number;
  contrast?: number;
  sharpness?: number;
}

/**
 * Applies the selected scanner filter and fine adjustment sliders directly onto a canvas in-place.
 */
function applyEnhancementsToCanvas(canvas: HTMLCanvasElement, params: EnhancementParams): void {
  const sw = canvas.width;
  const sh = canvas.height;
  if (sw <= 0 || sh <= 0) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const filter = normalizeFilterMode(params.filter);
  const bwSensitivity = Math.max(0, Math.min(100, params.bwSensitivity ?? 50));
  const brightness = Math.max(-50, Math.min(50, params.brightness ?? 0));
  const contrast = Math.max(-50, Math.min(50, params.contrast ?? 0));
  const sharpness = Math.max(0, Math.min(100, params.sharpness ?? 0));

  const needsPixelPass = filter !== 'original' || brightness !== 0 || contrast !== 0 || sharpness > 0;
  if (!needsPixelPass) return;

  if (filter === 'bw') {
    // Pre-sharpen grayscale edges before adaptive thresholding so blurred strokes stay distinct
    if (sharpness > 0) {
      const preImage = ctx.getImageData(0, 0, sw, sh);
      applyUnsharpMask(preImage.data, sw, sh, (sharpness / 100) * 1.9);
      ctx.putImageData(preImage, 0, 0);
    }
    // Map Text Boldness / Sensitivity (0 = cleaner paper, 50 = balanced 0.12 bias, 100 = bolder faint ink)
    const baseBias = 0.2 - (bwSensitivity / 100) * 0.155;
    const adjustedBias = baseBias + (brightness / 50) * 0.045 - (contrast / 50) * 0.025;
    const bias = Math.max(0.03, Math.min(0.28, adjustedBias));
    const bwCanvas = applyAutoProBlackAndWhite(canvas, { bias });
    ctx.drawImage(bwCanvas, 0, 0);
    if (bwCanvas !== canvas) {
      bwCanvas.width = 0;
      bwCanvas.height = 0;
    }
    return;
  }

  let bgData: Uint8ClampedArray | null = null;
  if (filter === 'magic') {
    bgData = getIlluminationMap(canvas, Math.max(16, Math.round(Math.min(sw, sh) / 13)));
  } else if (filter === 'crisp') {
    bgData = getIlluminationMap(canvas, Math.max(12, Math.round(Math.min(sw, sh) / 20)));
  }

  const imageData = ctx.getImageData(0, 0, sw, sh);
  const d = imageData.data;

  if (filter === 'magic' && bgData) {
    // Brightens yellow/shadowed paper smoothly to crisp white while preserving ink & stamp colors
    for (let i = 0; i < d.length; i += 4) {
      for (let c = 0; c < 3; c++) {
        const bg = Math.max(42, bgData[i + c]);
        const norm = (d[i + c] / bg) * 244;
        let outVal: number;
        if (norm >= 224) {
          outVal = 255;
        } else if (norm >= 202) {
          // Soft highlight shoulder prevents erasing faint colored pen strokes
          const t = (norm - 202) / 22;
          const base = ((norm - 18) / 206) * 238;
          outVal = base + (255 - base) * (t * t);
        } else {
          outVal = ((norm - 18) / 206) * 238;
        }
        d[i + c] = clampByte(outVal);
      }
    }
  } else if (filter === 'crisp' && bgData) {
    // Balances uneven lighting and boosts local micro-contrast for document legibility without neon fringes
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const localLum = Math.max(32, 0.299 * bgData[i] + 0.587 * bgData[i + 1] + 0.114 * bgData[i + 2]);
      const leveledLum = Math.min(255, (lum / localLum) * 232);
      const baseLum = lum * 0.48 + leveledLum * 0.52;
      const delta = lum - localLum;
      const boostedLum = clampByte(baseLum + delta * 1.45);
      const ratio = lum > 2 ? Math.min(2.2, boostedLum / lum) : 1;
      d[i] = clampByte(r * ratio);
      d[i + 1] = clampByte(g * ratio);
      d[i + 2] = clampByte(b * ratio);
    }
  } else if (filter === 'grayscale') {
    // Clean Rec. 601 grayscale with gentle highlight-safe tonal stretch
    const hist = new Uint32Array(256);
    const totalPixels = sw * sh;
    const step = Math.max(1, Math.floor(totalPixels / 25000));
    let sampled = 0;
    for (let p = 0; p < totalPixels; p += step) {
      const i = p * 4;
      const l = clampByte(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
      hist[l]++;
      sampled++;
    }
    const lowCut = Math.max(1, Math.floor(sampled * 0.01));
    const highCut = Math.max(1, Math.floor(sampled * 0.99));
    let acc = 0;
    let pLow = 0;
    let pHigh = 255;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= lowCut) {
        pLow = v;
        break;
      }
    }
    acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= highCut) {
        pHigh = v;
        break;
      }
    }
    const spread = pHigh - pLow;
    const blend = spread > 24 ? 0.58 : 0;

    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const stretched = spread > 24 ? ((lum - pLow) / spread) * 242 + 8 : lum;
      const val = clampByte(lum * (1 - blend) + stretched * blend);
      d[i] = val;
      d[i + 1] = val;
      d[i + 2] = val;
    }
  } else if (filter === 'vivid') {
    // Gentle highlight-safe S-curve contrast and natural vibrance boost for photos & ID cards
    for (let i = 0; i < d.length; i += 4) {
      let r = d[i] / 255;
      let g = d[i + 1] / 255;
      let b = d[i + 2] / 255;

      // Soft midtone contrast curve that protects upper highlights from clipping
      const curve = (x: number) => {
        const s = x * x * (3 - 2 * x);
        const mixed = x * 0.72 + s * 0.28;
        return x > 0.84 ? x * 0.65 + mixed * 0.35 : mixed;
      };
      r = curve(r);
      g = curve(g);
      b = curve(b);

      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      // Reduce saturation boost near bright highlights and already vivid colors
      const highlightGuard = lum > 0.85 ? (1 - lum) / 0.15 : 1;
      const satBoost = 1 + 0.28 * (1 - sat * 0.55) * Math.max(0, highlightGuard);

      d[i] = clampByte((lum + (r - lum) * satBoost) * 255);
      d[i + 1] = clampByte((lum + (g - lum) * satBoost) * 255);
      d[i + 2] = clampByte((lum + (b - lum) * satBoost) * 255);
    }
  }

  // User fine brightness & contrast sliders
  if (brightness !== 0 || contrast !== 0) {
    const bOffset = brightness * 2.1;
    const cVal = contrast * 2.0;
    const factor = (259 * (cVal + 255)) / (255 * (259 - cVal));
    for (let i = 0; i < d.length; i += 4) {
      d[i] = clampByte(factor * (d[i] - 128) + 128 + bOffset);
      d[i + 1] = clampByte(factor * (d[i + 1] - 128) + 128 + bOffset);
      d[i + 2] = clampByte(factor * (d[i + 2] - 128) + 128 + bOffset);
    }
  }

  // Unsharp mask convolution kernel
  const baseSharp =
    filter === 'crisp' ? 1.65 : filter === 'magic' ? 0.65 : filter === 'vivid' ? 0.35 : filter === 'grayscale' ? 0.25 : 0;
  const totalSharp = baseSharp + (sharpness / 100) * 1.9;
  if (totalSharp > 0) {
    applyUnsharpMask(d, sw, sh, totalSharp);
  }

  ctx.putImageData(imageData, 0, 0);
}

async function renderCroppedBaseCanvas(page: ScannedPage, maxDim: number): Promise<HTMLCanvasElement> {
  const rotCanvas = await renderRotatedCanvas(page.originalUrl, page.rotation, page.tilt, maxDim);

  const cropX = Number.isFinite(page.crop?.x) ? page.crop.x : 0;
  const cropY = Number.isFinite(page.crop?.y) ? page.crop.y : 0;
  const cropW = Number.isFinite(page.crop?.w) ? page.crop.w : 1;
  const cropH = Number.isFinite(page.crop?.h) ? page.crop.h : 1;

  const sx = Math.max(0, Math.min(rotCanvas.width - 1, Math.round(cropX * rotCanvas.width)));
  const sy = Math.max(0, Math.min(rotCanvas.height - 1, Math.round(cropY * rotCanvas.height)));
  const sw = Math.max(1, Math.min(rotCanvas.width - sx, Math.round(cropW * rotCanvas.width)));
  const sh = Math.max(1, Math.min(rotCanvas.height - sy, Math.round(cropH * rotCanvas.height)));

  const out = document.createElement('canvas');
  out.width = sw;
  out.height = sh;
  const ctx = out.getContext('2d');
  if (!ctx) return rotCanvas;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sw, sh);
  ctx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
  rotCanvas.width = 0;
  rotCanvas.height = 0;
  return out;
}

/**
 * Generates compact real-time thumbnail data URLs for all 6 filters from a single decoded base crop.
 */
export async function generateFilterPreviews(
  page: ScannedPage,
  maxDim = 168
): Promise<Record<FilterMode, string>> {
  const base = await renderCroppedBaseCanvas(page, maxDim);
  const result = {} as Record<FilterMode, string>;

  try {
    for (const mode of ALL_FILTER_MODES) {
      const copy = document.createElement('canvas');
      copy.width = base.width;
      copy.height = base.height;
      try {
        const cctx = copy.getContext('2d');
        if (cctx) {
          cctx.drawImage(base, 0, 0);
          applyEnhancementsToCanvas(copy, {
            filter: mode,
            bwSensitivity: mode === 'bw' ? page.bwSensitivity ?? 50 : 50,
          });
          result[mode] = copy.toDataURL('image/jpeg', 0.78);
        } else {
          result[mode] = page.originalUrl;
        }
      } finally {
        copy.width = 0;
        copy.height = 0;
      }
    }
  } finally {
    base.width = 0;
    base.height = 0;
  }

  return result;
}

/**
 * Full non-destructive processing pipeline for a scanned page:
 * rotate + tilt -> crop -> scanner filter -> brightness/contrast/sharpness -> privacy redactions.
 */
export async function renderPageToCanvas(
  page: ScannedPage,
  options?: { maxDim?: number; skipEnhancements?: boolean; skipRedactions?: boolean }
): Promise<HTMLCanvasElement> {
  const maxDim = options?.maxDim ?? 1600;
  const out = await renderCroppedBaseCanvas(page, maxDim);
  const sw = out.width;
  const sh = out.height;
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  if (!options?.skipEnhancements) {
    applyEnhancementsToCanvas(out, {
      filter: page.filter,
      bwSensitivity: page.bwSensitivity,
      brightness: page.brightness,
      contrast: page.contrast,
      sharpness: page.sharpness,
    });
  }

  // Irreversible privacy redaction / pixel blur rectangles
  if (!options?.skipRedactions && page.redactions.length > 0) {
    for (const box of page.redactions) {
      const rx = Math.max(0, Math.floor(box.x * sw));
      const ry = Math.max(0, Math.floor(box.y * sh));
      const rw = Math.max(1, Math.min(sw - rx, Math.ceil(box.w * sw)));
      const rh = Math.max(1, Math.min(sh - ry, Math.ceil(box.h * sh)));

      if (box.mode === 'black') {
        ctx.fillStyle = '#000000';
        ctx.fillRect(rx, ry, rw, rh);
      } else {
        const block = Math.max(10, Math.round(Math.min(sw, sh) / 55));
        const region = ctx.getImageData(rx, ry, rw, rh);
        const rd = region.data;
        for (let by = 0; by < rh; by += block) {
          for (let bx = 0; bx < rw; bx += block) {
            let r = 0;
            let g = 0;
            let b = 0;
            let count = 0;
            const maxY = Math.min(rh, by + block);
            const maxX = Math.min(rw, bx + block);
            for (let y = by; y < maxY; y++) {
              for (let x = bx; x < maxX; x++) {
                const idx = (y * rw + x) * 4;
                r += rd[idx];
                g += rd[idx + 1];
                b += rd[idx + 2];
                count++;
              }
            }
            const ar = (r / count) | 0;
            const ag = (g / count) | 0;
            const ab = (b / count) | 0;
            for (let y = by; y < maxY; y++) {
              for (let x = bx; x < maxX; x++) {
                const idx = (y * rw + x) * 4;
                rd[idx] = ar;
                rd[idx + 1] = ag;
                rd[idx + 2] = ab;
              }
            }
          }
        }
        ctx.putImageData(region, rx, ry);
      }
    }
  }

  return out;
}

export async function renderPageToDataUrl(
  page: ScannedPage,
  maxDim = 1200,
  quality = 0.88
): Promise<string> {
  const canvas = await renderPageToCanvas(page, { maxDim });
  try {
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

/**
 * Downscales raw uploaded camera image slightly if gigantic (>2400px) to keep mobile memory fast and safe.
 */
export async function normalizeUploadedImage(dataUrl: string, maxDim = 2200): Promise<string> {
  const img = await loadImage(dataUrl);
  const maxSide = Math.max(img.naturalWidth, img.naturalHeight);
  if (maxSide <= maxDim) return dataUrl;
  const scale = maxDim / maxSide;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  try {
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.92);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, radius);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Generates a single print-ready A4 portrait canvas containing ID card Front & Back neatly centered.
 */
export async function composeIdCardA4Canvas(
  frontUrl: string,
  backUrl: string,
  includeCutGuide = true
): Promise<HTMLCanvasElement> {
  const [front, back] = await Promise.all([loadImage(frontUrl), loadImage(backUrl)]);
  // A4 at ~200 DPI
  const W = 1654;
  const H = 2339;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // Comfortable print size matching real CR80 aspect ratio (85.6 x 54 mm -> scaled generously to ~105mm wide for readability)
  const cardW = Math.round(W * 0.56);
  const cardH = Math.round(cardW * (54 / 85.6));
  const x = Math.round((W - cardW) / 2);
  const gap = 150;
  const topY = Math.round((H - (cardH * 2 + gap)) / 2);
  const botY = topY + cardH + gap;

  const drawCard = (img: HTMLImageElement, y: number, label: string) => {
    ctx.fillStyle = '#64748b';
    ctx.font = '600 28px "Noto Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, W / 2, y - 22);

    ctx.save();
    drawRoundedRectPath(ctx, x, y, cardW, cardH, 18);
    ctx.clip();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x, y, cardW, cardH);

    const imgRatio = img.naturalWidth / img.naturalHeight;
    const boxRatio = cardW / cardH;
    let dw = cardW;
    let dh = cardH;
    let dx = x;
    let dy = y;
    if (imgRatio > boxRatio) {
      dh = cardW / imgRatio;
      dy = y + (cardH - dh) / 2;
    } else {
      dw = cardH * imgRatio;
      dx = x + (cardW - dw) / 2;
    }
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.restore();

    if (includeCutGuide) {
      ctx.save();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 10]);
      drawRoundedRectPath(ctx, x - 6, y - 6, cardW + 12, cardH + 12, 22);
      ctx.stroke();
      ctx.restore();
    }
  };

  drawCard(front, topY, 'FRONT');
  drawCard(back, botY, 'BACK');

  return canvas;
}

export type ExamPresetId = 'passport' | 'signature';

export interface ExamPresetConfig {
  id: ExamPresetId;
  widthCm: number;
  heightCm: number;
  widthPx: number;
  heightPx: number;
  maxKb: number;
  fileSuffix: string;
}

export const EXAM_PRESETS: Record<ExamPresetId, ExamPresetConfig> = {
  passport: {
    id: 'passport',
    widthCm: 3.5,
    heightCm: 4.5,
    widthPx: 413, // 3.5cm at 300 DPI
    heightPx: 531, // 4.5cm at 300 DPI
    maxKb: 50,
    fileSuffix: 'Passport_Photo_3.5x4.5cm_under50KB',
  },
  signature: {
    id: 'signature',
    widthCm: 3.5,
    heightCm: 1.5,
    widthPx: 413, // 3.5cm at 300 DPI
    heightPx: 177, // 1.5cm at 300 DPI
    maxKb: 20,
    fileSuffix: 'Signature_3.5x1.5cm_under20KB',
  },
};

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode JPEG'));
      },
      'image/jpeg',
      quality
    );
  });
}

function findInkBounds(img: HTMLImageElement): { x: number; y: number; w: number; h: number } {
  const probeMax = 600;
  const scale = Math.min(1, probeMax / Math.max(img.naturalWidth, img.naturalHeight));
  const pw = Math.max(1, Math.round(img.naturalWidth * scale));
  const ph = Math.max(1, Math.round(img.naturalHeight * scale));
  const c = document.createElement('canvas');
  c.width = pw;
  c.height = ph;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, pw, ph);
  ctx.drawImage(img, 0, 0, pw, ph);
  const d = ctx.getImageData(0, 0, pw, ph).data;
  c.width = 0;
  c.height = 0;

  let minX = pw;
  let minY = ph;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < ph; y++) {
    for (let x = 0; x < pw; x++) {
      const i = (y * pw + x) * 4;
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (lum < 232) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  // Fallback to full image if almost blank or filled edge-to-edge (e.g. dark photo background)
  if (maxX <= minX + 4 || maxY <= minY + 4) {
    return { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
  }
  const boxAreaRatio = ((maxX - minX) * (maxY - minY)) / (pw * ph);
  if (boxAreaRatio > 0.94) {
    return { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
  }

  return {
    x: Math.floor(minX / scale),
    y: Math.floor(minY / scale),
    w: Math.ceil((maxX - minX + 1) / scale),
    h: Math.ceil((maxY - minY + 1) / scale),
  };
}

function drawExamCanvas(
  img: HTMLImageElement,
  preset: ExamPresetConfig,
  targetW: number,
  targetH: number
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (preset.id === 'passport') {
    // Center-cover crop with slight upper bias so hair and forehead remain framed
    const srcRatio = img.naturalWidth / img.naturalHeight;
    const dstRatio = targetW / targetH;
    let sx = 0;
    let sy = 0;
    let sw = img.naturalWidth;
    let sh = img.naturalHeight;
    if (srcRatio > dstRatio) {
      sw = img.naturalHeight * dstRatio;
      sx = (img.naturalWidth - sw) / 2;
    } else {
      sh = img.naturalWidth / dstRatio;
      sy = (img.naturalHeight - sh) * 0.28;
    }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
  } else {
    // Trim excess near-white border around ink strokes and fit centered with subtle padding
    const bounds = findInkBounds(img);
    const padX = targetW * 0.06;
    const padY = targetH * 0.1;
    const availW = targetW - padX * 2;
    const availH = targetH - padY * 2;
    const inkRatio = bounds.w / bounds.h;
    const boxRatio = availW / availH;
    let dw = availW;
    let dh = availH;
    if (inkRatio > boxRatio) {
      dh = availW / inkRatio;
    } else {
      dw = availH * inkRatio;
    }
    const dx = (targetW - dw) / 2;
    const dy = (targetH - dh) / 2;
    ctx.drawImage(img, bounds.x, bounds.y, bounds.w, bounds.h, dx, dy, dw, dh);
  }

  return canvas;
}

/**
 * Auto-crops and resizes a photo or signature to official govt exam preset dimensions,
 * compressing via binary search over JPEG quality so output is strictly below maxKb.
 */
export async function resizeForExamPreset(
  imageDataUrl: string,
  presetId: ExamPresetId
): Promise<{ blob: Blob; previewUrl: string; width: number; height: number }> {
  const preset = EXAM_PRESETS[presetId];
  const maxBytes = preset.maxKb * 1024 - 128; // safety buffer strictly under limit
  const img = await loadImage(imageDataUrl);
  const scaleSteps = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4];

  let fallbackBlob: Blob | null = null;
  let fallbackW = preset.widthPx;
  let fallbackH = preset.heightPx;

  for (const factor of scaleSteps) {
    const w = Math.max(80, Math.round(preset.widthPx * factor));
    const h = Math.max(40, Math.round(preset.heightPx * factor));
    const canvas = drawExamCanvas(img, preset, w, h);

    try {
      const minBlob = await canvasToJpegBlob(canvas, 0.05);
      fallbackBlob = minBlob;
      fallbackW = w;
      fallbackH = h;

      if (minBlob.size > maxBytes) {
        continue;
      }

      let low = 0.05;
      let high = 0.96;
      let bestBlob = minBlob;

      for (let i = 0; i < 8; i++) {
        const mid = (low + high) / 2;
        const candidate = await canvasToJpegBlob(canvas, mid);
        if (candidate.size <= maxBytes) {
          bestBlob = candidate;
          low = mid;
        } else {
          high = mid;
        }
      }

      const previewUrl = URL.createObjectURL(bestBlob);
      return { blob: bestBlob, previewUrl, width: w, height: h };
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  }

  const finalBlob = fallbackBlob!;
  return {
    blob: finalBlob,
    previewUrl: URL.createObjectURL(finalBlob),
    width: fallbackW,
    height: fallbackH,
  };
}

export type SignatureInkTone = 'original' | 'black' | 'blue';

export interface SignatureExtractOptions {
  /** 0..100 slider value (default 55). Higher preserves fainter ink and makes strokes darker/bolder. */
  inkDarkness?: number;
  /** Output ink color tint: keep natural boosted pen color, crisp black, or royal blue. */
  inkTone?: SignatureInkTone;
  /** Optional normalized (0..1) source crop region to isolate the signature before processing. */
  crop?: CropRect;
  /** Suppress straight thin notebook/ruled lines, underlines, and rectangular border frames. */
  removeRuledLines?: boolean;
}

function separableBlur5(src: Float32Array, width: number, height: number): Float32Array {
  const temp = new Float32Array(src.length);
  const dst = new Float32Array(src.length);
  const lastX = width - 1;
  const lastY = height - 1;

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const x0 = x > 1 ? x - 2 : 0;
      const x1 = x > 0 ? x - 1 : 0;
      const x3 = x < lastX ? x + 1 : lastX;
      const x4 = x + 1 < lastX ? x + 2 : lastX;
      temp[row + x] =
        (src[row + x0] + 4 * src[row + x1] + 6 * src[row + x] + 4 * src[row + x3] + src[row + x4]) *
        0.0625;
    }
  }

  for (let y = 0; y < height; y++) {
    const y0 = (y > 1 ? y - 2 : 0) * width;
    const y1 = (y > 0 ? y - 1 : 0) * width;
    const y2 = y * width;
    const y3 = (y < lastY ? y + 1 : lastY) * width;
    const y4 = (y + 1 < lastY ? y + 2 : lastY) * width;
    for (let x = 0; x < width; x++) {
      dst[y2 + x] =
        (temp[y0 + x] + 4 * temp[y1 + x] + 6 * temp[y2 + x] + 4 * temp[y3 + x] + temp[y4 + x]) *
        0.0625;
    }
  }

  return dst;
}

/**
 * Tightly auto-trims transparent outer margins from a drawn signature canvas with balanced padding.
 */
export function trimTransparentCanvas(source: HTMLCanvasElement, pad = 18): HTMLCanvasElement {
  const width = source.width;
  const height = source.height;
  if (width <= 0 || height <= 0) return source;
  const ctx = source.getContext('2d');
  if (!ctx) return source;

  const { data } = ctx.getImageData(0, 0, width, height);
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if (data[(row + x) * 4 + 3] > 16) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    const copy = document.createElement('canvas');
    copy.width = width;
    copy.height = height;
    const cctx = copy.getContext('2d');
    if (cctx) cctx.drawImage(source, 0, 0);
    return copy;
  }

  const cropX = Math.max(0, minX - pad);
  const cropY = Math.max(0, minY - pad);
  const cropW = Math.min(width - cropX, maxX - minX + 1 + pad * 2);
  const cropH = Math.min(height - cropY, maxY - minY + 1 + pad * 2);

  const out = document.createElement('canvas');
  out.width = Math.max(1, cropW);
  out.height = Math.max(1, cropH);
  const outCtx = out.getContext('2d');
  if (outCtx) {
    outCtx.drawImage(source, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
  }
  return out;
}

/**
 * High-resolution handwritten signature extractor:
 * 1. Keeps sharp detail (up to 2200px) and smoothly upscales tight/zoomed crops before sharpening.
 * 2. Flattens uneven paper lighting/shadows via integral-image local background estimation.
 * 3. Sharpens faint or slightly blurry ink strokes using a multi-tap unsharp mask.
 * 4. Produces smooth anti-aliased transparent PNG output with speckle cleanup and auto-trimmed margins.
 */
export function extractCleanSignatureCanvas(
  imageSource: HTMLImageElement | HTMLCanvasElement,
  inkDarknessOrOptions: number | SignatureExtractOptions = 55
): HTMLCanvasElement {
  const fullW =
    imageSource instanceof HTMLCanvasElement ? imageSource.width : imageSource.naturalWidth;
  const fullH =
    imageSource instanceof HTMLCanvasElement ? imageSource.height : imageSource.naturalHeight;

  if (fullW <= 0 || fullH <= 0) {
    const empty = document.createElement('canvas');
    empty.width = 1;
    empty.height = 1;
    return empty;
  }

  const opts: SignatureExtractOptions =
    typeof inkDarknessOrOptions === 'number'
      ? {
          inkDarkness:
            inkDarknessOrOptions > 100
              ? Math.max(0, Math.min(100, Math.round(((inkDarknessOrOptions - 90) / 135) * 100)))
              : inkDarknessOrOptions,
        }
      : inkDarknessOrOptions;

  const strength = Math.max(0, Math.min(100, opts.inkDarkness ?? 55));
  const inkTone: SignatureInkTone = opts.inkTone ?? 'original';
  const removeRuledLines = Boolean(opts.removeRuledLines);

  // Resolve optional normalized crop region in full native source coordinates first
  const rawCrop = opts.crop;
  const sx = rawCrop ? Math.max(0, Math.min(fullW - 2, Math.floor(rawCrop.x * fullW))) : 0;
  const sy = rawCrop ? Math.max(0, Math.min(fullH - 2, Math.floor(rawCrop.y * fullH))) : 0;
  const sw = rawCrop
    ? Math.max(2, Math.min(fullW - sx, Math.ceil(rawCrop.w * fullW)))
    : fullW;
  const sh = rawCrop
    ? Math.max(2, Math.min(fullH - sy, Math.ceil(rawCrop.h * fullH)))
    : fullH;

  // Preserve high resolution for full shots, and smoothly upscale tight/zoomed low-res crops
  const maxSide = Math.max(sw, sh);
  const maxWorkDim = 2200;
  let scale = 1;
  let wasUpscaled = false;
  if (maxSide > maxWorkDim) {
    scale = maxWorkDim / maxSide;
  } else if (maxSide < 1000) {
    scale = Math.min(2.4, 1300 / maxSide);
    wasUpscaled = scale > 1.15;
  }

  const width = Math.max(1, Math.round(sw * scale));
  const height = Math.max(1, Math.round(sh * scale));
  const totalPixels = width * height;

  const workCanvas = document.createElement('canvas');
  workCanvas.width = width;
  workCanvas.height = height;
  const ctx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return workCanvas;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(imageSource, sx, sy, sw, sh, 0, 0, width, height);

  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  const luma = new Float32Array(totalPixels);
  const sat = new Float32Array(totalPixels);
  const hist = new Uint32Array(256);

  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const a = data[idx + 3];
    const blend = a / 255;
    const br = r * blend + 255 * (1 - blend);
    const bg = g * blend + 255 * (1 - blend);
    const bb = b * blend + 255 * (1 - blend);
    const yVal = 0.299 * br + 0.587 * bg + 0.114 * bb;
    luma[i] = yVal;
    const maxC = br > bg ? (br > bb ? br : bb) : bg > bb ? bg : bb;
    const minC = br < bg ? (br < bb ? br : bb) : bg < bb ? bg : bb;
    sat[i] = maxC - minC;
    hist[Math.max(0, Math.min(255, yVal | 0))]++;
  }

  // Estimate global paper highlight brightness (~82nd percentile) to anchor wide dark strokes
  let cumulative = 0;
  const targetRank = totalPixels * 0.82;
  let globalPaper = 240;
  for (let v = 0; v < 256; v++) {
    cumulative += hist[v];
    if (cumulative >= targetRank) {
      globalPaper = Math.max(95, v);
      break;
    }
  }

  // Build summed-area table for fast O(W*H) local paper shadow estimation
  const stride = width + 1;
  const integral = new Float64Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    const srcRow = y * width;
    const dstRow = (y + 1) * stride;
    const prevRow = y * stride;
    for (let x = 0; x < width; x++) {
      rowSum += luma[srcRow + x];
      integral[dstRow + x + 1] = integral[prevRow + x + 1] + rowSum;
    }
  }

  const radius = Math.max(18, Math.min(72, Math.round(Math.min(width, height) * 0.055)));
  const norm = new Float32Array(totalPixels);
  const bgFloor = globalPaper * 0.72;

  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(height, y + radius + 1);
    const r0 = y0 * stride;
    const r1 = y1 * stride;
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width, x + radius + 1);
      const area = (x1 - x0) * (y1 - y0);
      const localMean = (integral[r1 + x1] - integral[r1 + x0] - integral[r0 + x1] + integral[r0 + x0]) / area;
      const localBg = Math.max(45, localMean, bgFloor);
      const flat = (luma[rowOff + x] / localBg) * 255;
      norm[rowOff + x] = flat > 255 ? 255 : flat < 0 ? 0 : flat;
    }
  }

  // Edge sharpening (unsharp mask) to tighten blurry or slightly out-of-focus pen strokes
  let blurred = separableBlur5(norm, width, height);
  if (wasUpscaled) {
    blurred = separableBlur5(blurred, width, height);
  }
  const sharpAmount = wasUpscaled ? 1.9 : 1.45;
  const cutoff = 186 + (strength / 100) * 56; // 186 (strict clean) .. 242 (capture very faint ink)
  const softness = 18 + (strength / 100) * 14;
  const darknessBoost = 0.58 + (strength / 100) * 0.34;
  const alphaMap = new Uint8Array(totalPixels);

  for (let i = 0; i < totalPixels; i++) {
    const rawSharp = norm[i] + sharpAmount * (norm[i] - blurred[i]);
    const sharpVal = rawSharp > 255 ? 255 : rawSharp < 0 ? 0 : rawSharp;
    // Slight chromatic boost so faint blue/purple ballpoint strokes stay continuous
    const chromaAssist = sat[i] > 20 && norm[i] < 246 ? Math.min(20, (sat[i] - 20) * 0.45) : 0;
    const diff = cutoff - (sharpVal - chromaAssist);

    if (diff > 0) {
      const t = Math.min(1, diff / softness);
      const smooth = t * t * (3 - 2 * t);
      const rawAlpha = Math.min(255, Math.round(smooth * 255));
      // Snap ultra-faint residual haze strictly to 100% transparent so paper leaves zero ghosting
      if (rawAlpha < 22) {
        const idx = i * 4;
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 0;
        continue;
      }
      const alpha = rawAlpha > 228 ? 255 : rawAlpha;
      alphaMap[i] = alpha;

      const idx = i * 4;
      if (inkTone === 'black') {
        data[idx] = 11;
        data[idx + 1] = 17;
        data[idx + 2] = 32;
      } else if (inkTone === 'blue') {
        data[idx] = 20;
        data[idx + 1] = 58;
        data[idx + 2] = 162;
      } else {
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const isColoredInk = maxC - minC > 18;
        const factor = Math.max(0.08, 1 - smooth * darknessBoost);
        if (isColoredInk) {
          // Deepen natural pen hue while keeping it vibrant rather than muddy gray
          const mean = (r + g + b) / 3;
          data[idx] = Math.max(0, Math.min(255, Math.round((mean + (r - mean) * 1.45) * factor)));
          data[idx + 1] = Math.max(0, Math.min(255, Math.round((mean + (g - mean) * 1.45) * factor)));
          data[idx + 2] = Math.max(0, Math.min(255, Math.round((mean + (b - mean) * 1.45) * factor)));
        } else {
          const gray = Math.max(10, Math.round(luma[i] * factor * 0.65));
          data[idx] = gray;
          data[idx + 1] = gray;
          data[idx + 2] = Math.min(255, gray + 8);
        }
      }
      data[idx + 3] = alpha;
    } else {
      const idx = i * 4;
      data[idx] = 0;
      data[idx + 1] = 0;
      data[idx + 2] = 0;
      data[idx + 3] = 0;
    }
  }

  // Optional removal of straight thin notebook/ruled lines, underlines, and rectangular border bars
  if (removeRuledLines && width > 40 && height > 24) {
    const hThreshold = Math.round(width * 0.52);
    const maxLineHalfThick = Math.max(2, Math.min(7, Math.round(Math.min(width, height) * 0.012)));
    const hCandidate = new Uint8Array(height);
    for (let y = 0; y < height; y++) {
      const rowOff = y * width;
      let count = 0;
      for (let x = 0; x < width; x++) {
        if (alphaMap[rowOff + x] > 42) count++;
      }
      if (count >= hThreshold) hCandidate[y] = 1;
    }
    for (let y = 0; y < height; y++) {
      if (!hCandidate[y]) continue;
      const rowOff = y * width;
      const aboveY = Math.max(0, y - maxLineHalfThick - 2);
      const belowY = Math.min(height - 1, y + maxLineHalfThick + 2);
      for (let x = 0; x < width; x++) {
        if (alphaMap[rowOff + x] === 0) continue;
        // Preserve pixels where a taller handwritten stroke crosses the ruled line
        const hasAbove = alphaMap[aboveY * width + x] > 60;
        const hasBelow = alphaMap[belowY * width + x] > 60;
        if (!hasAbove && !hasBelow) {
          alphaMap[rowOff + x] = 0;
          const idx = (rowOff + x) * 4;
          data[idx] = 0;
          data[idx + 1] = 0;
          data[idx + 2] = 0;
          data[idx + 3] = 0;
        }
      }
    }

    const vThreshold = Math.round(height * 0.58);
    const vCandidate = new Uint8Array(width);
    for (let x = 0; x < width; x++) {
      let count = 0;
      for (let y = 0; y < height; y++) {
        if (alphaMap[y * width + x] > 42) count++;
      }
      if (count >= vThreshold) vCandidate[x] = 1;
    }
    for (let x = 0; x < width; x++) {
      if (!vCandidate[x]) continue;
      const leftX = Math.max(0, x - maxLineHalfThick - 2);
      const rightX = Math.min(width - 1, x + maxLineHalfThick + 2);
      for (let y = 0; y < height; y++) {
        const pos = y * width + x;
        if (alphaMap[pos] === 0) continue;
        const hasLeft = alphaMap[y * width + leftX] > 60;
        const hasRight = alphaMap[y * width + rightX] > 60;
        if (!hasLeft && !hasRight) {
          alphaMap[pos] = 0;
          const idx = pos * 4;
          data[idx] = 0;
          data[idx + 1] = 0;
          data[idx + 2] = 0;
          data[idx + 3] = 0;
        }
      }
    }
  }

  // Strip 1-2px outer border frame artifacts cleanly so camera shadow edges cannot spoil auto-trim
  if (width > 30 && height > 20) {
    const edgeBand = 2;
    for (let y = 0; y < height; y++) {
      const rowOff = y * width;
      const isEdgeRow = y < edgeBand || y >= height - edgeBand;
      for (let x = 0; x < width; x++) {
        if (isEdgeRow || x < edgeBand || x >= width - edgeBand) {
          alphaMap[rowOff + x] = 0;
          const idx = (rowOff + x) * 4;
          data[idx] = 0;
          data[idx + 1] = 0;
          data[idx + 2] = 0;
          data[idx + 3] = 0;
        }
      }
    }
  }

  // Filter out isolated 1-2px dust/grain speckles so edges stay clean and auto-trim stays tight
  const rowCounts = new Uint32Array(height);
  const colCounts = new Uint32Array(width);
  let totalConfident = 0;

  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const a = alphaMap[rowOff + x];
      if (a === 0) continue;

      let neighbors = 0;
      const yMin = y > 0 ? y - 1 : 0;
      const yMax = y + 1 < height ? y + 1 : height - 1;
      const xMin = x > 0 ? x - 1 : 0;
      const xMax = x + 1 < width ? x + 1 : width - 1;
      for (let ny = yMin; ny <= yMax; ny++) {
        const nRow = ny * width;
        for (let nx = xMin; nx <= xMax; nx++) {
          if (nx === x && ny === y) continue;
          if (alphaMap[nRow + nx] > 48) neighbors++;
        }
      }

      if (neighbors < 2) {
        const idx = (rowOff + x) * 4;
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 0;
      } else if (a >= 72) {
        rowCounts[y]++;
        colCounts[x]++;
        totalConfident++;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  if (totalConfident > 0) {
    // Ignore lone 1px noise hits on extreme edges when a substantial signature exists
    const minLineHits = totalConfident > 400 ? 2 : 1;
    let minY = 0;
    while (minY < height - 1 && rowCounts[minY] < minLineHits) minY++;
    let maxY = height - 1;
    while (maxY > minY && rowCounts[maxY] < minLineHits) maxY--;
    let minX = 0;
    while (minX < width - 1 && colCounts[minX] < minLineHits) minX++;
    let maxX = width - 1;
    while (maxX > minX && colCounts[maxX] < minLineHits) maxX--;

    const boxW = maxX - minX + 1;
    const boxH = maxY - minY + 1;
    if (boxW > 2 && boxH > 2) {
      const pad = Math.max(8, Math.min(24, Math.round(Math.max(boxW, boxH) * 0.03)));
      const cropX = Math.max(0, minX - pad);
      const cropY = Math.max(0, minY - pad);
      const cropW = Math.min(width - cropX, boxW + pad * 2);
      const cropH = Math.min(height - cropY, boxH + pad * 2);

      // Cap exported transparent signature width to 1800px for crisp print DPI without bloated PNGs
      const outScale = Math.min(1, 1800 / Math.max(cropW, cropH));
      const outW = Math.max(1, Math.round(cropW * outScale));
      const outH = Math.max(1, Math.round(cropH * outScale));

      const croppedCanvas = document.createElement('canvas');
      croppedCanvas.width = outW;
      croppedCanvas.height = outH;
      const cropCtx = croppedCanvas.getContext('2d');
      if (cropCtx) {
        cropCtx.imageSmoothingEnabled = true;
        cropCtx.imageSmoothingQuality = 'high';
        cropCtx.drawImage(workCanvas, cropX, cropY, cropW, cropH, 0, 0, outW, outH);
        workCanvas.width = 0;
        workCanvas.height = 0;
        return croppedCanvas;
      }
    }
  }

  return workCanvas;
}
