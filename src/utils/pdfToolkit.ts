import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PdfCreateSettings, SignaturePlacement, TargetKbOption } from '../types';
import { buildCompressedPdfFromCanvasesAsync } from './pdfEngine';
import { computeSignatureBox, shouldPlaceSignatureOnPage } from './signatureLayout';

export interface PdfToolProgress {
  phase: 'rendering' | 'optimizing';
  current: number;
  total: number;
}

export interface ConvertedPdfPage {
  pageNumber: number;
  blob: Blob;
  objectUrl: string;
}

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function yieldToMain(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, 0));
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Could not encode PDF page as JPEG'));
      },
      'image/jpeg',
      quality
    );
  });
}

export function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
}

export function isLetterImageFile(file: File): boolean {
  const hasMime = Boolean(file.type && file.type.trim().length > 0);
  if (hasMime) {
    return file.type.startsWith('image/') && file.type !== 'image/svg+xml';
  }
  return /\.(png|jpe?g|webp|bmp|avif)$/i.test(file.name);
}

/**
 * Converts a single letter photo/image (JPG, PNG, WebP, etc.) into a crisp single-page PDF File
 * preserving original aspect ratio scaled cleanly around A4 points (595pt short/long reference).
 */
export async function convertLetterImageToPdfFile(imageFile: File): Promise<File> {
  const url = URL.createObjectURL(imageFile);
  const canvas = document.createElement('canvas');
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode letter image.'));
      el.src = url;
    });
    const maxDim = 2200;
    const scale = Math.min(1, maxDim / Math.max(1, img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);

    const jpegBlob = await canvasToJpegBlob(canvas, 0.92);
    const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
    const doc = await PDFDocument.create();
    const embedded = await doc.embedJpg(jpegBytes);

    // Map pixel aspect ratio to standard print points (max side ~842pt = A4 height)
    const ptScale = 842 / Math.max(width, height);
    const pageW = Math.max(72, width * ptScale);
    const pageH = Math.max(72, height * ptScale);
    const page = doc.addPage([pageW, pageH]);
    page.drawImage(embedded, { x: 0, y: 0, width: pageW, height: pageH });

    const outBytes = await doc.save();
    const baseName = imageFile.name.replace(/\.[^.]+$/, '') || 'Letter';
    return new File([outBytes.buffer as ArrayBuffer], `${baseName}.pdf`, {
      type: 'application/pdf',
    });
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    URL.revokeObjectURL(url);
  }
}

export async function getPdfPageCount(file: File): Promise<number> {
  const bytes = await file.arrayBuffer();
  const doc = await PDFDocument.load(bytes);
  return doc.getPageCount();
}

export async function mergePdfFiles(files: File[]): Promise<{ blob: Blob; pageCount: number }> {
  const merged = await PDFDocument.create();
  let totalPages = 0;

  for (const file of files) {
    const bytes = await file.arrayBuffer();
    const src = await PDFDocument.load(bytes);
    const indices = src.getPageIndices();
    const copied = await merged.copyPages(src, indices);
    copied.forEach((p) => merged.addPage(p));
    totalPages += copied.length;
  }

  const outBytes = await merged.save();
  return {
    blob: new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' }),
    pageCount: totalPages,
  };
}

/**
 * Parses ranges like "1-3, 5, 7-9" into sorted unique 0-based page indices.
 */
export function parsePageRanges(input: string, maxPages: number): number[] | null {
  const cleaned = input.trim();
  if (!cleaned) return null;
  const parts = cleaned.split(',').map((s) => s.trim()).filter(Boolean);
  if (parts.length === 0) return null;

  const result: number[] = [];
  const seen = new Set<number>();

  for (const part of parts) {
    if (/^\d+$/.test(part)) {
      const n = Number(part);
      if (n < 1 || n > maxPages) return null;
      if (!seen.has(n - 1)) {
        seen.add(n - 1);
        result.push(n - 1);
      }
    } else if (/^\d+\s*-\s*\d+$/.test(part)) {
      const [startStr, endStr] = part.split('-').map((s) => s.trim());
      const start = Number(startStr);
      const end = Number(endStr);
      if (start < 1 || end < 1 || start > maxPages || end > maxPages) return null;
      const step = start <= end ? 1 : -1;
      for (let n = start; step > 0 ? n <= end : n >= end; n += step) {
        if (!seen.has(n - 1)) {
          seen.add(n - 1);
          result.push(n - 1);
        }
      }
    } else {
      return null;
    }
  }

  return result.length > 0 ? result : null;
}

export async function splitPdfFile(
  file: File,
  pageIndices: number[]
): Promise<{ blob: Blob; pageCount: number }> {
  const bytes = await file.arrayBuffer();
  const src = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, pageIndices);
  copied.forEach((p) => out.addPage(p));
  const outBytes = await out.save();
  return {
    blob: new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' }),
    pageCount: copied.length,
  };
}

function releaseCanvases(canvases: HTMLCanvasElement[]): void {
  for (const c of canvases) {
    c.width = 0;
    c.height = 0;
  }
}

export async function renderPdfToCanvases(
  file: File,
  scaleOrResolver: number | ((numPages: number) => number) = 2,
  options?: {
    signal?: AbortSignal;
    onProgress?: (current: number, total: number) => void;
  }
): Promise<HTMLCanvasElement[]> {
  const signal = options?.signal;
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data });
  let pdf: pdfjsLib.PDFDocumentProxy | null = null;
  const canvases: HTMLCanvasElement[] = [];

  try {
    pdf = await loadingTask.promise;
    if (pdf.numPages <= 0) {
      throw new Error('PDF contains no pages');
    }
    const scale =
      typeof scaleOrResolver === 'function' ? scaleOrResolver(pdf.numPages) : scaleOrResolver;

    for (let i = 1; i <= pdf.numPages; i++) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const page = await pdf.getPage(i);
      const canvas = document.createElement('canvas');
      let pushed = false;
      try {
        const viewport = page.getViewport({ scale });
        canvas.width = Math.max(1, Math.ceil(viewport.width));
        canvas.height = Math.max(1, Math.ceil(viewport.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('Canvas 2D context unavailable');
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        canvases.push(canvas);
        pushed = true;
      } finally {
        if (!pushed) {
          canvas.width = 0;
          canvas.height = 0;
        }
        page.cleanup();
      }
      options?.onProgress?.(i, pdf.numPages);
      await yieldToMain();
    }
    return canvases;
  } catch (err) {
    releaseCanvases(canvases);
    throw err;
  } finally {
    if (pdf) {
      await pdf.cleanup().catch(() => {});
    }
    await loadingTask.destroy().catch(() => {});
  }
}

export async function convertPdfToJpgs(
  file: File,
  baseScale = 2,
  options?: {
    signal?: AbortSignal;
    onProgress?: (progress: PdfToolProgress) => void;
    onPage?: (page: ConvertedPdfPage) => void;
  }
): Promise<ConvertedPdfPage[]> {
  const signal = options?.signal;
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data });
  let pdf: pdfjsLib.PDFDocumentProxy | null = null;
  const results: ConvertedPdfPage[] = [];

  try {
    pdf = await loadingTask.promise;
    if (pdf.numPages <= 0) {
      throw new Error('PDF contains no pages');
    }
    // Keep only one page canvas allocated at a time and gently cap raster scale on large PDFs
    const effectiveScale =
      pdf.numPages > 35
        ? Math.min(baseScale, 1.35)
        : pdf.numPages > 15
        ? Math.min(baseScale, 1.6)
        : baseScale;

    for (let i = 1; i <= pdf.numPages; i++) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const page = await pdf.getPage(i);
      const canvas = document.createElement('canvas');
      try {
        const viewport = page.getViewport({ scale: effectiveScale });
        canvas.width = Math.max(1, Math.ceil(viewport.width));
        canvas.height = Math.max(1, Math.ceil(viewport.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('Canvas 2D context unavailable');
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        const blob = await canvasToJpegBlob(canvas, 0.9);
        const entry: ConvertedPdfPage = {
          pageNumber: i,
          blob,
          objectUrl: URL.createObjectURL(blob),
        };
        results.push(entry);
        options?.onPage?.(entry);
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();
      }
      options?.onProgress?.({ phase: 'rendering', current: i, total: pdf.numPages });
      await yieldToMain();
    }
    return results;
  } catch (err) {
    for (const item of results) {
      URL.revokeObjectURL(item.objectUrl);
    }
    throw err;
  } finally {
    if (pdf) {
      await pdf.cleanup().catch(() => {});
    }
    await loadingTask.destroy().catch(() => {});
  }
}

export async function compressExistingPdf(
  file: File,
  targetKb: TargetKbOption,
  options?: {
    signal?: AbortSignal;
    onProgress?: (progress: PdfToolProgress) => void;
  }
): Promise<{ blob: Blob; pageCount: number }> {
  const resolveScale = (numPages: number) => {
    if (targetKb === '100') {
      return numPages > 25 ? 0.85 : numPages > 12 ? 1.05 : 1.25;
    }
    return numPages > 25 ? 1.0 : numPages > 12 ? 1.25 : 1.5;
  };

  const canvases = await renderPdfToCanvases(file, resolveScale, {
    signal: options?.signal,
    onProgress: (current, total) =>
      options?.onProgress?.({ phase: 'rendering', current, total }),
  });
  try {
    const pageCount = canvases.length;
    const settings: PdfCreateSettings = {
      fileName: file.name.replace(/\.pdf$/i, '') + '_compressed',
      pageSize: 'fit',
      orientation: 'portrait',
      margin: 'none',
      pageNumbers: false,
      targetKb,
      password: '',
      stamp: 'none',
      watermark: '',
      signatureDataUrl: null,
      qrText: '',
      qrDataUrl: null,
    };
    const { blob } = await buildCompressedPdfFromCanvasesAsync(canvases, settings, {
      signal: options?.signal,
      onProgress: (current, total) =>
        options?.onProgress?.({ phase: 'optimizing', current, total }),
    });
    return { blob, pageCount };
  } finally {
    releaseCanvases(canvases);
  }
}

/**
 * Renders a single 1-based PDF page as a revocable JPEG object URL for interactive signature placement.
 */
export async function renderPdfSinglePagePreview(
  file: File,
  pageNumber: number,
  maxDim = 920
): Promise<{ objectUrl: string; width: number; height: number; pageCount: number }> {
  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data });
  let pdf: pdfjsLib.PDFDocumentProxy | null = null;
  const canvas = document.createElement('canvas');

  try {
    pdf = await loadingTask.promise;
    const clampedPage = Math.max(1, Math.min(pdf.numPages, Math.round(pageNumber)));
    const page = await pdf.getPage(clampedPage);
    try {
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(2, maxDim / Math.max(1, baseViewport.width, baseViewport.height));
      const viewport = page.getViewport({ scale });
      canvas.width = Math.max(1, Math.ceil(viewport.width));
      canvas.height = Math.max(1, Math.ceil(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      const blob = await canvasToJpegBlob(canvas, 0.88);
      return {
        objectUrl: URL.createObjectURL(blob),
        width: baseViewport.width,
        height: baseViewport.height,
        pageCount: pdf.numPages,
      };
    } finally {
      page.cleanup();
    }
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    if (pdf) {
      await pdf.cleanup().catch(() => {});
    }
    await loadingTask.destroy().catch(() => {});
  }
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Losslessly overlays a transparent PNG signature onto selected page(s) of an existing PDF
 * using pdf-lib without rasterizing the original letter or document text.
 */
export async function signExistingPdf(
  file: File,
  signatureDataUrl: string,
  placement: SignaturePlacement
): Promise<{ blob: Blob; pageCount: number }> {
  const bytes = await file.arrayBuffer();
  const doc = await PDFDocument.load(bytes);
  const pngBytes = dataUrlToUint8Array(signatureDataUrl);
  const pngImage = await doc.embedPng(pngBytes);
  const pdfPages = doc.getPages();
  const totalPages = pdfPages.length;

  pdfPages.forEach((page, idx) => {
    if (!shouldPlaceSignatureOnPage(idx, totalPages, placement)) return;
    const { width: pageW, height: pageH } = page.getSize();
    const box = computeSignatureBox({
      pageW,
      pageH,
      imgW: pngImage.width,
      imgH: pngImage.height,
      placement,
    });
    page.drawImage(pngImage, {
      x: box.left,
      y: pageH - box.top - box.height,
      width: box.width,
      height: box.height,
    });
  });

  const outBytes = await doc.save();
  return {
    blob: new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' }),
    pageCount: totalPages,
  };
}

/**
 * Exports a cleaned transparent PNG signature centered neatly on a crisp white A4 single-page PDF.
 */
export async function createSingleSignaturePdf(signatureDataUrl: string): Promise<Blob> {
  const doc = await PDFDocument.create();
  const pageW = 595.28; // A4 portrait width (pt)
  const pageH = 841.89; // A4 portrait height (pt)
  const page = doc.addPage([pageW, pageH]);
  const pngBytes = dataUrlToUint8Array(signatureDataUrl);
  const pngImage = await doc.embedPng(pngBytes);

  const maxW = pageW * 0.64;
  const maxH = pageH * 0.28;
  const scale = Math.min(maxW / Math.max(1, pngImage.width), maxH / Math.max(1, pngImage.height));
  const drawW = Math.max(1, pngImage.width * scale);
  const drawH = Math.max(1, pngImage.height * scale);

  page.drawImage(pngImage, {
    x: (pageW - drawW) / 2,
    y: (pageH - drawH) / 2,
    width: drawW,
    height: drawH,
  });

  const outBytes = await doc.save();
  return new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}

export interface PdfPageTextEntry {
  pageNumber: number;
  totalPages: number;
  embeddedText: string;
  renderImageDataUrl: () => Promise<string>;
}

/**
 * Iterates through a PDF sequentially, yielding embedded Unicode text and an on-demand JPEG renderer
 * per page while promptly freeing temporary canvases and pdf.js buffers between pages.
 */
export async function forEachPdfPageForText(
  file: File,
  onPage: (entry: PdfPageTextEntry) => Promise<void>,
  signal?: AbortSignal
): Promise<number> {
  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data });
  let pdf: pdfjsLib.PDFDocumentProxy | null = null;

  try {
    pdf = await loadingTask.promise;
    const totalPages = pdf.numPages;

    for (let pageNumber = 1; pageNumber <= totalPages; pageNumber++) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const page = await pdf.getPage(pageNumber);
      try {
        const textContent = await page.getTextContent();
        const lines: string[] = [];
        let currentLine = '';
        for (const item of textContent.items) {
          if ('str' in item) {
            const chunk = item.str || '';
            if (currentLine && chunk && !currentLine.endsWith(' ') && !chunk.startsWith(' ')) {
              currentLine += ' ';
            }
            currentLine += chunk;
            if (item.hasEOL) {
              lines.push(currentLine.trimEnd());
              currentLine = '';
            }
          }
        }
        if (currentLine.trim()) lines.push(currentLine.trimEnd());
        const embeddedText = lines
          .join('\n')
          .replace(/[ \t]+\n/g, '\n')
          .replace(/\n{3,}/g, '\n\n')
          .trim();

        const renderImageDataUrl = async (): Promise<string> => {
          const canvas = document.createElement('canvas');
          try {
            const baseViewport = page.getViewport({ scale: 1 });
            const scale = Math.min(2, 1360 / Math.max(1, baseViewport.width, baseViewport.height));
            const viewport = page.getViewport({ scale });
            canvas.width = Math.max(1, Math.ceil(viewport.width));
            canvas.height = Math.max(1, Math.ceil(viewport.height));
            const ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('Canvas 2D context unavailable');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            await page.render({ canvasContext: ctx, viewport, canvas }).promise;
            return canvas.toDataURL('image/jpeg', 0.8);
          } finally {
            canvas.width = 0;
            canvas.height = 0;
          }
        };

        await onPage({ pageNumber, totalPages, embeddedText, renderImageDataUrl });
      } finally {
        page.cleanup();
      }
      await yieldToMain();
    }

    return totalPages;
  } finally {
    if (pdf) {
      await pdf.cleanup().catch(() => {});
    }
    await loadingTask.destroy().catch(() => {});
  }
}
