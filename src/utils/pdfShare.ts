export interface ShareNavigatorLike {
  share?: (data?: ShareData) => Promise<void>;
  canShare?: (data?: ShareData) => boolean;
}

export type NativePdfShareOutcome = 'shared' | 'cancelled' | 'unsupported';

export interface ShareablePdfLinkResult {
  url: string;
  isRemote: boolean;
  expiresAt?: string;
  revoke?: () => void;
}

/**
 * Ensures any PDF Blob or File is wrapped as an application/pdf File ending in .pdf.
 */
export function normalizePdfFile(fileOrBlob: Blob | File, fallbackName = 'ClearDoc_Document.pdf'): File {
  const rawName =
    fileOrBlob instanceof File && fileOrBlob.name.trim() ? fileOrBlob.name.trim() : fallbackName;
  const finalName = rawName.toLowerCase().endsWith('.pdf') ? rawName : `${rawName}.pdf`;
  if (
    fileOrBlob instanceof File &&
    fileOrBlob.name === finalName &&
    fileOrBlob.type === 'application/pdf'
  ) {
    return fileOrBlob;
  }
  return new File([fileOrBlob], finalName, { type: 'application/pdf' });
}

/**
 * Checks whether the current browser supports sharing a PDF File via the Web Share API.
 */
export function canBrowserSharePdfFile(
  file: File,
  nav?: ShareNavigatorLike | null
): boolean {
  const targetNav =
    nav !== undefined ? nav : typeof navigator !== 'undefined' ? navigator : null;
  if (!targetNav || typeof targetNav.share !== 'function') {
    return false;
  }
  const normalized = normalizePdfFile(file);
  if (typeof targetNav.canShare === 'function') {
    try {
      return Boolean(targetNav.canShare({ files: [normalized] }));
    } catch {
      return false;
    }
  }
  // If navigator.canShare is unavailable, file sharing is not reliably supported.
  return false;
}

/**
 * Attempts to share an actual PDF File via the native OS Web Share API (WhatsApp, Email, etc.).
 * Returns:
 * - 'shared' if the native share succeeded
 * - 'cancelled' if the user dismissed the native share sheet (AbortError)
 * - 'unsupported' if the browser cannot share files or blocks sharing (caller should show fallback modal)
 */
export async function attemptNativePdfShare(
  file: File,
  shareTitle?: string,
  nav?: ShareNavigatorLike | null
): Promise<NativePdfShareOutcome> {
  const targetNav =
    nav !== undefined ? nav : typeof navigator !== 'undefined' ? navigator : null;
  const normalized = normalizePdfFile(file);

  if (!canBrowserSharePdfFile(normalized, targetNav) || !targetNav?.share) {
    return 'unsupported';
  }

  const label = shareTitle?.trim() || normalized.name;
  try {
    await targetNav.share({
      title: label,
      text: label,
      files: [normalized],
    });
    return 'shared';
  } catch (err) {
    const errName =
      err && typeof err === 'object' && 'name' in err ? String((err as { name: unknown }).name) : '';
    if (errName === 'AbortError') {
      return 'cancelled';
    }
    return 'unsupported';
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to encode PDF for sharing.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Generates a temporary shareable HTTP(S) download link via the app server (/api/share-pdf).
 * Falls back cleanly to a local browser Blob URL when offline or when the upload cannot complete.
 */
export async function createShareablePdfLink(file: File): Promise<ShareablePdfLinkResult> {
  const normalized = normalizePdfFile(file);
  try {
    const dataBase64 = await blobToBase64(normalized);
    const response = await fetch('/api/share-pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: normalized.name,
        dataBase64,
      }),
    });
    if (response.ok) {
      const data = (await response.json()) as { path?: string; expiresAt?: string };
      if (data.path && data.path.startsWith('/api/share-pdf/')) {
        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        return {
          url: `${origin}${data.path}`,
          isRemote: true,
          expiresAt: data.expiresAt,
        };
      }
    }
  } catch {
    // Offline or network failure — fall back to a local object URL below
  }

  const objectUrl = URL.createObjectURL(normalized);
  return {
    url: objectUrl,
    isRemote: false,
    revoke: () => URL.revokeObjectURL(objectUrl),
  };
}
