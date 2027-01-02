import type { MediaItem } from '../types/media';

/**
 * Computes the video cover image URL from the section right before the end (~85% duration).
 * - For Cloudinary-hosted videos: serves an instant CDN-transformed frame (so_85p,f_jpg,q_auto,w_640).
 * - For local server videos: uses the ffmpeg-backed /api/media/:file/poster?v=end endpoint.
 */
export function getVideoPosterUrl(item: Pick<MediaItem, 'kind' | 'mediaUrl' | 'storageFile'>): string {
  if (item.kind !== 'video') return '';

  if (
    item.mediaUrl.startsWith('https://res.cloudinary.com/') &&
    item.mediaUrl.includes('/video/upload/')
  ) {
    const transformed = item.mediaUrl.replace(
      '/video/upload/',
      '/video/upload/so_85p,f_jpg,q_auto,w_640/'
    );
    return transformed.replace(/\.(mp4|webm|mov|m4v|ogv|ogg)$/i, '.jpg');
  }

  return `/api/media/${encodeURIComponent(item.storageFile)}/poster?v=end`;
}

export function isCloudMediaUrl(url: string): boolean {
  return url.startsWith('https://res.cloudinary.com/');
}
