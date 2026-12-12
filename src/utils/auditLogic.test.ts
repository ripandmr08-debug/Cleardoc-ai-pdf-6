import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUtf8BomCsvString,
  escapeCsvCell,
  sanitizeFilename,
} from './fileHelpers';
import {
  deduplicateAdjacentSpeech,
  mergeCommittedSpeech,
} from '../hooks/useTriLingualVoiceInput';
import { localCropBoxToCropRect } from './localDocumentEngine';
import { computeSignatureBox, shouldPlaceSignatureOnPage } from './signatureLayout';

test('deduplicateAdjacentSpeech removes repeated EN, BN, HI words and punctuation variants', () => {
  assert.equal(deduplicateAdjacentSpeech('hello hello world'), 'hello world');
  assert.equal(deduplicateAdjacentSpeech('Hello. hello world'), 'Hello. world');
  assert.equal(deduplicateAdjacentSpeech('আমি আমি বাংলায় লিখছি'), 'আমি বাংলায় লিখছি');
  assert.equal(deduplicateAdjacentSpeech('नमस्ते नमस्ते भारत'), 'नमस्ते भारत');
  assert.equal(
    deduplicateAdjacentSpeech('good morning good morning everyone'),
    'good morning everyone'
  );
});

test('mergeCommittedSpeech strips Android Chrome overlapping transcript tails across EN/BN/HI', () => {
  assert.equal(
    mergeCommittedSpeech('This is a test', 'a test document for PDF'),
    'This is a test document for PDF'
  );
  assert.equal(
    mergeCommittedSpeech('আজকের বাজার তালিকা', 'বাজার তালিকা তৈরি করো'),
    'আজকের বাজার তালিকা তৈরি করো'
  );
  assert.equal(
    mergeCommittedSpeech('यह दस्तावेज़ तैयार', 'दस्तावेज़ तैयार है'),
    'यह दस्तावेज़ तैयार है'
  );
  assert.equal(
    mergeCommittedSpeech('Hello world.', 'world again'),
    'Hello world. again'
  );
});

test('escapeCsvCell and buildUtf8BomCsvString include UTF-8 BOM and neutralize spreadsheet formulas', () => {
  assert.equal(escapeCsvCell('=CMD|"/C calc"!A0'), '"\'=CMD|""/C calc""!A0"');
  assert.equal(escapeCsvCell('+SUM(A1:A5)'), '"\'+SUM(A1:A5)"');
  assert.equal(escapeCsvCell('-1+1'), '"\'-1+1"');
  assert.equal(escapeCsvCell('@SUM(1,2)'), '"\'@SUM(1,2)"');
  assert.equal(escapeCsvCell('\t=2+2'), '"\'\t=2+2"');
  assert.equal(escapeCsvCell('চাল ৫ কেজি'), '"চাল ৫ কেজি"');

  const csv = buildUtf8BomCsvString({
    headers: ['Item', 'Formula', 'Amount'],
    rows: [
      ['Rice (চাল)', '=HYPERLINK("http://evil")', '₹500'],
      ['Dal (दाल)', 'Regular, "quoted"', '250'],
    ],
  });

  assert.equal(csv.charCodeAt(0), 0xfeff, 'CSV must begin with UTF-8 BOM');
  assert.ok(csv.includes('"\'=HYPERLINK(""http://evil"")"'));
  assert.ok(csv.includes('"Regular, ""quoted"""'));
  assert.ok(csv.includes('"Rice (চাল)"'));
  assert.ok(csv.includes('"Dal (दाल)"'));
});

test('sanitizeFilename strips dangerous characters, control bytes, extensions, and leading dots', () => {
  assert.equal(sanitizeFilename('  My Report.pdf  '), 'My_Report');
  assert.equal(sanitizeFilename('..hidden/../../secret.csv'), 'hidden_secret');
  assert.equal(sanitizeFilename('doc\u0000\u001fname:test*?.pdf'), 'docname_test');
  assert.equal(sanitizeFilename('   ...   ', 'Fallback_Doc'), 'Fallback_Doc');
});

test('localCropBoxToCropRect rejects near-full frames and clamps valid document bounds', () => {
  const full = localCropBoxToCropRect({ xMin: 5, yMin: 5, xMax: 995, yMax: 995 });
  assert.equal(full.found, false);
  assert.deepEqual(full.crop, { x: 0, y: 0, w: 1, h: 1 });

  const trimmed = localCropBoxToCropRect({ xMin: 120, yMin: 80, xMax: 880, yMax: 920 });
  assert.equal(trimmed.found, true);
  assert.ok(trimmed.crop.x >= 0.11 && trimmed.crop.x <= 0.13);
  assert.ok(trimmed.crop.w > 0.7 && trimmed.crop.h > 0.8);
});

test('signatureLayout computes clamped boxes and page targeting accurately', () => {
  const box = computeSignatureBox({
    pageW: 210,
    pageH: 297,
    imgW: 400,
    imgH: 150,
    placement: {
      preset: 'custom',
      x: 1.5,
      y: -0.5,
      widthRatio: 0.3,
      pageTarget: 'last',
      pageNumber: 1,
    },
    marginUnits: 8,
    hasPageNumbers: true,
  });

  assert.ok(box.left >= 0 && box.left + box.width <= 210 + 0.01);
  assert.ok(box.top >= 0 && box.top + box.height <= 297 + 0.01);
  assert.equal(
    shouldPlaceSignatureOnPage(1, 3, {
      preset: 'bottom-right',
      x: 0.8,
      y: 0.85,
      widthRatio: 0.25,
      pageTarget: 'last',
      pageNumber: 1,
    }),
    false
  );
  assert.equal(
    shouldPlaceSignatureOnPage(2, 3, {
      preset: 'bottom-right',
      x: 0.8,
      y: 0.85,
      widthRatio: 0.25,
      pageTarget: 'last',
      pageNumber: 1,
    }),
    true
  );
  assert.equal(
    shouldPlaceSignatureOnPage(1, 3, {
      preset: 'bottom-right',
      x: 0.8,
      y: 0.85,
      widthRatio: 0.25,
      pageTarget: 'all',
      pageNumber: 1,
    }),
    true
  );
});
