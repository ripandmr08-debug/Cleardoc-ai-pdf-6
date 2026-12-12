export const APK_SHARE_TITLE = 'ClearDoc AI PDF';
export const APK_SHARE_TEXT =
  'Download ClearDoc AI PDF APK to scan documents, fix blurry photos, and create PDFs easily!';

export interface ApkShareNavigatorLike {
  share?: (data?: ShareData) => Promise<void>;
}

export type ApkShareOutcome = 'shared' | 'cancelled' | 'copied' | 'copy-failed';

/**
 * Resolves the ClearDoc AI PDF APK download link.
 * Uses VITE_APK_DOWNLOAD_URL when configured with an http(s) URL,
 * otherwise builds a clean APK link from the current app origin.
 */
export function getApkDownloadUrl(configuredUrl?: string, origin?: string): string {
  const trimmed = (configuredUrl || '').trim();
  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    return trimmed;
  }
  const baseOrigin =
    origin !== undefined
      ? origin
      : typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : '';
  const cleanOrigin = baseOrigin.replace(/\/+$/, '');
  if (/^https?:\/\/\S+$/i.test(cleanOrigin)) {
    return `${cleanOrigin}/ClearDoc-AI-PDF.apk`;
  }
  return 'https://cleardoc.app/ClearDoc-AI-PDF.apk';
}

/**
 * Triggers the native Web Share API to share the ClearDoc AI PDF APK link and promo text.
 * If native sharing is unsupported or blocked, automatically copies the APK link via copyFn.
 */
export async function shareApkLink(options: {
  url: string;
  title?: string;
  text?: string;
  nav?: ApkShareNavigatorLike | null;
  copyFn: (value: string) => Promise<boolean>;
}): Promise<ApkShareOutcome> {
  const {
    url,
    title = APK_SHARE_TITLE,
    text = APK_SHARE_TEXT,
    nav,
    copyFn,
  } = options;

  const targetNav =
    nav !== undefined ? nav : typeof navigator !== 'undefined' ? navigator : null;

  if (targetNav && typeof targetNav.share === 'function') {
    try {
      await targetNav.share({
        title,
        text,
        url,
      });
      return 'shared';
    } catch (err) {
      const errName =
        err && typeof err === 'object' && 'name' in err
          ? String((err as { name: unknown }).name)
          : '';
      if (errName === 'AbortError') {
        return 'cancelled';
      }
      // Native share rejected (e.g. desktop iframe NotAllowedError); fall through to clipboard copy
    }
  }

  const copied = await copyFn(url);
  return copied ? 'copied' : 'copy-failed';
}
