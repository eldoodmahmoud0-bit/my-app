import { auth } from '../firebase';

export interface SubtitleCue {
  start: number;
  end: number;
  text: string;
}

const SUB_LOCAL_PREFIX = 'gallery_ar_subs_v1_';

export function loadLocalSubtitles(storageFile: string): SubtitleCue[] | null {
  try {
    const raw = localStorage.getItem(`${SUB_LOCAL_PREFIX}${storageFile}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return parsed as SubtitleCue[];
  } catch {
    return null;
  }
}

export function saveLocalSubtitles(storageFile: string, cues: SubtitleCue[]): void {
  if (cues.length === 0) return;
  try {
    localStorage.setItem(`${SUB_LOCAL_PREFIX}${storageFile}`, JSON.stringify(cues));
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchOrGenerateArabicSubtitles(
  storageFile: string,
  options?: { force?: boolean; signal?: AbortSignal }
): Promise<{ cues: SubtitleCue[]; fromCache: boolean }> {
  const force = options?.force === true;

  // 1. Instant local offline cache hit (skip empty arrays and forced regeneration)
  if (!force) {
    const local = loadLocalSubtitles(storageFile);
    if (local && local.length > 0) {
      return { cues: local, fromCache: true };
    }
  }

  const encoded = encodeURIComponent(storageFile);

  // 2. Check server cached subtitles first (fast, zero Gemini cost)
  if (!force) {
    try {
      const getRes = await fetch(`/api/media/${encoded}/subtitles`, {
        method: 'GET',
        signal: options?.signal,
      });
      if (getRes.ok) {
        const data = (await getRes.json()) as { cues?: SubtitleCue[] };
        const cues = Array.isArray(data.cues) ? data.cues : [];
        if (cues.length > 0) {
          saveLocalSubtitles(storageFile, cues);
          return { cues, fromCache: true };
        }
      }
    } catch {
      if (options?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    }
  }

  // 3. Auto-generate Arabic subtitles on the server using Gemini
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (force && auth.currentUser) {
    const token = await auth.currentUser.getIdToken();
    headers.Authorization = `Bearer ${token}`;
  }

  const postRes = await fetch(`/api/media/${encoded}/subtitles`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ force }),
    signal: options?.signal,
  });

  if (!postRes.ok) {
    const errBody = (await postRes.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'تعذّر إنشاء الترجمة العربية.');
  }

  const data = (await postRes.json()) as { cues?: SubtitleCue[]; cached?: boolean };
  const cues = Array.isArray(data.cues) ? data.cues : [];
  if (cues.length > 0) {
    saveLocalSubtitles(storageFile, cues);
  }
  return { cues, fromCache: Boolean(data.cached) };
}
