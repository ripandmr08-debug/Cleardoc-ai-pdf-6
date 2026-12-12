import { HistoryItem } from '../types';

const HISTORY_KEY = 'cleardoc_ai_history_v1';
const MAX_HISTORY = 40;

export function sanitizeFilename(name: string, fallback = 'ClearDoc_Document'): string {
  const cleaned = (name || '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .replace(/\.pdf$/i, '')
    .replace(/\.csv$/i, '')
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\.{2,}/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._]+|[._]+$/g, '');
  return cleaned || fallback;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 100 ? 1 : 0)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/**
 * Synchronously decodes a PNG data URL into a Blob so ClipboardItem stays within the user gesture window.
 */
export function dataUrlToPngBlob(dataUrl: string): Blob {
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: 'image/png' });
}

/**
 * Copies a transparent PNG signature to the system clipboard using ClipboardItem.
 * Automatically falls back to downloading the transparent PNG file if clipboard image writing is blocked.
 */
export async function copyTransparentPngDataUrl(
  dataUrl: string,
  fallbackFilename = 'ClearDoc_Signature.png'
): Promise<'copied' | 'downloaded'> {
  const blob = dataUrlToPngBlob(dataUrl);
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.clipboard?.write === 'function' &&
    typeof ClipboardItem !== 'undefined'
  ) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return 'copied';
    } catch {
      // Fall through to PNG download fallback when browser or iframe blocks image clipboard writes
    }
  }
  downloadBlob(blob, fallbackFilename);
  return 'downloaded';
}

/**
 * Reads an image (e.g. a copied transparent PNG signature) from the system clipboard if permitted.
 */
export async function readClipboardImageDataUrl(): Promise<string | null> {
  if (typeof navigator === 'undefined' || typeof navigator.clipboard?.read !== 'function') {
    return null;
  }
  const items = await navigator.clipboard.read();
  for (const item of items) {
    const preferredType =
      item.types.find((type) => type === 'image/png') ||
      item.types.find((type) => type.startsWith('image/') && type !== 'image/svg+xml');
    if (!preferredType) continue;
    const blob = await item.getType(preferredType);
    const rawDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read clipboard image.'));
      reader.readAsDataURL(blob);
    });
    if (preferredType === 'image/png') {
      return rawDataUrl;
    }
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode clipboard image.'));
      el.src = rawDataUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, img.naturalWidth);
    canvas.height = Math.max(1, img.naturalHeight);
    try {
      const ctx = canvas.getContext('2d');
      if (!ctx) return rawDataUrl;
      ctx.drawImage(img, 0, 0);
      return canvas.toDataURL('image/png');
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
  return null;
}

/**
 * Directly downloads any PDF File object with a normalized .pdf filename.
 */
export function downloadPdfFile(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name.toLowerCase().endsWith('.pdf') ? file.name : `${file.name}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/**
 * Shares any PDF File via the native mobile/browser Share Sheet, automatically
 * falling back to direct download when file sharing is unsupported or blocked.
 */
export async function sharePdfFile(
  file: File,
  shareTitle?: string
): Promise<'shared' | 'downloaded'> {
  const normalizedFile = file.name.toLowerCase().endsWith('.pdf')
    ? file
    : new File([file], `${file.name}.pdf`, { type: 'application/pdf' });

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const nav = navigator as Navigator & { canShare?: (data?: ShareData) => boolean };
    const shareData: ShareData = {
      title: shareTitle || normalizedFile.name,
      text: shareTitle || normalizedFile.name,
      files: [normalizedFile],
    };

    if (!nav.canShare || nav.canShare({ files: [normalizedFile] })) {
      try {
        await nav.share(shareData);
        return 'shared';
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          throw err;
        }
        // Embedded preview iframes or restricted browsers may throw NotAllowedError; fall back to download.
      }
    }
  }

  downloadPdfFile(normalizedFile);
  return 'downloaded';
}

/**
 * Shares a PDF blob via navigator.share (WhatsApp / OS share sheet),
 * automatically falling back to direct download if unsupported.
 */
export async function sharePdfBlob(
  blob: Blob,
  filename: string
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const finalName = filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf`;
  try {
    const file = new File([blob], finalName, { type: 'application/pdf' });
    return await sharePdfFile(file, finalName);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'cancelled';
    }
    downloadBlob(blob, finalName);
    return 'downloaded';
  }
}

export function escapeCsvCell(value: string): string {
  // Neutralize CSV formula injection (=, +, -, @, tab, CR) and quote every cell safely
  let safe = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(safe)) {
    safe = `'${safe}`;
  }
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildUtf8BomCsvString(data: { headers: string[]; rows: string[][] }): string {
  const lines: string[] = [];
  if (data.headers.length > 0) {
    lines.push(data.headers.map(escapeCsvCell).join(','));
  }
  for (const row of data.rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return '\uFEFF' + lines.join('\r\n');
}

/**
 * Exports a table with UTF-8 BOM (\uFEFF) and formula-injection escaping so Bengali, Hindi,
 * and currency symbols open safely and cleanly in Microsoft Excel and Google Sheets.
 */
export function downloadCsvFromTable(
  data: { headers: string[]; rows: string[][] },
  fileName = 'ClearDoc_Bill_Tax.csv'
): void {
  const csvContent = buildUtf8BomCsvString(data);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const baseName = sanitizeFilename(fileName, 'ClearDoc_Bill_Tax');
  downloadBlob(blob, `${baseName}.csv`);
}

export function downloadUtf8BomCsv(headers: string[], rows: string[][], filename: string): void {
  downloadCsvFromTable({ headers, rows }, filename);
}

/**
 * Copies plain Unicode text to clipboard with a safe hidden-textarea fallback for restricted browsers.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  if (typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export function downloadUtf8TextFile(text: string, filename = 'ClearDoc_Text.txt'): void {
  const baseName = sanitizeFilename(filename.replace(/\.txt$/i, ''), 'ClearDoc_Text');
  const blob = new Blob(['\uFEFF' + text], { type: 'text/plain;charset=utf-8;' });
  downloadBlob(blob, `${baseName}.txt`);
}

export function loadHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistory(items: HistoryItem[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, MAX_HISTORY)));
  } catch {
    // Ignore storage quota issues gracefully
  }
}

export function clearHistoryStorage(): void {
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    // Ignore storage errors
  }
}

const LOCAL_DRAFT_KEYS = [
  'cleardoc_draft_ocr_v1',
  'cleardoc_draft_translate_v1',
  'cleardoc_draft_voice_text_v1',
  'cleardoc_draft_voice_title_v1',
];

export function clearAllLocalUserData(): void {
  clearHistoryStorage();
  try {
    for (const key of LOCAL_DRAFT_KEYS) {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

