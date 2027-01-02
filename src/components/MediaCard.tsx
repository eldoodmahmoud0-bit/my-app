import { useEffect, useState } from 'react';
import {
  Play,
  Heart,
  Trash2,
  Check,
  ImageOff,
  Film,
  Download,
  Maximize2,
} from 'lucide-react';
import type { MediaItem } from '../types/media';
import { formatDuration, formatFileExtension, formatFileSize } from '../utils/format';
import { getVideoPosterUrl } from '../utils/mediaUrl';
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
  const durationLabel = item.kind === 'video' ? formatDuration(item.duration) : '';

  const handlePrimaryClick = () => {
    if (isOwner && selectMode) {
      onToggleSelect(item.id);
    } else {
      onOpen(item);
    }
  };

  const isSelected = isOwner && selected;

  return (
    <article
      className={`group relative overflow-hidden rounded-2xl border bg-surface transition-[transform,border-color,box-shadow,background-color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform hover:-translate-y-1 hover:bg-surface-hover/90 motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${
        layout === 'masonry' ? 'mb-5 break-inside-avoid sm:mb-6' : ''
      } ${
        isSelected
          ? 'border-accent ring-1 ring-accent shadow-[0_14px_34px_-16px_rgba(37,99,235,0.55)]'
          : 'border-border-subtle hover:border-accent/55 hover:shadow-[0_20px_42px_-20px_rgba(37,99,235,0.42),0_8px_20px_-14px_rgba(220,38,38,0.28)]'
      }`}
    >
      {/* Subtle red-to-blue top sheen appearing smoothly on hover */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 z-20 h-[2px] bg-gradient-to-l from-brand-red via-accent to-brand-red transition-opacity duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
        }`}
      />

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
        {/* Subtle loading shimmer while image/poster decodes */}
        {!hasError && !isLoaded && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 animate-pulse bg-gradient-to-br from-surface via-surface-elevated to-canvas"
          />
        )}

        {hasError ? (
          <div
            className={`flex w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-surface-elevated via-surface to-canvas p-5 text-center text-ink-subtle ${
              layout === 'masonry' ? 'aspect-[4/3]' : 'h-full'
            }`}
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-border-subtle bg-canvas/70 text-brand-red-hover/85 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105">
              {item.kind === 'video' ? (
                <Film className="h-6 w-6" aria-hidden="true" />
              ) : (
                <ImageOff className="h-6 w-6" aria-hidden="true" />
              )}
            </div>
            <span className="max-w-full text-xs font-medium text-ink-muted line-clamp-1">
              {item.name}
            </span>
            <span className="text-[11px] text-ink-subtle">
              تعذّر تحميل الملف — قد يلزم إعادة رفعه
            </span>
          </div>
        ) : item.kind === 'image' ? (
          <>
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
              className={`w-full transition-[transform,opacity,filter] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.05] group-hover:brightness-[1.06] motion-reduce:transition-none motion-reduce:group-hover:scale-100 ${
                isLoaded ? 'opacity-100' : 'opacity-0'
              } ${
                layout === 'grid' ? 'h-full object-cover' : 'block h-auto object-cover'
              }`}
            />
            {/* Measured hover scrim + expand cue for images */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent opacity-45 transition-opacity duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:opacity-90"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-3 left-3 flex h-9 w-9 items-center justify-center rounded-xl bg-black/55 text-white/95 opacity-0 backdrop-blur-sm ring-1 ring-white/20 transition-[opacity,transform] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] scale-90 group-hover:scale-100 group-hover:opacity-100 motion-reduce:transition-none"
            >
              <Maximize2 className="h-4 w-4" />
            </span>
          </>
        ) : (
          <div className={`relative w-full ${layout === 'grid' ? 'h-full' : ''}`}>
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
                className={`w-full transition-[transform,opacity,filter] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.05] group-hover:brightness-[1.05] motion-reduce:transition-none motion-reduce:group-hover:scale-100 ${
                  isLoaded ? 'opacity-100' : 'opacity-0'
                } ${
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
                className={`w-full transition-[transform,filter] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04] group-hover:brightness-[1.05] motion-reduce:transition-none motion-reduce:group-hover:scale-100 ${
                  layout === 'grid'
                    ? 'h-full object-cover'
                    : 'block h-auto max-h-[520px] object-cover'
                }`}
              />
            )}

            {/* Measured bottom contrast scrim */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/10 opacity-85 transition-opacity duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:opacity-100"
            />

            {/* Video Play Trigger with crisp ring & hover lift */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="flex h-13 w-13 items-center justify-center rounded-full bg-black/55 text-white ring-1 ring-white/30 backdrop-blur-sm shadow-lg transition-[transform,background-color,box-shadow] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-110 group-hover:bg-accent/90 group-hover:ring-white/60 group-hover:shadow-[0_0_28px_rgba(37,99,235,0.65)] motion-reduce:transition-none motion-reduce:group-hover:scale-100">
                <Play className="h-5 w-5 fill-current -mr-0.5 transition-transform duration-200 group-hover:scale-105" aria-hidden="true" />
              </span>
            </div>

            {durationLabel && (
              <span className="pointer-events-none absolute bottom-2.5 left-3 font-mono text-xs font-medium text-white tabular-nums drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-0.5">
                {durationLabel}
              </span>
            )}
          </div>
        )}

        {/* Subtle brand watermark on every image & video */}
        {!hasError && (
          <span
            aria-hidden="true"
            className="pointer-events-none select-none absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 rounded-md bg-black/50 px-1.5 py-0.5 font-display text-[11px] font-bold tracking-tight text-white/80 backdrop-blur-[2px] transition-opacity duration-200 group-hover:bg-black/65 group-hover:text-white"
          >
            <img
              src={logoUrl || DEFAULT_LOGO_URL}
              alt=""
              className="h-3 w-3 rounded-[3px] object-cover opacity-90"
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
          className={`absolute top-2.5 right-2.5 z-10 flex h-8 w-8 items-center justify-center rounded-lg border transition-[opacity,transform,background-color,border-color] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-95 cursor-pointer ${
            selected
              ? 'border-accent bg-accent text-white opacity-100 scale-100 shadow-md'
              : selectMode
              ? 'border-white/75 bg-black/55 text-transparent opacity-100 hover:border-white hover:bg-black/75'
              : 'border-white/60 bg-black/50 text-transparent opacity-0 scale-95 group-hover:opacity-100 group-hover:scale-100 focus-visible:opacity-100 focus-visible:scale-100'
          }`}
        >
          <Check className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
        </button>
      )}

      {/* Card Footer — Hairline-separated unboxed metadata + tactile actions */}
      <div className="flex items-center justify-between gap-2.5 border-t border-border-subtle/60 px-4 py-3 transition-colors duration-200 group-hover:border-border-strong/80">
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={handlePrimaryClick}
            className="block w-full truncate text-right text-sm font-semibold text-ink transition-colors duration-200 group-hover:text-white cursor-pointer"
            title={item.name}
          >
            {item.name}
          </button>
          <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-ink-muted tabular-nums">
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

        <div className="flex shrink-0 items-center gap-0.5">
          {isOwner ? (
            <>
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
              <button
                type="button"
                onClick={() => onDelete(item)}
                aria-label={`حذف ${item.name}`}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-subtle transition-[color,background-color,transform] duration-200 hover:bg-danger/15 hover:text-danger active:scale-90 cursor-pointer"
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
              className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-subtle transition-[color,background-color,transform] duration-200 hover:bg-accent-soft hover:text-accent-hover active:scale-90 cursor-pointer"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
