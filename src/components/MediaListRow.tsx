import { useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  Download,
  Film,
  Heart,
  ImageOff,
  Play,
  Trash2,
} from 'lucide-react';
import type { MediaItem } from '../types/media';
import {
  formatDateArabic,
  formatDuration,
  formatFileExtension,
  formatFileSize,
  getDimensionsLabel,
} from '../utils/format';
import { getVideoPosterUrl } from '../utils/mediaUrl';

interface MediaListRowProps {
  item: MediaItem;
  isOwner: boolean;
  isCached: boolean;
  selected: boolean;
  selectMode: boolean;
  onOpen: (item: MediaItem) => void;
  onToggleSelect: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onDownload: (item: MediaItem) => void;
  onDelete: (item: MediaItem) => void;
}

export function MediaListRow({
  item,
  isOwner,
  isCached,
  selected,
  selectMode,
  onOpen,
  onToggleSelect,
  onToggleFavorite,
  onDownload,
  onDelete,
}: MediaListRowProps) {
  const [hasError, setHasError] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    setHasError(false);
    setPosterFailed(false);
    setIsLoaded(false);
  }, [item.id, item.storageFile]);

  const videoPosterUrl = getVideoPosterUrl(item);

  const fallbackSeekSeconds =
    item.kind === 'video' && typeof item.duration === 'number' && item.duration > 1
      ? Math.max(
          0.2,
          item.duration > 6 ? Math.min(item.duration * 0.85, item.duration - 4) : item.duration * 0.75
        ).toFixed(1)
      : '0.1';

  const ext = formatFileExtension(item.mimeType, item.originalName);
  const dims = getDimensionsLabel(item.width, item.height);
  const durationLabel = item.kind === 'video' ? formatDuration(item.duration) : '';

  return (
    <div
      className={`group relative flex items-center gap-4 border-b border-border-subtle/80 px-3 py-3 transition-[background-color,border-color] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] sm:px-4 last:border-b-0 ${
        isOwner && selected ? 'bg-accent-soft' : 'hover:bg-surface-hover/80'
      }`}
    >
      {/* Checkbox (Owner Only) */}
      {isOwner && (
        <button
          type="button"
          onClick={() => onToggleSelect(item.id)}
          aria-label={selected ? `إلغاء تحديد ${item.name}` : `تحديد ${item.name}`}
          aria-pressed={selected}
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-[background-color,border-color,transform] duration-200 active:scale-90 cursor-pointer ${
            selected
              ? 'border-accent bg-accent text-white'
              : selectMode
              ? 'border-ink-subtle bg-transparent text-transparent hover:border-ink'
              : 'border-border-strong bg-transparent text-transparent hover:border-ink-subtle'
          }`}
        >
          <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
        </button>
      )}

      {/* Thumbnail */}
      <button
        type="button"
        onClick={() => (isOwner && selectMode ? onToggleSelect(item.id) : onOpen(item))}
        aria-label={`معاينة ${item.name}`}
        className="relative h-14 w-22 shrink-0 overflow-hidden rounded-lg bg-canvas ring-1 ring-border-subtle/70 transition-[box-shadow] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:ring-accent/55 cursor-pointer"
      >
        {!hasError && !isLoaded && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 animate-pulse bg-surface-elevated"
          />
        )}

        {hasError ? (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-surface-elevated to-canvas text-brand-red-hover/80">
            {item.kind === 'video' ? (
              <Film className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ImageOff className="h-4 w-4" aria-hidden="true" />
            )}
          </div>
        ) : item.kind === 'image' ? (
          <img
            src={item.url}
            alt={item.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            onLoad={() => setIsLoaded(true)}
            onError={() => {
              setHasError(true);
              setIsLoaded(true);
            }}
            className={`h-full w-full object-cover transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.07] motion-reduce:transition-none motion-reduce:group-hover:scale-100 ${
              isLoaded ? 'opacity-100' : 'opacity-0'
            }`}
          />
        ) : (
          <>
            {!posterFailed ? (
              <img
                src={videoPosterUrl}
                alt={item.name}
                loading="lazy"
                referrerPolicy="no-referrer"
                onLoad={() => setIsLoaded(true)}
                onError={() => {
                  setPosterFailed(true);
                  setIsLoaded(true);
                }}
                className={`h-full w-full object-cover transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.07] motion-reduce:transition-none motion-reduce:group-hover:scale-100 ${
                  isLoaded ? 'opacity-100' : 'opacity-0'
                }`}
              />
            ) : (
              <video
                src={`${item.url}#t=${fallbackSeekSeconds}`}
                preload="metadata"
                muted
                playsInline
                onLoadedMetadata={(e) => {
                  setIsLoaded(true);
                  const vid = e.currentTarget;
                  if (Number.isFinite(vid.duration) && vid.duration > 1 && vid.currentTime < 0.5) {
                    const target =
                      vid.duration > 6
                        ? Math.min(vid.duration * 0.85, vid.duration - 4)
                        : vid.duration * 0.75;
                    vid.currentTime = Math.max(0.2, target);
                  }
                }}
                onError={() => {
                  setHasError(true);
                  setIsLoaded(true);
                }}
                className="h-full w-full object-cover transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.06] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
              />
            )}
            <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-white transition-colors duration-200 group-hover:bg-accent/45">
              <Play className="h-4 w-4 fill-current transition-transform duration-200 group-hover:scale-110" aria-hidden="true" />
            </span>
          </>
        )}
      </button>

      {/* File Name & Metadata */}
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => (isOwner && selectMode ? onToggleSelect(item.id) : onOpen(item))}
          className="inline-flex max-w-full items-center gap-1.5 truncate text-right text-sm font-semibold text-ink transition-colors duration-200 group-hover:text-white cursor-pointer"
          title={item.name}
        >
          <span className="truncate">{item.name}</span>
          <ChevronLeft
            className="hidden h-3.5 w-3.5 shrink-0 text-accent-hover opacity-0 translate-x-1 transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] sm:inline group-hover:opacity-100 group-hover:translate-x-0"
            aria-hidden="true"
          />
        </button>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-muted tabular-nums">
          <span>{item.kind === 'video' ? 'فيديو' : 'صورة'}</span>
          <span aria-hidden="true" className="text-border-strong">
            ·
          </span>
          <span className="font-mono text-[11px]">{ext}</span>
          {dims && (
            <>
              <span aria-hidden="true" className="text-border-strong">
                ·
              </span>
              <span className="font-mono text-[11px]">{dims}</span>
            </>
          )}
          {durationLabel && (
            <>
              <span aria-hidden="true" className="text-border-strong">
                ·
              </span>
              <span className="font-mono text-[11px]">{durationLabel}</span>
            </>
          )}
          {isCached && (
            <>
              <span aria-hidden="true" className="text-border-strong">
                ·
              </span>
              <span className="text-ink-subtle">محفوظ بدون نت</span>
            </>
          )}
        </div>
      </div>

      {/* Size & Date (desktop) */}
      <div className="hidden md:flex items-center gap-6 shrink-0 text-xs text-ink-muted tabular-nums">
        <span className="w-20 text-left font-mono">{formatFileSize(item.size)}</span>
        <span className="w-28 text-left">{formatDateArabic(item.createdAt)}</span>
      </div>

      {/* Actions */}
      <div className="flex shrink-0 items-center gap-1">
        {isOwner && (
          <button
            type="button"
            onClick={() => onToggleFavorite(item.id)}
            aria-label={item.favorite ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
            aria-pressed={item.favorite}
            className={`flex h-9 w-9 items-center justify-center rounded-lg transition-[color,background-color,transform] duration-200 active:scale-90 cursor-pointer ${
              item.favorite
                ? 'text-brand-red-hover hover:bg-brand-red-soft'
                : 'text-ink-subtle hover:bg-surface-elevated hover:text-ink'
            }`}
          >
            <Heart
              className={`h-4 w-4 transition-transform duration-200 ${
                item.favorite ? 'fill-current scale-110' : ''
              }`}
              aria-hidden="true"
            />
          </button>
        )}
        <button
          type="button"
          onClick={() => onDownload(item)}
          aria-label={`تنزيل ${item.name}`}
          className="hidden h-9 w-9 items-center justify-center rounded-lg text-ink-subtle transition-[color,background-color,transform] duration-200 hover:bg-accent-soft hover:text-accent-hover active:scale-90 sm:flex cursor-pointer"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
        </button>
        {isOwner && (
          <button
            type="button"
            onClick={() => onDelete(item)}
            aria-label={`حذف ${item.name}`}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-subtle transition-[color,background-color,transform] duration-200 hover:bg-danger/15 hover:text-danger active:scale-90 cursor-pointer"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
