import type { MediaKind } from '../types/media';

export interface UploadedBinaryResult {
  fileId: string;
  storageFile: string;
  mediaUrl: string;
  size: number;
  mimeType: string;
  kind: MediaKind;
}

export interface BinaryUploadProgress {
  loaded: number;
  total: number;
  percent: number;
}

interface SignUploadResponse {
  provider: 'cloudinary';
  uploadUrl: string;
  apiKey: string;
  cloudName: string;
  folder: string;
  publicId: string;
  storageFile: string;
  timestamp: number;
  signature: string;
  resourceType: 'image' | 'video';
  mimeType: string;
  kind: MediaKind;
}

function uploadDirectToCloudinary(
  file: File,
  signed: SignUploadResponse,
  onProgress?: (info: BinaryUploadProgress) => void
): Promise<UploadedBinaryResult> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('api_key', signed.apiKey);
    formData.append('timestamp', String(signed.timestamp));
    formData.append('signature', signed.signature);
    formData.append('folder', signed.folder);
    formData.append('public_id', signed.publicId);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', signed.uploadUrl, true);
    xhr.responseType = 'json';

    if (onProgress) {
      xhr.upload.onprogress = (event) => {
        const total = event.lengthComputable && event.total > 0 ? event.total : file.size;
        const loaded = Math.min(event.loaded, total);
        const percent = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
        onProgress({ loaded, total, percent });
      };
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        const body =
          xhr.response && typeof xhr.response === 'object'
            ? (xhr.response as { secure_url?: string; bytes?: number })
            : (JSON.parse(xhr.responseText) as { secure_url?: string; bytes?: number });
        if (!body.secure_url) {
          reject(new Error('لم يُرجع التخزين السحابي رابط الملف.'));
          return;
        }
        resolve({
          fileId: signed.publicId,
          storageFile: signed.storageFile,
          mediaUrl: body.secure_url,
          size: typeof body.bytes === 'number' && body.bytes > 0 ? body.bytes : file.size,
          mimeType: signed.mimeType,
          kind: signed.kind,
        });
      } else {
        const body =
          xhr.response && typeof xhr.response === 'object'
            ? (xhr.response as { error?: { message?: string } })
            : null;
        reject(new Error(body?.error?.message || 'تعذّر رفع الملف إلى التخزين السحابي.'));
      }
    };

    xhr.onerror = () => reject(new Error('انقطع الاتصال أثناء الرفع إلى السحابة.'));
    xhr.onabort = () => reject(new Error('تم إلغاء رفع الملف.'));
    xhr.send(formData);
  });
}

function uploadToLocalServer(
  file: File,
  token: string,
  onProgress?: (info: BinaryUploadProgress) => void
): Promise<UploadedBinaryResult> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/media/upload', true);
    xhr.responseType = 'json';
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.setRequestHeader('X-File-Mime', file.type || 'application/octet-stream');
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name.slice(0, 200)));

    if (onProgress) {
      xhr.upload.onprogress = (event) => {
        const total = event.lengthComputable && event.total > 0 ? event.total : file.size;
        const loaded = Math.min(event.loaded, total);
        const percent = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
        onProgress({ loaded, total, percent });
      };
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        const body =
          xhr.response && typeof xhr.response === 'object'
            ? (xhr.response as UploadedBinaryResult)
            : (JSON.parse(xhr.responseText) as UploadedBinaryResult);
        resolve(body);
      } else {
        let message = 'تعذّر رفع الملف إلى الخادم.';
        try {
          const errObj =
            xhr.response && typeof xhr.response === 'object'
              ? (xhr.response as { error?: string })
              : (JSON.parse(xhr.responseText) as { error?: string });
          if (errObj?.error) message = errObj.error;
        } catch {
          // keep default message
        }
        reject(new Error(message));
      }
    };

    xhr.onerror = () => reject(new Error('انقطع الاتصال أثناء رفع الملف.'));
    xhr.onabort = () => reject(new Error('تم إلغاء رفع الملف.'));
    xhr.send(file);
  });
}

/**
 * Automatically uploads via signed direct Cloudinary cloud upload when CLOUDINARY_*
 * server secrets are configured, falling back to /api/media/upload otherwise.
 */
export async function uploadMediaBinary(
  file: File,
  token: string,
  options?: {
    imagesOnly?: boolean;
    onProgress?: (info: BinaryUploadProgress) => void;
  }
): Promise<UploadedBinaryResult> {
  let signed: SignUploadResponse | null = null;
  try {
    const signRes = await fetch('/api/media/sign-upload', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fileName: file.name.slice(0, 200),
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        imagesOnly: options?.imagesOnly === true,
      }),
    });

    if (signRes.ok) {
      const candidate = (await signRes.json()) as SignUploadResponse;
      if (candidate.provider === 'cloudinary' && candidate.uploadUrl && candidate.signature) {
        signed = candidate;
      }
    }
  } catch {
    // Signing endpoint unreachable; fall back to local server upload
  }

  if (signed) {
    return uploadDirectToCloudinary(file, signed, options?.onProgress);
  }

  return uploadToLocalServer(file, token, options?.onProgress);
}

export async function deleteMediaBinary(
  storageFile: string,
  token: string,
  kind?: MediaKind
): Promise<void> {
  const qs = kind ? `?kind=${encodeURIComponent(kind)}` : '';
  await fetch(`/api/media/${encodeURIComponent(storageFile)}${qs}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => {});
}
