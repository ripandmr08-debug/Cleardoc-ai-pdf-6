import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import {
  buildEditedFilename,
  buildEditedPdfBytes,
  deleteEditorPage,
  getEffectivePageMetrics,
  hexToRgb01,
  inspectPdfSource,
  isWinAnsiSafe,
  mapDisplayNormToPdfPoint,
  normalizeRotation,
  reorderEditorPage,
  rotateEditorPage,
} from './pdfEditorModel';

async function createSamplePdf(pageLabels: string[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const label of pageLabels) {
    const page = doc.addPage([595, 842]);
    page.drawText(label, { x: 48, y: 760, size: 22, font, color: rgb(0.1, 0.1, 0.1) });
  }
  return doc.save();
}

describe('Offline PDF Editor pure model', () => {
  it('normalizes rotations and computes effective dimensions', () => {
    assert.equal(normalizeRotation(0), 0);
    assert.equal(normalizeRotation(90), 90);
    assert.equal(normalizeRotation(450), 90);
    assert.equal(normalizeRotation(-90), 270);

    const metrics = getEffectivePageMetrics({
      id: 'p1',
      sourceDocIndex: 0,
      sourcePageIndex: 0,
      baseRotation: 0,
      addedRotation: 90,
      widthPt: 595,
      heightPt: 842,
    });
    assert.equal(metrics.width, 842);
    assert.equal(metrics.height, 595);
    assert.equal(metrics.totalRotation, 90);
  });

  it('rotates, reorders, and safely deletes pages while keeping at least 1 page', () => {
    const pages = [
      { id: 'p1', sourceDocIndex: 0, sourcePageIndex: 0, baseRotation: 0 as const, addedRotation: 0 as const, widthPt: 595, heightPt: 842 },
      { id: 'p2', sourceDocIndex: 0, sourcePageIndex: 1, baseRotation: 0 as const, addedRotation: 0 as const, widthPt: 595, heightPt: 842 },
      { id: 'p3', sourceDocIndex: 0, sourcePageIndex: 2, baseRotation: 0 as const, addedRotation: 0 as const, widthPt: 595, heightPt: 842 },
    ];

    const rotated = rotateEditorPage(pages, 'p2', 90);
    assert.equal(rotated[1].addedRotation, 90);

    const reordered = reorderEditorPage(rotated, 2, 0);
    assert.deepEqual(
      reordered.map((p) => p.id),
      ['p3', 'p1', 'p2']
    );

    const afterDelete = deleteEditorPage(reordered, 'p1');
    assert.deepEqual(
      afterDelete.map((p) => p.id),
      ['p3', 'p2']
    );

    const single = deleteEditorPage(afterDelete, 'p3');
    assert.equal(single.length, 1);
    // Guard: cannot delete the final remaining page
    const stillSingle = deleteEditorPage(single, 'p2');
    assert.equal(stillSingle.length, 1);
  });

  it('maps display coordinates accurately across all 4 rotations and parses colors', () => {
    const p0 = mapDisplayNormToPdfPoint(0.25, 0.2, 600, 800, 0);
    assert.equal(p0.x, 150);
    assert.equal(p0.y, 640);
    assert.equal(p0.textRotateDeg, 0);

    const p90 = mapDisplayNormToPdfPoint(0, 0, 600, 800, 90);
    assert.equal(p90.x, 0);
    assert.equal(p90.y, 0);
    assert.equal(p90.textRotateDeg, 90);

    const p180 = mapDisplayNormToPdfPoint(1, 0, 600, 800, 180);
    assert.equal(p180.x, 0);
    assert.equal(p180.y, 0);
    assert.equal(p180.textRotateDeg, 180);

    const p270 = mapDisplayNormToPdfPoint(0, 0, 600, 800, 270);
    assert.equal(p270.x, 600);
    assert.equal(p270.y, 800);
    assert.equal(p270.textRotateDeg, 270);

    const c = hexToRgb01('#4C1D95');
    assert.ok(Math.abs(c.r - 76 / 255) < 0.001);
    assert.ok(Math.abs(c.g - 29 / 255) < 0.001);
    assert.ok(Math.abs(c.b - 149 / 255) < 0.001);

    assert.equal(isWinAnsiSafe('Hello World 123'), true);
    assert.equal(isWinAnsiSafe('বাংলা টেক্সট'), false);
    assert.equal(isWinAnsiSafe('हिन्दी पाठ'), false);

    assert.equal(buildEditedFilename('Contract.pdf'), 'Contract_edited.pdf');
    assert.equal(buildEditedFilename('Contract_edited.pdf'), 'Contract_edited.pdf');
  });

  it('exports edited PDF with text, freehand strokes, page rotation/reorder/delete, and merged PDF via pdf-lib', async () => {
    const pdfA = await createSamplePdf(['Doc A - Page 1', 'Doc A - Page 2']);
    const pdfB = await createSamplePdf(['Doc B - Appended Page']);

    const pagesA = await inspectPdfSource(pdfA, 0);
    const pagesB = await inspectPdfSource(pdfB, 1);
    assert.equal(pagesA.length, 2);
    assert.equal(pagesB.length, 1);

    // Rotate page 1 by 90°, delete page 2, append pdfB, and reorder so appended page comes first
    let combined = [...pagesA, ...pagesB];
    combined = rotateEditorPage(combined, pagesA[0].id, 90);
    combined = deleteEditorPage(combined, pagesA[1].id);
    combined = reorderEditorPage(combined, 1, 0);
    assert.equal(combined.length, 2);

    const { bytes, pageCount } = await buildEditedPdfBytes({
      sources: [pdfA, pdfB],
      pages: combined,
      textAnnotations: [
        {
          id: 'txt_1',
          pageId: combined[0].id,
          text: 'Approved by ClearDoc',
          xNorm: 0.15,
          yNorm: 0.25,
          fontSize: 18,
          colorHex: '#4C1D95',
        },
      ],
      drawStrokes: [
        {
          id: 'str_1',
          pageId: combined[1].id,
          colorHex: '#111827',
          strokeWidth: 3,
          points: [
            { xNorm: 0.2, yNorm: 0.7 },
            { xNorm: 0.35, yNorm: 0.68 },
            { xNorm: 0.5, yNorm: 0.72 },
          ],
        },
      ],
    });

    assert.equal(pageCount, 2);
    assert.ok(bytes.byteLength > 500);

    // Reload output PDF with pdf-lib and verify page count and preserved rotation
    const reloaded = await PDFDocument.load(bytes);
    assert.equal(reloaded.getPageCount(), 2);
    assert.equal(reloaded.getPages()[0].getRotation().angle, 0);
    assert.equal(reloaded.getPages()[1].getRotation().angle, 90);
  });
});
