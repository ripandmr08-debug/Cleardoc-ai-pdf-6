import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { TextAnnotation, UnicodeTextRasterResult } from './pdfEditorModel';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/**
 * Renders every page of a PDF byte buffer to crisp JPEG data URLs for the offline PDF editor.
 * Pages are rendered at their intrinsic base rotation; incremental editor rotations are previewed
 * smoothly via CSS and committed via pdf-lib on save.
 */
export async function renderPdfSourcePages(
  pdfBytes: Uint8Array,
  maxDim = 1180
): Promise<string[]> {
  // Clone bytes because pdf.js transfers/detaches the underlying ArrayBuffer to its worker
  const copy = new Uint8Array(pdfBytes.byteLength);
  copy.set(pdfBytes);

  const loadingTask = pdfjsLib.getDocument({ data: copy });
  let pdf: pdfjsLib.PDFDocumentProxy | null = null;
  const rendered: string[] = [];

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
        rendered.push(canvas.toDataURL('image/jpeg', 0.88));
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();
      }
    }
    return rendered;
  } finally {
    if (pdf) {
      await pdf.cleanup().catch(() => {});
    }
    await loadingTask.destroy().catch(() => {});
  }
}

/**
 * Renders non-Latin Unicode text (such as Bengali or Hindi) onto a transparent high-DPI canvas
 * so pdf-lib can embed it losslessly without WinAnsi encoding errors.
 */
export async function renderUnicodeTextToPngBytes(
  annotation: TextAnnotation
): Promise<UnicodeTextRasterResult | null> {
  const lines = annotation.text.split(/\r?\n/);
  if (lines.every((l) => !l.trim())) return null;

  const scale = 3;
  const fontSizePt = Math.max(8, Math.min(72, annotation.fontSize));
  const lineHeightPt = fontSizePt * 1.3;
  const fontPx = fontSizePt * scale;
  const lineHeightPx = lineHeightPt * scale;
  const padPx = Math.ceil(fontPx * 0.25);

  const canvas = document.createElement('canvas');
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const fontFamily =
      "'Noto Sans', 'Noto Sans Bengali', 'Noto Sans Devanagari', system-ui, sans-serif";
    ctx.font = `600 ${fontPx}px ${fontFamily}`;

    let maxWidthPx = 10;
    for (const line of lines) {
      const w = ctx.measureText(line || ' ').width;
      if (w > maxWidthPx) maxWidthPx = w;
    }

    canvas.width = Math.max(16, Math.ceil(maxWidthPx + padPx * 2));
    canvas.height = Math.max(16, Math.ceil(lines.length * lineHeightPx + padPx * 2));

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = `600 ${fontPx}px ${fontFamily}`;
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
