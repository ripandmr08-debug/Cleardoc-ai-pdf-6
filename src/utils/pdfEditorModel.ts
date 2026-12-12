import { degrees, LineCapStyle, PDFDocument, PDFFont, rgb, StandardFonts } from 'pdf-lib';

export type PdfEditorTool = 'editText' | 'text' | 'draw' | 'pages' | 'merge';

export type EditTextSubMode = 'select' | 'whiteoutBox' | 'whiteoutBrush';

export type NormalizedRotation = 0 | 90 | 180 | 270;

export type TextFontStyle = 'sans' | 'serif' | 'mono';

export type TextFontWeight = 'normal' | 'bold';

export interface EditorPageItem {
  id: string;
  sourceDocIndex: number;
  sourcePageIndex: number;
  baseRotation: NormalizedRotation;
  addedRotation: NormalizedRotation;
  widthPt: number;
  heightPt: number;
}

export interface TextAnnotation {
  id: string;
  pageId: string;
  text: string;
  /** Normalized 0..1 horizontal position from left of visually rotated page */
  xNorm: number;
  /** Normalized 0..1 vertical position from top of visually rotated page */
  yNorm: number;
  /** Optional normalized box width (0.06..0.96) for wrapping & corner resizing */
  widthNorm?: number;
  /** Font size in PDF points (4..96) */
  fontSize: number;
  /** Hex color like #111827 */
  colorHex: string;
  /** Normal or Bold */
  fontWeight?: TextFontWeight;
  /** Sans, Serif, or Monospace */
  fontStyle?: TextFontStyle;
  /** Optional solid background fill hex (null/undefined = transparent) */
  bgColorHex?: string | null;
}

export interface CoverPatch {
  id: string;
  pageId: string;
  /** Normalized 0..1 visual box on the page */
  xNorm: number;
  yNorm: number;
  wNorm: number;
  hNorm: number;
  /** Hex color sampled from surrounding page background */
  colorHex: string;
}

export interface DrawPoint {
  xNorm: number;
  yNorm: number;
}

export interface DrawStroke {
  id: string;
  pageId: string;
  points: DrawPoint[];
  colorHex: string;
  /** Stroke thickness in PDF points (1.5..40) */
  strokeWidth: number;
}

export interface EditorSnapshot {
  pages: EditorPageItem[];
  textAnnotations: TextAnnotation[];
  drawStrokes: DrawStroke[];
  coverPatches: CoverPatch[];
  whiteoutStrokes: DrawStroke[];
}

export interface EditorHistoryState {
  past: EditorSnapshot[];
  present: EditorSnapshot;
  future: EditorSnapshot[];
}

export interface UnicodeTextRasterResult {
  pngBytes: Uint8Array;
  widthPt: number;
  heightPt: number;
}

export type UnicodeTextRasterizer = (
  annotation: TextAnnotation,
  maxWidthPt?: number
) => Promise<UnicodeTextRasterResult | null>;

export const MIN_FONT_SIZE_PT = 4;
export const MAX_FONT_SIZE_PT = 96;
export const FONT_SIZE_PRESETS = [4, 6, 8, 10, 12, 14, 18, 24, 36, 48, 64, 72, 96] as const;
export const MAX_HISTORY_STEPS = 60;

export function clampFontSize(size: number): number {
  if (!Number.isFinite(size)) return 16;
  return Math.max(MIN_FONT_SIZE_PT, Math.min(MAX_FONT_SIZE_PT, Math.round(size)));
}

export function stepFontSize(current: number, direction: 1 | -1): number {
  const safe = clampFontSize(current);
  let delta = 2;
  if (direction === 1) {
    if (safe < 12) delta = 1;
    else if (safe < 36) delta = 2;
    else if (safe < 72) delta = 4;
    else delta = 8;
  } else {
    if (safe <= 12) delta = 1;
    else if (safe <= 36) delta = 2;
    else if (safe <= 72) delta = 4;
    else delta = 8;
  }
  return clampFontSize(safe + direction * delta);
}

export function cloneEditorSnapshot(snap: EditorSnapshot): EditorSnapshot {
  return {
    pages: snap.pages.map((p) => ({ ...p })),
    textAnnotations: snap.textAnnotations.map((a) => ({ ...a })),
    drawStrokes: snap.drawStrokes.map((s) => ({
      ...s,
      points: s.points.map((pt) => ({ ...pt })),
    })),
    coverPatches: snap.coverPatches.map((c) => ({ ...c })),
    whiteoutStrokes: snap.whiteoutStrokes.map((s) => ({
      ...s,
      points: s.points.map((pt) => ({ ...pt })),
    })),
  };
}

export function createEmptySnapshot(): EditorSnapshot {
  return {
    pages: [],
    textAnnotations: [],
    drawStrokes: [],
    coverPatches: [],
    whiteoutStrokes: [],
  };
}

export function createHistoryState(initial: EditorSnapshot): EditorHistoryState {
  return {
    past: [],
    present: cloneEditorSnapshot(initial),
    future: [],
  };
}

export function pushHistorySnapshot(
  state: EditorHistoryState,
  next: EditorSnapshot,
  maxSteps = MAX_HISTORY_STEPS
): EditorHistoryState {
  const nextPast = [...state.past, cloneEditorSnapshot(state.present)];
  const trimmedPast = nextPast.length > maxSteps ? nextPast.slice(nextPast.length - maxSteps) : nextPast;
  return {
    past: trimmedPast,
    present: cloneEditorSnapshot(next),
    future: [],
  };
}

export function replaceHistoryPresent(
  state: EditorHistoryState,
  next: EditorSnapshot
): EditorHistoryState {
  return {
    ...state,
    present: cloneEditorSnapshot(next),
  };
}

export function canUndo(state: EditorHistoryState): boolean {
  return state.past.length > 0;
}

export function canRedo(state: EditorHistoryState): boolean {
  return state.future.length > 0;
}

export function undoHistory(state: EditorHistoryState): EditorHistoryState {
  if (state.past.length === 0) return state;
  const previous = state.past[state.past.length - 1];
  return {
    past: state.past.slice(0, -1),
    present: cloneEditorSnapshot(previous),
    future: [cloneEditorSnapshot(state.present), ...state.future],
  };
}

export function redoHistory(state: EditorHistoryState): EditorHistoryState {
  if (state.future.length === 0) return state;
  const next = state.future[0];
  return {
    past: [...state.past, cloneEditorSnapshot(state.present)],
    present: cloneEditorSnapshot(next),
    future: state.future.slice(1),
  };
}

export function normalizeRotation(deg: number): NormalizedRotation {
  const mod = ((Math.round(deg / 90) * 90) % 360 + 360) % 360;
  if (mod === 90 || mod === 180 || mod === 270) return mod;
  return 0;
}

export function getEffectivePageMetrics(page: EditorPageItem): {
  width: number;
  height: number;
  totalRotation: NormalizedRotation;
} {
  const totalRotation = normalizeRotation(page.baseRotation + page.addedRotation);
  const swapped = totalRotation === 90 || totalRotation === 270;
  return {
    width: swapped ? page.heightPt : page.widthPt,
    height: swapped ? page.widthPt : page.heightPt,
    totalRotation,
  };
}

export function rotateEditorPage(
  pages: EditorPageItem[],
  pageId: string,
  delta: 90 | -90 = 90
): EditorPageItem[] {
  return pages.map((page) =>
    page.id === pageId
      ? { ...page, addedRotation: normalizeRotation(page.addedRotation + delta) }
      : page
  );
}

export function reorderEditorPage(
  pages: EditorPageItem[],
  fromIndex: number,
  toIndex: number
): EditorPageItem[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= pages.length ||
    toIndex >= pages.length ||
    fromIndex === toIndex
  ) {
    return pages;
  }
  const next = [...pages];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function deleteEditorPage(pages: EditorPageItem[], pageId: string): EditorPageItem[] {
  if (pages.length <= 1) return pages;
  return pages.filter((page) => page.id !== pageId);
}

export function clampNorm(value: number, min = 0.01, max = 0.99): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.max(min, Math.min(max, value));
}

export function hexToRgb01(hex: string): { r: number; g: number; b: number } {
  const cleaned = (hex || '').trim().replace(/^#/, '');
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : cleaned;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return { r: 0.07, g: 0.09, b: 0.15 };
  }
  return {
    r: parseInt(full.slice(0, 2), 16) / 255,
    g: parseInt(full.slice(2, 4), 16) / 255,
    b: parseInt(full.slice(4, 6), 16) / 255,
  };
}

export function rgb255ToHex(r: number, g: number, b: number): string {
  const clampByte = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  const toHex = (n: number) => clampByte(n).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Computes a clean background hex color from sampled RGB border pixels around a text box.
 * Uses quantized mode + brightness bias so stray dark glyph pixels adjacent to the box
 * do not contaminate the sampled paper/banner color.
 */
export function computeBackgroundColorFromSamples(
  samples: Array<{ r: number; g: number; b: number }>
): string {
  if (!samples || samples.length === 0) return '#ffffff';

  const buckets = new Map<string, { count: number; sumR: number; sumG: number; sumB: number; lum: number }>();
  for (const s of samples) {
    const qr = Math.round(s.r / 8) * 8;
    const qg = Math.round(s.g / 8) * 8;
    const qb = Math.round(s.b / 8) * 8;
    const key = `${qr},${qg},${qb}`;
    const lum = 0.299 * s.r + 0.587 * s.g + 0.114 * s.b;
    const existing = buckets.get(key);
    if (existing) {
      existing.count += 1;
      existing.sumR += s.r;
      existing.sumG += s.g;
      existing.sumB += s.b;
      existing.lum += lum;
    } else {
      buckets.set(key, { count: 1, sumR: s.r, sumG: s.g, sumB: s.b, lum });
    }
  }

  let best: { count: number; sumR: number; sumG: number; sumB: number; lum: number } | null = null;
  let bestScore = -1;
  for (const bucket of buckets.values()) {
    // Slightly prefer lighter clusters when counts are very close (paper background vs dark ink edge)
    const avgLum = bucket.lum / bucket.count;
    const score = bucket.count * (1 + (avgLum / 255) * 0.12);
    if (score > bestScore) {
      bestScore = score;
      best = bucket;
    }
  }

  if (!best) return '#ffffff';
  return rgb255ToHex(best.sumR / best.count, best.sumG / best.count, best.sumB / best.count);
}

/**
 * Checks whether text can be safely encoded by pdf-lib's StandardFonts (WinAnsi).
 * Non-Latin scripts (Bengali, Hindi, etc.) return false so they can be rasterized sharply.
 */
export function isWinAnsiSafe(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 10 || code === 13 || code === 9) continue;
    if (code < 32 || code > 255) return false;
  }
  return true;
}

export function selectStandardFont(
  fontStyle: TextFontStyle = 'sans',
  fontWeight: TextFontWeight = 'normal'
): StandardFonts {
  if (fontStyle === 'serif') {
    return fontWeight === 'bold' ? StandardFonts.TimesRomanBold : StandardFonts.TimesRoman;
  }
  if (fontStyle === 'mono') {
    return fontWeight === 'bold' ? StandardFonts.CourierBold : StandardFonts.Courier;
  }
  return fontWeight === 'bold' ? StandardFonts.HelveticaBold : StandardFonts.Helvetica;
}

/**
 * Transforms a normalized rectangle on an un-added-rotation rendered page into visual coordinates
 * after clockwise `addedRotation` (0/90/180/270).
 */
export function transformNormRectForAddedRotation(
  rect: { xNorm: number; yNorm: number; wNorm: number; hNorm: number },
  addedRotation: NormalizedRotation
): { xNorm: number; yNorm: number; wNorm: number; hNorm: number } {
  const { xNorm: x, yNorm: y, wNorm: w, hNorm: h } = rect;
  switch (addedRotation) {
    case 90:
      return { xNorm: 1 - (y + h), yNorm: x, wNorm: h, hNorm: w };
    case 180:
      return { xNorm: 1 - (x + w), yNorm: 1 - (y + h), wNorm: w, hNorm: h };
    case 270:
      return { xNorm: y, yNorm: 1 - (x + w), wNorm: h, hNorm: w };
    case 0:
    default:
      return { xNorm: x, yNorm: y, wNorm: w, hNorm: h };
  }
}

/**
 * Maps normalized visual coordinates (u: 0..1 left-to-right, v: 0..1 top-to-bottom on the
 * visually rotated page) into unrotated PDF media-box coordinates (x, y) and text rotation angle.
 */
export function mapDisplayNormToPdfPoint(
  xNorm: number,
  yNorm: number,
  rawW: number,
  rawH: number,
  totalRotation: NormalizedRotation
): { x: number; y: number; textRotateDeg: NormalizedRotation } {
  const u = Math.max(0, Math.min(1, xNorm));
  const v = Math.max(0, Math.min(1, yNorm));

  switch (totalRotation) {
    case 90:
      return {
        x: v * rawW,
        y: u * rawH,
        textRotateDeg: 90,
      };
    case 180:
      return {
        x: (1 - u) * rawW,
        y: v * rawH,
        textRotateDeg: 180,
      };
    case 270:
      return {
        x: (1 - v) * rawW,
        y: (1 - u) * rawH,
        textRotateDeg: 270,
      };
    case 0:
    default:
      return {
        x: u * rawW,
        y: (1 - v) * rawH,
        textRotateDeg: 0,
      };
  }
}

/**
 * Maps a normalized visual rectangle to an axis-aligned PDF media-box rectangle for any
 * 90-degree multiple page rotation.
 */
export function mapDisplayRectToPdfRect(
  xNorm: number,
  yNorm: number,
  wNorm: number,
  hNorm: number,
  rawW: number,
  rawH: number,
  totalRotation: NormalizedRotation
): { x: number; y: number; width: number; height: number } {
  const p1 = mapDisplayNormToPdfPoint(xNorm, yNorm, rawW, rawH, totalRotation);
  const p2 = mapDisplayNormToPdfPoint(xNorm + wNorm, yNorm + hNorm, rawW, rawH, totalRotation);
  return {
    x: Math.min(p1.x, p2.x),
    y: Math.min(p1.y, p2.y),
    width: Math.abs(p2.x - p1.x),
    height: Math.abs(p2.y - p1.y),
  };
}

export function wrapTextToWidth(
  text: string,
  maxWidthPt: number,
  measureWidth: (s: string) => number
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const result: string[] = [];

  for (const para of paragraphs) {
    if (!para) {
      result.push('');
      continue;
    }
    if (maxWidthPt <= 0 || measureWidth(para) <= maxWidthPt) {
      result.push(para);
      continue;
    }
    const words = para.split(/(\s+)/);
    let current = '';
    for (const token of words) {
      const candidate = current + token;
      if (current && measureWidth(candidate) > maxWidthPt) {
        result.push(current.trimEnd());
        current = token.trimStart();
      } else {
        current = candidate;
      }
    }
    if (current) result.push(current);
  }
  return result.length > 0 ? result : [''];
}

export function buildEditedFilename(originalName: string): string {
  const trimmed = (originalName || 'Document.pdf').trim();
  const base = trimmed.replace(/\.pdf$/i, '') || 'Document';
  const cleanBase = base.replace(/_edited$/i, '');
  return `${cleanBase}_edited.pdf`;
}

export async function inspectPdfSource(
  pdfBytes: Uint8Array,
  sourceDocIndex: number
): Promise<EditorPageItem[]> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const pdfPages = doc.getPages();
  const now = Date.now();
  return pdfPages.map((page, index) => {
    const { width, height } = page.getSize();
    const baseRotation = normalizeRotation(page.getRotation().angle);
    return {
      id: `epg_${sourceDocIndex}_${index}_${now}_${Math.random().toString(36).slice(2, 6)}`,
      sourceDocIndex,
      sourcePageIndex: index,
      baseRotation,
      addedRotation: 0,
      widthPt: Math.max(1, width),
      heightPt: Math.max(1, height),
    };
  });
}

function drawVectorStrokeList(
  copiedPage: ReturnType<PDFDocument['addPage']>,
  strokes: DrawStroke[],
  rawW: number,
  rawH: number,
  totalRotation: NormalizedRotation
) {
  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    const { r, g, b } = hexToRgb01(stroke.colorHex);
    const color = rgb(r, g, b);
    const thickness = Math.max(1, Math.min(48, stroke.strokeWidth));

    if (stroke.points.length === 1) {
      const pt = mapDisplayNormToPdfPoint(
        stroke.points[0].xNorm,
        stroke.points[0].yNorm,
        rawW,
        rawH,
        totalRotation
      );
      copiedPage.drawCircle({
        x: pt.x,
        y: pt.y,
        size: thickness / 2,
        color,
      });
      continue;
    }

    for (let i = 1; i < stroke.points.length; i++) {
      const a = mapDisplayNormToPdfPoint(
        stroke.points[i - 1].xNorm,
        stroke.points[i - 1].yNorm,
        rawW,
        rawH,
        totalRotation
      );
      const bPt = mapDisplayNormToPdfPoint(
        stroke.points[i].xNorm,
        stroke.points[i].yNorm,
        rawW,
        rawH,
        totalRotation
      );
      copiedPage.drawLine({
        start: { x: a.x, y: a.y },
        end: { x: bPt.x, y: bPt.y },
        thickness,
        color,
        lineCap: LineCapStyle.Round,
      });
    }
  }
}

export async function buildEditedPdfBytes(params: {
  sources: Uint8Array[];
  pages: EditorPageItem[];
  textAnnotations: TextAnnotation[];
  drawStrokes: DrawStroke[];
  coverPatches?: CoverPatch[];
  whiteoutStrokes?: DrawStroke[];
  renderUnicodeTextPng?: UnicodeTextRasterizer;
}): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const {
    sources,
    pages,
    textAnnotations,
    drawStrokes,
    coverPatches = [],
    whiteoutStrokes = [],
    renderUnicodeTextPng,
  } = params;
  if (pages.length === 0) {
    throw new Error('Cannot save an empty PDF with zero pages.');
  }

  const loadedSources = await Promise.all(
    sources.map((bytes) => PDFDocument.load(bytes, { ignoreEncryption: true }))
  );

  const outDoc = await PDFDocument.create();
  const fontCache = new Map<StandardFonts, PDFFont>();
  const getFont = async (key: StandardFonts): Promise<PDFFont> => {
    const cached = fontCache.get(key);
    if (cached) return cached;
    const embedded = await outDoc.embedFont(key);
    fontCache.set(key, embedded);
    return embedded;
  };

  for (const pageItem of pages) {
    const srcDoc = loadedSources[pageItem.sourceDocIndex];
    if (!srcDoc) continue;

    const [copiedPage] = await outDoc.copyPages(srcDoc, [pageItem.sourcePageIndex]);
    const totalRotation = normalizeRotation(pageItem.baseRotation + pageItem.addedRotation);
    copiedPage.setRotation(degrees(totalRotation));
    outDoc.addPage(copiedPage);

    const { width: rawW, height: rawH } = copiedPage.getSize();
    const { width: visualW, height: visualH } = getEffectivePageMetrics(pageItem);

    // 1. Render background-matched cover patches FIRST so cut/erased text is cleanly masked
    const pagePatches = coverPatches.filter((p) => p.pageId === pageItem.id);
    for (const patch of pagePatches) {
      const { r, g, b } = hexToRgb01(patch.colorHex || '#ffffff');
      const rect = mapDisplayRectToPdfRect(
        patch.xNorm,
        patch.yNorm,
        patch.wNorm,
        patch.hNorm,
        rawW,
        rawH,
        totalRotation
      );
      if (rect.width > 0.2 && rect.height > 0.2) {
        copiedPage.drawRectangle({
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          color: rgb(r, g, b),
        });
      }
    }

    // 2. Render freehand whiteout eraser strokes immediately after cover patches
    const pageWhiteouts = whiteoutStrokes.filter(
      (s) => s.pageId === pageItem.id && s.points.length >= 1
    );
    drawVectorStrokeList(copiedPage, pageWhiteouts, rawW, rawH, totalRotation);

    // 3. Draw freehand ink signature / drawing strokes
    const pageStrokes = drawStrokes.filter((s) => s.pageId === pageItem.id && s.points.length >= 1);
    drawVectorStrokeList(copiedPage, pageStrokes, rawW, rawH, totalRotation);

    // 4. Render customized / replaced text boxes cleanly ON TOP
    const pageTexts = textAnnotations.filter(
      (item) => item.pageId === pageItem.id && item.text.trim().length > 0
    );
    for (const annotation of pageTexts) {
      const safeSize = clampFontSize(annotation.fontSize);
      const { r, g, b } = hexToRgb01(annotation.colorHex);
      const maxBoxWidthPt = annotation.widthNorm
        ? Math.max(24, annotation.widthNorm * visualW)
        : Math.max(40, (0.97 - annotation.xNorm) * visualW);

      if (!isWinAnsiSafe(annotation.text) && renderUnicodeTextPng) {
        const raster = await renderUnicodeTextPng(annotation, maxBoxWidthPt);
        if (raster && raster.pngBytes.length > 0) {
          const pngImg = await outDoc.embedPng(raster.pngBytes);
          const bottomV = Math.min(0.995, annotation.yNorm + raster.heightPt / Math.max(1, visualH));
          const anchor = mapDisplayNormToPdfPoint(
            annotation.xNorm,
            bottomV,
            rawW,
            rawH,
            totalRotation
          );
          copiedPage.drawImage(pngImg, {
            x: anchor.x,
            y: anchor.y,
            width: raster.widthPt,
            height: raster.heightPt,
            rotate: degrees(anchor.textRotateDeg),
          });
          continue;
        }
      }

      const fontKey = selectStandardFont(annotation.fontStyle ?? 'sans', annotation.fontWeight ?? 'normal');
      const font = await getFont(fontKey);
      const safeFullText = isWinAnsiSafe(annotation.text)
        ? annotation.text
        : annotation.text.replace(/[^\x20-\xFF\r\n\t]/g, '?');
      const lines = wrapTextToWidth(safeFullText, maxBoxWidthPt, (str) =>
        font.widthOfTextAtSize(str, safeSize)
      );
      const lineHeightPt = safeSize * 1.24;

      // Optional text box background fill behind text
      if (annotation.bgColorHex) {
        let maxLineW = 0;
        for (const ln of lines) {
          const lw = font.widthOfTextAtSize(ln || ' ', safeSize);
          if (lw > maxLineW) maxLineW = lw;
        }
        const padPt = Math.max(2, safeSize * 0.16);
        const boxW = annotation.widthNorm
          ? Math.max(maxBoxWidthPt, maxLineW + padPt * 2)
          : maxLineW + padPt * 2;
        const boxH = lines.length * lineHeightPt + padPt * 1.6;
        const bgRect = mapDisplayRectToPdfRect(
          Math.max(0, annotation.xNorm - padPt / Math.max(1, visualW)),
          Math.max(0, annotation.yNorm - (padPt * 0.5) / Math.max(1, visualH)),
          Math.min(1, boxW / Math.max(1, visualW)),
          Math.min(1, boxH / Math.max(1, visualH)),
          rawW,
          rawH,
          totalRotation
        );
        const bgRgb = hexToRgb01(annotation.bgColorHex);
        copiedPage.drawRectangle({
          x: bgRect.x,
          y: bgRect.y,
          width: bgRect.width,
          height: bgRect.height,
          color: rgb(bgRgb.r, bgRgb.g, bgRgb.b),
        });
      }

      lines.forEach((line, lineIdx) => {
        if (!line) return;
        const vOffset = (safeSize * 0.85 + lineIdx * lineHeightPt) / Math.max(1, visualH);
        const pt = mapDisplayNormToPdfPoint(
          annotation.xNorm,
          Math.min(0.995, annotation.yNorm + vOffset),
          rawW,
          rawH,
          totalRotation
        );
        copiedPage.drawText(line, {
          x: pt.x,
          y: pt.y,
          size: safeSize,
          font,
          color: rgb(r, g, b),
          rotate: degrees(pt.textRotateDeg),
        });
      });
    }
  }

  const outBytes = await outDoc.save();
  return {
    bytes: outBytes,
    pageCount: outDoc.getPageCount(),
  };
}
