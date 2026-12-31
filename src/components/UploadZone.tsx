import { useState, type DragEvent } from 'react';
import { Upload, FolderOpen } from 'lucide-react';
import { formatFileSize } from '../utils/format';

interface UploadZoneProps {
  compact: boolean;
  isUploading: boolean;
  uploadCount: number;
  uploadDone: number;
  uploadPercent: number;
  uploadSpeedBps: number;
  onFilesSelected: (files: FileList | File[]) => void;
  onOpenPicker: () => void;
}

export function UploadZone({
  compact,
  isUploading,
  uploadCount,
  uploadDone,
  uploadPercent,
  uploadSpeedBps,
  onFilesSelected,
  onOpenPicker,
}: UploadZoneProps) {
  const [isDragOver, setIsDragOver] = useState(false);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragOver) setIsDragOver(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragOver(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesSelected(e.dataTransfer.files);
    }
  };

  const speedText = uploadSpeedBps > 0 ? `${formatFileSize(uploadSpeedBps)}/ث` : '';

  const uploadLabel =
    uploadCount > 1
      ? `جارٍ رفع ${uploadDone} من ${uploadCount} ملف — ${uploadPercent}%`
      : `جارٍ رفع الملف — ${uploadPercent}%`;

  if (compact) {
    return (
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`rounded-xl border border-dashed px-5 py-4 transition-colors ${
          isDragOver
            ? 'border-accent bg-accent-soft'
            : 'border-border-strong bg-surface/60 hover:border-ink-subtle'
        }`}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors ${
                isDragOver || isUploading
                  ? 'bg-accent text-white'
                  : 'bg-surface-elevated text-ink-muted'
              }`}
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 text-sm font-medium text-ink">
                <span className="truncate">
                  {isUploading
                    ? uploadLabel
                    : 'اسحب الصور أو الفيديوهات وأفلتها هنا لنشرها لجميع الزوار'}
                </span>
                {isUploading && speedText && (
                  <span className="font-mono text-xs text-ink-muted tabular-nums">
                    · {speedText}
                  </span>
                )}
              </div>
              {isUploading ? (
                <div className="mt-2 h-1.5 w-full max-w-md overflow-hidden rounded-full bg-surface-elevated">
                  <div
                    className="h-full origin-right rounded-full bg-accent transition-transform duration-150 ease-out"
                    style={{
                      transform: `scaleX(${Math.max(0.02, Math.min(1, uploadPercent / 100))})`,
                    }}
                  />
                </div>
              ) : (
                <p className="text-xs text-ink-muted truncate">
                  يمكنك اختيار عدة صور وفيديوهات معًا · JPG · PNG · WebP · MP4 · WebM · MOV (حتى 100 م.ب للملف)
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenPicker}
            disabled={isUploading}
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-lg border border-border-strong bg-surface-elevated px-4 py-2 text-sm font-medium text-ink whitespace-nowrap transition-colors hover:border-ink-subtle hover:bg-surface-hover disabled:opacity-50 cursor-pointer"
          >
            <FolderOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>اختيار من الجهاز</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <section
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      aria-label="منطقة رفع الملفات"
      className={`relative mx-auto mt-8 flex min-h-[430px] max-w-4xl flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-16 text-center transition-colors sm:mt-14 sm:px-12 ${
        isDragOver
          ? 'border-accent bg-accent-soft'
          : 'border-border-strong bg-surface/70 hover:border-ink-subtle'
      }`}
    >
      <div className="mb-8 flex items-center justify-center" aria-hidden="true">
        <svg
          width="112"
          height="84"
          viewBox="0 0 112 84"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={`transition-transform duration-200 ${isDragOver ? 'scale-105' : ''}`}
        >
          <rect
            x="10"
            y="14"
            width="58"
            height="46"
            rx="8"
            transform="rotate(-8 10 14)"
            fill="#191d2b"
            stroke="#2f3650"
            strokeWidth="1.5"
          />
          <rect
            x="40"
            y="12"
            width="60"
            height="48"
            rx="8"
            transform="rotate(6 40 12)"
            fill="#151824"
            stroke="#343b54"
            strokeWidth="1.5"
          />
          <rect
            x="24"
            y="22"
            width="64"
            height="48"
            rx="10"
            fill="#1e2233"
            stroke={isDragOver ? '#3b82f6' : '#2f436b'}
            strokeWidth="1.5"
          />
          <circle cx="42" cy="39" r="5" fill="#2563eb" fillOpacity="0.9" />
          <path d="M31 61L45.5 46.5L56 56L65 48.5L81 61H31Z" fill="#1e2f4f" />
          <path d="M66 35L74 39.5L66 44V35Z" fill="#dc2626" fillOpacity="0.9" />
        </svg>
      </div>

      <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
        {isUploading ? uploadLabel : 'ارفع صورك وفيديوهاتك للعرض العام'}
      </h1>

      {isUploading ? (
        <div className="mt-6 w-full max-w-sm space-y-2">
          <div className="h-2 w-full overflow-hidden rounded-full bg-surface-elevated">
            <div
              className="h-full origin-right rounded-full bg-accent transition-transform duration-150 ease-out"
              style={{
                transform: `scaleX(${Math.max(0.02, Math.min(1, uploadPercent / 100))})`,
              }}
            />
          </div>
          {speedText && (
            <p className="font-mono text-xs text-ink-muted tabular-nums">
              {speedText}
            </p>
          )}
        </div>
      ) : (
        <p className="mt-4 max-w-md text-base leading-relaxed text-ink-muted">
          أنت وحدك من يرفع الملفات ويحذفها. يمكن لأي زائر تصفح الصور والفيديوهات فورًا وحتى بدون إنترنت بعد حفظها على جهازه.
        </p>
      )}

      <div className="mt-8 flex flex-col items-center gap-4">
        <button
          type="button"
          onClick={onOpenPicker}
          disabled={isUploading}
          className="inline-flex min-h-[46px] items-center justify-center gap-2.5 rounded-lg bg-accent px-7 py-3 text-sm font-semibold text-white whitespace-nowrap transition-colors hover:bg-accent-hover disabled:opacity-50 cursor-pointer"
        >
          <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>اختيار الصور والفيديوهات</span>
        </button>

        <p className="font-mono text-xs text-ink-subtle tracking-wide">
          JPG · PNG · WebP · GIF · MP4 · WebM · MOV
        </p>
      </div>
    </section>
  );
}
