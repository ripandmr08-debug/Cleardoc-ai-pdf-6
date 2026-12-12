import express from 'express';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL = 'gemini-4-hydrogen';
const FAST_MODEL = 'gemini-3.5-flash-lite';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured on the server.');
    (err as Error & { status?: number }).status = 503;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/avif',
]);

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } {
  const match = /^data:([a-zA-Z0-9/+.-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl || '');
  if (!match) {
    const err = new Error('Invalid image payload. Expected a base64 data URL.');
    (err as Error & { status?: number }).status = 400;
    throw err;
  }
  const mimeType = match[1].toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
    const err = new Error('Unsupported image format. Please upload a PNG, JPG, or WebP photo.');
    (err as Error & { status?: number }).status = 400;
    throw err;
  }
  return { mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType, data: match[2].replace(/\s+/g, '') };
}

function safeParseModelJson<T>(rawText: string, fallbackJson: string): T {
  const cleaned = (rawText || fallbackJson)
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '');
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const err = new Error('AI returned an unexpected response format. Please try again.');
    (err as Error & { status?: number }).status = 502;
    throw err;
  }
}

function langName(code: string): string {
  if (code === 'bn') return 'Bengali (বাংলা)';
  if (code === 'hi') return 'Hindi (हिन्दी)';
  return 'English';
}

function unclearMarker(code: string): string {
  if (code === 'bn') return '[অস্পষ্ট]';
  if (code === 'hi') return '[अस्पष्ट]';
  return '[unclear]';
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('fetch failed');
      if (!isTransient || attempt === maxRetries) break;
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
  }
  throw lastError;
}

function handleApiError(res: express.Response, err: unknown) {
  const e = err as Error & { status?: number; code?: number };
  const message = e?.message || 'Unexpected AI service error.';
  let status = e?.status || e?.code || 500;
  if (typeof status !== 'number' || status < 400 || status > 599) {
    if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) status = 429;
    else if (message.includes('403') || message.includes('PERMISSION_DENIED')) status = 403;
    else if (message.includes('400') || message.includes('API_KEY_INVALID')) status = 400;
    else status = 500;
  }
  res.status(status).json({ error: message });
}

async function pipeGeminiStream(
  req: express.Request,
  res: express.Response,
  createStream: () => Promise<AsyncIterable<{ text?: string }>>
) {
  let clientClosed = false;
  const onClose = () => {
    clientClosed = true;
  };
  req.on('close', onClose);
  try {
    const stream = await createStream();
    if (clientClosed || res.writableEnded || res.destroyed) return;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    for await (const chunk of stream) {
      if (clientClosed || res.writableEnded || res.destroyed) return;
      if (chunk.text) {
        res.write(`data: ${JSON.stringify({ chunk: chunk.text })}\n\n`);
      }
    }
    if (!clientClosed && !res.writableEnded && !res.destroyed) {
      res.write('data: [DONE]\n\n');
      res.end();
    }
  } catch (err) {
    if (clientClosed || res.writableEnded || res.destroyed) return;
    if (!res.headersSent) {
      handleApiError(res, err);
      return;
    }
    const message = err instanceof Error ? err.message : 'Streaming failed.';
    res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
    res.end();
  } finally {
    req.off('close', onClose);
  }
}

async function startServer() {
  const app = express();
  app.use((_req, res, next) => {
    res.setHeader(
      'Permissions-Policy',
      'camera=(self), microphone=(self), geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=()'
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(express.json({ limit: '50mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Temporary shareable PDF link store (bounded in-memory LRU with 24h TTL)
  const MAX_SHARED_PDF_BYTES = 20 * 1024 * 1024;
  const MAX_SHARED_PDF_ENTRIES = 40;
  const MAX_SHARED_PDF_TOTAL_BYTES = 120 * 1024 * 1024;
  const SHARED_PDF_TTL_MS = 24 * 60 * 60 * 1000;

  interface SharedPdfRecord {
    filename: string;
    buffer: Buffer;
    expiresAt: number;
  }

  const sharedPdfStore = new Map<string, SharedPdfRecord>();
  let sharedPdfTotalBytes = 0;

  function pruneSharedPdfs(now = Date.now()) {
    for (const [token, rec] of sharedPdfStore.entries()) {
      if (rec.expiresAt <= now) {
        sharedPdfTotalBytes = Math.max(0, sharedPdfTotalBytes - rec.buffer.length);
        sharedPdfStore.delete(token);
      }
    }
    while (
      sharedPdfStore.size > MAX_SHARED_PDF_ENTRIES ||
      sharedPdfTotalBytes > MAX_SHARED_PDF_TOTAL_BYTES
    ) {
      const oldestKey = sharedPdfStore.keys().next().value;
      if (!oldestKey) break;
      const oldest = sharedPdfStore.get(oldestKey);
      if (oldest) {
        sharedPdfTotalBytes = Math.max(0, sharedPdfTotalBytes - oldest.buffer.length);
      }
      sharedPdfStore.delete(oldestKey);
    }
  }

  function sanitizeSharePdfName(rawName?: string): string {
    const cleaned = String(rawName || '')
      .replace(/[\r\n\u0000-\u001F\u007F]/g, '')
      .replace(/\.pdf$/i, '')
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/^[_.-]+|[_.-]+$/g, '')
      .slice(0, 80);
    return `${cleaned || 'ClearDoc_Document'}.pdf`;
  }

  app.post('/api/share-pdf', (req, res) => {
    try {
      const { filename, dataBase64 } = req.body as { filename?: string; dataBase64?: string };
      if (typeof dataBase64 !== 'string' || !dataBase64.trim()) {
        res.status(400).json({ error: 'PDF data is required.' });
        return;
      }

      const stripped = dataBase64
        .trim()
        .replace(/^data:application\/pdf;base64,/i, '')
        .replace(/\s+/g, '');

      if (!/^[A-Za-z0-9+/=]+$/.test(stripped)) {
        res.status(400).json({ error: 'Invalid base64 PDF payload.' });
        return;
      }

      const estimatedBytes = Math.floor((stripped.length * 3) / 4);
      if (estimatedBytes <= 0 || estimatedBytes > MAX_SHARED_PDF_BYTES) {
        res.status(413).json({ error: 'PDF exceeds the 20 MB shareable link limit.' });
        return;
      }

      const buffer = Buffer.from(stripped, 'base64');
      if (buffer.length < 5 || buffer.length > MAX_SHARED_PDF_BYTES) {
        res.status(400).json({ error: 'Invalid PDF size.' });
        return;
      }

      // Verify %PDF- header magic bytes so only genuine PDFs can be hosted
      if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
        res.status(400).json({ error: 'Uploaded file is not a valid PDF document.' });
        return;
      }

      const now = Date.now();
      pruneSharedPdfs(now);

      const token = crypto.randomBytes(24).toString('base64url');
      const safeName = sanitizeSharePdfName(filename);
      const expiresAt = now + SHARED_PDF_TTL_MS;

      sharedPdfStore.set(token, { filename: safeName, buffer, expiresAt });
      sharedPdfTotalBytes += buffer.length;
      pruneSharedPdfs(now);

      res.json({
        token,
        path: `/api/share-pdf/${token}`,
        filename: safeName,
        expiresAt: new Date(expiresAt).toISOString(),
      });
    } catch {
      res.status(500).json({ error: 'Could not create shareable PDF link.' });
    }
  });

  app.get('/api/share-pdf/:token', (req, res) => {
    const token = String(req.params.token || '');
    if (!/^[A-Za-z0-9_-]{24,64}$/.test(token)) {
      res.status(404).json({ error: 'Shared PDF link not found or expired.' });
      return;
    }

    const now = Date.now();
    const record = sharedPdfStore.get(token);
    if (!record || record.expiresAt <= now) {
      if (record) {
        sharedPdfTotalBytes = Math.max(0, sharedPdfTotalBytes - record.buffer.length);
        sharedPdfStore.delete(token);
      }
      res.status(404).json({ error: 'Shared PDF link not found or expired.' });
      return;
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${record.filename}"`);
    res.setHeader('Content-Length', String(record.buffer.length));
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(record.buffer);
  });

  // 1. AI Auto-Name suggestion from Page 1
  app.post('/api/ai/autoname', async (req, res) => {
    try {
      const { imageDataUrl, lang = 'en' } = req.body as { imageDataUrl: string; lang?: string };
      const imagePart = { inlineData: parseDataUrl(imageDataUrl) };
      const ai = getAiClient();
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: FAST_MODEL,
          contents: [
            imagePart,
            `Inspect this document image and suggest ONE short, descriptive, clean filename (3 to 6 words max, no file extension, no quotes, no slashes or special filesystem characters). Prefer concise English/Latin title-case words separated by hyphens or underscores with any key date or ID type (for example: Electricity_Bill_Dec2026 or Physics_Notes_Ch4). User UI language context: ${langName(lang)}. Return ONLY the filename string.`,
          ],
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            temperature: 0.1,
          },
        })
      );
      const raw = (response.text || 'Scanned_Document').trim();
      const cleaned = raw
        .replace(/[`"']/g, '')
        .replace(/\.pdf$/i, '')
        .replace(/[\\/:*?"<>|]/g, '')
        .replace(/\s+/g, '_')
        .slice(0, 64);
      res.json({ filename: cleaned || 'Scanned_Document' });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // 1a. AI Document / Card Auto-Crop Engine (fast via gemini-3.5-flash-lite + ThinkingLevel.MINIMAL)
  app.post('/api/ai/autocrop', async (req, res) => {
    try {
      const { imageDataUrl } = req.body as { imageDataUrl?: string };
      if (!imageDataUrl) {
        res.status(400).json({ error: 'Document image is required.' });
        return;
      }
      const imagePart = { inlineData: parseDataUrl(imageDataUrl) };
      const ai = getAiClient();
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: FAST_MODEL,
          contents: [
            imagePart,
            `Detect the main document, paper sheet, receipt, book page, notebook page, form, invoice, ID card, or visiting card in this photo for clean auto-cropping.
Return JSON with:
- found: true if there is a clear document/card with visible outer background clutter (desk, table, floor, bed, wall, hands, dark margins) that should be cropped off; false if the photo is already tightly cropped edge-to-edge or has no distinct document/card.
- box_2d: [ymin, xmin, ymax, xmax] normalized integer coordinates from 0 to 1000 enclosing the ENTIRE outer border of the document/card. Never cut off any printed or handwritten text, headers, stamps, or signatures near the margins.`,
          ],
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            temperature: 0.1,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                found: {
                  type: Type.BOOLEAN,
                  description: 'Whether a croppable document or card boundary was detected.',
                },
                box_2d: {
                  type: Type.ARRAY,
                  items: { type: Type.INTEGER },
                  description: '[ymin, xmin, ymax, xmax] document bounding box scaled 0..1000.',
                },
              },
              required: ['found', 'box_2d'],
            },
          },
        })
      );

      const parsed = safeParseModelJson<{ found?: boolean; box_2d?: number[] }>(
        response.text || '{}',
        '{}'
      );

      const fullCrop = { x: 0, y: 0, w: 1, h: 1 };
      if (!parsed.found || !Array.isArray(parsed.box_2d) || parsed.box_2d.length !== 4) {
        res.json({ found: false, crop: fullCrop });
        return;
      }

      const [rawY1, rawX1, rawY2, rawX2] = parsed.box_2d.map((n) =>
        Number.isFinite(Number(n)) ? Number(n) : 0
      );
      const yMin = Math.max(0, Math.min(1000, Math.min(rawY1, rawY2))) / 1000;
      const yMax = Math.max(0, Math.min(1000, Math.max(rawY1, rawY2))) / 1000;
      const xMin = Math.max(0, Math.min(1000, Math.min(rawX1, rawX2))) / 1000;
      const xMax = Math.max(0, Math.min(1000, Math.max(rawX1, rawX2))) / 1000;
      const rawW = xMax - xMin;
      const rawH = yMax - yMin;

      // Safe guard: ignore implausibly tiny regions or already tightly framed images
      if (rawW < 0.18 || rawH < 0.15 || (rawW > 0.965 && rawH > 0.965)) {
        res.json({ found: false, crop: fullCrop });
        return;
      }

      // Tiny outward breathing margin so text touching edges is never clipped
      const padX = Math.min(0.018, rawW * 0.012);
      const padY = Math.min(0.018, rawH * 0.012);
      const x = Math.max(0, xMin - padX);
      const y = Math.max(0, yMin - padY);
      const right = Math.min(1, xMax + padX);
      const bottom = Math.min(1, yMax + padY);
      const w = Math.max(0.18, Math.min(1 - x, right - x));
      const h = Math.max(0.15, Math.min(1 - y, bottom - y));

      res.json({ found: true, crop: { x, y, w, h } });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // 1b. AI Signature Bounding Box & Ink Cleanup Detection (fast via gemini-3.5-flash-lite)
  app.post('/api/ai/signature-detect', async (req, res) => {
    try {
      const { imageDataUrl } = req.body as { imageDataUrl?: string };
      if (!imageDataUrl) {
        res.status(400).json({ error: 'Signature image is required.' });
        return;
      }
      const imagePart = { inlineData: parseDataUrl(imageDataUrl) };
      const ai = getAiClient();
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: FAST_MODEL,
          contents: [
            imagePart,
            `Locate the handwritten signature ink strokes in this image.
Return JSON with:
- found: true if a handwritten signature is visible, false otherwise.
- box_2d: [ymin, xmin, ymax, xmax] normalized integer coordinates from 0 to 1000 tightly enclosing ONLY the handwritten signature strokes (exclude paper edges, desk/table background, dark borders, fingers, unrelated printed text, rubber stamps, and wide blank margins; include all loops, tails, dots, and flourishes of the signature).
- inkDarkness: integer 0-100 recommended extraction threshold for crisp transparent ink-only cleanup: use 32-46 for thick dark pen on bright paper or heavy notebook lines/shadows, 52-66 for standard blue/black ballpoint pen, and 68-86 for faint, light-ink, pencil, or slightly blurry zoomed signatures.
- recommendedTone: "blue" if clearly blue pen ink, "black" if dark black/pencil/gray ink, or "original" otherwise.
- removeRuledLines: true if the signature sits on notebook/ruled lines, directly touches a printed horizontal signature line, or is inside a tight rectangular border box; false on plain unlined paper.`,
          ],
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            temperature: 0.1,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                found: {
                  type: Type.BOOLEAN,
                  description: 'Whether a handwritten signature was detected in the image.',
                },
                box_2d: {
                  type: Type.ARRAY,
                  items: { type: Type.INTEGER },
                  description: '[ymin, xmin, ymax, xmax] bounding box scaled 0..1000.',
                },
                inkDarkness: {
                  type: Type.INTEGER,
                  description: 'Recommended ink darkness/cleanup slider value (0..100).',
                },
                recommendedTone: {
                  type: Type.STRING,
                  description: 'Recommended ink tone: original, black, or blue.',
                },
                removeRuledLines: {
                  type: Type.BOOLEAN,
                  description: 'Whether straight ruled lines or box borders should be suppressed.',
                },
              },
              required: ['found', 'box_2d', 'inkDarkness', 'recommendedTone', 'removeRuledLines'],
            },
          },
        })
      );

      const parsed = safeParseModelJson<{
        found?: boolean;
        box_2d?: number[];
        inkDarkness?: number;
        recommendedTone?: string;
        removeRuledLines?: boolean;
      }>(response.text || '{}', '{}');

      const found = Boolean(parsed.found);
      let crop = { x: 0, y: 0, w: 1, h: 1 };
      if (found && Array.isArray(parsed.box_2d) && parsed.box_2d.length === 4) {
        const [rawY1, rawX1, rawY2, rawX2] = parsed.box_2d.map((n) =>
          Number.isFinite(Number(n)) ? Number(n) : 0
        );
        const yMin = Math.max(0, Math.min(1000, Math.min(rawY1, rawY2))) / 1000;
        const yMax = Math.max(0, Math.min(1000, Math.max(rawY1, rawY2))) / 1000;
        const xMin = Math.max(0, Math.min(1000, Math.min(rawX1, rawX2))) / 1000;
        const xMax = Math.max(0, Math.min(1000, Math.max(rawX1, rawX2))) / 1000;
        const rawW = xMax - xMin;
        const rawH = yMax - yMin;

        if (rawW >= 0.04 && rawH >= 0.025) {
          // Small padding so delicate flourishes are never sliced before canvas auto-trim
          const padX = Math.min(0.035, Math.max(0.012, rawW * 0.06));
          const padY = Math.min(0.045, Math.max(0.015, rawH * 0.1));
          const x = Math.max(0, xMin - padX);
          const y = Math.max(0, yMin - padY);
          const right = Math.min(1, xMax + padX);
          const bottom = Math.min(1, yMax + padY);
          crop = {
            x,
            y,
            w: Math.max(0.08, right - x),
            h: Math.max(0.06, bottom - y),
          };
        }
      }

      const inkDarkness = Number.isFinite(Number(parsed.inkDarkness))
        ? Math.max(15, Math.min(92, Math.round(Number(parsed.inkDarkness))))
        : 58;
      const toneRaw = String(parsed.recommendedTone || 'original').toLowerCase();
      const recommendedTone =
        toneRaw === 'black' || toneRaw === 'blue' || toneRaw === 'original' ? toneRaw : 'original';

      res.json({
        found,
        crop,
        inkDarkness,
        recommendedTone,
        removeRuledLines: Boolean(parsed.removeRuledLines),
      });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // 2. AI Extreme Blur Rebuild & Handwriting-to-PDF (OCR)
  app.post('/api/ai/ocr', async (req, res) => {
    try {
      const { imageDataUrl, lang = 'en' } = req.body as { imageDataUrl: string; lang?: string };
      const imagePart = { inlineData: parseDataUrl(imageDataUrl) };
      const marker = unclearMarker(lang);
      const ai = getAiClient();
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL,
          contents: {
            parts: [
              imagePart,
              {
                text: `You are an expert OCR and document reconstruction engine.
Carefully inspect this image (which may be blurry, low-light, tilted, printed, or handwritten in English, Bengali, or Hindi).

Instructions:
1. Extract ALL visible text, headings, lists, and tables accurately while preserving their original structure and reading order.
2. Keep original languages intact (do not translate unless asked), preserving exact Bengali and Devanagari spellings and numbers.
3. If any word or character is too blurry to read with confidence, mark it strictly as ${marker} instead of guessing or inventing fake text.
4. Output ONLY the extracted text cleanly (use simple Markdown headings or tables where helpful, without extra conversational filler or wrapping code fences).`,
              },
            ],
          },
        })
      );
      const extracted = (response.text || '').trim();
      if (!extracted) {
        res.status(422).json({ error: 'No text could be extracted from this image.' });
        return;
      }
      res.json({ text: extracted });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // 2b. Fast Streaming OCR via gemini-3.5-flash-lite + ThinkingLevel.MINIMAL
  app.post('/api/ai/ocr/stream', async (req, res) => {
    try {
      const { imageDataUrl, lang = 'en' } = req.body as { imageDataUrl: string; lang?: string };
      const imagePart = { inlineData: parseDataUrl(imageDataUrl) };
      const marker = unclearMarker(lang);
      const ai = getAiClient();

      await pipeGeminiStream(req, res, () =>
        ai.models.generateContentStream({
          model: FAST_MODEL,
          contents: [
            imagePart,
            `Extract all text from this image accurately (supports English, Bengali, and Hindi). Preserve headings, line breaks, lists, and structure. Mark unreadable words strictly as ${marker} without guessing. Output extracted text only without markdown code fences or intro text.`,
          ],
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            temperature: 0.1,
          },
        })
      );
    } catch (err) {
      if (!res.headersSent) handleApiError(res, err);
    }
  });

  // 3. AI Document Translator (EN <-> BN <-> HI)
  app.post('/api/ai/translate', async (req, res) => {
    try {
      const { imageDataUrl, targetLang = 'en' } = req.body as { imageDataUrl: string; targetLang?: string };
      const imagePart = { inlineData: parseDataUrl(imageDataUrl) };
      const marker = unclearMarker(targetLang);
      const ai = getAiClient();
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL,
          contents: {
            parts: [
              imagePart,
              {
                text: `Read all visible text from this document image (which may be printed or handwritten in English, Bengali, Hindi, or another language) and translate it accurately and naturally into ${langName(targetLang)}.

STRICT RULES:
1. Output clear, natural, accurate ${langName(targetLang)} typography using proper native Unicode script.
2. Preserve headings, line breaks, lists, dates, reference numbers, currency amounts, and proper names accurately.
3. If a part of the original image is illegible, mark it as ${marker} instead of inventing details.
4. Do NOT include markdown code blocks or preamble text. Output ONLY the translated document.`,
              },
            ],
          },
        })
      );
      res.json({ text: (response.text || '').trim() });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // 3b. Fast Streaming Translation (image or plain text) via gemini-3.5-flash-lite + ThinkingLevel.MINIMAL
  app.post('/api/ai/translate/stream', async (req, res) => {
    try {
      const { imageDataUrl, text, targetLang = 'en' } = req.body as {
        imageDataUrl?: string;
        text?: string;
        targetLang?: string;
      };
      const target = langName(targetLang);
      const marker = unclearMarker(targetLang);
      const trimmedText = (text || '').trim();

      if (!imageDataUrl && !trimmedText) {
        res.status(400).json({ error: 'Provide either an image or text to translate.' });
        return;
      }

      const ai = getAiClient();
      const contents = imageDataUrl
        ? [
            { inlineData: parseDataUrl(imageDataUrl) },
            `Read all visible text from this document image and translate it naturally and accurately into ${target} using proper native Unicode script. Preserve headings, line breaks, lists, dates, and numbers. Mark illegible parts as ${marker}. Return ONLY the translated text without intro or markdown code fences.`,
          ]
        : `Translate the following text naturally and accurately into ${target} using proper native Unicode script. Return ONLY the translated text without explanations or intro:\n\n${trimmedText}`;

      await pipeGeminiStream(req, res, () =>
        ai.models.generateContentStream({
          model: FAST_MODEL,
          contents,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            temperature: 0.2,
          },
        })
      );
    } catch (err) {
      if (!res.headersSent) handleApiError(res, err);
    }
  });

  // 4. AI Bill / Tax Invoice / Table to Excel (fast structured JSON via gemini-3.5-flash-lite)
  app.post('/api/ai/table', async (req, res) => {
    try {
      const { imageDataUrl, lang = 'en' } = req.body as { imageDataUrl: string; lang?: string };
      const imagePart = { inlineData: parseDataUrl(imageDataUrl) };
      const ai = getAiClient();
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: FAST_MODEL,
          contents: [
            imagePart,
            `Extract all tabular rows, line items, quantities, rates, taxes/GST, subtotals, and totals from this bill/receipt/table/ledger image into a clean spreadsheet table. Keep original language (English, Bengali, or Hindi) and numbers accurate. Use empty string '' for missing cells. If headers are implicit (e.g., a handwritten list), provide concise column headers in ${langName(lang)}. Ensure every row matches the column count of headers.`,
          ],
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            temperature: 0.1,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: {
                  type: Type.STRING,
                  description: 'Short descriptive filename-friendly title for the bill, invoice, or table.',
                },
                headers: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Column header names.',
                },
                rows: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  description: '2D array of table cell strings matching header count.',
                },
              },
              required: ['headers', 'rows'],
            },
          },
        })
      );
      const parsed = safeParseModelJson<{ title?: string; headers?: string[]; rows?: string[][] }>(
        response.text || '{"headers":[],"rows":[]}',
        '{"headers":[],"rows":[]}'
      );
      const rawHeaders = Array.isArray(parsed.headers) ? parsed.headers.map((h) => String(h ?? '')) : [];
      const rawRows = Array.isArray(parsed.rows)
        ? parsed.rows.map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? '')) : []))
        : [];
      const colCount = Math.max(
        rawHeaders.length,
        rawRows.reduce((max, r) => Math.max(max, r.length), 0)
      );
      const headers =
        colCount > 0
          ? Array.from({ length: colCount }, (_, i) => rawHeaders[i] ?? `Col ${i + 1}`)
          : ['Item', 'Value'];
      const rows = rawRows.map((r) => {
        const normalized = r.slice(0, headers.length);
        while (normalized.length < headers.length) normalized.push('');
        return normalized;
      });
      res.json({
        title: (parsed.title || 'ClearDoc_Bill_Tax').trim() || 'ClearDoc_Bill_Tax',
        headers,
        rows,
      });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  type ChatPreset =
    | 'summary'
    | 'keypoints'
    | 'study'
    | 'study_notes'
    | 'translate'
    | 'legal'
    | 'official_notice'
    | 'custom';

  function buildChatPayload(body: {
    imageDataUrl?: string | null;
    documentText?: string;
    lang?: string;
    history?: Array<{ role: 'user' | 'model'; text: string }>;
    message?: string;
    preset?: ChatPreset;
  }) {
    const {
      imageDataUrl,
      documentText,
      lang = 'en',
      history = [],
      message,
      preset,
    } = body;

    const targetLanguage = langName(lang);
    const trimmedDocText = (documentText || '').trim();
    const hasImage = Boolean(imageDataUrl);
    const hasText = trimmedDocText.length > 0;

    if (!hasImage && !hasText) {
      const err = new Error('Please attach a document image or extracted text first.');
      (err as Error & { status?: number }).status = 400;
      throw err;
    }

    let userPrompt = (message || '').trim();
    if (preset === 'summary') {
      userPrompt = `Give a clear, concise bullet-point summary of the key points and main message in ${targetLanguage}. Keep it short and easy to scan.`;
    } else if (preset === 'keypoints') {
      userPrompt = `Extract the key points, important dates, deadlines, reference/ID numbers, names, and monetary amounts as a short scannable list in ${targetLanguage}. Omit categories absent from the document.`;
    } else if (preset === 'study' || preset === 'study_notes') {
      userPrompt = `Create concise exam study notes in ${targetLanguage} with key headings, important definitions/facts, and 3-5 short Q&A items grounded strictly in the document.`;
    } else if (preset === 'translate') {
      userPrompt = `Translate the attached document accurately and naturally into ${targetLanguage}, preserving headings, lists, dates, names, and numbers. Mark illegible text as ${unclearMarker(lang)}.`;
    } else if (preset === 'legal' || preset === 'official_notice') {
      userPrompt = `Explain this notice/form/document in plain, everyday ${targetLanguage}: what it is about, important dates/numbers/fees/rules, and what action the reader should take.`;
    } else if (preset === 'custom' && !userPrompt) {
      userPrompt = `Explain the content clearly and concisely in ${targetLanguage}.`;
    }

    if (!userPrompt) {
      const err = new Error('Message or preset is required.');
      (err as Error & { status?: number }).status = 400;
      throw err;
    }

    const contextParts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> = [];
    if (hasImage && imageDataUrl) {
      contextParts.push({ inlineData: parseDataUrl(imageDataUrl) });
    }
    if (hasText) {
      contextParts.push({
        text: `Extracted document text (source reference):\n"""\n${trimmedDocText.slice(0, 16000)}\n"""`,
      });
    }

    const validHistory = history
      .filter((turn) => (turn.role === 'user' || turn.role === 'model') && turn.text?.trim())
      .slice(-10);

    const contents: Array<{
      role: 'user' | 'model';
      parts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }>;
    }> = [
      {
        role: 'user',
        parts: [
          ...contextParts,
          { text: 'Answer strictly from the attached document above.' },
        ],
      },
      {
        role: 'model',
        parts: [{ text: 'Understood.' }],
      },
      ...validHistory.map((turn) => ({
        role: turn.role,
        parts: [{ text: turn.text }],
      })),
      {
        role: 'user',
        parts: [{ text: userPrompt }],
      },
    ];

    const missingPhrase =
      lang === 'bn'
        ? 'এই তথ্যটি সংযুক্ত ডকুমেন্টে উল্লেখ নেই'
        : lang === 'hi'
        ? 'यह जानकारी संलग्न दस्तावेज़ में उपलब्ध नहीं है'
        : 'This information is not present in the attached document';

    const systemInstruction = `Respond strictly in ${targetLanguage} using proper native Unicode script (unless the user explicitly asks for another language).
Rules:
- Be clear, accurate, and concise. Avoid long intro or outro filler.
- Base every claim strictly on the attached document image and/or extracted text; never invent facts, dates, or numbers.
- If requested info is absent or unclear, state briefly: "${missingPhrase}" (mark illegible words as ${unclearMarker(lang)}).
- Use short paragraphs, simple headings, or bullet points so answers scan cleanly.`;

    return { contents, systemInstruction };
  }

  // 5. AI Explainer & Multi-Turn Grounded Chat with Document (fast via gemini-3.5-flash-lite)
  app.post('/api/ai/chat', async (req, res) => {
    try {
      const { contents, systemInstruction } = buildChatPayload(req.body);
      const ai = getAiClient();
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: FAST_MODEL,
          contents,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            temperature: 0.2,
          },
        })
      );

      res.json({ reply: (response.text || '').trim() });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // 5b. Fast Streaming Explainer & Multi-Turn Grounded Chat via gemini-3.5-flash-lite + ThinkingLevel.MINIMAL
  app.post('/api/ai/chat/stream', async (req, res) => {
    try {
      const { contents, systemInstruction } = buildChatPayload(req.body);
      const ai = getAiClient();

      await pipeGeminiStream(req, res, () =>
        ai.models.generateContentStream({
          model: FAST_MODEL,
          contents,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            temperature: 0.2,
          },
        })
      );
    } catch (err) {
      if (!res.headersSent) handleApiError(res, err);
    }
  });

  // 6. Voice-to-PDF AI Polish & Format
  app.post('/api/ai/polish', async (req, res) => {
    try {
      const { text, lang = 'en', preset = 'letter' } = req.body as {
        text: string;
        lang?: string;
        preset?: 'letter' | 'notes' | 'invoice';
      };

      if (!text || !text.trim()) {
        res.status(400).json({ error: 'Please dictate or enter some text first.' });
        return;
      }

      const targetLanguage = langName(lang);
      const presetInstructions: Record<string, string> = {
        letter: `Rewrite and format this dictated text as a polite, well-structured Formal Application / Letter in ${targetLanguage}, complete with Date placeholder (if not spoken), Recipient block, clear Subject line, formal Salutation, crisp well-punctuated body paragraphs, and a polite Sign-off block. Fix speech recognition errors and punctuation while keeping the speaker's exact facts and intent.`,
        notes: `Clean up and format this dictated text into crisp, readable Study Notes in ${targetLanguage}, with a clear Title, logical section headings, bullet points, and a short Key Takeaways list at the bottom. Fix grammar, filler words, and speech recognition errors without inventing unrelated facts.`,
        invoice: `Organize this dictated text into a clean, print-ready Simple Bill / Invoice summary in ${targetLanguage}, with Header (Bill / Invoice, Date, Customer/Shop name if given), itemized lines (Item | Qty | Rate | Amount), and Subtotal / Total calculated strictly from the spoken numbers (or marked clearly if missing).`,
      };

      const ai = getAiClient();
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL,
          contents: `${presetInstructions[preset] || presetInstructions.letter}\n\nDo NOT wrap in markdown code fences or add meta-commentary. Output ONLY the finished document text in ${targetLanguage}.\n\nRaw spoken transcript:\n${text}`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        })
      );

      res.json({ text: (response.text || '').trim() });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ClearDoc AI PDF Pro listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
