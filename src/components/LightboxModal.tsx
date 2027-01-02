import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  ChevronRight,
  ChevronLeft,
  Heart,
  Download,
  Trash2,
  Pencil,
  Check,
  Subtitles,
  RotateCw,
  ShieldAlert,
  Play,
} from 'lucide-react';
import type { MediaItem } from '../types/media';
import {
  fetchOrGenerateArabicSubtitles,
  loadLocalSubtitles,
  type SubtitleCue,
} from '../services/subtitleService';
import {
  formatDateArabic,
  formatDuration,
  formatFileExtension,
  formatFileSize,
  getDimensionsLabel,
} from '../utils/format';
import { getVideoPosterUrl } from '../utils/mediaUrl';

import { DEFAULT_LOGO_URL } from '../services/siteSettingsStore';

interface LightboxModalProps {
  item: MediaItem;
  isOwner: boolean;
  isCached: boolean;
  currentIndex: number;
  totalCount: number;
  logoUrl?: string;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleFavorite: (id: string) => void;
  onRename: (id: string, newName: string) => void;
  onDownload: (item: MediaItem) => void;
  onDelete: (item: MediaItem) => void;
}

const INTRO_DURATION_SECONDS = 3;

export function LightboxModal({
  item,
  isOwner,
  isCached,
  currentIndex,
  totalCount,
  logoUrl,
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

  // Automatic Arabic subtitles state (enabled by default for videos)
  const [subtitlesEnabled, setSubtitlesEnabled] = useState(true);
  const [cues, setCues] = useState<SubtitleCue[]>(() =>
    item.kind === 'video' ? loadLocalSubtitles(item.storageFile) ?? [] : []
  );
  const [subStatus, setSubStatus] = useState<
    'idle' | 'loading' | 'ready' | 'empty' | 'error'
  >('idle');
  const [subError, setSubError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [showVideoIntro, setShowVideoIntro] = useState(item.kind === 'video');
  const [introCountdown, setIntroCountdown] = useState(INTRO_DURATION_SECONDS);

  const videoRef = useRef<HTMLVideoElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setIsEditingName(false);
    setDraftName(item.name);
    setCurrentTime(0);
    setShowVideoIntro(item.kind === 'video');
    setIntroCountdown(INTRO_DURATION_SECONDS);
  }, [item.id, item.kind, item.name]);

  const dismissIntroAndPlay = useCallback(() => {
    setShowVideoIntro(false);
    void videoRef.current?.play().catch(() => {});
  }, []);

  // Keep video paused while the 3-second advisory notice counts down, then auto-play
  useEffect(() => {
    if (item.kind !== 'video' || !showVideoIntro) return;
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
    }

    if (introCountdown <= 0) {
      dismissIntroAndPlay();
      return;
    }

    const timer = window.setTimeout(() => {
      setIntroCountdown((prev) => prev - 1);
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [dismissIntroAndPlay, introCountdown, item.kind, showVideoIntro]);

  const loadSubtitles = useCallback(
    async (force = false) => {
      if (item.kind !== 'video') return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (!force) {
        const instant = loadLocalSubtitles(item.storageFile);
        if (instant) {
          setCues(instant);
          setSubStatus(instant.length > 0 ? 'ready' : 'empty');
          setSubError(null);
          return;
        }
      }

      setSubStatus('loading');
      setSubError(null);

      try {
        const result = await fetchOrGenerateArabicSubtitles(item.storageFile, {
          force,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setCues(result.cues);
        setSubStatus(result.cues.length > 0 ? 'ready' : 'empty');
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (controller.signal.aborted) return;
        setSubError(
          err instanceof Error ? err.message : 'تعذّر ترجمة الفيديو للعربية.'
        );
        setSubStatus('error');
      }
    },
    [item.kind, item.storageFile]
  );

  // Immediately start fetching/generating Arabic subtitles when opening any video
  useEffect(() => {
    if (item.kind !== 'video') {
      setCues([]);
      setSubStatus('idle');
      setSubError(null);
      return;
    }

    if (subtitlesEnabled) {
      void loadSubtitles(false);
    }

    return () => {
      abortRef.current?.abort();
    };
  }, [item.id, item.kind, loadSubtitles, subtitlesEnabled]);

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

  // Find active bold Arabic cue synced to video currentTime
  const activeCueText = useMemo(() => {
    if (!subtitlesEnabled || cues.length === 0) return '';
    const match = cues.find(
      (cue) => currentTime >= cue.start && currentTime <= cue.end + 0.15
    );
    return match?.text ?? '';
  }, [cues, currentTime, subtitlesEnabled]);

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
          {isOwner && isEditingName ? (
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
                maxLength={160}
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
              {isOwner && (
                <button
                  type="button"
                  onClick={() => setIsEditingName(true)}
                  aria-label="تعديل اسم الملف"
                  title="إعادة التسمية"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-subtle transition-colors hover:bg-white/10 hover:text-ink cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {item.kind === 'video' && (
            <>
              <button
                type="button"
                onClick={() => setSubtitlesEnabled((prev) => !prev)}
                aria-pressed={subtitlesEnabled}
                aria-label={
                  subtitlesEnabled ? 'إخفاء الترجمة العربية' : 'إظهار الترجمة العربية'
                }
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  subtitlesEnabled
                    ? 'bg-accent-soft text-accent-hover'
                    : 'text-ink-muted hover:bg-white/10 hover:text-ink'
                }`}
              >
                <Subtitles className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">ترجمة عربي</span>
              </button>
              {isOwner && subStatus !== 'loading' && (
                <button
                  type="button"
                  onClick={() => {
                    setSubtitlesEnabled(true);
                    void loadSubtitles(true);
                  }}
                  aria-label="إعادة ترجمة الفيديو"
                  title="إعادة الترجمة"
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-white/10 hover:text-ink cursor-pointer"
                >
                  <RotateCw className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </>
          )}

          {isOwner && (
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
          )}

          <button
            type="button"
            onClick={() => onDownload(item)}
            aria-label="تنزيل الملف"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm text-ink-muted transition-colors hover:bg-white/10 hover:text-ink cursor-pointer"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">تنزيل</span>
          </button>

          {isOwner && (
            <button
              type="button"
              onClick={() => onDelete(item)}
              aria-label="حذف الملف"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm text-ink-muted transition-colors hover:bg-danger/20 hover:text-danger cursor-pointer"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">حذف</span>
            </button>
          )}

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

        <div className="animate-scale-in relative flex max-h-full max-w-full flex-col items-center justify-center">
          {item.kind === 'image' ? (
            <div className="relative">
              <img
                key={item.id}
                src={item.url}
                alt={item.name}
                referrerPolicy="no-referrer"
                className="max-h-[76vh] max-w-[90vw] rounded-lg object-contain shadow-2xl"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none select-none absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-md bg-black/55 px-2.5 py-1 font-display text-xs font-bold text-white/80 backdrop-blur-sm"
              >
                <img
                  src={logoUrl || DEFAULT_LOGO_URL}
                  alt=""
                  className="h-4 w-4 rounded object-cover opacity-90"
                />
                <span>x مترجم</span>
              </span>
            </div>
          ) : (
            <div className="flex max-h-full w-full flex-col items-center justify-center gap-3">
              <div className="relative max-w-[90vw] overflow-hidden rounded-lg bg-black shadow-2xl">
                <video
                  ref={videoRef}
                  key={item.id}
                  src={item.url}
                  poster={getVideoPosterUrl(item)}
                  controls
                  playsInline
                  onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  onSeeked={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  className="block max-h-[62vh] max-w-[90vw] bg-black sm:max-h-[66vh]"
                />

                {/* Persistent corner watermark inside video frame */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 rounded-md bg-black/55 px-2.5 py-1 font-display text-xs font-bold text-white/80 backdrop-blur-sm"
                >
                  <img
                    src={logoUrl || DEFAULT_LOGO_URL}
                    alt=""
                    className="h-4 w-4 rounded object-cover opacity-90"
                  />
                  <span>x مترجم</span>
                </span>

                {/* Pre-video advisory guidance overlay shown at the start of every video */}
                {showVideoIntro && (
                  <div
                    role="dialog"
                    aria-label="إرشاد قبل بدء الفيديو"
                    className="animate-fade-in absolute inset-0 z-20 flex items-center justify-center bg-canvas/88 p-4 backdrop-blur-sm sm:p-6"
                  >
                    <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-brand-red/40 bg-surface p-5 text-center shadow-2xl sm:p-6">
                      <div
                        aria-hidden="true"
                        className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-l from-brand-red via-accent to-brand-red"
                      />
                      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-red/15 text-brand-red-hover">
                        <ShieldAlert className="h-6 w-6" aria-hidden="true" />
                      </div>
                      <h3 className="font-display text-lg font-extrabold text-white sm:text-xl">
                        إرشاد قبل المشاهدة
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-ink-muted sm:text-base">
                        هذه الفيديوهات فوق 18 سنة، لا يمكن لمن هم تحت 18 سنة مشاهدتها.
                        <br />
                        <span className="mt-1 inline-block font-bold text-ink">
                          استمتع أثناء المشاهدة.
                        </span>
                      </p>
                      <div className="mt-4 flex flex-col items-center gap-2.5">
                        <p className="text-xs font-semibold text-ink-muted tabular-nums">
                          سيبدأ التشغيل تلقائيًا خلال{' '}
                          <span className="font-mono text-sm font-bold text-white">
                            {Math.max(1, introCountdown)}
                          </span>{' '}
                          {introCountdown === 1 ? 'ثانية' : 'ثوانٍ'}
                        </p>
                        <div
                          aria-hidden="true"
                          className="h-1.5 w-full overflow-hidden rounded-full bg-canvas/80"
                        >
                          <div
                            className={`h-full origin-right rounded-full bg-gradient-to-l from-brand-red to-accent transition-transform duration-1000 ease-linear ${
                              introCountdown >= 3
                                ? 'scale-x-[0.33]'
                                : introCountdown === 2
                                ? 'scale-x-[0.67]'
                                : 'scale-x-100'
                            }`}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={dismissIntroAndPlay}
                          className="mt-1 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-brand-red to-accent px-5 py-2.5 text-sm font-bold text-white shadow-lg transition-opacity hover:opacity-95 cursor-pointer"
                        >
                          <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                          <span>تشغيل الفيديو الآن</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Dedicated bold Arabic subtitle bar placed BELOW the video so nothing covers the image */}
              {subtitlesEnabled && (
                <div className="flex min-h-[3.75rem] w-full max-w-4xl items-center justify-center px-2 sm:min-h-[4.25rem]">
                  {activeCueText ? (
                    <p
                      dir="rtl"
                      className="rounded-xl border border-white/10 bg-black/90 px-5 py-2.5 text-center font-display text-lg font-extrabold leading-snug text-white shadow-xl sm:px-6 sm:py-3 sm:text-2xl lg:text-[1.7rem]"
                    >
                      {activeCueText}
                    </p>
                  ) : subStatus === 'loading' ? (
                    <p
                      dir="rtl"
                      className="rounded-lg bg-white/5 px-4 py-2 text-center font-display text-sm font-bold text-ink-muted sm:text-base"
                    >
                      جارٍ ترجمة الفيديو إلى العربية تلقائيًا...
                    </p>
                  ) : subStatus === 'error' && subError ? (
                    <div
                      dir="rtl"
                      className="flex flex-wrap items-center justify-center gap-3 rounded-lg border border-danger/30 bg-danger/10 px-4 py-2 text-xs font-medium text-[#ffb4b4] sm:text-sm"
                    >
                      <span>{subError}</span>
                      <button
                        type="button"
                        onClick={() => {
                          void loadSubtitles(false);
                        }}
                        className="rounded bg-accent px-2.5 py-1 text-xs font-bold text-white hover:bg-accent-hover cursor-pointer"
                      >
                        إعادة المحاولة
                      </button>
                    </div>
                  ) : subStatus === 'empty' ? (
                    <div
                      dir="rtl"
                      className="flex flex-wrap items-center justify-center gap-3 rounded-lg bg-white/5 px-4 py-2 text-xs font-medium text-ink-muted sm:text-sm"
                    >
                      <span>لم يُعثر على حوار قابل للترجمة في هذا الفيديو</span>
                      <button
                        type="button"
                        onClick={() => {
                          void loadSubtitles(false);
                        }}
                        className="rounded border border-border-strong px-2.5 py-1 text-xs font-semibold text-ink hover:bg-surface-elevated cursor-pointer"
                      >
                        إعادة المحاولة
                      </button>
                    </div>
                  ) : null}
                </div>
              )}
            </div>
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

      {/* Bottom Metadata Strip */}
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
          {isCached && (
            <>
              <span aria-hidden="true" className="text-white/25">
                ·
              </span>
              <span>محفوظ بدون نت</span>
            </>
          )}
          {item.kind === 'video' && subStatus === 'ready' && (
            <>
              <span aria-hidden="true" className="text-white/25">
                ·
              </span>
              <span>ترجمة عربية جاهزة</span>
            </>
          )}
        </div>

        <div className="font-mono text-ink-subtle">
          {currentIndex + 1} / {totalCount}
        </div>
      </div>
    </div>
  );
}
