import type { MediaItem } from '../types/media';

export const MEDIA_CACHE_NAME = 'media-files-cache';
const SNAPSHOT_KEY = 'gallery_public_snapshot_v1';

export function saveGallerySnapshot(items: MediaItem[]): void {
  try {
    const serialized = JSON.stringify(items);
    localStorage.setItem(SNAPSHOT_KEY, serialized);
  } catch {
    // ignore storage quota errors
  }
}

export function loadGallerySnapshot(): MediaItem[] {
  try {
    const raw = localStorage.getItem(SNAPSHOT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is MediaItem =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.mediaUrl === 'string' &&
        (item.mediaUrl.startsWith('/api/media/') ||
          item.mediaUrl.startsWith('https://res.cloudinary.com/'))
    );
  } catch {
    return [];
  }
}

export function isCacheStorageSupported(): boolean {
  return typeof window !== 'undefined' && 'caches' in window;
}

export async function getCachedMediaUrls(urls: string[]): Promise<Set<string>> {
  const cached = new Set<string>();
  if (!isCacheStorageSupported() || urls.length === 0) return cached;

  try {
    const cache = await caches.open(MEDIA_CACHE_NAME);
    await Promise.all(
      urls.map(async (url) => {
        const match = await cache.match(url);
        if (match) {
          cached.add(url);
        }
      })
    );
  } catch {
    // ignore cache read failures
  }
  return cached;
}

export async function cacheSingleMediaUrl(url: string): Promise<boolean> {
  if (!isCacheStorageSupported()) return false;
  try {
    const cache = await caches.open(MEDIA_CACHE_NAME);
    const existing = await cache.match(url);
    if (existing) return true;
    const response = await fetch(url, { method: 'GET', credentials: 'same-origin' });
    if (response.ok && response.status === 200) {
      await cache.put(url, response.clone());
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function cacheLocalBlobForUrl(
  url: string,
  blob: Blob,
  mimeType: string
): Promise<boolean> {
  if (!isCacheStorageSupported()) return false;
  try {
    const cache = await caches.open(MEDIA_CACHE_NAME);
    const response = new Response(blob, {
      status: 200,
      headers: {
        'Content-Type': mimeType || blob.type || 'application/octet-stream',
        'Content-Length': String(blob.size),
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
    await cache.put(url, response);
    return true;
  } catch {
    return false;
  }
}

export async function cacheAllMediaForOffline(
  items: MediaItem[],
  onProgress?: (done: number, total: number, url: string) => void
): Promise<{ cachedCount: number; failedCount: number }> {
  if (!isCacheStorageSupported() || items.length === 0) {
    return { cachedCount: 0, failedCount: 0 };
  }

  let cachedCount = 0;
  let failedCount = 0;
  const total = items.length;

  // Cache sequentially to avoid saturating mobile bandwidth
  for (let i = 0; i < total; i += 1) {
    const item = items[i];
    const ok = await cacheSingleMediaUrl(item.mediaUrl);
    if (ok) {
      cachedCount += 1;
    } else {
      failedCount += 1;
    }
    onProgress?.(i + 1, total, item.mediaUrl);
  }

  return { cachedCount, failedCount };
}

export async function removeMediaFromCache(url: string): Promise<void> {
  if (!isCacheStorageSupported()) return;
  try {
    const cache = await caches.open(MEDIA_CACHE_NAME);
    await cache.delete(url);
  } catch {
    // ignore
  }
}
