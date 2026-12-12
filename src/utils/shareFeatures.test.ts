import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  APK_SHARE_TEXT,
  APK_SHARE_TITLE,
  getApkDownloadUrl,
  shareApkLink,
} from './apkShare.ts';
import {
  attemptNativePdfShare,
  canBrowserSharePdfFile,
  normalizePdfFile,
} from './pdfShare.ts';
import {
  clearLibraryPdfs,
  getLibraryPdf,
  pruneLibraryPdfs,
  saveLibraryPdf,
} from './pdfLibraryStore.ts';

describe('Share APK utilities', () => {
  it('resolves configured APK URL or falls back cleanly to origin APK path', () => {
    assert.equal(
      getApkDownloadUrl('https://cdn.example.com/releases/ClearDoc.apk', 'https://app.example.com'),
      'https://cdn.example.com/releases/ClearDoc.apk'
    );
    assert.equal(
      getApkDownloadUrl('', 'https://cleardoc.example.org/'),
      'https://cleardoc.example.org/ClearDoc-AI-PDF.apk'
    );
    assert.equal(
      getApkDownloadUrl('javascript:alert(1)', 'https://cleardoc.example.org'),
      'https://cleardoc.example.org/ClearDoc-AI-PDF.apk'
    );
  });

  it('invokes navigator.share with the exact APK promo text and URL when supported', async () => {
    let sharedPayload: ShareData | undefined;
    let copied = false;

    const outcome = await shareApkLink({
      url: 'https://cleardoc.example.org/ClearDoc-AI-PDF.apk',
      nav: {
        share: async (data) => {
          sharedPayload = data;
        },
      },
      copyFn: async () => {
        copied = true;
        return true;
      },
    });

    assert.equal(outcome, 'shared');
    assert.equal(copied, false);
    assert.deepEqual(sharedPayload, {
      title: APK_SHARE_TITLE,
      text: APK_SHARE_TEXT,
      url: 'https://cleardoc.example.org/ClearDoc-AI-PDF.apk',
    });
  });

  it('returns cancelled without copying when the user dismisses the native share sheet', async () => {
    let copied = false;
    const abortErr = Object.assign(new Error('Cancelled'), { name: 'AbortError' });

    const outcome = await shareApkLink({
      url: 'https://cleardoc.example.org/ClearDoc-AI-PDF.apk',
      nav: {
        share: async () => {
          throw abortErr;
        },
      },
      copyFn: async () => {
        copied = true;
        return true;
      },
    });

    assert.equal(outcome, 'cancelled');
    assert.equal(copied, false);
  });

  it('copies APK link to clipboard when navigator.share is unsupported or blocked', async () => {
    let copiedUrl = '';
    const outcomeUnsupported = await shareApkLink({
      url: 'https://cleardoc.example.org/ClearDoc-AI-PDF.apk',
      nav: null,
      copyFn: async (val) => {
        copiedUrl = val;
        return true;
      },
    });
    assert.equal(outcomeUnsupported, 'copied');
    assert.equal(copiedUrl, 'https://cleardoc.example.org/ClearDoc-AI-PDF.apk');

    copiedUrl = '';
    const blockedErr = Object.assign(new Error('Blocked'), { name: 'NotAllowedError' });
    const outcomeBlocked = await shareApkLink({
      url: 'https://cleardoc.example.org/ClearDoc-AI-PDF.apk',
      nav: {
        share: async () => {
          throw blockedErr;
        },
      },
      copyFn: async (val) => {
        copiedUrl = val;
        return true;
      },
    });
    assert.equal(outcomeBlocked, 'copied');
    assert.equal(copiedUrl, 'https://cleardoc.example.org/ClearDoc-AI-PDF.apk');
  });
});

describe('Share PDF utilities', () => {
  it('normalizes PDF filenames and checks native file share capability', () => {
    const raw = new File(['%PDF-1.7'], 'Invoice_12', { type: 'application/pdf' });
    const norm = normalizePdfFile(raw);
    assert.equal(norm.name, 'Invoice_12.pdf');
    assert.equal(norm.type, 'application/pdf');

    assert.equal(canBrowserSharePdfFile(norm, null), false);
    assert.equal(
      canBrowserSharePdfFile(norm, {
        share: async () => {},
        canShare: () => false,
      }),
      false
    );
    assert.equal(
      canBrowserSharePdfFile(norm, {
        share: async () => {},
        canShare: (data) => Boolean(data?.files && data.files.length === 1),
      }),
      true
    );
  });

  it('shares actual PDF file via navigator.share and returns unsupported for fallback modal when unavailable', async () => {
    const file = new File(['%PDF-1.7 test'], 'Report.pdf', { type: 'application/pdf' });
    let capturedFiles: File[] | undefined;

    const shared = await attemptNativePdfShare(file, 'Report.pdf', {
      canShare: () => true,
      share: async (data) => {
        capturedFiles = data?.files;
      },
    });
    assert.equal(shared, 'shared');
    assert.equal(capturedFiles?.length, 1);
    assert.equal(capturedFiles?.[0].name, 'Report.pdf');

    const cancelled = await attemptNativePdfShare(file, 'Report.pdf', {
      canShare: () => true,
      share: async () => {
        throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
      },
    });
    assert.equal(cancelled, 'cancelled');

    const unsupported = await attemptNativePdfShare(file, 'Report.pdf', {
      canShare: () => false,
      share: async () => {},
    });
    assert.equal(unsupported, 'unsupported');
  });
});

describe('PDF library store (in-memory fallback)', () => {
  it('saves, retrieves, prunes, and clears PDF blobs cleanly', async () => {
    await clearLibraryPdfs();
    const blobA = new Blob(['%PDF-1.7 A'], { type: 'application/pdf' });
    const blobB = new Blob(['%PDF-1.7 B'], { type: 'application/pdf' });

    await saveLibraryPdf('doc_a', blobA);
    await saveLibraryPdf('doc_b', blobB);

    const fetchedA = await getLibraryPdf('doc_a');
    assert.equal(await fetchedA?.text(), '%PDF-1.7 A');

    await pruneLibraryPdfs(['doc_b']);
    assert.equal(await getLibraryPdf('doc_a'), null);
    assert.equal(await (await getLibraryPdf('doc_b'))?.text(), '%PDF-1.7 B');

    await clearLibraryPdfs();
    assert.equal(await getLibraryPdf('doc_b'), null);
  });
});
