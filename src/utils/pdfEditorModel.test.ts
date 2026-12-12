import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { PDFDocument, PDFRawStream, StandardFonts, rgb } from 'pdf-lib';
import {
  buildEditedFilename,
  buildEditedPdfBytes,
  canRedo,
  canUndo,
  clampFontSize,
  computeBackgroundColorFromSamples,
  createEmptySnapshot,
  createHistoryState,
  deleteEditorPage,
  FONT_SIZE_PRESETS,
  getEffectivePageMetrics,
  hexToRgb01,
  inspectPdfSource,
  isWinAnsiSafe,
  mapDisplayNormToPdfPoint,
  mapDisplayRectToPdfRect,
  normalizeRotation,
  pushHistorySnapshot,
  redoHistory,
  reorderEditorPage,
  rotateEditorPage,
  selectStandardFont,
  stepFontSize,
  transformNormRectForAddedRotation,
  undoHistory,
  wrapTextToWidth,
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
    const stillSingle = deleteEditorPage(single, 'p2');
    assert.equal(stillSingle.length, 1);
  });

  it('maintains step-by-step Undo and Redo history stack with immutability and branching', () => {
    const s0 = createEmptySnapshot();
    let hist = createHistoryState(s0);
    assert.equal(canUndo(hist), false);
    assert.equal(canRedo(hist), false);

    // Step 1: Cut/erase a word with a cover patch
    const s1 = {
      ...s0,
      coverPatches: [{ id: 'c1', pageId: 'p1', xNorm: 0.1, yNorm: 0.2, wNorm: 0.2, hNorm: 0.04, colorHex: '#ffffff' }],
    };
    hist = pushHistorySnapshot(hist, s1);
    assert.equal(canUndo(hist), true);
    assert.equal(canRedo(hist), false);
    assert.equal(hist.present.coverPatches.length, 1);

    // Step 2: Add replacement text box
    const s2 = {
      ...s1,
      textAnnotations: [
        { id: 't1', pageId: 'p1', text: 'Replaced', xNorm: 0.1, yNorm: 0.2, fontSize: 16, colorHex: '#111827' },
      ],
    };
    hist = pushHistorySnapshot(hist, s2);
    assert.equal(hist.present.textAnnotations.length, 1);

    // Undo Step 2 -> text removed, cover patch remains
    hist = undoHistory(hist);
    assert.equal(hist.present.textAnnotations.length, 0);
    assert.equal(hist.present.coverPatches.length, 1);
    assert.equal(canRedo(hist), true);

    // Undo Step 1 -> back to clean initial state
    hist = undoHistory(hist);
    assert.equal(hist.present.coverPatches.length, 0);
    assert.equal(canUndo(hist), false);
    assert.equal(canRedo(hist), true);

    // Redo Step 1 -> cover patch restored
    hist = redoHistory(hist);
    assert.equal(hist.present.coverPatches.length, 1);
    assert.equal(hist.present.textAnnotations.length, 0);

    // Branching new edit clears redo future
    const sBranch = {
      ...hist.present,
      drawStrokes: [{ id: 'd1', pageId: 'p1', colorHex: '#1E3A8A', strokeWidth: 4, points: [{ xNorm: 0.2, yNorm: 0.5 }] }],
    };
    hist = pushHistorySnapshot(hist, sBranch);
    assert.equal(canRedo(hist), false);
    assert.equal(hist.present.drawStrokes.length, 1);
  });

  it('samples surrounding background color accurately even with stray ink pixels', () => {
    // 10 lavender banner pixels + 2 dark ink outlier pixels -> should pick lavender (#f2f0fc)
    const lavenderSamples = [
      ...Array.from({ length: 10 }, () => ({ r: 242, g: 240, b: 252 })),
      { r: 20, g: 18, b: 30 },
      { r: 25, g: 20, b: 35 },
    ];
    assert.equal(computeBackgroundColorFromSamples(lavenderSamples), '#f2f0fc');
    assert.equal(computeBackgroundColorFromSamples([]), '#ffffff');
  });

  it('supports extended font sizes (4pt-96pt), standard font styles, wrapping, and rotated rects', () => {
    assert.equal(FONT_SIZE_PRESETS[0], 4);
    assert.equal(FONT_SIZE_PRESETS[FONT_SIZE_PRESETS.length - 1], 96);
    assert.equal(clampFontSize(2), 4);
    assert.equal(clampFontSize(120), 96);
    assert.equal(stepFontSize(4, 1), 5);
    assert.equal(stepFontSize(72, 1), 80);
    assert.equal(stepFontSize(96, 1), 96);

    assert.equal(selectStandardFont('sans', 'normal'), StandardFonts.Helvetica);
    assert.equal(selectStandardFont('sans', 'bold'), StandardFonts.HelveticaBold);
    assert.equal(selectStandardFont('serif', 'normal'), StandardFonts.TimesRoman);
    assert.equal(selectStandardFont('serif', 'bold'), StandardFonts.TimesRomanBold);
    assert.equal(selectStandardFont('mono', 'normal'), StandardFonts.Courier);
    assert.equal(selectStandardFont('mono', 'bold'), StandardFonts.CourierBold);

    const wrapped = wrapTextToWidth('Hello clear document world', 10, (s) => s.length);
    assert.ok(wrapped.length >= 3);

    // Rotated rect transforms
    const r90 = transformNormRectForAddedRotation({ xNorm: 0.1, yNorm: 0.2, wNorm: 0.3, hNorm: 0.1 }, 90);
    assert.ok(Math.abs(r90.xNorm - 0.7) < 0.001);
    assert.ok(Math.abs(r90.yNorm - 0.1) < 0.001);
    assert.ok(Math.abs(r90.wNorm - 0.1) < 0.001);
    assert.ok(Math.abs(r90.hNorm - 0.3) < 0.001);

    const pdfRect0 = mapDisplayRectToPdfRect(0.1, 0.2, 0.3, 0.1, 600, 800, 0);
    assert.ok(Math.abs(pdfRect0.x - 60) < 0.01);
    assert.ok(Math.abs(pdfRect0.y - 560) < 0.01);
    assert.ok(Math.abs(pdfRect0.width - 180) < 0.01);
    assert.ok(Math.abs(pdfRect0.height - 80) < 0.01);

    const pdfRect90 = mapDisplayRectToPdfRect(0.1, 0.2, 0.3, 0.1, 600, 800, 90);
    assert.ok(Math.abs(pdfRect90.x - 120) < 0.01);
    assert.ok(Math.abs(pdfRect90.y - 80) < 0.01);
    assert.ok(Math.abs(pdfRect90.width - 60) < 0.01);
    assert.ok(Math.abs(pdfRect90.height - 240) < 0.01);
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

  it('exports edited PDF with cover patches before styled text boxes, whiteout strokes, and merged pages via pdf-lib', async () => {
    const pdfA = await createSamplePdf(['Doc A - Page 1', 'Doc A - Page 2']);
    const pdfB = await createSamplePdf(['Doc B - Appended Page']);

    const pagesA = await inspectPdfSource(pdfA, 0);
    const pagesB = await inspectPdfSource(pdfB, 1);

    let combined = [...pagesA, ...pagesB];
    combined = rotateEditorPage(combined, pagesA[0].id, 90);
    combined = deleteEditorPage(combined, pagesA[1].id);
    combined = reorderEditorPage(combined, 1, 0);
    assert.equal(combined.length, 2);

    const { bytes, pageCount } = await buildEditedPdfBytes({
      sources: [pdfA, pdfB],
      pages: combined,
      coverPatches: [
        {
          id: 'cov_1',
          pageId: combined[0].id,
          xNorm: 0.08,
          yNorm: 0.08,
          wNorm: 0.35,
          hNorm: 0.05,
          colorHex: '#f2f0fc',
        },
      ],
      whiteoutStrokes: [
        {
          id: 'wht_1',
          pageId: combined[0].id,
          colorHex: '#ffffff',
          strokeWidth: 16,
          points: [
            { xNorm: 0.2, yNorm: 0.4 },
            { xNorm: 0.45, yNorm: 0.4 },
          ],
        },
      ],
      textAnnotations: [
        {
          id: 'txt_1',
          pageId: combined[0].id,
          text: 'Replaced Heading',
          xNorm: 0.08,
          yNorm: 0.08,
          widthNorm: 0.5,
          fontSize: 64,
          colorHex: '#4C1D95',
          fontWeight: 'bold',
          fontStyle: 'serif',
          bgColorHex: '#FEF9C3',
        },
        {
          id: 'txt_2',
          pageId: combined[0].id,
          text: 'Fine print 6pt',
          xNorm: 0.1,
          yNorm: 0.88,
          fontSize: 6,
          colorHex: '#111827',
          fontWeight: 'normal',
          fontStyle: 'mono',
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
    assert.ok(bytes.byteLength > 800);

    const reloaded = await PDFDocument.load(bytes);
    assert.equal(reloaded.getPageCount(), 2);
    assert.equal(reloaded.getPages()[0].getRotation().angle, 0);
    assert.equal(reloaded.getPages()[1].getRotation().angle, 90);

    // Inspect content stream to verify cover patch (f2f0fc ~ 0.949 0.941 0.988) renders BEFORE Replaced Heading text
    let combinedStream = '';
    reloaded.context.enumerateIndirectObjects().forEach(([, obj]) => {
      if (obj instanceof PDFRawStream) {
        try {
          combinedStream += zlib.inflateSync(Buffer.from(obj.contents)).toString('latin1') + '\n';
        } catch {
          // Ignore non-deflated streams
        }
      }
    });
    const coverIdx = combinedStream.indexOf('0.949');
    const headingIdx = combinedStream.indexOf('5265706C61636564'); // hex for "Replaced"
    assert.ok(coverIdx >= 0, 'Expected background-matched cover patch in PDF stream');
    assert.ok(headingIdx > coverIdx, 'Expected cover patch to be drawn before replacement text');
  });
});
