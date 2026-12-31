import {
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { isSupportedAdImage } from './adsStore';

export const DEFAULT_LOGO_URL =
  '/assets/aistudio/1bb611bf-07f4-44df-91fc-82330464e6d0__1__8e2373ed.webp';

const SETTINGS_COLLECTION = 'settings';
const SITE_DOC_ID = 'site';
const SITE_DOC_PATH = `${SETTINGS_COLLECTION}/${SITE_DOC_ID}`;

export interface SiteLogoSettings {
  logoStorageFile: string;
  logoUrl: string;
}

export function subscribeSiteLogo(
  onLogo: (settings: SiteLogoSettings | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, SETTINGS_COLLECTION, SITE_DOC_ID),
    (snapshot) => {
      if (!snapshot.exists()) {
        onLogo(null);
        return;
      }
      const data = snapshot.data() as Record<string, unknown>;
      const logoUrl = typeof data.logoUrl === 'string' ? data.logoUrl : '';
      const logoStorageFile =
        typeof data.logoStorageFile === 'string' ? data.logoStorageFile : '';
      if (logoUrl && logoStorageFile) {
        onLogo({ logoUrl, logoStorageFile });
      } else {
        onLogo(null);
      }
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.GET, SITE_DOC_PATH);
      } catch {
        // non-fatal fallback to default logo
      }
    }
  );
}

export async function uploadAndSaveSiteLogo(
  file: File,
  previousStorageFile?: string
): Promise<SiteLogoSettings> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('يجب تسجيل دخول المالك أولًا.');
  }
  if (!isSupportedAdImage(file)) {
    throw new Error('صيغة صورة اللوجو غير مدعومة. استخدم JPG أو PNG أو WEBP.');
  }

  const token = await user.getIdToken();
  const safeName = encodeURIComponent(file.name.slice(0, 200) || 'logo.png');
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
    throw new Error(errBody.error || 'تعذّر رفع صورة اللوجو.');
  }

  const uploaded = (await res.json()) as {
    storageFile: string;
    mediaUrl: string;
  };

  try {
    await setDoc(doc(db, SETTINGS_COLLECTION, SITE_DOC_ID), {
      logoStorageFile: uploaded.storageFile,
      logoUrl: uploaded.mediaUrl,
      ownerId: user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    await fetch(`/api/media/${encodeURIComponent(uploaded.storageFile)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {});
    handleFirestoreError(error, OperationType.WRITE, SITE_DOC_PATH);
  }

  // Best-effort cleanup of the previous custom logo file
  if (previousStorageFile && previousStorageFile !== uploaded.storageFile) {
    await fetch(`/api/media/${encodeURIComponent(previousStorageFile)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {});
  }

  return {
    logoStorageFile: uploaded.storageFile,
    logoUrl: uploaded.mediaUrl,
  };
}

export async function resetSiteLogo(previousStorageFile?: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('يجب تسجيل دخول المالك أولًا.');
  }

  try {
    await deleteDoc(doc(db, SETTINGS_COLLECTION, SITE_DOC_ID));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, SITE_DOC_PATH);
  }

  if (previousStorageFile) {
    const token = await user.getIdToken();
    await fetch(`/api/media/${encodeURIComponent(previousStorageFile)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {});
  }
}
