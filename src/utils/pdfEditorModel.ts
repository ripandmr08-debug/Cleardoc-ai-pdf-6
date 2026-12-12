import { degrees, LineCapStyle, PDFDocument, rgb, StandardFonts } from 'pdf-lib';

export type PdfEditorTool = 'text' | 'draw' | 'pages' | 'merge';

export type NormalizedRotation = 0 | 90 | 180 | 270;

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
  /** Font size in PDF points (10..64) */
  fontSize: number;
  /** Hex color like #111827 */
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
  /** Stroke thickness in PDF points (1.5..10) */
  strokeWidth: number;
}

export interface UnicodeTextRasterResult {
  pngBytes: Uint8Array;
  widthPt: number;
  heightPt: number;
}

export type UnicodeTextRasterizer = (
  annotation: TextAnnotation
) => Promise<UnicodeTextRasterResult | null>;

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

export function clampNorm(value: number, min = 0.02, max = 0.98): number {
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

export async function buildEditedPdfBytes(params: {
  sources: Uint8Array[];
  pages: EditorPageItem[];
  textAnnotations: TextAnnotation[];
  drawStrokes: DrawStroke[];
  renderUnicodeTextPng?: UnicodeTextRasterizer;
}): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const { sources, pages, textAnnotations, drawStrokes, renderUnicodeTextPng } = params;
  if (pages.length === 0) {
    throw new Error('Cannot save an empty PDF with zero pages.');
  }

  const loadedSources = await Promise.all(
    sources.map((bytes) => PDFDocument.load(bytes, { ignoreEncryption: true }))
  );

  const outDoc = await PDFDocument.create();
  const font = await outDoc.embedFont(StandardFonts.Helvetica);

  for (const pageItem of pages) {
    const srcDoc = loadedSources[pageItem.sourceDocIndex];
    if (!srcDoc) continue;

    const [copiedPage] = await outDoc.copyPages(srcDoc, [pageItem.sourcePageIndex]);
    const totalRotation = normalizeRotation(pageItem.baseRotation + pageItem.addedRotation);
    copiedPage.setRotation(degrees(totalRotation));
    outDoc.addPage(copiedPage);

    const { width: rawW, height: rawH } = copiedPage.getSize();
    const { height: visualH } = getEffectivePageMetrics(pageItem);

    // 1. Draw freehand vector strokes for this page
    const pageStrokes = drawStrokes.filter((s) => s.pageId === pageItem.id && s.points.length >= 1);
    for (const stroke of pageStrokes) {
      const { r, g, b } = hexToRgb01(stroke.colorHex);
      const color = rgb(r, g, b);
      const thickness = Math.max(1, Math.min(16, stroke.strokeWidth));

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

    // 2. Draw text annotations for this page
    const pageTexts = textAnnotations.filter(
      (item) => item.pageId === pageItem.id && item.text.trim().length > 0
    );
    for (const annotation of pageTexts) {
      const safeSize = Math.max(8, Math.min(72, annotation.fontSize));
      const { r, g, b } = hexToRgb01(annotation.colorHex);

      if (!isWinAnsiSafe(annotation.text) && renderUnicodeTextPng) {
        const raster = await renderUnicodeTextPng(annotation);
        if (raster && raster.pngBytes.length > 0) {
          const pngImg = await outDoc.embedPng(raster.pngBytes);
          // Place bottom-left of image box at visual (xNorm, yNorm + boxHeight)
          const bottomV = Math.min(0.99, annotation.yNorm + raster.heightPt / Math.max(1, visualH));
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

      const lines = annotation.text.split(/\r?\n/);
      const lineHeightPt = safeSize * 1.24;
      lines.forEach((rawLine, lineIdx) => {
        const safeLine = isWinAnsiSafe(rawLine)
          ? rawLine
          : rawLine.replace(/[^\x20-\xFF]/g, '?');
        if (!safeLine) return;
        const vOffset = (safeSize * 0.85 + lineIdx * lineHeightPt) / Math.max(1, visualH);
        const pt = mapDisplayNormToPdfPoint(
          annotation.xNorm,
          Math.min(0.99, annotation.yNorm + vOffset),
          rawW,
          rawH,
          totalRotation
        );
        copiedPage.drawText(safeLine, {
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
