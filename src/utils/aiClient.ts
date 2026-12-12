import { AppLanguage, CropRect, ExtractedTable } from '../types';
import {
  detectLocalCropFromDataUrl,
  runFreeLocalOcrFromDataUrl,
} from './localDocumentEngine';

export class AiServiceError extends Error {
  status: number;
  code?: 'LOCAL_OCR_UNAVAILABLE' | 'TIMEOUT';
  constructor(message: string, status: number, code?: 'LOCAL_OCR_UNAVAILABLE' | 'TIMEOUT') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function isUserAbort(err: unknown, userSignal?: AbortSignal): boolean {
  return Boolean(userSignal?.aborted) || (err instanceof DOMException && err.name === 'AbortError' && Boolean(userSignal?.aborted));
}

function createTimedSignal(timeoutMs: number, userSignal?: AbortSignal): {
  signal: AbortSignal;
  didTimeout: () => boolean;
  cleanup: () => void;
} {
  const controller = new AbortController();
  let timedOut = false;

  const onUserAbort = () => controller.abort();
  if (userSignal) {
    if (userSignal.aborted) {
      controller.abort();
    } else {
      userSignal.addEventListener('abort', onUserAbort, { once: true });
    }
  }

  const timerId = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      window.clearTimeout(timerId);
      userSignal?.removeEventListener('abort', onUserAbort);
    },
  };
}

async function postJson<T>(
  url: string,
  body: unknown,
  signal?: AbortSignal,
  timeoutMs = 25000
): Promise<T> {
  if (isBrowserOffline()) {
    throw new AiServiceError('You appear to be offline. Please check your internet connection.', 503);
  }
  const timed = createTimedSignal(timeoutMs, signal);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: timed.signal,
    });
    const data = await res.json().catch(() => ({ error: 'Invalid server response.' }));
    if (!res.ok) {
      throw new AiServiceError(data?.error || `Request failed (${res.status})`, res.status);
    }
    return data as T;
  } catch (err) {
    if (isUserAbort(err, signal)) throw err;
    if (timed.didTimeout()) {
      throw new AiServiceError('AI request timed out. Please try again.', 504, 'TIMEOUT');
    }
    if (err instanceof AiServiceError) throw err;
    throw new AiServiceError('Unable to reach AI service. Check your connection and try again.', 503);
  } finally {
    timed.cleanup();
  }
}

export async function aiAutoName(
  imageDataUrl: string,
  lang: AppLanguage,
  signal?: AbortSignal
): Promise<{ filename: string }> {
  const fastUrl = await prepareFastImageDataUrl(imageDataUrl, 1024, 0.75);
  return postJson('/api/ai/autoname', { imageDataUrl: fastUrl, lang }, signal, 18000);
}

export interface SignatureDetectResult {
  found: boolean;
  crop: CropRect;
  inkDarkness: number;
  recommendedTone: 'original' | 'black' | 'blue';
  removeRuledLines: boolean;
}

export async function aiDetectSignature(
  imageDataUrl: string,
  signal?: AbortSignal
): Promise<SignatureDetectResult> {
  const fastUrl = await prepareFastImageDataUrl(imageDataUrl, 1024, 0.8);
  return postJson<SignatureDetectResult>('/api/ai/signature-detect', { imageDataUrl: fastUrl }, signal, 15000);
}

export interface AutoCropResult {
  found: boolean;
  crop: CropRect;
  source?: 'cloud' | 'local';
}

export async function aiAutoCropDocument(
  imageDataUrl: string,
  signal?: AbortSignal
): Promise<AutoCropResult> {
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  const runLocal = async (): Promise<AutoCropResult> => {
    const local = await detectLocalCropFromDataUrl(imageDataUrl);
    return { ...local, source: 'local' };
  };

  if (isBrowserOffline()) {
    return runLocal();
  }

  const timed = createTimedSignal(12000, signal);
  try {
    const fastUrl = await prepareFastImageDataUrl(imageDataUrl, 1280, 0.8);
    const cloud = await postJson<AutoCropResult>('/api/ai/autocrop', { imageDataUrl: fastUrl }, timed.signal);
    return { ...cloud, source: 'cloud' };
  } catch (err) {
    if (isUserAbort(err, signal)) throw err;
    return runLocal();
  } finally {
    timed.cleanup();
  }
}

async function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Optimizes an image (File or data URL) to max 1400px JPEG (quality 0.8) for fast uploads.
 */
export async function prepareFastImageDataUrl(
  input: File | string,
  maxDim = 1400,
  quality = 0.8
): Promise<string> {
  if (typeof input !== 'string' && typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(input);
    const canvas = document.createElement('canvas');
    try {
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas context unavailable');
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(bitmap, 0, 0, width, height);
      return canvas.toDataURL('image/jpeg', quality);
    } finally {
      canvas.width = 0;
      canvas.height = 0;
      bitmap.close();
    }
  }

  const src = typeof input === 'string' ? input : await readFileAsDataUrl(input);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to load image'));
    el.src = src;
  });

  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  try {
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

async function consumeSseStream(
  url: string,
  body: unknown,
  onChunk: (partialText: string) => void,
  signal?: AbortSignal
): Promise<string> {
  if (isBrowserOffline()) {
    throw new AiServiceError('You appear to be offline. Please check your internet connection.', 503);
  }
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({ error: 'Invalid server response.' }));
    throw new AiServiceError(data?.error || `Request failed (${res.status})`, res.status);
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new AiServiceError('Streaming is not supported by this browser response.', 500);
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  const processEventBlock = (evt: string): boolean => {
    const dataLines = evt
      .split('\n')
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).trim());
    if (dataLines.length === 0) return false;
    const payload = dataLines.join('\n');
    if (payload === '[DONE]') return true;
    let parsed: { chunk?: string; error?: string };
    try {
      parsed = JSON.parse(payload) as { chunk?: string; error?: string };
    } catch {
      return false;
    }
    if (parsed.error) {
      throw new AiServiceError(parsed.error, 500);
    }
    if (parsed.chunk) {
      fullText += parsed.chunk;
      onChunk(fullText);
    }
    return false;
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        buffer += decoder.decode();
        break;
      }
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
      const events = buffer.split('\n\n');
      buffer = events.pop() || '';

      for (const evt of events) {
        if (processEventBlock(evt)) {
          return fullText.trim();
        }
      }
    }

    if (buffer.trim()) {
      processEventBlock(buffer.replace(/\r\n/g, '\n'));
    }

    return fullText.trim();
  } finally {
    reader.cancel().catch(() => undefined);
  }
}

export function aiOcrRebuild(imageDataUrl: string, lang: AppLanguage): Promise<{ text: string }> {
  return postJson('/api/ai/ocr', { imageDataUrl, lang });
}

export interface StreamOcrOptions {
  onFallbackLocal?: (reason: 'offline' | 'error') => void;
  preferLocal?: boolean;
}

export async function streamOcrFromDataUrl(
  imageDataUrl: string,
  lang: AppLanguage,
  onChunk: (partialText: string) => void,
  signal?: AbortSignal,
  options?: StreamOcrOptions
): Promise<string> {
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  const runLocalFallback = async (reason: 'offline' | 'error'): Promise<string> => {
    options?.onFallbackLocal?.(reason);
    try {
      const localText = await runFreeLocalOcrFromDataUrl(imageDataUrl, lang, signal);
      if (localText && !signal?.aborted) {
        onChunk(localText);
      }
      return localText;
    } catch (localErr) {
      if (isUserAbort(localErr, signal)) throw localErr;
      throw new AiServiceError(
        'Offline OCR language data is not cached yet. Connect briefly to download it once and try again.',
        503,
        'LOCAL_OCR_UNAVAILABLE'
      );
    }
  };

  if (options?.preferLocal || isBrowserOffline()) {
    return runLocalFallback('offline');
  }

  const timed = createTimedSignal(28000, signal);
  let receivedAnyChunk = false;
  try {
    const fastUrl = await prepareFastImageDataUrl(imageDataUrl, 1400, 0.8);
    return await consumeSseStream(
      '/api/ai/ocr/stream',
      { imageDataUrl: fastUrl, lang },
      (partial) => {
        if (partial.length > 0) receivedAnyChunk = true;
        onChunk(partial);
      },
      timed.signal
    );
  } catch (err) {
    if (isUserAbort(err, signal)) throw err;
    if (!receivedAnyChunk) {
      return runLocalFallback('error');
    }
    if (timed.didTimeout()) {
      throw new AiServiceError('AI request timed out. Please try again.', 504, 'TIMEOUT');
    }
    throw err;
  } finally {
    timed.cleanup();
  }
}

export async function streamExtractText(
  imageFile: File,
  onChunk: (partialText: string) => void,
  langHint: AppLanguage = 'bn'
): Promise<string> {
  if (!imageFile) throw new Error('Please select an image first.');
  const fastUrl = await prepareFastImageDataUrl(imageFile, 1400, 0.8);
  return consumeSseStream('/api/ai/ocr/stream', { imageDataUrl: fastUrl, lang: langHint }, onChunk);
}

export async function extractTextFromDocumentImage(
  imageFile: File,
  preferredLang: AppLanguage = 'bn'
): Promise<string> {
  if (!imageFile) {
    throw new Error('Please select an image first.');
  }
  const fastUrl = await prepareFastImageDataUrl(imageFile, 1400, 0.8);
  const { text } = await aiOcrRebuild(fastUrl, preferredLang);
  if (!text) {
    throw new Error('No text could be extracted from this image.');
  }
  return text;
}

export function aiTranslateDocument(
  imageDataUrl: string,
  targetLang: AppLanguage
): Promise<{ text: string }> {
  return postJson('/api/ai/translate', { imageDataUrl, targetLang });
}

export async function streamTranslateDocument(
  params: { imageDataUrl?: string; text?: string; targetLang: AppLanguage },
  onChunk: (partialText: string) => void,
  signal?: AbortSignal
): Promise<string> {
  const timed = createTimedSignal(35000, signal);
  try {
    const fastUrl = params.imageDataUrl
      ? await prepareFastImageDataUrl(params.imageDataUrl, 1400, 0.8)
      : undefined;
    return await consumeSseStream(
      '/api/ai/translate/stream',
      { imageDataUrl: fastUrl, text: params.text, targetLang: params.targetLang },
      onChunk,
      timed.signal
    );
  } catch (err) {
    if (isUserAbort(err, signal)) throw err;
    if (timed.didTimeout()) {
      throw new AiServiceError('Translation request timed out. Please try again.', 504, 'TIMEOUT');
    }
    throw err;
  } finally {
    timed.cleanup();
  }
}

export async function streamTranslateText(
  text: string,
  targetLanguage: 'English' | 'Bengali' | 'Hindi',
  onChunk: (partialTranslation: string) => void
): Promise<string> {
  if (!text.trim()) return '';
  const code: AppLanguage =
    targetLanguage === 'Bengali' ? 'bn' : targetLanguage === 'Hindi' ? 'hi' : 'en';
  return consumeSseStream('/api/ai/translate/stream', { text, targetLang: code }, onChunk);
}

export async function aiExtractTable(
  imageDataUrl: string,
  lang: AppLanguage,
  skipOptimize = false
): Promise<ExtractedTable> {
  const fastUrl = skipOptimize ? imageDataUrl : await prepareFastImageDataUrl(imageDataUrl, 1280, 0.8);
  return postJson('/api/ai/table', { imageDataUrl: fastUrl, lang });
}

export async function extractBillOrTableFast(
  imageFile: File,
  lang: AppLanguage = 'en'
): Promise<ExtractedTable> {
  if (!imageFile) throw new Error('Please select an image first.');
  const fastUrl = await prepareFastImageDataUrl(imageFile, 1280, 0.8);
  return postJson('/api/ai/table', { imageDataUrl: fastUrl, lang });
}

export type ExplainMode = 'summary' | 'study_notes' | 'official_notice' | 'custom';
export type ChatPresetMode =
  | 'summary'
  | 'keypoints'
  | 'study'
  | 'study_notes'
  | 'translate'
  | 'legal'
  | 'official_notice'
  | 'custom';

export async function aiChatDocument(params: {
  imageDataUrl?: string | null;
  documentText?: string;
  lang: AppLanguage;
  history: Array<{ role: 'user' | 'model'; text: string }>;
  message?: string;
  preset?: ChatPresetMode;
}): Promise<{ reply: string }> {
  const fastImage = params.imageDataUrl
    ? await prepareFastImageDataUrl(params.imageDataUrl, 1280, 0.78)
    : null;
  return postJson('/api/ai/chat', { ...params, imageDataUrl: fastImage });
}

export async function streamChatDocument(
  params: {
    imageDataUrl?: string | null;
    documentText?: string;
    lang: AppLanguage;
    history: Array<{ role: 'user' | 'model'; text: string }>;
    message?: string;
    preset?: ChatPresetMode;
  },
  onChunk: (partialReply: string) => void,
  signal?: AbortSignal
): Promise<string> {
  const timed = createTimedSignal(35000, signal);
  try {
    const fastImage = params.imageDataUrl
      ? await prepareFastImageDataUrl(params.imageDataUrl, 1280, 0.78)
      : null;
    return await consumeSseStream(
      '/api/ai/chat/stream',
      { ...params, imageDataUrl: fastImage },
      onChunk,
      timed.signal
    );
  } catch (err) {
    if (isUserAbort(err, signal)) throw err;
    if (timed.didTimeout()) {
      throw new AiServiceError('AI response timed out. Please try again.', 504, 'TIMEOUT');
    }
    throw err;
  } finally {
    timed.cleanup();
  }
}

export async function streamExplainDocument(params: {
  imageFile?: File | null;
  extractedText?: string;
  mode: ExplainMode;
  lang: AppLanguage;
  customQuestion?: string;
  onChunk: (partialExplanation: string) => void;
}): Promise<string> {
  const { imageFile, extractedText, mode, lang, customQuestion, onChunk } = params;
  if (!imageFile && !extractedText?.trim()) {
    throw new Error('Please provide an image or document text to explain.');
  }
  const fastImage = imageFile ? await prepareFastImageDataUrl(imageFile, 1280, 0.78) : null;
  return consumeSseStream(
    '/api/ai/chat/stream',
    {
      imageDataUrl: fastImage,
      documentText: extractedText,
      lang,
      history: [],
      preset: mode,
      message: customQuestion,
    },
    onChunk
  );
}

export function aiPolishVoiceText(
  text: string,
  lang: AppLanguage,
  preset: 'letter' | 'notes' | 'invoice'
): Promise<{ text: string }> {
  return postJson('/api/ai/polish', { text, lang, preset });
}
