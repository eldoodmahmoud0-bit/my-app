import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type { MediaItem } from '../types/media';
import {
  deleteMediaBinary,
  uploadMediaBinary,
  type BinaryUploadProgress,
} from './storageUpload';

const MEDIA_COLLECTION = 'media';
const MAX_GALLERY_ITEMS = 100;
const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
const ALLOWED_EXT_REGEX =
  /\.(jpe?g|png|gif|webp|avif|bmp|mp4|webm|mov|m4v|ogv|ogg)$/i;

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return Date.now();
}

function getImageDimensions(url: string): Promise<{ width?: number; height?: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = window.setTimeout(() => resolve({}), 4000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve({
        width: img.naturalWidth > 0 ? Math.min(img.naturalWidth, 32768) : undefined,
        height: img.naturalHeight > 0 ? Math.min(img.naturalHeight, 32768) : undefined,
      });
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve({});
    };
    img.src = url;
  });
}

function getVideoMetadata(
  url: string
): Promise<{ width?: number; height?: number; duration?: number }> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    const timer = window.setTimeout(() => {
      video.src = '';
      resolve({});
    }, 5000);

    video.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const duration =
        Number.isFinite(video.duration) && video.duration > 0
          ? Math.min(Number(video.duration.toFixed(2)), 86400)
          : undefined;
      const width =
        video.videoWidth > 0 ? Math.min(video.videoWidth, 32768) : undefined;
      const height =
        video.videoHeight > 0 ? Math.min(video.videoHeight, 32768) : undefined;
      video.src = '';
      resolve({ width, height, duration });
    };

    video.onerror = () => {
      window.clearTimeout(timer);
      video.src = '';
      resolve({});
    };

    video.src = url;
  });
}

export function isSupportedMediaFile(file: File): boolean {
  if (file.type === 'image/svg+xml') return false;
  if (
    (file.type.startsWith('image/') || file.type.startsWith('video/')) &&
    file.size > 0 &&
    file.size <= MAX_UPLOAD_BYTES
  ) {
    return ALLOWED_EXT_REGEX.test(file.name) || true;
  }
  return ALLOWED_EXT_REGEX.test(file.name) && file.size > 0 && file.size <= MAX_UPLOAD_BYTES;
}

export function subscribePublicMedia(
  onData: (items: MediaItem[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, MEDIA_COLLECTION),
    where('isPublic', '==', true),
    limit(MAX_GALLERY_ITEMS)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: MediaItem[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const mediaUrl = String(d.mediaUrl || '');
        const storageFile = String(d.storageFile || '');
        if (!mediaUrl || !storageFile) return;

        list.push({
          id: docSnap.id,
          name: String(d.name || d.originalName || 'ملف'),
          originalName: String(d.originalName || d.name || 'media'),
          kind: d.kind === 'video' ? 'video' : 'image',
          mimeType: String(d.mimeType || 'image/jpeg'),
          size: typeof d.size === 'number' ? d.size : 0,
          width: typeof d.width === 'number' ? d.width : undefined,
          height: typeof d.height === 'number' ? d.height : undefined,
          duration: typeof d.duration === 'number' ? d.duration : undefined,
          storageFile,
          mediaUrl,
          url: mediaUrl,
          favorite: d.favorite === true,
          isPublic: d.isPublic === true,
          ownerId: String(d.ownerId || ''),
          createdAt: timestampToMs(d.createdAt),
          updatedAt: timestampToMs(d.updatedAt),
        });
      });

      list.sort((a, b) => b.createdAt - a.createdAt);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, MEDIA_COLLECTION);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export type UploadProgressInfo = BinaryUploadProgress;

export async function uploadMediaFile(
  file: File,
  options?: {
    token?: string;
    onProgress?: (info: UploadProgressInfo) => void;
  }
): Promise<MediaItem> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('يجب تسجيل الدخول بحساب المالك أولًا.');
  }

  const token = options?.token ?? (await user.getIdToken());
  const previewUrl = URL.createObjectURL(file);

  // Extract metadata IN PARALLEL with the binary upload so zero delay precedes upload start
  const metaPromise: Promise<{ width?: number; height?: number; duration?: number }> = (
    file.type.startsWith('video/')
      ? getVideoMetadata(previewUrl)
      : getImageDimensions(previewUrl)
  ).finally(() => {
    URL.revokeObjectURL(previewUrl);
  });

  const [uploaded, meta] = await Promise.all([
    uploadMediaBinary(file, token, { onProgress: options?.onProgress }),
    metaPromise,
  ]);

  const mediaId = uploaded.fileId;
  const docPath = `${MEDIA_COLLECTION}/${mediaId}`;

  const safeOriginalName = file.name.trim().slice(0, 200) || uploaded.storageFile;
  const safeDisplayName = safeOriginalName.slice(0, 160);

  const payload: Record<string, unknown> = {
    name: safeDisplayName,
    originalName: safeOriginalName,
    kind: uploaded.kind,
    mimeType: uploaded.mimeType.slice(0, 80),
    size: Math.floor(uploaded.size),
    storageFile: uploaded.storageFile,
    mediaUrl: uploaded.mediaUrl,
    favorite: false,
    isPublic: true,
    ownerId: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (meta.width && Number.isInteger(meta.width)) {
    payload.width = meta.width;
  }
  if (meta.height && Number.isInteger(meta.height)) {
    payload.height = meta.height;
  }
  if (typeof meta.duration === 'number' && meta.duration > 0) {
    payload.duration = meta.duration;
  }

  try {
    await setDoc(doc(db, MEDIA_COLLECTION, mediaId), payload);
  } catch (error) {
    // Clean up orphaned uploaded asset if Firestore metadata write fails
    await deleteMediaBinary(uploaded.storageFile, token, uploaded.kind);
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }

  const now = Date.now();
  return {
    id: mediaId,
    name: safeDisplayName,
    originalName: safeOriginalName,
    kind: uploaded.kind,
    mimeType: uploaded.mimeType,
    size: uploaded.size,
    width: meta.width,
    height: meta.height,
    duration: meta.duration,
    storageFile: uploaded.storageFile,
    mediaUrl: uploaded.mediaUrl,
    url: uploaded.mediaUrl,
    favorite: false,
    isPublic: true,
    ownerId: user.uid,
    createdAt: now,
    updatedAt: now,
  };
}

export async function updateMediaFavorite(id: string, favorite: boolean): Promise<void> {
  const docPath = `${MEDIA_COLLECTION}/${id}`;
  try {
    await updateDoc(doc(db, MEDIA_COLLECTION, id), {
      favorite,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function renameMediaItem(id: string, newName: string): Promise<void> {
  const trimmed = newName.trim().slice(0, 160);
  if (!trimmed) return;
  const docPath = `${MEDIA_COLLECTION}/${id}`;
  try {
    await updateDoc(doc(db, MEDIA_COLLECTION, id), {
      name: trimmed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteMediaItem(item: MediaItem): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('يجب تسجيل الدخول بحساب المالك أولًا.');
  }

  const docPath = `${MEDIA_COLLECTION}/${item.id}`;
  try {
    await deleteDoc(doc(db, MEDIA_COLLECTION, item.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }

  const token = await user.getIdToken();
  await deleteMediaBinary(item.storageFile, token, item.kind);
}
