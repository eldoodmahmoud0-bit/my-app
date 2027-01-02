import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load public Firebase config strictly for projectId (verifyIdToken requires no IAM)
const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as {
  projectId: string;
};

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const OWNER_EMAIL = (process.env.OWNER_EMAIL || 'eldoodmahmoud0@gmail.com')
  .trim()
  .toLowerCase();

const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB
const INLINE_VIDEO_LIMIT_BYTES = 15 * 1024 * 1024; // 15 MB inline base64 threshold
const CLOUDINARY_FOLDER = 'x-mutarjim';
const UPLOADS_DIR = path.resolve(__dirname, 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

function getCloudinaryConfig(): {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
} | null {
  const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
  const apiKey = (process.env.CLOUDINARY_API_KEY || '').trim();
  const apiSecret = (process.env.CLOUDINARY_API_SECRET || '').trim();
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret };
}

function signCloudinaryParams(
  params: Record<string, string | number>,
  apiSecret: string
): string {
  const serialized = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');
  return crypto.createHash('sha1').update(`${serialized}${apiSecret}`).digest('hex');
}

function resolveMediaType(
  rawMimeInput: string,
  originalName: string
): { ext: string; mime: string; kind: 'image' | 'video' } | null {
  const rawMime = rawMimeInput.split(';')[0].trim().toLowerCase();
  const rawExt = path.extname(originalName).slice(1).toLowerCase();
  if (MIME_TO_EXT[rawMime]) {
    return {
      ext: MIME_TO_EXT[rawMime].ext,
      mime: rawMime === 'image/jpg' ? 'image/jpeg' : rawMime,
      kind: MIME_TO_EXT[rawMime].kind,
    };
  }
  if (EXT_TO_MIME[rawExt]) {
    return {
      ext: rawExt === 'jpeg' ? 'jpg' : rawExt,
      mime: EXT_TO_MIME[rawExt].mime,
      kind: EXT_TO_MIME[rawExt].kind,
    };
  }
  return null;
}

const SAFE_FILE_REGEX =
  /^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|gif|webp|avif|bmp|mp4|webm|mov|m4v|ogv|ogg)$/;

const MIME_TO_EXT: Record<string, { ext: string; kind: 'image' | 'video' }> = {
  'image/jpeg': { ext: 'jpg', kind: 'image' },
  'image/jpg': { ext: 'jpg', kind: 'image' },
  'image/png': { ext: 'png', kind: 'image' },
  'image/gif': { ext: 'gif', kind: 'image' },
  'image/webp': { ext: 'webp', kind: 'image' },
  'image/avif': { ext: 'avif', kind: 'image' },
  'image/bmp': { ext: 'bmp', kind: 'image' },
  'video/mp4': { ext: 'mp4', kind: 'video' },
  'video/webm': { ext: 'webm', kind: 'video' },
  'video/quicktime': { ext: 'mov', kind: 'video' },
  'video/x-m4v': { ext: 'm4v', kind: 'video' },
  'video/ogg': { ext: 'ogv', kind: 'video' },
};

const EXT_TO_MIME: Record<string, { mime: string; kind: 'image' | 'video' }> = {
  jpg: { mime: 'image/jpeg', kind: 'image' },
  jpeg: { mime: 'image/jpeg', kind: 'image' },
  png: { mime: 'image/png', kind: 'image' },
  gif: { mime: 'image/gif', kind: 'image' },
  webp: { mime: 'image/webp', kind: 'image' },
  avif: { mime: 'image/avif', kind: 'image' },
  bmp: { mime: 'image/bmp', kind: 'image' },
  mp4: { mime: 'video/mp4', kind: 'video' },
  webm: { mime: 'video/webm', kind: 'video' },
  mov: { mime: 'video/quicktime', kind: 'video' },
  m4v: { mime: 'video/x-m4v', kind: 'video' },
  ogv: { mime: 'video/ogg', kind: 'video' },
  ogg: { mime: 'video/ogg', kind: 'video' },
};

interface SubtitleCue {
  start: number;
  end: number;
  text: string;
}

interface AuthedRequest extends Request {
  decodedToken?: DecodedIdToken;
}

// Track in-flight subtitle generations so concurrent viewers don't duplicate Gemini calls
const activeSubtitleJobs = new Map<string, Promise<SubtitleCue[]>>();

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function resolveSafeUploadPath(filename: string): string | null {
  if (!SAFE_FILE_REGEX.test(filename)) return null;
  const base = path.basename(filename);
  const full = path.resolve(UPLOADS_DIR, base);
  if (!full.startsWith(`${UPLOADS_DIR}${path.sep}`)) return null;
  return full;
}

function getSubtitlePathForMedia(filename: string): string | null {
  const full = resolveSafeUploadPath(filename);
  if (!full) return null;
  return `${full}.subs.json`;
}

function getPosterPathForMedia(filename: string): string | null {
  const full = resolveSafeUploadPath(filename);
  if (!full) return null;
  return `${full}.poster.v2.jpg`;
}

function getLegacyPosterPathForMedia(filename: string): string | null {
  const full = resolveSafeUploadPath(filename);
  if (!full) return null;
  return `${full}.poster.jpg`;
}

const inFlightPosterJobs = new Map<string, Promise<boolean>>();

function getVideoDurationSeconds(videoPath: string): Promise<number | null> {
  return new Promise((resolve) => {
    execFile(
      'ffprobe',
      [
        '-v',
        'error',
        '-show_entries',
        'format=duration',
        '-of',
        'default=noprint_wrappers=1:nokey=1',
        videoPath,
      ],
      { timeout: 10000 },
      (err, stdout) => {
        if (err) {
          resolve(null);
          return;
        }
        const parsed = Number(String(stdout || '').trim());
        resolve(Number.isFinite(parsed) && parsed > 0 ? parsed : null);
      }
    );
  });
}

function computeNearEndSeek(duration: number, ratio: number): string {
  const byRatio = duration * ratio;
  const maxSafe = Math.max(0.2, duration - 4);
  const clamped = duration > 6 ? Math.min(byRatio, maxSafe) : duration * 0.75;
  return Math.max(0.2, clamped).toFixed(2);
}

function runFfmpegFrame(
  videoPath: string,
  outPath: string,
  seekSeconds: string,
  useThumbnailFilter = false
): Promise<boolean> {
  const args = useThumbnailFilter
    ? [
        '-y',
        '-loglevel',
        'error',
        '-ss',
        seekSeconds,
        '-i',
        videoPath,
        '-frames:v',
        '1',
        '-vf',
        "thumbnail=90,scale='min(640,iw)':-2",
        '-q:v',
        '4',
        outPath,
      ]
    : [
        '-y',
        '-loglevel',
        'error',
        '-ss',
        seekSeconds,
        '-i',
        videoPath,
        '-frames:v',
        '1',
        '-vf',
        "scale='min(640,iw)':-2",
        '-q:v',
        '4',
        outPath,
      ];

  return new Promise((resolve) => {
    execFile('ffmpeg', args, { timeout: 15000 }, (err) => {
      if (err) {
        resolve(false);
        return;
      }
      try {
        resolve(fs.existsSync(outPath) && fs.statSync(outPath).size > 0);
      } catch {
        resolve(false);
      }
    });
  });
}

async function ensureVideoPoster(videoPath: string, posterPath: string): Promise<boolean> {
  if (fs.existsSync(posterPath)) return true;

  const existing = inFlightPosterJobs.get(posterPath);
  if (existing) return existing;

  const job = (async () => {
    const tmpPath = `${posterPath}.${crypto.randomUUID()}.tmp.jpg`;
    try {
      const duration = await getVideoDurationSeconds(videoPath);
      const candidates: Array<{ seek: string; thumb: boolean }> = [];

      if (duration && duration > 1) {
        // Primary target: the section right before the end (~85% of duration, avoiding final 4s fade-out/credits)
        candidates.push({ seek: computeNearEndSeek(duration, 0.85), thumb: false });
        candidates.push({ seek: computeNearEndSeek(duration, 0.78), thumb: false });
        candidates.push({ seek: computeNearEndSeek(duration, 0.90), thumb: false });
        candidates.push({ seek: computeNearEndSeek(duration, 0.70), thumb: true });
      }
      // Fallbacks if duration couldn't be probed or near-end frames were blank/dark
      candidates.push({ seek: '0.2', thumb: true });
      candidates.push({ seek: '0', thumb: false });

      let ok = false;
      for (const candidate of candidates) {
        const extracted = await runFfmpegFrame(
          videoPath,
          tmpPath,
          candidate.seek,
          candidate.thumb
        );
        const sizeBytes = extracted && fs.existsSync(tmpPath) ? fs.statSync(tmpPath).size : 0;
        if (extracted && sizeBytes >= 3500) {
          ok = true;
          break;
        }
        if (extracted && !ok) {
          ok = true;
        }
      }

      if (!ok || !fs.existsSync(tmpPath)) {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
        return false;
      }
      fs.renameSync(tmpPath, posterPath);
      return true;
    } catch {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // ignore cleanup error
      }
      return false;
    } finally {
      inFlightPosterJobs.delete(posterPath);
    }
  })();

  inFlightPosterJobs.set(posterPath, job);
  return job;
}

function parseTimestampToSeconds(val: unknown): number {
  if (typeof val === 'number') return val;
  if (typeof val !== 'string') return NaN;
  const trimmed = val.trim().replace(',', '.');
  if (!trimmed) return NaN;
  if (/^\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  const parts = trimmed.split(':').map(Number);
  if (parts.some((p) => !Number.isFinite(p))) return NaN;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return NaN;
}

function normalizeSubtitleCues(raw: unknown): SubtitleCue[] {
  if (!Array.isArray(raw)) return [];
  const cues: SubtitleCue[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as { start?: unknown; end?: unknown; text?: unknown };
    const start = parseTimestampToSeconds(obj.start);
    const end = parseTimestampToSeconds(obj.end);
    const text = typeof obj.text === 'string' ? obj.text.trim() : '';
    if (!Number.isFinite(start) || !Number.isFinite(end) || !text) continue;
    if (start < 0 || end <= start) continue;
    cues.push({
      start: Number(start.toFixed(2)),
      end: Number(end.toFixed(2)),
      text: text.slice(0, 320),
    });
  }
  cues.sort((a, b) => a.start - b.start);
  return cues;
}

async function generateArabicSubtitlesForFile(
  filename: string,
  fullPath: string,
  mimeType: string
): Promise<SubtitleCue[]> {
  const ai = getGeminiClient();
  const stat = fs.statSync(fullPath);

  const promptText =
    'استمع إلى الكلام والصوت في هذا الفيديو بدقة شديدة، ثم ترجمه كاملًا إلى العربية الفصحى الواضحة والسهلة (أو أعد صياغة الكلام العربي نفسه بدقة واضحة إذا كان الفيديو عربيًا). قسّم الترجمة إلى مقاطع قصيرة ومتزامنة بدقة مع التوقيت الفعلي لكل جملة بالثواني (start و end) بحيث يظهر كل سطر لمدة مريحة للقراءة (عادة من 1.5 إلى 5 ثوانٍ). إذا لم يوجد أي كلام في الفيديو أرجع مصفوفة فارغة [].';

  const schema = {
    type: 'array',
    items: {
      type: 'object',
      properties: {
        start: {
          type: 'number',
          description: 'وقت بداية ظهور الترجمة بالثواني (مثل 0.0 أو 4.5).',
        },
        end: {
          type: 'number',
          description: 'وقت اختفاء الترجمة بالثواني ويجب أن يكون أكبر من start.',
        },
        text: {
          type: 'string',
          description: 'نص الترجمة العربية الواضح والقصير.',
        },
      },
      required: ['start', 'end', 'text'],
    },
  };

  let videoInputBlock: Record<string, unknown>;
  let uploadedFileName: string | null = null;

  try {
    if (stat.size <= INLINE_VIDEO_LIMIT_BYTES) {
      const base64Data = fs.readFileSync(fullPath).toString('base64');
      videoInputBlock = {
        type: 'video',
        mime_type: mimeType,
        data: base64Data,
      };
    } else {
      const uploaded = await ai.files.upload({
        file: fullPath,
        config: { mimeType },
      });
      uploadedFileName = uploaded.name || null;

      let fileInfo = uploaded;
      const deadline = Date.now() + 90_000;
      while (fileInfo.state === 'PROCESSING' && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 2000));
        if (fileInfo.name) {
          fileInfo = await ai.files.get({ name: fileInfo.name });
        } else {
          break;
        }
      }

      if (fileInfo.state === 'FAILED' || !fileInfo.uri) {
        throw new Error('VIDEO_PROCESSING_FAILED');
      }

      videoInputBlock = {
        type: 'video',
        mime_type: fileInfo.mimeType || mimeType,
        uri: fileInfo.uri,
      };
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: [
        videoInputBlock as never,
        {
          type: 'text',
          text: promptText,
        },
      ],
      system_instruction:
        'أنت مترجم محترف للترجمات المرئية (Subtitles). أعد فقط مصفوفة JSON صالحة مطابقة للمخطط بدون أي شرح إضافي.',
      generation_config: {
        thinking_level: 'minimal',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema,
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim() || '';
    let parsed: unknown = [];
    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        const match = rawText.match(/\[[\s\S]*\]/);
        if (match) {
          try {
            parsed = JSON.parse(match[0]);
          } catch {
            parsed = [];
          }
        }
      }
    }

    const cues = normalizeSubtitleCues(parsed);
    const subPath = getSubtitlePathForMedia(filename);
    // Only cache non-empty subtitles so transient failures or unparsed replies can retry
    if (subPath && cues.length > 0) {
      fs.writeFileSync(
        subPath,
        JSON.stringify({ cues, updatedAt: Date.now(), language: 'ar' }),
        'utf-8'
      );
    }
    return cues;
  } finally {
    if (uploadedFileName) {
      void ai.files.delete({ name: uploadedFileName }).catch(() => {});
    }
  }
}

async function requireOwner(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing token' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email || '').trim().toLowerCase();
    if (!email || decoded.email_verified !== true || email !== OWNER_EMAIL) {
      res.status(403).json({ error: 'Only the gallery owner may perform this action' });
      return;
    }
    req.decodedToken = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token' });
  }
}

// Clean no-op Vite client shim so middleware mode never attempts dead WebSocket connections
const VITE_CLIENT_SHIM = `
export class ErrorOverlay extends HTMLElement {}
if (typeof customElements !== 'undefined' && !customElements.get('vite-error-overlay')) {
  customElements.define('vite-error-overlay', ErrorOverlay);
}
export function injectQuery(url) { return url; }
export function updateStyle(id, content) {
  if (typeof document === 'undefined') return;
  let style = document.querySelector('style[data-vite-dev-id="' + id + '"]');
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  if (typeof document === 'undefined') return;
  const style = document.querySelector('style[data-vite-dev-id="' + id + '"]');
  if (style) style.remove();
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
`;

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Intercept /@vite/client before Vite middleware to prevent WebSocket closed error behind proxy
  if (process.env.NODE_ENV !== 'production') {
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(VITE_CLIENT_SHIM);
    });
  }

  // Public cached Arabic subtitles lookup
  app.get('/api/media/:filename/subtitles', (req: Request, res: Response) => {
    const filename = String(req.params.filename || '');
    const subPath = getSubtitlePathForMedia(filename);
    if (!subPath) {
      res.status(400).json({ error: 'Invalid filename' });
      return;
    }

    if (!fs.existsSync(subPath)) {
      res.status(404).json({ cues: [], exists: false });
      return;
    }

    try {
      const content = JSON.parse(fs.readFileSync(subPath, 'utf-8')) as {
        cues?: SubtitleCue[];
        updatedAt?: number;
      };
      const cues = Array.isArray(content.cues) ? content.cues : [];
      if (cues.length === 0) {
        res.status(404).json({ cues: [], exists: false });
        return;
      }
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json({
        exists: true,
        cues,
        updatedAt: content.updatedAt || Date.now(),
      });
    } catch {
      res.status(500).json({ error: 'Failed to read subtitles' });
    }
  });

  // Auto-generate Arabic subtitles for a video using Gemini (cached on server for all viewers)
  app.post('/api/media/:filename/subtitles', async (req: Request, res: Response) => {
    const filename = String(req.params.filename || '');
    const fullPath = resolveSafeUploadPath(filename);
    const subPath = getSubtitlePathForMedia(filename);
    if (!fullPath || !subPath) {
      res.status(400).json({ error: 'Invalid filename' });
      return;
    }

    if (!fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'Video file not found' });
      return;
    }

    const ext = path.extname(filename).slice(1).toLowerCase();
    const meta = EXT_TO_MIME[ext];
    if (!meta || meta.kind !== 'video') {
      res.status(400).json({ error: 'Subtitles are supported for video files only' });
      return;
    }

    const forceRegenerate = Boolean(req.body && req.body.force === true);

    // Only allow owner to force-regenerate existing subtitles
    if (forceRegenerate) {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Owner authentication required to regenerate' });
        return;
      }
      try {
        const decoded = await adminAuth.verifyIdToken(authHeader.slice('Bearer '.length).trim());
        const email = (decoded.email || '').trim().toLowerCase();
        if (!email || decoded.email_verified !== true || email !== OWNER_EMAIL) {
          res.status(403).json({ error: 'Owner only' });
          return;
        }
      } catch {
        res.status(401).json({ error: 'Invalid token' });
        return;
      }
    } else if (fs.existsSync(subPath)) {
      try {
        const content = JSON.parse(fs.readFileSync(subPath, 'utf-8')) as {
          cues?: SubtitleCue[];
          updatedAt?: number;
        };
        const cues = Array.isArray(content.cues) ? content.cues : [];
        if (cues.length > 0) {
          res.json({
            cues,
            cached: true,
            updatedAt: content.updatedAt || Date.now(),
          });
          return;
        }
      } catch {
        // regenerate if corrupted
      }
    }

    try {
      let job = activeSubtitleJobs.get(filename);
      if (!job) {
        job = generateArabicSubtitlesForFile(filename, fullPath, meta.mime);
        activeSubtitleJobs.set(filename, job);
      }

      const cues = await job;
      activeSubtitleJobs.delete(filename);
      res.json({ cues, cached: false, updatedAt: Date.now() });
    } catch (error) {
      activeSubtitleJobs.delete(filename);
      const message = error instanceof Error ? error.message : String(error);
      if (message === 'GEMINI_API_KEY_MISSING') {
        res.status(503).json({ error: 'مفتاح Gemini API غير مفعّل في إعدادات الخادم.' });
        return;
      }
      if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({ error: 'تم الوصول للحد اليومي للترجمة، حاول لاحقًا.' });
        return;
      }
      console.error('Subtitle generation failed:', error);
      res.status(500).json({ error: 'تعذّر إنشاء الترجمة العربية لهذا الفيديو.' });
    }
  });

  // Public video first-frame poster thumbnail (generated once via ffmpeg and cached on disk)
  app.get('/api/media/:filename/poster', async (req: Request, res: Response) => {
    const filename = String(req.params.filename || '');
    const fullPath = resolveSafeUploadPath(filename);
    const posterPath = getPosterPathForMedia(filename);
    if (!fullPath || !posterPath) {
      res.status(400).json({ error: 'Invalid filename' });
      return;
    }

    const ext = path.extname(filename).slice(1).toLowerCase();
    const meta = EXT_TO_MIME[ext];
    if (!meta || meta.kind !== 'video') {
      res.status(404).json({ error: 'Not a video file' });
      return;
    }

    if (!fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'File not found' });
      return;
    }

    const ready = await ensureVideoPoster(fullPath, posterPath);
    if (!ready) {
      res.status(404).json({ error: 'Could not generate video thumbnail' });
      return;
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Content-Type', 'image/jpeg');
    res.sendFile(posterPath, (err) => {
      if (err && !res.headersSent) {
        res.status(500).json({ error: 'Failed to serve poster image' });
      }
    });
  });

  // Public media file delivery with automatic Range streaming support
  app.get('/api/media/:filename', (req: Request, res: Response) => {
    const filename = String(req.params.filename || '');
    const fullPath = resolveSafeUploadPath(filename);
    if (!fullPath) {
      res.status(400).json({ error: 'Invalid filename' });
      return;
    }

    if (!fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'File not found' });
      return;
    }

    const ext = path.extname(filename).slice(1).toLowerCase();
    const meta = EXT_TO_MIME[ext];
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    if (meta) {
      res.setHeader('Content-Type', meta.mime);
    }

    res.sendFile(fullPath, (err) => {
      if (err && !res.headersSent) {
        res.status(500).json({ error: 'Failed to serve media file' });
      }
    });
  });

  // Owner-only signed direct Cloudinary upload endpoint (secrets remain strictly on server)
  app.post('/api/media/sign-upload', requireOwner, (req: Request, res: Response) => {
    const cloud = getCloudinaryConfig();
    if (!cloud) {
      res.status(404).json({ provider: 'local', configured: false });
      return;
    }

    const body = (req.body || {}) as {
      fileName?: unknown;
      mimeType?: unknown;
      size?: unknown;
      imagesOnly?: unknown;
    };
    const fileName = String(body.fileName || 'media').slice(0, 200);
    const mimeType = String(body.mimeType || '');
    const size = Number(body.size || 0);
    const imagesOnly = body.imagesOnly === true;

    if (!Number.isFinite(size) || size <= 0 || size > MAX_UPLOAD_BYTES) {
      res.status(413).json({ error: 'File size must be between 1 byte and 100MB' });
      return;
    }

    const resolved = resolveMediaType(mimeType, fileName);
    if (!resolved || (imagesOnly && resolved.kind !== 'image')) {
      res.status(415).json({ error: 'Unsupported media file type' });
      return;
    }

    const fileId = crypto.randomUUID();
    const storageFile = `${fileId}.${resolved.ext}`;
    const timestamp = Math.floor(Date.now() / 1000);
    const resourceType = resolved.kind === 'video' ? 'video' : 'image';
    const signature = signCloudinaryParams(
      {
        folder: CLOUDINARY_FOLDER,
        public_id: fileId,
        timestamp,
      },
      cloud.apiSecret
    );

    res.json({
      provider: 'cloudinary',
      uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud.cloudName)}/${resourceType}/upload`,
      apiKey: cloud.apiKey,
      cloudName: cloud.cloudName,
      folder: CLOUDINARY_FOLDER,
      publicId: fileId,
      storageFile,
      timestamp,
      signature,
      resourceType,
      mimeType: resolved.mime,
      kind: resolved.kind,
    });
  });

  // Owner-only streaming binary upload endpoint with 1MB write buffer (local fallback)
  app.post('/api/media/upload', requireOwner, (req: Request, res: Response) => {
    const rawMime = String(req.headers['x-file-mime'] || req.headers['content-type'] || '')
      .split(';')[0]
      .trim()
      .toLowerCase();

    const encodedName = String(req.headers['x-file-name'] || '');
    let originalName = 'media';
    try {
      originalName = decodeURIComponent(encodedName).slice(0, 200) || 'media';
    } catch {
      originalName = 'media';
    }

    const rawExt = path.extname(originalName).slice(1).toLowerCase();
    let resolvedExt: string | null = null;
    let resolvedMime: string | null = null;
    let resolvedKind: 'image' | 'video' | null = null;

    if (MIME_TO_EXT[rawMime]) {
      resolvedExt = MIME_TO_EXT[rawMime].ext;
      resolvedMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
      resolvedKind = MIME_TO_EXT[rawMime].kind;
    } else if (EXT_TO_MIME[rawExt]) {
      resolvedExt = rawExt === 'jpeg' ? 'jpg' : rawExt;
      resolvedMime = EXT_TO_MIME[rawExt].mime;
      resolvedKind = EXT_TO_MIME[rawExt].kind;
    }

    if (!resolvedExt || !resolvedMime || !resolvedKind) {
      req.resume();
      res.status(415).json({ error: 'Unsupported media file type' });
      return;
    }

    const contentLength = Number(req.headers['content-length'] || 0);
    if (contentLength > MAX_UPLOAD_BYTES) {
      req.resume();
      res.status(413).json({ error: 'File exceeds 100MB limit' });
      return;
    }

    const fileId = crypto.randomUUID();
    const storageFile = `${fileId}.${resolvedExt}`;
    const finalPath = resolveSafeUploadPath(storageFile);
    if (!finalPath) {
      req.resume();
      res.status(500).json({ error: 'Could not allocate storage path' });
      return;
    }

    const tempPath = `${finalPath}.part`;
    const writeStream = fs.createWriteStream(tempPath, {
      highWaterMark: 1024 * 1024,
    });
    let totalBytes = 0;
    let aborted = false;

    const cleanup = () => {
      if (fs.existsSync(tempPath)) {
        try {
          fs.unlinkSync(tempPath);
        } catch {
          // ignore
        }
      }
    };

    req.on('data', (chunk: Buffer) => {
      if (aborted) return;
      totalBytes += chunk.length;
      if (totalBytes > MAX_UPLOAD_BYTES) {
        aborted = true;
        writeStream.destroy();
        cleanup();
        res.status(413).json({ error: 'File exceeds 100MB limit' });
        req.destroy();
        return;
      }
      if (!writeStream.write(chunk)) {
        req.pause();
        writeStream.once('drain', () => req.resume());
      }
    });

    req.on('aborted', () => {
      if (aborted) return;
      aborted = true;
      writeStream.destroy();
      cleanup();
    });

    req.on('error', () => {
      if (aborted) return;
      aborted = true;
      writeStream.destroy();
      cleanup();
      if (!res.headersSent) {
        res.status(500).json({ error: 'Upload stream failed' });
      }
    });

    req.on('end', () => {
      if (aborted) return;
      writeStream.end(() => {
        if (totalBytes === 0) {
          cleanup();
          res.status(400).json({ error: 'Empty file upload' });
          return;
        }
        try {
          fs.renameSync(tempPath, finalPath);
          if (resolvedKind === 'video') {
            const posterPath = getPosterPathForMedia(storageFile);
            if (posterPath) {
              void ensureVideoPoster(finalPath, posterPath).catch(() => {});
            }
          }
          res.status(201).json({
            fileId,
            storageFile,
            mediaUrl: `/api/media/${storageFile}`,
            size: totalBytes,
            mimeType: resolvedMime,
            kind: resolvedKind,
          });
        } catch {
          cleanup();
          res.status(500).json({ error: 'Failed to finalize uploaded file' });
        }
      });
    });
  });

  // Owner-only file deletion endpoint (cleans up Cloudinary asset, local file, poster, and subtitles)
  app.delete('/api/media/:filename', requireOwner, async (req: Request, res: Response) => {
    const filename = String(req.params.filename || '');
    const fullPath = resolveSafeUploadPath(filename);
    const subPath = getSubtitlePathForMedia(filename);
    const posterPath = getPosterPathForMedia(filename);
    const legacyPosterPath = getLegacyPosterPathForMedia(filename);
    if (!fullPath) {
      res.status(400).json({ error: 'Invalid filename' });
      return;
    }

    try {
      const cloud = getCloudinaryConfig();
      if (cloud) {
        const ext = path.extname(filename).slice(1).toLowerCase();
        const fileId = path.basename(filename, path.extname(filename));
        const inferredKind =
          req.query.kind === 'video' || EXT_TO_MIME[ext]?.kind === 'video' ? 'video' : 'image';
        const timestamp = Math.floor(Date.now() / 1000);
        const publicId = `${CLOUDINARY_FOLDER}/${fileId}`;
        const signature = signCloudinaryParams({ public_id: publicId, timestamp }, cloud.apiSecret);
        const form = new URLSearchParams({
          public_id: publicId,
          timestamp: String(timestamp),
          api_key: cloud.apiKey,
          signature,
        });
        await fetch(
          `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud.cloudName)}/${inferredKind}/destroy`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: form.toString(),
          }
        ).catch(() => {});
      }

      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
      }
      if (subPath && fs.existsSync(subPath)) {
        fs.unlinkSync(subPath);
      }
      if (posterPath && fs.existsSync(posterPath)) {
        fs.unlinkSync(posterPath);
      }
      if (legacyPosterPath && fs.existsSync(legacyPosterPath)) {
        fs.unlinkSync(legacyPosterPath);
      }
      res.status(200).json({ deleted: true });
    } catch {
      res.status(500).json({ error: 'Failed to delete file' });
    }
  });

  // Public gallery configuration helper
  app.get('/api/gallery/config', (_req: Request, res: Response) => {
    res.json({
      maxUploadBytes: MAX_UPLOAD_BYTES,
      storageProvider: getCloudinaryConfig() ? 'cloudinary' : 'local',
    });
  });

  // Mount Vite middleware in dev or static dist in production
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Media gallery server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
