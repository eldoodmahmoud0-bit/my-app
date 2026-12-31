export type MediaKind = 'image' | 'video';

export interface MediaItem {
  id: string;
  name: string;
  originalName: string;
  kind: MediaKind;
  mimeType: string;
  size: number;
  width?: number;
  height?: number;
  duration?: number;
  storageFile: string;
  mediaUrl: string;
  url: string;
  favorite: boolean;
  isPublic: boolean;
  ownerId: string;
  createdAt: number;
  updatedAt: number;
}

export type MediaFilter = 'all' | 'image' | 'video' | 'favorites';

export type SortOption = 'newest' | 'oldest' | 'name' | 'size';

export type ViewMode = 'grid' | 'masonry' | 'list';
