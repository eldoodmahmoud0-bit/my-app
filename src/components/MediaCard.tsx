import { useEffect, useState } from 'react';
import { Play, Heart, Trash2, Check, ImageOff, Film, Download } from 'lucide-react';
import type { MediaItem } from '../types/media';
import { formatDuration, formatFileExtension, formatFileSize } from '../utils/format';
import { DEFAULT_LOGO_URL } from '../services/siteSettingsStore';

interface MediaCardProps {
  item: MediaItem;
  layout: 'grid' | 'masonry';
  isOwner: boolean;
  isCached: boolean;
  selected: boolean;
  selectMode: boolean;
  logoUrl?: string;
  onOpen: (item: MediaItem) => void;
  onToggleSelect: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onDownload: (item: MediaItem) => void;
  onDelete: (item: MediaItem) => void;
}

export function MediaCard({
  item,
  layout,
  isOwner,
  isCached,
  selected,
  selectMode,
  logoUrl,
  onOpen,
  onToggleSelect,
  onToggleFavorite,
  onDownload,
  onDelete,
}: MediaCardProps) {
  const [hasError, setHasError] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);

  useEffect(() => {
    setHasError(false);
    setPosterFailed(false);
  }, [item.id, item.storageFile]);

  const videoPosterUrl =
    item.kind === 'video' ? `/api/media/${encodeURIComponent(item.storageFile)}/poster?v=end` : '';

  const fallbackSeekSeconds =
    item.kind === 'video' && typeof item.duration === 'number' && item.duration > 1
      ? Math.max(
          0.2,
          item.duration > 6 ? Math.min(item.duration * 0.85, item.duration - 4) : item.duration * 0.75
        ).toFixed(1)
      : '0.1';

  const ext = formatFileExtension(item.mimeType, item.originalName);
  const durationLabel = item.kind === 'video' ? formatDuration(item.duration) : '';

  const handlePrimaryClick = () => {
    if (isOwner && selectMode) {
      onToggleSelect(item.id);
    } else {
      onOpen(item);
    }
  };

  return (
    <article
      className={`group relative overflow-hidden rounded-xl border bg-surface transition-colors ${
        layout === 'masonry' ? 'mb-5 break-inside-avoid' : ''
      } ${
        isOwner && selected
          ? 'border-accent ring-1 ring-accent'
          : 'border-border-subtle hover:border-border-strong'
      }`}
    >
      {/* Media Frame */}
      <button
        type="button"
        onClick={handlePrimaryClick}
        aria-label={
          isOwner && selectMode ? `تحديد ${item.name}` : `معاينة ${item.name}`
        }
        className={`relative block w-full overflow-hidden bg-canvas text-right cursor-pointer focus-visible:outline-offset-[-2px] ${
          layout === 'grid' ? 'aspect-[4/3]' : ''
        }`}
      >
        {hasError ? (
          <div
            className={`flex w-full flex-col items-center justify-center gap-1.5 bg-surface-elevated p-5 text-center text-ink-subtle ${
              layout === 'masonry' ? 'aspect-[4/3]' : 'h-full'
            }`}
          >
            {item.kind === 'video' ? (
              <Film className="h-7 w-7 text-brand-red-hover/80" aria-hidden="true" />
            ) : (
              <ImageOff className="h-7 w-7 text-brand-red-hover/80" aria-hidden="true" />
            )}
            <span className="text-xs font-medium text-ink-muted line-clamp-1">{item.name}</span>
            <span className="text-[11px] text-ink-subtle">
              تعذّر تحميل الملف — قد يلزم إعادة رفعه
            </span>
          </div>
        ) : item.kind === 'image' ? (
          <img
            src={item.url}
            alt={item.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setHasError(true)}
            className={`w-full transition-transform duration-300 ease-out group-hover:scale-[1.03] ${
              layout === 'grid' ? 'h-full object-cover' : 'block h-auto object-cover'
            }`}
          />
        ) : (
          <div className={`relative w-full ${layout === 'grid' ? 'h-full' : ''}`}>
            {!posterFailed ? (
              <img
                src={videoPosterUrl}
                alt={item.name}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setPosterFailed(true)}
                className={`w-full transition-transform duration-300 ease-out group-hover:scale-[1.03] ${
                  layout === 'grid'
                    ? 'h-full object-cover'
                    : 'block h-auto max-h-[520px] object-cover'
                }`}
              />
            ) : (
              <video
                src={`${item.url}#t=${fallbackSeekSeconds}`}
                preload="metadata"
                muted
                playsInline
                onLoadedMetadata={(e) => {
                  const vid = e.currentTarget;
                  if (Number.isFinite(vid.duration) && vid.duration > 1 && vid.currentTime < 0.5) {
                    const target =
                      vid.duration > 6
                        ? Math.min(vid.duration * 0.85, vid.duration - 4)
                        : vid.duration * 0.75;
                    vid.currentTime = Math.max(0.2, target);
                  }
                }}
                onError={() => setHasError(true)}
                className={`w-full transition-transform duration-300 ease-out group-hover:scale-[1.02] ${
                  layout === 'grid'
                    ? 'h-full object-cover'
                    : 'block h-auto max-h-[520px] object-cover'
                }`}
              />
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-transform duration-200 group-hover:scale-105">
                <Play className="h-5 w-5 fill-current -mr-0.5" aria-hidden="true" />
              </span>
            </div>
            {durationLabel && (
              <span className="pointer-events-none absolute bottom-2.5 left-3 font-mono text-xs font-medium text-white tabular-nums drop-shadow">
                {durationLabel}
              </span>
            )}
          </div>
        )}

        {/* Subtle brand watermark on every image & video */}
        {!hasError && (
          <span
            aria-hidden="true"
            className="pointer-events-none select-none absolute bottom-2 right-2.5 inline-flex items-center gap-1 rounded bg-black/45 px-1.5 py-0.5 font-display text-[11px] font-bold tracking-tight text-white/75 backdrop-blur-[2px]"
          >
            <img
              src={logoUrl || DEFAULT_LOGO_URL}
              alt=""
              className="h-3 w-3 rounded-[3px] object-cover opacity-85"
            />
            <span>x مترجم</span>
          </span>
        )}
      </button>

      {/* Owner-only selection checkbox */}
      {isOwner && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect(item.id);
          }}
          aria-label={selected ? `إلغاء تحديد ${item.name}` : `تحديد ${item.name}`}
          aria-pressed={selected}
          className={`absolute top-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-md border transition-opacity cursor-pointer ${
            selected
              ? 'border-accent bg-accent text-white opacity-100'
              : selectMode
              ? 'border-white/70 bg-black/55 text-transparent opacity-100 hover:border-white'
              : 'border-white/60 bg-black/50 text-transparent opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
          }`}
        >
          <Check className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
        </button>
      )}

      {/* Card Footer — Clean unboxed metadata + role-gated actions */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-3">
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={handlePrimaryClick}
            className="block w-full text-right text-sm font-medium text-ink truncate hover:text-white cursor-pointer"
            title={item.name}
          >
            {item.name}
          </button>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-muted tabular-nums truncate">
            <span className="font-mono text-[11px]">{ext}</span>
            <span aria-hidden="true" className="text-border-strong">
              ·
            </span>
            <span>{formatFileSize(item.size)}</span>
            {isCached && (
              <>
                <span aria-hidden="true" className="text-border-strong">
                  ·
                </span>
                <span className="text-ink-subtle">محفوظ بدون نت</span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {isOwner ? (
            <>
              <button
                type="button"
                onClick={() => onToggleFavorite(item.id)}
                aria-label={item.favorite ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
                aria-pressed={item.favorite}
                className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                  item.favorite
                    ? 'text-accent hover:bg-accent-soft'
                    : 'text-ink-subtle hover:bg-surface-elevated hover:text-ink'
                }`}
              >
                <Heart
                  className={`h-4 w-4 ${item.favorite ? 'fill-current' : ''}`}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={() => onDelete(item)}
                aria-label={`حذف ${item.name}`}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-subtle transition-colors hover:bg-danger/15 hover:text-danger cursor-pointer"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onDownload(item)}
              aria-label={`تنزيل ${item.name}`}
              title="تنزيل"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-subtle transition-colors hover:bg-surface-elevated hover:text-ink cursor-pointer"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
