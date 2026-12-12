import { AppLanguage, CropRect } from '../types';
import { loadImage } from './imageProcessor';

export interface LocalCropBox {
  xMin: number; // 0 to 1000
  yMin: number; // 0 to 1000
  xMax: number; // 0 to 1000
  yMax: number; // 0 to 1000
}

/**
 * Detects probable document/card borders completely offline via HTML5 Canvas.
 * Returns coordinates normalized to 0..1000 and disposes its temporary canvas promptly.
 */
export function detectLocalDocumentCrop(
  source: HTMLImageElement | HTMLCanvasElement
): LocalCropBox {
  const srcW = source instanceof HTMLCanvasElement ? source.width : source.naturalWidth;
  const srcH = source instanceof HTMLCanvasElement ? source.height : source.naturalHeight;

  if (!srcW || !srcH) {
    return { xMin: 0, yMin: 0, xMax: 1000, yMax: 1000 };
  }

  const sampleW = 320;
  const scale = Math.min(1, sampleW / Math.max(srcW, srcH));
  const w = Math.max(32, Math.round(srcW * scale));
  const h = Math.max(32, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;

  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return { xMin: 20, yMin: 20, xMax: 980, yMax: 980 };
    }

    ctx.drawImage(source, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);

    const luma = new Float32Array(w * h);
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      luma[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }

    let top = 0;
    let bottom = h - 1;
    let left = 0;
    let right = w - 1;

    const rowDiff = (y: number) => {
      let sum = 0;
      const offset = y * w;
      for (let x = 1; x < w; x++) {
        sum += Math.abs(luma[offset + x] - luma[offset + x - 1]);
      }
      return sum / w;
    };

    const colDiff = (x: number) => {
      let sum = 0;
      for (let y = 1; y < h; y++) {
        sum += Math.abs(luma[y * w + x] - luma[(y - 1) * w + x]);
      }
      return sum / h;
    };

    const maxTrimY = Math.floor(h * 0.22);
    const maxTrimX = Math.floor(w * 0.22);

    while (top < maxTrimY && rowDiff(top) < 6) top++;
    while (bottom > h - 1 - maxTrimY && rowDiff(bottom) < 6) bottom--;
    while (left < maxTrimX && colDiff(left) < 6) left++;
    while (right > w - 1 - maxTrimX && colDiff(right) < 6) right--;

    const padX = Math.round((right - left) * 0.02);
    const padY = Math.round((bottom - top) * 0.02);

    const x0 = Math.max(0, left - padX);
    const y0 = Math.max(0, top - padY);
    const x1 = Math.min(w, right + padX);
    const y1 = Math.min(h, bottom + padY);

    if (x1 - x0 < w * 0.4 || y1 - y0 < h * 0.4) {
      return { xMin: 0, yMin: 0, xMax: 1000, yMax: 1000 };
    }

    return {
      xMin: Math.round((x0 / w) * 1000),
      yMin: Math.round((y0 / h) * 1000),
      xMax: Math.round((x1 / w) * 1000),
      yMax: Math.round((y1 / h) * 1000),
    };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export function localCropBoxToCropRect(box: LocalCropBox): { found: boolean; crop: CropRect } {
  const x = Math.max(0, Math.min(0.8, box.xMin / 1000));
  const y = Math.max(0, Math.min(0.8, box.yMin / 1000));
  const xMax = Math.max(x + 0.18, Math.min(1, box.xMax / 1000));
  const yMax = Math.max(y + 0.15, Math.min(1, box.yMax / 1000));
  const w = xMax - x;
  const h = yMax - y;

  const isMeaningfulTrim = x > 0.015 || y > 0.015 || xMax < 0.985 || yMax < 0.985;
  if (!isMeaningfulTrim || w * h > 0.965) {
    return { found: false, crop: { x: 0, y: 0, w: 1, h: 1 } };
  }
  return { found: true, crop: { x, y, w, h } };
}

export async function detectLocalCropFromDataUrl(
  imageDataUrl: string
): Promise<{ found: boolean; crop: CropRect }> {
  const img = await loadImage(imageDataUrl);
  const box = detectLocalDocumentCrop(img);
  return localCropBoxToCropRect(box);
}

/**
 * Shadow-safe local Black & White or crisp adaptive document enhancement (100% offline).
 * Uses an O(W * H) integral image (summed-area table) so high-resolution mobile photos
 * process in milliseconds without freezing the UI thread.
 */
export function enhanceDocumentLocally(
  source: HTMLImageElement | HTMLCanvasElement,
  mode: 'crisp' | 'bw' = 'crisp'
): HTMLCanvasElement {
  const srcW = source instanceof HTMLCanvasElement ? source.width : source.naturalWidth;
  const srcH = source instanceof HTMLCanvasElement ? source.height : source.naturalHeight;

  const out = document.createElement('canvas');
  out.width = srcW;
  out.height = srcH;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (!ctx || !srcW || !srcH) return out;

  ctx.drawImage(source, 0, 0, srcW, srcH);
  const img = ctx.getImageData(0, 0, srcW, srcH);
  const d = img.data;

  const stride = srcW + 1;
  const gray = new Float32Array(srcW * srcH);
  const integral = new Float64Array(stride * (srcH + 1));

  for (let y = 0; y < srcH; y++) {
    let rowSum = 0;
    const grayRow = y * srcW;
    const intRow = (y + 1) * stride;
    const prevIntRow = y * stride;
    for (let x = 0; x < srcW; x++) {
      const idx = (grayRow + x) * 4;
      const lum = 0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2];
      gray[grayRow + x] = lum;
      rowSum += lum;
      integral[intRow + x + 1] = integral[prevIntRow + x + 1] + rowSum;
    }
  }

  const radius = Math.max(6, Math.round(Math.min(srcW, srcH) * 0.025));

  for (let y = 0; y < srcH; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(srcH - 1, y + radius);
    const rowTop = y0 * stride;
    const rowBot = (y1 + 1) * stride;
    const grayRow = y * srcW;
    const boxH = y1 - y0 + 1;

    for (let x = 0; x < srcW; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(srcW - 1, x + radius);
      const area = (x1 - x0 + 1) * boxH;
      const sum =
        integral[rowBot + x1 + 1] -
        integral[rowTop + x1 + 1] -
        integral[rowBot + x0] +
        integral[rowTop + x0];

      const localAvg = area > 0 ? sum / area : 128;
      const val = gray[grayRow + x];
      const outIdx = (grayRow + x) * 4;

      if (mode === 'bw') {
        const c = val < localAvg * 0.84 ? 0 : 255;
        d[outIdx] = c;
        d[outIdx + 1] = c;
        d[outIdx + 2] = c;
      } else {
        const boosted = Math.min(255, Math.max(0, (val - localAvg) * 1.35 + localAvg));
        d[outIdx] = boosted;
        d[outIdx + 1] = boosted;
        d[outIdx + 2] = boosted;
      }
      d[outIdx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return out;
}

export function appLangToTesseractLangs(lang: AppLanguage): string[] {
  if (lang === 'bn') return ['ben', 'eng'];
  if (lang === 'hi') return ['hin', 'eng'];
  return ['eng'];
}

/**
 * Free local OCR using tesseract.js (loaded lazily via dynamic import).
 * Uses cached traineddata offline once downloaded; throws a descriptive error if unavailable.
 */
export async function runFreeLocalOcr(
  source: HTMLImageElement | HTMLCanvasElement,
  langs: string[] = ['eng', 'ben', 'hin'],
  signal?: AbortSignal
): Promise<string> {
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  const tesseractMod = await import('tesseract.js');
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  const langString = langs.join('+');
  const result = await tesseractMod.recognize(source, langString);
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  return (result?.data?.text || '').trim();
}

export async function runFreeLocalOcrFromDataUrl(
  imageDataUrl: string,
  lang: AppLanguage,
  signal?: AbortSignal
): Promise<string> {
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  const img = await loadImage(imageDataUrl);
  const maxDim = 1600;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const temp = document.createElement('canvas');
  temp.width = w;
  temp.height = h;
  let enhanced: HTMLCanvasElement | null = null;
  try {
    const ctx = temp.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, w, h);
    }
    enhanced = enhanceDocumentLocally(temp, 'crisp');
    return await runFreeLocalOcr(enhanced, appLangToTesseractLangs(lang), signal);
  } finally {
    temp.width = 0;
    temp.height = 0;
    if (enhanced) {
      enhanced.width = 0;
      enhanced.height = 0;
    }
  }
}
