export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 ب';
  const units = ['ب', 'ك.ب', 'م.ب', 'ج.ب'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, exp);
  const formatted = value >= 100 || exp === 0 ? Math.round(value).toString() : value.toFixed(1);
  return `${formatted} ${units[exp]}`;
}

export function formatDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return '';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${pad(mins)}:${pad(secs)}`;
  }
  return `${mins}:${pad(secs)}`;
}

export function formatDateArabic(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(new Date(timestamp));
  } catch {
    return new Date(timestamp).toLocaleDateString();
  }
}

export function formatFileExtension(mimeType: string, fileName: string): string {
  const fromName = fileName.split('.').pop();
  if (fromName && fromName.length <= 5 && fromName !== fileName) {
    return fromName.toUpperCase();
  }
  const fromMime = mimeType.split('/')[1];
  if (fromMime) {
    return fromMime.replace('jpeg', 'JPG').replace('quicktime', 'MOV').toUpperCase();
  }
  return 'MEDIA';
}

export function formatCountLabel(count: number, singular: string, dual: string, plural: string): string {
  if (count === 0) return `0 ${plural}`;
  if (count === 1) return `1 ${singular}`;
  if (count === 2) return dual;
  if (count >= 3 && count <= 10) return `${count} ${plural}`;
  return `${count} ${singular}`;
}

export function getDimensionsLabel(width?: number, height?: number): string {
  if (!width || !height) return '';
  return `${width}×${height}`;
}
