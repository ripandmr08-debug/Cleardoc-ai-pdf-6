import { jsPDF, type jsPDFOptions } from 'jspdf';
import html2canvas from 'html2canvas';
import { PdfCreateSettings, ScannedPage, StampOption } from '../types';
import { renderPageToCanvas } from './imageProcessor';
import { downloadPdfFile } from './fileHelpers';
import { computeSignatureBox, shouldPlaceSignatureOnPage } from './signatureLayout';

const MARGIN_MM: Record<PdfCreateSettings['margin'], number> = {
  none: 0,
  small: 8,
  normal: 15,
};

function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function createWatermarkPng(text: string): { dataUrl: string; w: number; h: number } {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 900;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.translate(450, 450);
  ctx.rotate(-Math.PI / 4);
  const fontSize = text.length > 24 ? 38 : text.length > 14 ? 52 : 68;
  ctx.font = `700 ${fontSize}px "Noto Sans", "Noto Sans Bengali", "Noto Sans Devanagari", sans-serif`;
  ctx.fillStyle = 'rgba(76, 29, 149, 0.14)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 0);
  const dataUrl = canvas.toDataURL('image/png');
  canvas.width = 0;
  canvas.height = 0;
  return { dataUrl, w: 900, h: 900 };
}

function drawStampOnPage(doc: jsPDF, stamp: StampOption, pageW: number): void {
  if (stamp === 'none') return;
  const colorMap: Record<Exclude<StampOption, 'none'>, [number, number, number]> = {
    PAID: [5, 150, 105],
    VERIFIED: [5, 150, 105],
    APPROVED: [76, 29, 149],
    CONFIDENTIAL: [185, 28, 28],
  };
  const [r, g, b] = colorMap[stamp];
  const boxW = stamp.length > 9 ? 46 : 36;
  const boxH = 15;
  const cx = pageW - boxW / 2 - 14;
  const cy = 22;

  const stampCanvas = document.createElement('canvas');
  stampCanvas.width = 480;
  stampCanvas.height = 200;
  const ctx = stampCanvas.getContext('2d')!;
  ctx.translate(240, 100);
  ctx.rotate((-12 * Math.PI) / 180);
  const rw = 400;
  const rh = 128;
  const drawRoundedRect = (x: number, y: number, w: number, h: number, r: number) => {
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
  };

  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  drawRoundedRect(-rw / 2, -rh / 2, rw, rh, 14);
  ctx.fill();
  ctx.strokeStyle = `rgb(${r},${g},${b})`;
  ctx.lineWidth = 8;
  drawRoundedRect(-rw / 2, -rh / 2, rw, rh, 14);
  ctx.stroke();
  ctx.lineWidth = 2.5;
  drawRoundedRect(-rw / 2 + 10, -rh / 2 + 10, rw - 20, rh - 20, 8);
  ctx.stroke();

  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${stamp.length > 9 ? 38 : 48}px "Noto Sans", sans-serif`;
  ctx.fillText(stamp, 0, -14);
  ctx.font = '600 22px "Noto Sans", sans-serif';
  ctx.fillText(todayIso(), 0, 32);

  const stampUrl = stampCanvas.toDataURL('image/png');
  stampCanvas.width = 0;
  stampCanvas.height = 0;

  doc.addImage(
    stampUrl,
    'PNG',
    cx - boxW / 2,
    cy - boxH / 2,
    boxW,
    boxW * (200 / 480)
  );
}

function assemblePdfFromCanvases(
  canvases: HTMLCanvasElement[],
  settings: PdfCreateSettings,
  jpegQuality: number
): Blob {
  const margin = MARGIN_MM[settings.margin];
  const firstCanvas = canvases[0];
  const firstPxToMm = 25.4 / 150;
  const firstFormat: string | number[] =
    settings.pageSize === 'fit'
      ? [firstCanvas.width * firstPxToMm, firstCanvas.height * firstPxToMm]
      : settings.pageSize;

  const firstOrientation =
    settings.pageSize === 'fit'
      ? firstCanvas.width > firstCanvas.height
        ? 'landscape'
        : 'portrait'
      : settings.orientation;

  const constructorOpts: jsPDFOptions = {
    orientation: firstOrientation,
    unit: 'mm',
    format: firstFormat,
    compress: true,
  };

  if (settings.password.trim().length > 0) {
    constructorOpts.encryption = {
      userPassword: settings.password,
      ownerPassword: settings.password,
      userPermissions: ['print', 'copy'],
    };
  }

  const doc = new jsPDF(constructorOpts);
  const watermark = settings.watermark.trim() ? createWatermarkPng(settings.watermark.trim()) : null;

  canvases.forEach((canvas, idx) => {
    const isFit = settings.pageSize === 'fit';
    const orient = isFit
      ? canvas.width > canvas.height
        ? 'landscape'
        : 'portrait'
      : settings.orientation;
    const format: string | number[] = isFit
      ? [canvas.width * firstPxToMm, canvas.height * firstPxToMm]
      : settings.pageSize;

    if (idx > 0) {
      doc.addPage(format, orient);
    }

    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const footerReserve = settings.pageNumbers ? 7 : 0;
    const availW = Math.max(10, pageW - margin * 2);
    const availH = Math.max(10, pageH - margin * 2 - footerReserve);

    const imgRatio = canvas.width / canvas.height;
    const boxRatio = availW / availH;
    let drawW = availW;
    let drawH = availH;
    if (imgRatio > boxRatio) {
      drawH = availW / imgRatio;
    } else {
      drawW = availH * imgRatio;
    }
    const x = (pageW - drawW) / 2;
    const y = margin + (availH - drawH) / 2;

    const jpegUrl = canvas.toDataURL('image/jpeg', jpegQuality);
    doc.addImage(jpegUrl, 'JPEG', x, y, drawW, drawH, undefined, 'FAST');

    if (watermark) {
      const wmSide = Math.min(pageW, pageH) * 0.85;
      doc.addImage(watermark.dataUrl, 'PNG', (pageW - wmSide) / 2, (pageH - wmSide) / 2, wmSide, wmSide);
    }

    if (idx === 0 && settings.stamp !== 'none') {
      drawStampOnPage(doc, settings.stamp, pageW);
    }

    if (idx === canvases.length - 1 && settings.qrDataUrl) {
      const qrSize = Math.min(26, pageW * 0.14);
      const pad = 1.6;
      const labelH = 3.8;
      const boxW = qrSize + pad * 2;
      const boxH = qrSize + pad * 2 + labelH;
      const qx = Math.max(10, margin);
      const qy = pageH - boxH - (settings.pageNumbers ? 11 : Math.max(8, margin));

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.3);
      doc.roundedRect(qx, qy, boxW, boxH, 1.5, 1.5, 'FD');
      doc.addImage(settings.qrDataUrl, 'PNG', qx + pad, qy + pad, qrSize, qrSize);

      const trimmed = settings.qrText.trim();
      const isUpi =
        /^upi:\/\//i.test(trimmed) || /^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(trimmed);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.5);
      doc.setTextColor(51, 65, 85);
      doc.text(isUpi ? 'SCAN TO PAY' : 'SCAN QR', qx + boxW / 2, qy + qrSize + pad + 2.7, {
        align: 'center',
      });
    }

    if (
      settings.signatureDataUrl &&
      shouldPlaceSignatureOnPage(idx, canvases.length, settings.signaturePlacement)
    ) {
      let imgW = 260;
      let imgH = 100;
      try {
        const props = doc.getImageProperties(settings.signatureDataUrl);
        if (props.width > 0 && props.height > 0) {
          imgW = props.width;
          imgH = props.height;
        }
      } catch {
        // Fallback to standard horizontal signature aspect ratio
      }
      const sigBox = computeSignatureBox({
        pageW,
        pageH,
        imgW,
        imgH,
        placement: settings.signaturePlacement,
        marginUnits: margin,
        hasPageNumbers: settings.pageNumbers,
      });
      doc.addImage(
        settings.signatureDataUrl,
        'PNG',
        sigBox.left,
        sigBox.top,
        sigBox.width,
        sigBox.height
      );
    }

    if (settings.pageNumbers) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text(`Page ${idx + 1} of ${canvases.length}`, pageW / 2, pageH - 4.5, { align: 'center' });
    }
  });

  return doc.output('blob');
}

function scaleCanvas(source: HTMLCanvasElement, factor: number): HTMLCanvasElement {
  if (factor >= 0.99) return source;
  const c = document.createElement('canvas');
  c.width = Math.max(120, Math.round(source.width * factor));
  c.height = Math.max(120, Math.round(source.height * factor));
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, c.width, c.height);
  return c;
}

function releaseDerivedCanvases(derived: HTMLCanvasElement[], originals: HTMLCanvasElement[]): void {
  for (let i = 0; i < derived.length; i++) {
    if (derived[i] !== originals[i]) {
      derived[i].width = 0;
      derived[i].height = 0;
    }
  }
}

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, 0));
}

/**
 * Binary-search JPEG quality (+ progressive dimension downscaling if needed)
 * so the output PDF stays strictly below targetKB.
 */
export function buildCompressedPdfFromCanvases(
  baseCanvases: HTMLCanvasElement[],
  settings: PdfCreateSettings
): { blob: Blob; quality: number; scale: number } {
  if (settings.targetKb === 'original') {
    const blob = assemblePdfFromCanvases(baseCanvases, settings, 0.92);
    return { blob, quality: 0.92, scale: 1 };
  }

  const maxBytes = Number(settings.targetKb) * 1024;
  const scaleSteps = [1, 0.8, 0.64, 0.5, 0.38, 0.28, 0.2];

  let smallestBlob: Blob | null = null;
  let smallestQ = 0.08;
  let smallestScale = scaleSteps[scaleSteps.length - 1];

  for (const scale of scaleSteps) {
    const scaled = baseCanvases.map((c) => scaleCanvas(c, scale));
    try {
      const minProbe = assemblePdfFromCanvases(scaled, settings, 0.08);
      smallestBlob = minProbe;
      smallestQ = 0.08;
      smallestScale = scale;

      if (minProbe.size > maxBytes) {
        continue;
      }

      let low = 0.08;
      let high = 0.95;
      let bestBlob = minProbe;
      let bestQ = 0.08;

      for (let iter = 0; iter < 7; iter++) {
        const mid = (low + high) / 2;
        const candidate = assemblePdfFromCanvases(scaled, settings, mid);
        if (candidate.size <= maxBytes) {
          bestBlob = candidate;
          bestQ = mid;
          low = mid;
        } else {
          high = mid;
        }
      }
      return { blob: bestBlob, quality: bestQ, scale };
    } finally {
      releaseDerivedCanvases(scaled, baseCanvases);
    }
  }

  return {
    blob: smallestBlob || assemblePdfFromCanvases(baseCanvases, settings, 0.08),
    quality: smallestQ,
    scale: smallestScale,
  };
}

/**
 * Non-blocking async variant of buildCompressedPdfFromCanvases that yields
 * between encoding passes and disposes scaled canvases promptly so large PDFs
 * keep the browser responsive.
 */
export async function buildCompressedPdfFromCanvasesAsync(
  baseCanvases: HTMLCanvasElement[],
  settings: PdfCreateSettings,
  options?: {
    signal?: AbortSignal;
    onProgress?: (step: number, totalSteps: number) => void;
  }
): Promise<{ blob: Blob; quality: number; scale: number }> {
  const signal = options?.signal;
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  if (settings.targetKb === 'original') {
    options?.onProgress?.(1, 1);
    const blob = assemblePdfFromCanvases(baseCanvases, settings, 0.92);
    return { blob, quality: 0.92, scale: 1 };
  }

  const maxBytes = Number(settings.targetKb) * 1024;
  const scaleSteps = [1, 0.8, 0.64, 0.5, 0.38, 0.28, 0.2];
  const approxTotal = scaleSteps.length + 7;
  let completed = 0;

  let smallestBlob: Blob | null = null;
  let smallestQ = 0.08;
  let smallestScale = scaleSteps[scaleSteps.length - 1];

  for (const scale of scaleSteps) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const scaled = baseCanvases.map((c) => scaleCanvas(c, scale));
    try {
      const minProbe = assemblePdfFromCanvases(scaled, settings, 0.08);
      completed++;
      options?.onProgress?.(Math.min(completed, approxTotal), approxTotal);
      smallestBlob = minProbe;
      smallestQ = 0.08;
      smallestScale = scale;

      if (minProbe.size > maxBytes) {
        await yieldToMainThread();
        continue;
      }

      let low = 0.08;
      let high = 0.95;
      let bestBlob = minProbe;
      let bestQ = 0.08;

      for (let iter = 0; iter < 7; iter++) {
        await yieldToMainThread();
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        const mid = (low + high) / 2;
        const candidate = assemblePdfFromCanvases(scaled, settings, mid);
        completed++;
        options?.onProgress?.(Math.min(completed, approxTotal), approxTotal);
        if (candidate.size <= maxBytes) {
          bestBlob = candidate;
          bestQ = mid;
          low = mid;
        } else {
          high = mid;
        }
      }
      return { blob: bestBlob, quality: bestQ, scale };
    } finally {
      releaseDerivedCanvases(scaled, baseCanvases);
    }
  }

  return {
    blob: smallestBlob || assemblePdfFromCanvases(baseCanvases, settings, 0.08),
    quality: smallestQ,
    scale: smallestScale,
  };
}

export async function generatePdfFromPages(
  pages: ScannedPage[],
  settings: PdfCreateSettings,
  maxDim = 1500,
  signal?: AbortSignal
): Promise<{ blob: Blob; pageCount: number }> {
  if (!pages || pages.length === 0) {
    throw new Error('At least one page is required to generate a PDF.');
  }
  const canvases: HTMLCanvasElement[] = [];
  try {
    for (const p of pages) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const canvas = await renderPageToCanvas(p, { maxDim });
      canvases.push(canvas);
      if (pages.length > 2) {
        await yieldToMainThread();
      }
    }
    const { blob } = await buildCompressedPdfFromCanvasesAsync(canvases, settings, { signal });
    return { blob, pageCount: pages.length };
  } finally {
    for (const c of canvases) {
      c.width = 0;
      c.height = 0;
    }
  }
}

/**
 * Generates a single-page A4 PDF directly from a prepared canvas (used for ID Card A4).
 */
export function singleCanvasToA4PdfBlob(canvas: HTMLCanvasElement, quality = 0.92): Blob {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  doc.addImage(canvas.toDataURL('image/jpeg', quality), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
  return doc.output('blob');
}

/**
 * Finds the whitest horizontal row near idealY inside canvas so page cuts do not slice text glyphs.
 */
function findSafeSplitY(ctx: CanvasRenderingContext2D, width: number, idealY: number, maxH: number): number {
  const searchRadius = 70;
  const startY = Math.max(10, idealY - searchRadius);
  const endY = Math.min(maxH - 1, idealY + 18);
  const sampleStep = Math.max(4, Math.floor(width / 180));
  const sliceH = endY - startY;
  if (sliceH <= 0) return idealY;

  const img = ctx.getImageData(0, startY, width, sliceH).data;
  let bestY = idealY;
  let bestScore = -1;

  for (let row = 0; row < sliceH; row++) {
    let whiteCount = 0;
    let total = 0;
    const rowOffset = row * width * 4;
    for (let x = 0; x < width; x += sampleStep) {
      const i = rowOffset + x * 4;
      if (img[i] > 242 && img[i + 1] > 242 && img[i + 2] > 242) {
        whiteCount++;
      }
      total++;
    }
    const score = whiteCount / total;
    if (score >= bestScore) {
      bestScore = score;
      bestY = startY + row;
    }
  }
  return bestScore > 0.94 ? bestY : idealY;
}

function wrapCanvasLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  if (!text) return [''];
  if (ctx.measureText(text).width <= maxWidth) return [text];

  const words = text.split(/(\s+)/);
  const lines: string[] = [];
  let current = '';

  for (const token of words) {
    const candidate = current + token;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }

    if (current.trim().length > 0) {
      lines.push(current.trimEnd());
      current = token.trimStart();
    } else {
      current = token;
    }

    // Break single overly long unspaced tokens safely by code point/grapheme segment
    while (current.length > 1 && ctx.measureText(current).width > maxWidth) {
      let cut = current.length - 1;
      while (cut > 1 && ctx.measureText(current.slice(0, cut)).width > maxWidth) {
        cut--;
      }
      lines.push(current.slice(0, cut));
      current = current.slice(cut);
    }
  }

  if (current.length > 0) {
    lines.push(current.trimEnd());
  }
  return lines.length > 0 ? lines : [''];
}

/**
 * Fallback renderer using native browser Canvas 2D text shaping so Bengali, Hindi, and English
 * glyphs remain crisp and properly joined if html2canvas fails or times out.
 */
function renderUnicodeTextCanvasFallback(
  title: string,
  cleanText: string
): { blob: Blob; pageCount: number } {
  const pageW = 1240; // ~150 DPI A4 width
  const pageH = 1754; // ~150 DPI A4 height
  const marginX = 92;
  const marginTop = 90;
  const marginBottom = 88;
  const maxWidth = pageW - marginX * 2;
  const fontStack = "'Noto Sans Bengali', 'Noto Sans Devanagari', 'Noto Sans', Arial, sans-serif";

  const makePage = (): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } => {
    const canvas = document.createElement('canvas');
    canvas.width = pageW;
    canvas.height = pageH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pageW, pageH);
    ctx.textBaseline = 'top';
    return { canvas, ctx };
  };

  const pages: HTMLCanvasElement[] = [];
  let { canvas, ctx } = makePage();
  pages.push(canvas);
  let y = marginTop;

  const displayTitle = (title || 'ClearDoc Document').replace(/_/g, ' ').trim();
  const dateLabel = todayIso();

  // Header
  ctx.font = `600 20px ${fontStack}`;
  const dateW = ctx.measureText(dateLabel).width;
  ctx.font = `700 32px ${fontStack}`;
  const titleLines = wrapCanvasLine(ctx, displayTitle, Math.max(240, maxWidth - dateW - 28));
  ctx.fillStyle = '#0f172a';
  titleLines.forEach((line, i) => {
    ctx.fillText(line, marginX, y + i * 42);
  });
  ctx.font = `500 20px ${fontStack}`;
  ctx.fillStyle = '#64748b';
  ctx.fillText(dateLabel, pageW - marginX - dateW, y + 8);

  y += Math.max(46, titleLines.length * 42) + 14;
  ctx.fillStyle = '#4C1D95';
  ctx.fillRect(marginX, y, maxWidth, 3);
  y += 32;

  const rawLines = cleanText.split(/\r?\n/);
  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      y += 20;
      if (y > pageH - marginBottom) {
        ({ canvas, ctx } = makePage());
        pages.push(canvas);
        y = marginTop;
      }
      continue;
    }

    let fontSize = 24;
    let fontWeight = '400';
    let color = '#111827';
    let lineHeight = 40;
    let spaceBefore = 0;
    let spaceAfter = 10;
    let textToDraw = rawLine.replace(/\*\*([^*]+)\*\*/g, '$1');

    if (trimmed.startsWith('### ')) {
      textToDraw = trimmed.slice(4);
      fontSize = 26;
      fontWeight = '700';
      color = '#4C1D95';
      lineHeight = 42;
      spaceBefore = 16;
    } else if (trimmed.startsWith('## ')) {
      textToDraw = trimmed.slice(3);
      fontSize = 29;
      fontWeight = '700';
      color = '#0f172a';
      lineHeight = 44;
      spaceBefore = 20;
    } else if (trimmed.startsWith('# ')) {
      textToDraw = trimmed.slice(2);
      fontSize = 32;
      fontWeight = '700';
      color = '#0f172a';
      lineHeight = 46;
      spaceBefore = 22;
    }

    ctx.font = `${fontWeight} ${fontSize}px ${fontStack}`;
    const wrapped = wrapCanvasLine(ctx, textToDraw, maxWidth);

    if (y > marginTop) {
      y += spaceBefore;
    }

    for (const line of wrapped) {
      if (y + lineHeight > pageH - marginBottom) {
        ({ canvas, ctx } = makePage());
        pages.push(canvas);
        y = marginTop;
      }
      ctx.font = `${fontWeight} ${fontSize}px ${fontStack}`;
      ctx.fillStyle = color;
      ctx.fillText(line, marginX, y);
      y += lineHeight;
    }
    y += spaceAfter;
  }

  try {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
    pages.forEach((pageCanvas, idx) => {
      if (idx > 0) doc.addPage('a4', 'portrait');
      doc.addImage(pageCanvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
    });

    return { blob: doc.output('blob'), pageCount: pages.length };
  } finally {
    for (const pageCanvas of pages) {
      pageCanvas.width = 0;
      pageCanvas.height = 0;
    }
  }
}

/**
 * Final guaranteed fallback using direct jsPDF text rendering if both html2canvas
 * and Canvas 2D export fail.
 */
function renderPlainTextJsPdfFallback(
  title: string,
  cleanText: string
): { blob: Blob; pageCount: number } {
  const fallbackPdf = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = fallbackPdf.internal.pageSize.getWidth();
  const pageHeight = fallbackPdf.internal.pageSize.getHeight();
  const margin = 36;
  const maxLineWidth = pageWidth - margin * 2;
  const lineHeight = 20;
  let cursorY = margin;
  let pageCount = 1;

  const displayTitle = (title || 'ClearDoc Document').replace(/_/g, ' ').trim();
  if (displayTitle) {
    fallbackPdf.setFont('helvetica', 'bold');
    fallbackPdf.setFontSize(15);
    const titleLines = fallbackPdf.splitTextToSize(displayTitle, maxLineWidth);
    for (const line of titleLines) {
      fallbackPdf.text(String(line), margin, cursorY);
      cursorY += 22;
    }
    cursorY += 8;
  }

  fallbackPdf.setFont('helvetica', 'normal');
  fallbackPdf.setFontSize(12);

  const plainBody = cleanText.replace(/\*\*([^*]+)\*\*/g, '$1');
  const wrappedLines = fallbackPdf.splitTextToSize(plainBody, maxLineWidth);

  for (const line of wrappedLines) {
    if (cursorY + lineHeight > pageHeight - margin) {
      fallbackPdf.addPage();
      pageCount++;
      cursorY = margin;
    }
    fallbackPdf.text(String(line), margin, cursorY);
    cursorY += lineHeight;
  }

  return { blob: fallbackPdf.output('blob'), pageCount };
}

/**
 * Renders Unicode text (English, Bengali, Hindi) safely via an isolated off-screen DOM node +
 * html2canvas (scale: 2) and slices it cleanly into A4 jsPDF pages. Strips external app stylesheets
 * inside the cloned document so Tailwind CSS v4 oklch() colors never break html2canvas, and falls
 * back automatically to Canvas 2D Unicode shaping and direct jsPDF text rendering on failure/timeout.
 */
export async function exportUnicodeTextToPdf(
  title: string,
  content: string
): Promise<{ blob: Blob; pageCount: number }> {
  const cleanText = content.trim();
  if (!cleanText) {
    throw new Error('No text available to export as PDF.');
  }

  if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
    await Promise.race([
      document.fonts.ready.catch(() => undefined),
      new Promise<void>((resolve) => setTimeout(resolve, 1200)),
    ]);
  }

  const host = document.createElement('div');
  host.setAttribute('data-cleardoc-pdf-host', 'true');
  host.style.position = 'fixed';
  host.style.left = '-99999px';
  host.style.top = '0';
  host.style.width = '794px';
  host.style.backgroundColor = '#ffffff';
  host.style.color = '#111827';
  host.style.padding = '56px 58px';
  host.style.boxSizing = 'border-box';
  host.style.fontFamily =
    "'Noto Sans Bengali', 'Noto Sans Devanagari', 'Noto Sans', Arial, sans-serif";
  host.style.lineHeight = '1.72';
  host.style.fontSize = '15px';

  // Header
  const header = document.createElement('div');
  header.style.borderBottom = '2px solid #4C1D95';
  header.style.paddingBottom = '14px';
  header.style.marginBottom = '24px';
  header.style.display = 'flex';
  header.style.justifyContent = 'space-between';
  header.style.alignItems = 'baseline';
  header.style.gap = '16px';

  const h1 = document.createElement('div');
  h1.textContent = (title || 'ClearDoc Document').replace(/_/g, ' ');
  h1.style.fontSize = '21px';
  h1.style.fontWeight = '700';
  h1.style.color = '#0f172a';
  h1.style.wordBreak = 'break-word';

  const dateEl = document.createElement('div');
  dateEl.textContent = todayIso();
  dateEl.style.fontSize = '12px';
  dateEl.style.color = '#64748b';
  dateEl.style.whiteSpace = 'nowrap';

  header.appendChild(h1);
  header.appendChild(dateEl);
  host.appendChild(header);

  // Body paragraphs rendered safely via textContent (never innerHTML)
  const lines = cleanText.split(/\r?\n/);
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      const spacer = document.createElement('div');
      spacer.style.height = '10px';
      host.appendChild(spacer);
      continue;
    }

    const p = document.createElement('p');
    p.style.margin = '0 0 8px 0';
    p.style.whiteSpace = 'pre-wrap';
    p.style.wordBreak = 'break-word';
    p.style.color = '#111827';

    if (trimmed.startsWith('### ')) {
      p.textContent = trimmed.slice(4);
      p.style.fontSize = '16px';
      p.style.fontWeight = '700';
      p.style.color = '#4C1D95';
      p.style.marginTop = '14px';
    } else if (trimmed.startsWith('## ')) {
      p.textContent = trimmed.slice(3);
      p.style.fontSize = '18px';
      p.style.fontWeight = '700';
      p.style.color = '#0f172a';
      p.style.marginTop = '16px';
    } else if (trimmed.startsWith('# ')) {
      p.textContent = trimmed.slice(2);
      p.style.fontSize = '20px';
      p.style.fontWeight = '700';
      p.style.color = '#0f172a';
      p.style.marginTop = '16px';
    } else {
      // Strip inline ** markdown markers neatly while keeping bold runs safe via <strong> nodes
      const parts = rawLine.split(/(\*\*[^*]+\*\*)/g);
      for (const part of parts) {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
          const strong = document.createElement('strong');
          strong.textContent = part.slice(2, -2);
          p.appendChild(strong);
        } else {
          p.appendChild(document.createTextNode(part));
        }
      }
    }

    host.appendChild(p);
  }

  document.body.appendChild(host);
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    const renderPromise = html2canvas(host, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
      windowWidth: 794,
      onclone: (clonedDoc) => {
        // Strip Tailwind v4 styles (oklch/oklab/color-mix) that html2canvas v1 cannot parse
        clonedDoc.querySelectorAll('style').forEach((node) => node.remove());
        clonedDoc.querySelectorAll('link[rel="stylesheet"]').forEach((link) => {
          const href = link.getAttribute('href') || '';
          if (!href.includes('fonts.googleapis.com')) {
            link.remove();
          }
        });
        clonedDoc.documentElement.className = '';
        clonedDoc.documentElement.style.cssText = 'margin:0;padding:0;background:#ffffff;color:#111827;';
        clonedDoc.body.className = '';
        clonedDoc.body.style.cssText = 'margin:0;padding:0;background:#ffffff;color:#111827;';
        const clonedHost = clonedDoc.body.querySelector('[data-cleardoc-pdf-host="true"]');
        if (clonedHost instanceof HTMLElement) {
          Array.from(clonedDoc.body.children).forEach((child) => {
            if (child !== clonedHost) child.remove();
          });
          clonedHost.style.position = 'static';
          clonedHost.style.left = '0';
          clonedHost.style.top = '0';
        }
      },
    });

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => reject(new Error('html2canvas timed out')), 12000);
    });

    const fullCanvas = await Promise.race([renderPromise, timeoutPromise]);
    try {
      if (fullCanvas.width === 0 || fullCanvas.height === 0) {
        throw new Error('Rendered PDF canvas is empty');
      }

      const fullCtx = fullCanvas.getContext('2d');
      if (!fullCtx) {
        throw new Error('Canvas 2D context unavailable');
      }

      const a4Ratio = 297 / 210;
      const pageWpx = fullCanvas.width;
      const maxPageHpx = Math.floor(pageWpx * a4Ratio) - 48; // bottom breathing room

      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
      let offsetY = 0;
      let pageCount = 0;

      while (offsetY < fullCanvas.height) {
        let sliceH = Math.min(maxPageHpx, fullCanvas.height - offsetY);
        if (offsetY + sliceH < fullCanvas.height) {
          const safeY = findSafeSplitY(fullCtx, pageWpx, offsetY + sliceH, fullCanvas.height);
          if (safeY > offsetY + 120) {
            sliceH = safeY - offsetY;
          }
        }

        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = pageWpx;
        pageCanvas.height = sliceH;
        try {
          const pctx = pageCanvas.getContext('2d');
          if (!pctx) throw new Error('Page canvas context unavailable');
          pctx.fillStyle = '#ffffff';
          pctx.fillRect(0, 0, pageWpx, sliceH);
          pctx.drawImage(fullCanvas, 0, offsetY, pageWpx, sliceH, 0, 0, pageWpx, sliceH);

          if (pageCount > 0) doc.addPage('a4', 'portrait');
          const renderHmm = (sliceH / pageWpx) * 210;
          const topPadMm = pageCount === 0 ? 0 : 8;
          doc.addImage(
            pageCanvas.toDataURL('image/jpeg', 0.92),
            'JPEG',
            0,
            topPadMm,
            210,
            Math.min(297 - topPadMm, renderHmm),
            undefined,
            'FAST'
          );
        } finally {
          pageCanvas.width = 0;
          pageCanvas.height = 0;
        }

        offsetY += sliceH;
        pageCount++;
      }

      return { blob: doc.output('blob'), pageCount: Math.max(1, pageCount) };
    } finally {
      fullCanvas.width = 0;
      fullCanvas.height = 0;
    }
  } catch (html2canvasErr) {
    console.warn('html2canvas PDF export failed, switching to Canvas 2D fallback:', html2canvasErr);
    try {
      return renderUnicodeTextCanvasFallback(title, cleanText);
    } catch (canvasErr) {
      console.warn('Canvas 2D PDF export failed, switching to direct jsPDF fallback:', canvasErr);
      return renderPlainTextJsPdfFallback(title, cleanText);
    }
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
    if (host.parentNode) {
      host.parentNode.removeChild(host);
    }
  }
}

/**
 * Generates a clean multi-page A4 PDF directly from typed/extracted text (English, Bengali, Hindi)
 * and triggers an immediate browser download.
 */
export async function downloadCleanTypedPdf(
  text: string,
  fileName = 'ClearDoc_Typed.pdf',
  title?: string
): Promise<File> {
  const normalizedName = fileName.toLowerCase().endsWith('.pdf')
    ? fileName
    : `${fileName}.pdf`;
  const heading = title ?? normalizedName.replace(/\.pdf$/i, '');
  const { blob } = await exportUnicodeTextToPdf(heading, text);
  const file = new File([blob], normalizedName, { type: 'application/pdf' });
  downloadPdfFile(file);
  return file;
}
