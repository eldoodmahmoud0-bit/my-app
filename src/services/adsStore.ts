import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';

export const ADS_COLLECTION = 'ads';

export interface AdItem {
  id: string;
  title: string;
  description?: string;
  imageStorageFile: string;
  imageUrl: string;
  linkUrl?: string;
  active: boolean;
  ownerId: string;
  createdAt: number;
  updatedAt: number;
}

export interface CreateAdInput {
  title: string;
  description?: string;
  linkUrl?: string;
  imageFile: File;
}

export const AD_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/avif',
  'image/bmp',
]);

export const AD_TITLE_MAX = 120;
export const AD_DESC_MAX = 300;
export const AD_LINK_MAX = 300;

function toMillis(val: unknown): number {
  if (typeof val === 'number') return val;
  if (val && typeof val === 'object' && 'toMillis' in val) {
    return (val as Timestamp).toMillis();
  }
  return Date.now();
}

function mapAdDoc(id: string, data: Record<string, unknown>): AdItem {
  return {
    id,
    title: typeof data.title === 'string' ? data.title : 'إعلان',
    description: typeof data.description === 'string' ? data.description : undefined,
    imageStorageFile: typeof data.imageStorageFile === 'string' ? data.imageStorageFile : '',
    imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : '',
    linkUrl: typeof data.linkUrl === 'string' ? data.linkUrl : undefined,
    active: data.active === true,
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : '',
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
  };
}

export function normalizeAdLinkUrl(raw?: string): string | undefined {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return undefined;
  if (!/^https?:\/\/.+/i.test(trimmed)) {
    throw new Error('الرابط يجب أن يبدأ بـ https:// أو http://');
  }
  if (trimmed.length > AD_LINK_MAX) {
    throw new Error(`الرابط أطول من الحد المسموح (${AD_LINK_MAX} حرفًا).`);
  }
  return trimmed;
}

export function subscribePublicAds(
  onData: (ads: AdItem[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, ADS_COLLECTION),
    where('active', '==', true),
    limit(30)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => mapAdDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAt - a.createdAt);
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, ADS_COLLECTION);
      } catch {
        // surfaced via onError callback without crashing public gallery
      }
    }
  );
}

export function subscribeAllAds(
  onData: (ads: AdItem[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, ADS_COLLECTION), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => mapAdDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAt - a.createdAt);
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, ADS_COLLECTION);
      } catch {
        // surfaced via onError callback
      }
    }
  );
}

export function isSupportedAdImage(file: File): boolean {
  const type = file.type.toLowerCase();
  if (AD_IMAGE_MIME_TYPES.has(type)) return true;
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif', 'bmp'].includes(ext);
}

async function uploadAdImageBinary(file: File, token: string): Promise<{
  fileId: string;
  storageFile: string;
  mediaUrl: string;
}> {
  const safeName = encodeURIComponent(file.name.slice(0, 200) || 'ad.jpg');
  const res = await fetch('/api/media/upload', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': file.type || 'application/octet-stream',
      'X-File-Name': safeName,
      'X-File-Mime': file.type || 'application/octet-stream',
    },
    body: file,
  });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'تعذّر رفع صورة الإعلان.');
  }
  return (await res.json()) as {
    fileId: string;
    storageFile: string;
    mediaUrl: string;
  };
}

export async function createAdItem(input: CreateAdInput): Promise<AdItem> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('يجب تسجيل دخول المالك أولًا.');
  }

  const title = input.title.trim().slice(0, AD_TITLE_MAX);
  if (!title) {
    throw new Error('أدخل عنوان الإعلان.');
  }

  const description = (input.description ?? '').trim().slice(0, AD_DESC_MAX);
  const linkUrl = normalizeAdLinkUrl(input.linkUrl);

  if (!isSupportedAdImage(input.imageFile)) {
    throw new Error('صيغة صورة الإعلان غير مدعومة. استخدم JPG أو PNG أو WEBP.');
  }

  const token = await user.getIdToken();
  const uploaded = await uploadAdImageBinary(input.imageFile, token);

  const payload: Record<string, unknown> = {
    title,
    imageStorageFile: uploaded.storageFile,
    imageUrl: uploaded.mediaUrl,
    active: true,
    ownerId: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (description) {
    payload.description = description;
  }
  if (linkUrl) {
    payload.linkUrl = linkUrl;
  }

  const docRef = doc(db, ADS_COLLECTION, uploaded.fileId);
  try {
    await setDoc(docRef, payload);
  } catch (error) {
    // Cleanup orphaned uploaded file if Firestore write fails
    await fetch(`/api/media/${encodeURIComponent(uploaded.storageFile)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {});
    handleFirestoreError(error, OperationType.CREATE, `${ADS_COLLECTION}/${uploaded.fileId}`);
  }

  return {
    id: uploaded.fileId,
    title,
    description: description || undefined,
    imageStorageFile: uploaded.storageFile,
    imageUrl: uploaded.mediaUrl,
    linkUrl,
    active: true,
    ownerId: user.uid,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

export async function updateAdActive(id: string, active: boolean): Promise<void> {
  const path = `${ADS_COLLECTION}/${id}`;
  try {
    await updateDoc(doc(db, ADS_COLLECTION, id), {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateAdDetails(
  id: string,
  updates: { title: string; description?: string; linkUrl?: string; active: boolean }
): Promise<void> {
  const title = updates.title.trim().slice(0, AD_TITLE_MAX);
  if (!title) {
    throw new Error('أدخل عنوان الإعلان.');
  }
  const description = (updates.description ?? '').trim().slice(0, AD_DESC_MAX);
  const linkUrl = normalizeAdLinkUrl(updates.linkUrl);
  const path = `${ADS_COLLECTION}/${id}`;

  const payload: Record<string, unknown> = {
    title,
    description: description || deleteField(),
    linkUrl: linkUrl || deleteField(),
    active: updates.active,
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, ADS_COLLECTION, id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAdItem(ad: AdItem): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('يجب تسجيل دخول المالك أولًا.');
  }
  const path = `${ADS_COLLECTION}/${ad.id}`;
  try {
    await deleteDoc(doc(db, ADS_COLLECTION, ad.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }

  const token = await user.getIdToken();
  await fetch(`/api/media/${encodeURIComponent(ad.imageStorageFile)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => {});
}
