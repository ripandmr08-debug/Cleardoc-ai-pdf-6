import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  clampFontSize,
  computeBackgroundColorFromSamples,
  NormalizedRotation,
  TextAnnotation,
  TextFontStyle,
  UnicodeTextRasterResult,
  wrapTextToWidth,
} from './pdfEditorModel';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfTextSpan {
  id: string;
  text: string;
  /** Normalized 0..1 visual coordinates at the page's intrinsic baseRotation */
  xNorm: number;
  yNorm: number;
  wNorm: number;
  hNorm: number;
  /** Font size in PDF points */
  fontSizePt: number;
  isBold: boolean;
  fontStyle: TextFontStyle;
  /** Line grouping index for double-click sentence/line selection */
  lineGroup: number;
}

export interface RenderedPdfSourcePage {
  imageUrl: string;
  textSpans: PdfTextSpan[];
}

function detectFontStyleFromPdfName(name: string): { isBold: boolean; fontStyle: TextFontStyle } {
  const lower = (name || '').toLowerCase();
  const isBold =
    lower.includes('bold') ||
    lower.includes('black') ||
    lower.includes('heavy') ||
    lower.includes('semibold') ||
    lower.includes('demi');
  let fontStyle: TextFontStyle = 'sans';
  if (
    lower.includes('times') ||
    lower.includes('serif') ||
    lower.includes('georgia') ||
    lower.includes('garamond') ||
    lower.includes('palatino') ||
    lower.includes('cambria')
  ) {
    fontStyle = 'serif';
  } else if (
    lower.includes('courier') ||
    lower.includes('mono') ||
    lower.includes('consolas') ||
    lower.includes('menlo')
  ) {
    fontStyle = 'mono';
  }
  return { isBold, fontStyle };
}

function getCssFontFamily(style: TextFontStyle): string {
  if (style === 'serif') {
    return "Georgia, 'Times New Roman', 'Noto Sans Bengali', 'Noto Sans Devanagari', serif";
  }
  if (style === 'mono') {
    return "'Courier New', Courier, ui-monospace, monospace";
  }
  return "'Noto Sans', 'Noto Sans Bengali', 'Noto Sans Devanagari', system-ui, sans-serif";
}

function splitTextItemIntoWordSpans(params: {
  pageNum: number;
  itemIdx: number;
  str: string;
  leftPt: number;
  topPt: number;
  widthPt: number;
  heightPt: number;
  fontSizePt: number;
  isBold: boolean;
  fontStyle: TextFontStyle;
  viewportW: number;
  viewportH: number;
  measureCtx: CanvasRenderingContext2D | null;
}): PdfTextSpan[] {
  const {
    pageNum,
    itemIdx,
    str,
    leftPt,
    topPt,
    widthPt,
    heightPt,
    fontSizePt,
    isBold,
    fontStyle,
    viewportW,
    viewportH,
    measureCtx,
  } = params;

  const trimmed = str.trim();
  if (!trimmed) return [];

  // Split into alternating word and whitespace tokens so every word can be tapped individually
  const tokens = str.match(/\S+|\s+/g) || [str];
  const nonSpaceTokens = tokens.filter((tk) => tk.trim().length > 0);

  if (nonSpaceTokens.length <= 1) {
    const xNorm = Math.max(0, Math.min(0.99, leftPt / Math.max(1, viewportW)));
    const yNorm = Math.max(0, Math.min(0.99, topPt / Math.max(1, viewportH)));
    const wNorm = Math.max(0.008, Math.min(1 - xNorm, widthPt / Math.max(1, viewportW)));
    const hNorm = Math.max(0.01, Math.min(1 - yNorm, heightPt / Math.max(1, viewportH)));
    return [
      {
        id: `sp_${pageNum}_${itemIdx}_0`,
        text: trimmed,
        xNorm,
        yNorm,
        wNorm,
        hNorm,
        fontSizePt: clampFontSize(fontSizePt),
        isBold,
        fontStyle,
        lineGroup: Math.round(yNorm * 120),
      },
    ];
  }

  if (measureCtx) {
    measureCtx.font = `${isBold ? '700' : '400'} ${Math.max(8, fontSizePt)}px ${getCssFontFamily(fontStyle)}`;
  }
  const tokenWidths = tokens.map((tk) =>
    measureCtx ? Math.max(1, measureCtx.measureText(tk).width) : Math.max(1, tk.length)
  );
  const totalMeasured = tokenWidths.reduce((sum, w) => sum + w, 0) || 1;
  const scale = widthPt / totalMeasured;

  const spans: PdfTextSpan[] = [];
  let cursorPt = leftPt;
  let wordCounter = 0;

  tokens.forEach((tk, idx) => {
    const tkWidthPt = tokenWidths[idx] * scale;
    if (tk.trim().length > 0) {
      const xNorm = Math.max(0, Math.min(0.99, cursorPt / Math.max(1, viewportW)));
      const yNorm = Math.max(0, Math.min(0.99, topPt / Math.max(1, viewportH)));
      const wNorm = Math.max(0.008, Math.min(1 - xNorm, tkWidthPt / Math.max(1, viewportW)));
      const hNorm = Math.max(0.01, Math.min(1 - yNorm, heightPt / Math.max(1, viewportH)));
      spans.push({
        id: `sp_${pageNum}_${itemIdx}_${wordCounter++}`,
        text: tk,
        xNorm,
        yNorm,
        wNorm,
        hNorm,
        fontSizePt: clampFontSize(fontSizePt),
        isBold,
        fontStyle,
        lineGroup: Math.round(yNorm * 120),
      });
    }
    cursorPt += tkWidthPt;
  });

  return spans;
}

/**
 * Renders every page of a PDF byte buffer to crisp JPEG data URLs AND extracts selectable
 * word-level text geometry for the interactive "Edit / Cut Text" layer.
 */
export async function renderPdfSourcePagesWithText(
  pdfBytes: Uint8Array,
  maxDim = 1180
): Promise<RenderedPdfSourcePage[]> {
  // Clone bytes because pdf.js transfers/detaches the underlying ArrayBuffer to its worker
  const copy = new Uint8Array(pdfBytes.byteLength);
  copy.set(pdfBytes);

  const loadingTask = pdfjsLib.getDocument({ data: copy });
  let pdf: pdfjsLib.PDFDocumentProxy | null = null;
  const rendered: RenderedPdfSourcePage[] = [];

  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d');

  try {
    pdf = await loadingTask.promise;
    const total = pdf.numPages;
    const effectiveMaxDim = total > 25 ? Math.min(maxDim, 820) : maxDim;

    for (let pageNum = 1; pageNum <= total; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const canvas = document.createElement('canvas');
      try {
        const baseViewport = page.getViewport({ scale: 1 });
        const scale = Math.min(
          2,
          effectiveMaxDim / Math.max(1, baseViewport.width, baseViewport.height)
        );
        const viewport = page.getViewport({ scale });
        canvas.width = Math.max(1, Math.ceil(viewport.width));
        canvas.height = Math.max(1, Math.ceil(viewport.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        const imageUrl = canvas.toDataURL('image/jpeg', 0.88);

        // Extract selectable text spans mapped accurately to baseViewport (scale = 1)
        const textSpans: PdfTextSpan[] = [];
        try {
          const textContent = await page.getTextContent();
          const styles = (textContent.styles || {}) as Record<string, { fontFamily?: string }>;
          textContent.items.forEach((rawItem, itemIdx) => {
            if (!('str' in rawItem) || !rawItem.str || !rawItem.str.trim()) return;
            const tx = pdfjsLib.Util.transform(baseViewport.transform, rawItem.transform);
            const fontHeightPt = Math.max(
              4,
              Math.hypot(tx[2], tx[3]) || Math.hypot(tx[0], tx[1]) || rawItem.height || 12
            );
            const rawWidthPt =
              typeof rawItem.width === 'number' && rawItem.width > 0
                ? rawItem.width
                : rawItem.str.length * fontHeightPt * 0.54;
            const leftPt = tx[4];
            const baselineY = tx[5];
            const topPt = baselineY - fontHeightPt * 0.88;
            const heightPt = fontHeightPt * 1.18;

            const styleMeta = styles[rawItem.fontName]?.fontFamily || '';
            const { isBold, fontStyle } = detectFontStyleFromPdfName(
              `${rawItem.fontName || ''} ${styleMeta}`
            );

            const wordSpans = splitTextItemIntoWordSpans({
              pageNum,
              itemIdx,
              str: rawItem.str,
              leftPt,
              topPt,
              widthPt: rawWidthPt,
              heightPt,
              fontSizePt: fontHeightPt,
              isBold,
              fontStyle,
              viewportW: baseViewport.width,
              viewportH: baseViewport.height,
              measureCtx,
            });
            textSpans.push(...wordSpans);
          });
        } catch {
          // Scanned PDFs or pages without text layers simply have zero selectable spans
        }

        rendered.push({ imageUrl, textSpans });
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();
      }
    }
    return rendered;
  } finally {
    measureCanvas.width = 0;
    measureCanvas.height = 0;
    if (pdf) {
      await pdf.cleanup().catch(() => {});
    }
    await loadingTask.destroy().catch(() => {});
  }
}

/** Backwards-compatible wrapper returning only preview image URLs */
export async function renderPdfSourcePages(
  pdfBytes: Uint8Array,
  maxDim = 1180
): Promise<string[]> {
  const pages = await renderPdfSourcePagesWithText(pdfBytes, maxDim);
  return pages.map((p) => p.imageUrl);
}

// Small LRU cache of decoded page pixel buffers for instant (<2ms) background color sampling
const pixelCache = new Map<string, { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }>();

async function getDecodedPageCanvas(
  imageUrl: string,
  addedRotation: NormalizedRotation
): Promise<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null> {
  const cacheKey = `${addedRotation}:${imageUrl.slice(0, 64)}:${imageUrl.length}`;
  const existing = pixelCache.get(cacheKey);
  if (existing) return existing;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || 1;
      const h = img.naturalHeight || 1;
      const swapped = addedRotation === 90 || addedRotation === 270;
      const canvas = document.createElement('canvas');
      canvas.width = swapped ? h : w;
      canvas.height = swapped ? w : h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((addedRotation * Math.PI) / 180);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      ctx.restore();

      if (pixelCache.size >= 12) {
        const oldestKey = pixelCache.keys().next().value;
        if (oldestKey) {
          const old = pixelCache.get(oldestKey);
          if (old) {
            old.canvas.width = 0;
            old.canvas.height = 0;
          }
          pixelCache.delete(oldestKey);
        }
      }
      const entry = { canvas, ctx };
      pixelCache.set(cacheKey, entry);
      resolve(entry);
    };
    img.onerror = () => resolve(null);
    img.src = imageUrl;
  });
}

/**
 * Automatically samples the surrounding page background color just outside a target box
 * so erased/cut words or whiteout patches blend seamlessly with white, cream, or colored banners.
 */
export async function samplePageBackgroundColor(
  imageUrl: string | undefined,
  xNorm: number,
  yNorm: number,
  wNorm: number,
  hNorm: number,
  addedRotation: NormalizedRotation = 0
): Promise<string> {
  if (!imageUrl) return '#ffffff';
  const entry = await getDecodedPageCanvas(imageUrl, addedRotation);
  if (!entry) return '#ffffff';

  const { canvas, ctx } = entry;
  const W = canvas.width;
  const H = canvas.height;
  if (W < 4 || H < 4) return '#ffffff';

  const x0 = Math.max(0, Math.min(W - 1, Math.floor(xNorm * W)));
  const y0 = Math.max(0, Math.min(H - 1, Math.floor(yNorm * H)));
  const x1 = Math.max(x0 + 1, Math.min(W - 1, Math.ceil((xNorm + wNorm) * W)));
  const y1 = Math.max(y0 + 1, Math.min(H - 1, Math.ceil((yNorm + hNorm) * H)));

  const pad = Math.max(3, Math.min(8, Math.round(Math.min(W, H) * 0.005)));
  const sampleCoords: Array<[number, number]> = [];
  const stepX = Math.max(1, Math.floor((x1 - x0 + pad * 2) / 14));
  const stepY = Math.max(1, Math.floor((y1 - y0 + pad * 2) / 8));

  // Top & bottom perimeter just outside the box
  const topY = Math.max(0, y0 - pad);
  const botY = Math.min(H - 1, y1 + pad);
  for (let x = Math.max(0, x0 - pad); x <= Math.min(W - 1, x1 + pad); x += stepX) {
    sampleCoords.push([x, topY], [x, botY]);
  }
  // Left & right perimeter just outside the box
  const leftX = Math.max(0, x0 - pad);
  const rightX = Math.min(W - 1, x1 + pad);
  for (let y = Math.max(0, y0 - pad); y <= Math.min(H - 1, y1 + pad); y += stepY) {
    sampleCoords.push([leftX, y], [rightX, y]);
  }

  const samples: Array<{ r: number; g: number; b: number }> = [];
  for (const [sx, sy] of sampleCoords) {
    const pixel = ctx.getImageData(sx, sy, 1, 1).data;
    samples.push({ r: pixel[0], g: pixel[1], b: pixel[2] });
  }

  return computeBackgroundColorFromSamples(samples);
}

/**
 * Renders non-Latin Unicode text (such as Bengali or Hindi) onto a high-DPI canvas with
 * matching font weight, font style, wrapping, and optional background fill so pdf-lib embeds
 * it losslessly without WinAnsi encoding errors.
 */
export async function renderUnicodeTextToPngBytes(
  annotation: TextAnnotation,
  maxWidthPt?: number
): Promise<UnicodeTextRasterResult | null> {
  if (!annotation.text.trim()) return null;

  const fontSizePt = clampFontSize(annotation.fontSize);
  const scale = fontSizePt >= 48 ? 2 : 3;
  const lineHeightPt = fontSizePt * 1.28;
  const fontPx = fontSizePt * scale;
  const lineHeightPx = lineHeightPt * scale;
  const padPx = Math.ceil(fontPx * 0.22);
  const fontWeight = annotation.fontWeight === 'bold' ? '700' : '400';
  const fontFamily = getCssFontFamily(annotation.fontStyle ?? 'sans');

  const canvas = document.createElement('canvas');
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.font = `${fontWeight} ${fontPx}px ${fontFamily}`;

    const maxWrapPx = maxWidthPt ? Math.max(fontPx * 2, maxWidthPt * scale - padPx * 2) : 0;
    const lines = wrapTextToWidth(annotation.text, maxWrapPx, (s) => ctx.measureText(s).width);

    let maxWidthPx = 10;
    for (const line of lines) {
      const w = ctx.measureText(line || ' ').width;
      if (w > maxWidthPx) maxWidthPx = w;
    }

    canvas.width = Math.max(16, Math.ceil(maxWidthPx + padPx * 2));
    canvas.height = Math.max(16, Math.ceil(lines.length * lineHeightPx + padPx * 2));

    if (annotation.bgColorHex) {
      ctx.fillStyle = annotation.bgColorHex;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    ctx.font = `${fontWeight} ${fontPx}px ${fontFamily}`;
    ctx.fillStyle = annotation.colorHex || '#111827';
    ctx.textBaseline = 'top';

    lines.forEach((line, idx) => {
      ctx.fillText(line, padPx, padPx + idx * lineHeightPx);
    });

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (!blob) return null;
    const pngBytes = new Uint8Array(await blob.arrayBuffer());
    return {
      pngBytes,
      widthPt: canvas.width / scale,
      heightPt: canvas.height / scale,
    };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
