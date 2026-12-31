import { useEffect, useState } from 'react';
import {
  X,
  ChevronRight,
  ChevronLeft,
  Heart,
  Download,
  Trash2,
  Pencil,
  Check,
} from 'lucide-react';
import type { MediaItem } from '../types/media';
import {
  formatDateArabic,
  formatDuration,
  formatFileExtension,
  formatFileSize,
  getDimensionsLabel,
} from '../utils/format';

interface LightboxModalProps {
  item: MediaItem;
  currentIndex: number;
  totalCount: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleFavorite: (id: string) => void;
  onRename: (id: string, newName: string) => void;
  onDownload: (item: MediaItem) => void;
  onDelete: (item: MediaItem) => void;
}

export function LightboxModal({
  item,
  currentIndex,
  totalCount,
  onClose,
  onPrev,
  onNext,
  onToggleFavorite,
  onRename,
  onDownload,
  onDelete,
}: LightboxModalProps) {
  const [isEditingName, setIsEditingName] = useState(false);
  const [draftName, setDraftName] = useState(item.name);

  useEffect(() => {
    setIsEditingName(false);
    setDraftName(item.name);
  }, [item.id, item.name]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isEditingName) {
        if (e.key === 'Escape') {
          setIsEditingName(false);
          setDraftName(item.name);
        }
        return;
      }

      if (e.key === 'Escape') onClose();
      // In RTL, ArrowRight moves back to previous item and ArrowLeft advances to next item
      if (e.key === 'ArrowRight' && totalCount > 1) onPrev();
      if (e.key === 'ArrowLeft' && totalCount > 1) onNext();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isEditingName, item.name, onClose, onNext, onPrev, totalCount]);

  const handleSaveName = () => {
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== item.name) {
      onRename(item.id, trimmed);
    } else {
      setDraftName(item.name);
    }
    setIsEditingName(false);
  };

  const ext = formatFileExtension(item.mimeType, item.originalName);
  const dims = getDimensionsLabel(item.width, item.height);
  const durationLabel = item.kind === 'video' ? formatDuration(item.duration) : '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`معاينة ${item.name}`}
      className="animate-fade-in fixed inset-0 z-50 flex flex-col bg-[#08090e]/95 backdrop-blur-md"
    >
      {/* Top Action Bar */}
      <div className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {isEditingName ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSaveName();
              }}
              className="flex items-center gap-2 min-w-0 flex-1 max-w-md"
            >
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                autoFocus
                aria-label="اسم الملف الجديد"
                className="h-9 flex-1 min-w-0 rounded-md border border-accent bg-surface px-3 text-sm text-ink focus:outline-none"
              />
              <button
                type="submit"
                aria-label="حفظ الاسم"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-accent text-white hover:bg-accent-hover cursor-pointer"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsEditingName(false);
                  setDraftName(item.name);
                }}
                aria-label="إلغاء التعديل"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-surface-elevated hover:text-ink cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          ) : (
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="truncate font-display text-base font-semibold text-ink sm:text-lg">
                {item.name}
              </h2>
              <button
                type="button"
                onClick={() => setIsEditingName(true)}
                aria-label="تعديل اسم الملف"
                title="إعادة التسمية"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-subtle transition-colors hover:bg-white/10 hover:text-ink cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onToggleFavorite(item.id)}
            aria-label={item.favorite ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
            aria-pressed={item.favorite}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm transition-colors cursor-pointer ${
              item.favorite
                ? 'bg-accent-soft text-accent-hover'
                : 'text-ink-muted hover:bg-white/10 hover:text-ink'
            }`}
          >
            <Heart
              className={`h-4 w-4 ${item.favorite ? 'fill-current' : ''}`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">مفضلة</span>
          </button>

          <button
            type="button"
            onClick={() => onDownload(item)}
            aria-label="تنزيل الملف"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm text-ink-muted transition-colors hover:bg-white/10 hover:text-ink cursor-pointer"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">تنزيل</span>
          </button>

          <button
            type="button"
            onClick={() => onDelete(item)}
            aria-label="حذف الملف"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm text-ink-muted transition-colors hover:bg-danger/20 hover:text-danger cursor-pointer"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">حذف</span>
          </button>

          <span aria-hidden="true" className="mx-1 h-5 w-px bg-white/10" />

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق المعاينة"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-white/10 hover:text-ink cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Main Media Stage */}
      <div
        className="relative flex flex-1 items-center justify-center overflow-hidden p-4 sm:p-8"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        {totalCount > 1 && (
          <button
            type="button"
            onClick={onPrev}
            aria-label="الملف السابق"
            className="absolute right-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-colors hover:bg-black/80 cursor-pointer sm:right-6"
          >
            <ChevronRight className="h-6 w-6" aria-hidden="true" />
          </button>
        )}

        <div className="animate-scale-in flex max-h-full max-w-full items-center justify-center">
          {item.kind === 'image' ? (
            <img
              key={item.id}
              src={item.url}
              alt={item.name}
              referrerPolicy="no-referrer"
              className="max-h-[76vh] max-w-[90vw] rounded-lg object-contain shadow-2xl"
            />
          ) : (
            <video
              key={item.id}
              src={item.url}
              controls
              autoPlay
              playsInline
              className="max-h-[76vh] max-w-[90vw] rounded-lg bg-black shadow-2xl"
            />
          )}
        </div>

        {totalCount > 1 && (
          <button
            type="button"
            onClick={onNext}
            aria-label="الملف التالي"
            className="absolute left-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-colors hover:bg-black/80 cursor-pointer sm:left-6"
          >
            <ChevronLeft className="h-6 w-6" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Bottom Metadata Strip (unboxed text separated by typographic middots) */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-white/10 px-4 py-3 text-xs text-ink-muted tabular-nums sm:px-6">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span>{item.kind === 'video' ? 'فيديو' : 'صورة'}</span>
          <span aria-hidden="true" className="text-white/25">
            ·
          </span>
          <span className="font-mono">{ext}</span>
          {dims && (
            <>
              <span aria-hidden="true" className="text-white/25">
                ·
              </span>
              <span className="font-mono">{dims}</span>
            </>
          )}
          {durationLabel && (
            <>
              <span aria-hidden="true" className="text-white/25">
                ·
              </span>
              <span className="font-mono">{durationLabel}</span>
            </>
          )}
          <span aria-hidden="true" className="text-white/25">
            ·
          </span>
          <span className="font-mono">{formatFileSize(item.size)}</span>
          <span aria-hidden="true" className="text-white/25">
            ·
          </span>
          <span>{formatDateArabic(item.createdAt)}</span>
        </div>

        <div className="font-mono text-ink-subtle">
          {currentIndex + 1} / {totalCount}
        </div>
      </div>
    </div>
  );
}
