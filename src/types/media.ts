export type MediaKind = 'image' | 'video';

export interface StoredMediaRecord {
  id: string;
  name: string;
  originalName: string;
  kind: MediaKind;
  mimeType: string;
  size: number;
  width?: number;
  height?: number;
  duration?: number;
  createdAt: number;
  favorite: boolean;
  blob: Blob;
}

export interface MediaItem extends StoredMediaRecord {
  url: string;
}

export type MediaFilter = 'all' | 'image' | 'video' | 'favorites';

export type SortOption = 'newest' | 'oldest' | 'name' | 'size';

export type ViewMode = 'grid' | 'masonry' | 'list';
