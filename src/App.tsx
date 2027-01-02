import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { Upload, FolderOpen, LogOut, Images } from 'lucide-react';
import {
  auth,
  googleProvider,
  isGalleryOwner,
} from './firebase';
import type {
  MediaFilter,
  MediaItem,
  SortOption,
  ViewMode,
} from './types/media';
import {
  deleteMediaItem,
  isSupportedMediaFile,
  renameMediaItem,
  subscribePublicMedia,
  updateMediaFavorite,
  uploadMediaFile,
} from './services/mediaStore';
import {
  cacheAllMediaForOffline,
  cacheLocalBlobForUrl,
  cacheSingleMediaUrl,
  getCachedMediaUrls,
  loadGallerySnapshot,
  removeMediaFromCache,
  saveGallerySnapshot,
} from './services/offlineCache';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { formatCountLabel } from './utils/format';
import { Header } from './components/Header';
import { OfflineBanner } from './components/OfflineBanner';
import { SponsorBanner } from './components/SponsorBanner';
import { AdsManagerModal } from './components/AdsManagerModal';
import { EntryWarningModal } from './components/EntryWarningModal';
import { OwnerLoginModal } from './components/OwnerLoginModal';
import {
  subscribeAllAds,
  subscribePublicAds,
  type AdItem,
} from './services/adsStore';
import {
  DEFAULT_LOGO_URL,
  subscribeSiteLogo,
  type SiteLogoSettings,
} from './services/siteSettingsStore';
import { UploadZone } from './components/UploadZone';
import { Toolbar } from './components/Toolbar';
import { MediaCard } from './components/MediaCard';
import { MediaListRow } from './components/MediaListRow';
import { LightboxModal } from './components/LightboxModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { Toast, type ToastState } from './components/Toast';

const VIEW_MODE_KEY = 'media_gallery_view_mode';
const SORT_KEY = 'media_gallery_sort_by';

function getInitialViewMode(): ViewMode {
  try {
    const saved = localStorage.getItem(VIEW_MODE_KEY);
    if (saved === 'grid' || saved === 'masonry' || saved === 'list') return saved;
  } catch {
    // ignore
  }
  return 'grid';
}

function getInitialSort(): SortOption {
  try {
    const saved = localStorage.getItem(SORT_KEY);
    if (saved === 'newest' || saved === 'oldest' || saved === 'name' || saved === 'size') {
      return saved;
    }
  } catch {
    // ignore
  }
  return 'newest';
}

export default function App() {
  const isOnline = useOnlineStatus();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);

  const [items, setItems] = useState<MediaItem[]>(() => loadGallerySnapshot());
  const [isLoading, setIsLoading] = useState(() => loadGallerySnapshot().length === 0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cachedUrls, setCachedUrls] = useState<Set<string>>(new Set());
  const [isCachingOffline, setIsCachingOffline] = useState(false);
  const [cacheProgress, setCacheProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [uploadCount, setUploadCount] = useState(0);
  const [uploadDone, setUploadDone] = useState(0);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [uploadSpeedBps, setUploadSpeedBps] = useState(0);
  const [activeFilter, setActiveFilter] = useState<MediaFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>(getInitialSort);
  const [viewMode, setViewMode] = useState<ViewMode>(getInitialViewMode);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const [isWindowDrag, setIsWindowDrag] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    mode: 'bulk-delete' | 'clear-all';
    count: number;
  } | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [ads, setAds] = useState<AdItem[]>([]);
  const [logoSettings, setLogoSettings] = useState<SiteLogoSettings | null>(null);
  const [managerTab, setManagerTab] = useState<'ads' | 'logo' | null>(null);
  const [showOwnerLogin, setShowOwnerLogin] = useState(false);
  const [warningAccepted, setWarningAccepted] = useState<boolean>(false);
  const activeLogoUrl = logoSettings?.logoUrl || DEFAULT_LOGO_URL;

  const handleAcceptWarning = useCallback(() => {
    setWarningAccepted(true);
  }, []);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);
  const dragDepthRef = useRef(0);
  const autoCachingRef = useRef(false);

  const isOwner = useMemo(() => isGalleryOwner(user), [user]);

  const showToast = useCallback(
    (message: string, options?: { tone?: 'neutral' | 'error' }) => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({
        id: Date.now(),
        message,
        tone: options?.tone ?? 'neutral',
      });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 4000);
    },
    []
  );

  // Track Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return () => {
      unsubscribe();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Reset owner-only states if user signs out or isn't owner
  useEffect(() => {
    if (isOwner) {
      setShowOwnerLogin(false);
    } else {
      setSelectMode(false);
      setSelectedIds(new Set());
      setManagerTab(null);
      if (activeFilter === 'favorites') {
        setActiveFilter('all');
      }
    }
  }, [activeFilter, isOwner]);

  // Subscribe to public site logo setting immediately (does not wait for auth)
  useEffect(() => {
    return subscribeSiteLogo(
      (settings) => setLogoSettings(settings),
      () => {}
    );
  }, []);

  // Sync browser tab favicon & Apple touch icon when custom logo changes
  useEffect(() => {
    if (!logoSettings?.logoUrl) return;
    const iconLinks = document.querySelectorAll<HTMLLinkElement>(
      'link[rel="icon"], link[rel="apple-touch-icon"]'
    );
    iconLinks.forEach((el) => {
      el.href = logoSettings.logoUrl;
    });
  }, [logoSettings?.logoUrl]);

  // Subscribe to sponsor ads immediately (visitors see active ads without waiting for auth; owner sees all)
  useEffect(() => {
    const unsubscribe =
      authReady && isOwner
        ? subscribeAllAds(
            (list) => setAds(list),
            () => {}
          )
        : subscribePublicAds(
            (list) => setAds(list),
            () => {}
          );
    return unsubscribe;
  }, [authReady, isOwner]);

  // Subscribe to public Firestore gallery items immediately (does not wait for auth)
  useEffect(() => {
    const unsubscribe = subscribePublicMedia(
      (records) => {
        setItems(records);
        saveGallerySnapshot(records);
        setLoadError(null);
        setIsLoading(false);
      },
      () => {
        setLoadError('تعذّر تحميل بيانات المعرض من الخادم الآن. تأكد من الاتصال بالإنترنت وأعد المحاولة.');
        setIsLoading(false);
      }
    );

    return unsubscribe;
  }, []);

  // Track which media URLs are already cached offline & silently pre-cache when online
  useEffect(() => {
    if (items.length === 0) {
      setCachedUrls(new Set());
      return;
    }

    let cancelled = false;

    async function syncCacheStatus() {
      const urls = items.map((i) => i.mediaUrl);
      const cached = await getCachedMediaUrls(urls);
      if (cancelled) return;
      setCachedUrls(cached);

      // Silently warm offline cache for uncached items while online
      if (isOnline && !autoCachingRef.current) {
        const missing = items.filter((item) => !cached.has(item.mediaUrl));
        if (missing.length > 0) {
          autoCachingRef.current = true;
          try {
            for (const item of missing) {
              if (cancelled) break;
              const ok = await cacheSingleMediaUrl(item.mediaUrl);
              if (ok && !cancelled) {
                setCachedUrls((prev) => {
                  const next = new Set(prev);
                  next.add(item.mediaUrl);
                  return next;
                });
              }
            }
          } finally {
            autoCachingRef.current = false;
          }
        }
      }
    }

    void syncCacheStatus();

    return () => {
      cancelled = true;
    };
  }, [items, isOnline]);

  // Persist UI view preferences
  useEffect(() => {
    try {
      localStorage.setItem(VIEW_MODE_KEY, viewMode);
    } catch {
      // ignore
    }
  }, [viewMode]);

  useEffect(() => {
    try {
      localStorage.setItem(SORT_KEY, sortBy);
    } catch {
      // ignore
    }
  }, [sortBy]);

  const handleSignIn = useCallback(async () => {
    setIsSigningIn(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (isGalleryOwner(cred.user)) {
        showToast('مرحبًا بك — تم تفعيل صلاحيات الرفع والإدارة.');
      } else {
        showToast('هذا الحساب للعرض فقط. رفع الملفات متاح لحساب المالك فقط.', {
          tone: 'error',
        });
      }
    } catch {
      showToast('تم إلغاء تسجيل الدخول أو تعذّر الاتصال.', { tone: 'error' });
    } finally {
      setIsSigningIn(false);
    }
  }, [showToast]);

  const handleSignOut = useCallback(async () => {
    await signOut(auth);
    showToast('تم تسجيل الخروج بنجاح.');
  }, [showToast]);

  const handleCacheAllOffline = useCallback(async () => {
    if (!isOnline || items.length === 0) return;
    setIsCachingOffline(true);
    setCacheProgress({ done: 0, total: items.length });

    const { cachedCount } = await cacheAllMediaForOffline(
      items,
      (done, total, url) => {
        setCacheProgress({ done, total });
        setCachedUrls((prev) => {
          const next = new Set(prev);
          next.add(url);
          return next;
        });
      }
    );

    setIsCachingOffline(false);
    setCacheProgress(null);
    if (cachedCount > 0) {
      showToast('تم حفظ الصور والفيديوهات على جهازك للمشاهدة بدون إنترنت.');
    }
  }, [isOnline, items, showToast]);

  const handleFilesSelected = useCallback(
    async (fileList: FileList | File[]) => {
      if (!isOwner) return;
      if (!isOnline) {
        showToast('يلزم الاتصال بالإنترنت لرفع ملفات جديدة.', { tone: 'error' });
        return;
      }

      const files = Array.from(fileList);
      if (files.length === 0) return;

      const supported = files.filter(isSupportedMediaFile);
      const skippedCount = files.length - supported.length;

      if (supported.length === 0) {
        showToast('الملفات غير مدعومة أو تتجاوز الحد الأقصى (100 م.ب).', {
          tone: 'error',
        });
        return;
      }

      setIsUploading(true);
      setUploadCount(supported.length);
      setUploadDone(0);
      setUploadPercent(0);
      setUploadSpeedBps(0);

      // Fetch Firebase ID token ONCE for the whole batch
      let sharedToken: string | undefined;
      try {
        sharedToken = await auth.currentUser?.getIdToken();
      } catch {
        // fallback to per-file token fetch inside uploadMediaFile
      }

      const totalBatchBytes = supported.reduce((sum, f) => sum + f.size, 0);
      const loadedByIndex = new Float64Array(supported.length);
      const startedAt = performance.now();
      let lastUiUpdate = 0;

      let uploadedCount = 0;
      let failedCount = 0;
      let completedCount = 0;
      let nextIndex = 0;

      const updateAggregatedProgress = (force = false) => {
        const now = performance.now();
        if (!force && now - lastUiUpdate < 80) return;
        lastUiUpdate = now;

        let loadedSum = 0;
        for (let i = 0; i < loadedByIndex.length; i += 1) {
          loadedSum += loadedByIndex[i];
        }
        const pct =
          totalBatchBytes > 0
            ? Math.min(100, Math.round((loadedSum / totalBatchBytes) * 100))
            : 0;
        const elapsedSec = Math.max(0.1, (now - startedAt) / 1000);
        setUploadPercent(pct);
        setUploadSpeedBps(loadedSum / elapsedSec);
      };

      const CONCURRENCY = Math.min(4, supported.length);

      const worker = async () => {
        while (nextIndex < supported.length) {
          const currentIdx = nextIndex;
          nextIndex += 1;
          const file = supported[currentIdx];

          try {
            const created = await uploadMediaFile(file, {
              token: sharedToken,
              onProgress: (info) => {
                loadedByIndex[currentIdx] = info.loaded;
                updateAggregatedProgress();
              },
            });
            loadedByIndex[currentIdx] = file.size;
            uploadedCount += 1;

            // Instant zero-network offline cache directly from the local File blob
            void cacheLocalBlobForUrl(
              created.mediaUrl,
              file,
              created.mimeType
            ).then((ok) => {
              if (ok) {
                setCachedUrls((prev) => {
                  const next = new Set(prev);
                  next.add(created.mediaUrl);
                  return next;
                });
              }
            });

            // Warm Arabic subtitles in background so opening the video shows bold captions right away
            if (created.kind === 'video') {
              void fetch(`/api/media/${encodeURIComponent(created.storageFile)}/subtitles`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({}),
              }).catch(() => {});
            }
          } catch {
            loadedByIndex[currentIdx] = file.size;
            failedCount += 1;
          } finally {
            completedCount += 1;
            setUploadDone(completedCount);
            updateAggregatedProgress(true);
          }
        }
      };

      await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

      setIsUploading(false);
      setUploadCount(0);
      setUploadDone(0);
      setUploadPercent(0);
      setUploadSpeedBps(0);

      if (uploadedCount > 0) {
        const summary = `تم نشر ${formatCountLabel(
          uploadedCount,
          'ملف',
          'ملفين',
          'ملفات'
        )} في المعرض`;
        if (skippedCount > 0 || failedCount > 0) {
          showToast(
            `${summary} (تعذّر رفع ${skippedCount + failedCount} ملف).`
          );
        } else {
          showToast(summary);
        }
      } else {
        showToast('تعذّر رفع الملفات. تأكد من الاتصال وصلاحيات حساب المالك.', {
          tone: 'error',
        });
      }
    },
    [isOnline, isOwner, showToast]
  );

  // Full-window drag-and-drop overlay ONLY for owner
  useEffect(() => {
    if (!isOwner) {
      setIsWindowDrag(false);
      return;
    }

    const hasFiles = (e: DragEvent) =>
      Array.from(e.dataTransfer?.types ?? []).includes('Files');

    const handleDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setIsWindowDrag(true);
    };

    const handleDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
    };

    const handleDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setIsWindowDrag(false);
      }
    };

    const handleDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setIsWindowDrag(false);
      if (e.dataTransfer?.files?.length) {
        void handleFilesSelected(e.dataTransfer.files);
      }
    };

    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('drop', handleDrop);

    return () => {
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('drop', handleDrop);
    };
  }, [handleFilesSelected, isOwner]);

  const openFilePicker = () => {
    if (!isOwner) return;
    fileInputRef.current?.click();
  };

  const handleToggleFavorite = useCallback(
    async (id: string) => {
      if (!isOwner) return;
      const target = items.find((item) => item.id === id);
      if (!target) return;
      try {
        await updateMediaFavorite(id, !target.favorite);
      } catch {
        showToast('تعذّر تحديث المفضلة.', { tone: 'error' });
      }
    },
    [isOwner, items, showToast]
  );

  const handleRename = useCallback(
    async (id: string, newName: string) => {
      if (!isOwner) return;
      try {
        await renameMediaItem(id, newName);
        showToast('تم تحديث اسم الملف');
      } catch {
        showToast('تعذّر تعديل الاسم.', { tone: 'error' });
      }
    },
    [isOwner, showToast]
  );

  const handleDownload = useCallback((item: MediaItem) => {
    const link = document.createElement('a');
    link.href = item.url;
    link.download = item.name || item.originalName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }, []);

  const handleDeleteSingle = useCallback(
    async (target: MediaItem) => {
      if (!isOwner) return;
      try {
        await deleteMediaItem(target);
        await removeMediaFromCache(target.mediaUrl);
        setCachedUrls((prev) => {
          if (!prev.has(target.mediaUrl)) return prev;
          const next = new Set(prev);
          next.delete(target.mediaUrl);
          return next;
        });
        setSelectedIds((prev) => {
          if (!prev.has(target.id)) return prev;
          const next = new Set(prev);
          next.delete(target.id);
          return next;
        });
        setLightboxId((prev) => (prev === target.id ? null : prev));
        showToast(`تم حذف "${target.name}"`);
      } catch {
        showToast('تعذّر حذف الملف. تأكد من الاتصال بالإنترنت.', { tone: 'error' });
      }
    },
    [isOwner, showToast]
  );

  const handleToggleSelect = useCallback(
    (id: string) => {
      if (!isOwner) return;
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    },
    [isOwner]
  );

  const handleToggleSelectMode = () => {
    if (!isOwner) return;
    setSelectMode((prev) => {
      if (prev) setSelectedIds(new Set());
      return !prev;
    });
  };

  const handleConfirmAction = async () => {
    if (!confirmState || !isOwner) return;

    const targets =
      confirmState.mode === 'clear-all'
        ? [...items]
        : items.filter((item) => selectedIds.has(item.id));

    let deletedCount = 0;
    for (const target of targets) {
      try {
        await deleteMediaItem(target);
        await removeMediaFromCache(target.mediaUrl);
        deletedCount += 1;
      } catch {
        // continue deleting remaining items
      }
    }

    setSelectedIds(new Set());
    setSelectMode(false);
    setLightboxId(null);
    setConfirmState(null);

    if (deletedCount > 0) {
      showToast(
        confirmState.mode === 'clear-all'
          ? 'تم تفريغ المعرض بالكامل'
          : `تم حذف ${formatCountLabel(deletedCount, 'ملف', 'ملفين', 'ملفات')}`
      );
    } else {
      showToast('تعذّر حذف الملفات.', { tone: 'error' });
    }
  };

  const stats = useMemo(() => {
    let images = 0;
    let videos = 0;
    let totalSize = 0;
    let cachedCount = 0;
    for (const item of items) {
      if (item.kind === 'image') images += 1;
      else videos += 1;
      totalSize += item.size;
      if (cachedUrls.has(item.mediaUrl)) cachedCount += 1;
    }
    return { images, videos, totalSize, cachedCount };
  }, [cachedUrls, items]);

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const list = items.filter((item) => {
      if (activeFilter === 'image' && item.kind !== 'image') return false;
      if (activeFilter === 'video' && item.kind !== 'video') return false;
      if (activeFilter === 'favorites' && (!isOwner || !item.favorite)) return false;
      if (query && !item.name.toLowerCase().includes(query)) return false;
      return true;
    });

    const sorted = [...list];
    switch (sortBy) {
      case 'oldest':
        sorted.sort((a, b) => a.createdAt - b.createdAt);
        break;
      case 'name':
        sorted.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
        break;
      case 'size':
        sorted.sort((a, b) => b.size - a.size);
        break;
      case 'newest':
      default:
        sorted.sort((a, b) => b.createdAt - a.createdAt);
        break;
    }
    return sorted;
  }, [activeFilter, isOwner, items, searchQuery, sortBy]);

  const lightboxIndex = useMemo(
    () => (lightboxId ? filteredItems.findIndex((i) => i.id === lightboxId) : -1),
    [filteredItems, lightboxId]
  );

  const activeLightboxItem = lightboxIndex >= 0 ? filteredItems[lightboxIndex] : null;

  const handlePrevLightbox = useCallback(() => {
    if (filteredItems.length <= 1 || lightboxIndex < 0) return;
    const prevIdx = (lightboxIndex - 1 + filteredItems.length) % filteredItems.length;
    setLightboxId(filteredItems[prevIdx].id);
  }, [filteredItems, lightboxIndex]);

  const handleNextLightbox = useCallback(() => {
    if (filteredItems.length <= 1 || lightboxIndex < 0) return;
    const nextIdx = (lightboxIndex + 1) % filteredItems.length;
    setLightboxId(filteredItems[nextIdx].id);
  }, [filteredItems, lightboxIndex]);

  const emptyFilterCopy = useMemo(() => {
    if (searchQuery.trim()) {
      return {
        title: 'لا توجد نتائج مطابقة',
        description: `لم يُعثر على ملفات تحتوي على "${searchQuery.trim()}".`,
        actionLabel: 'مسح البحث',
        onAction: () => setSearchQuery(''),
      };
    }
    if (activeFilter === 'image') {
      return {
        title: 'لا توجد صور مضافة بعد',
        description: isOwner
          ? 'ارفع صورًا من جهازك لنشرها في المعرض.'
          : 'سيظهر هنا أي محتوى مصوّر ينشره صاحب المعرض.',
        actionLabel: isOwner ? 'رفع صور' : 'عرض الكل',
        onAction: isOwner ? openFilePicker : () => setActiveFilter('all'),
      };
    }
    if (activeFilter === 'video') {
      return {
        title: 'لا توجد فيديوهات مضافة بعد',
        description: isOwner
          ? 'ارفع مقاطع فيديو بصيغ MP4 أو WebM أو MOV لنشرها هنا.'
          : 'سيظهر هنا أي فيديو ينشره صاحب المعرض.',
        actionLabel: isOwner ? 'رفع فيديوهات' : 'عرض الكل',
        onAction: isOwner ? openFilePicker : () => setActiveFilter('all'),
      };
    }
    if (activeFilter === 'favorites' && isOwner) {
      return {
        title: 'قائمة المفضلة فارغة',
        description: 'اضغط على أيقونة القلب بجانب أي صورة أو فيديو لحفظه هنا.',
        actionLabel: 'عرض الكل',
        onAction: () => setActiveFilter('all'),
      };
    }
    return null;
  }, [activeFilter, isOwner, searchQuery]);

  const isNonOwnerSignedIn = Boolean(user) && !isOwner;

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      {/* Hidden multi-file input (Owner Only) */}
      {isOwner && (
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          className="sr-only"
          onChange={(e) => {
            if (e.target.files) {
              void handleFilesSelected(e.target.files);
            }
            e.target.value = '';
          }}
        />
      )}

      {!warningAccepted && (
        <EntryWarningModal logoUrl={activeLogoUrl} onAccept={handleAcceptWarning} />
      )}

      <Header
        activeFilter={activeFilter}
        onFilterChange={setActiveFilter}
        isOwner={isOwner}
        isSigningIn={isSigningIn}
        logoUrl={activeLogoUrl}
        onUploadClick={openFilePicker}
        onSignInClick={() => setShowOwnerLogin(true)}
      />

      <OfflineBanner />

      {/* Subtle view-only notice if a visitor signed in with a non-owner account */}
      {isNonOwnerSignedIn && (
        <div className="border-b border-border-subtle bg-surface px-4 py-2.5 text-center text-xs text-ink-muted sm:px-6">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-3">
            <span>
              أنت تتصفح المعرض بوضع المشاهدة فقط — الرفع والحذف متاحان لمالك المعرض فقط.
            </span>
            <button
              type="button"
              onClick={() => {
                void handleSignOut();
              }}
              className="text-ink underline underline-offset-4 hover:text-accent-hover cursor-pointer"
            >
              تسجيل الخروج
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <SponsorBanner
          customAds={ads}
          isOwner={isOwner}
          onManageAds={() => setManagerTab('ads')}
        />

        {isLoading ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="overflow-hidden rounded-xl border border-border-subtle bg-surface"
              >
                <div className="aspect-[4/3] animate-pulse bg-surface-elevated" />
                <div className="space-y-2 p-3.5">
                  <div className="h-4 w-2/3 animate-pulse rounded bg-surface-elevated" />
                  <div className="h-3 w-1/3 animate-pulse rounded bg-surface-elevated" />
                </div>
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          loadError ? (
            <section className="mx-auto mt-10 flex min-h-[340px] max-w-2xl flex-col items-center justify-center rounded-2xl border border-brand-red/40 bg-surface/60 px-6 py-14 text-center sm:mt-16">
              <Images className="mb-4 h-10 w-10 text-brand-red-hover" aria-hidden="true" />
              <h1 className="font-display text-2xl font-bold text-ink">
                تعذّر تحميل المعرض
              </h1>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-ink-muted">
                {loadError}
              </p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-6 min-h-[42px] rounded-lg bg-accent px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover cursor-pointer"
              >
                إعادة المحاولة
              </button>
            </section>
          ) : isOwner ? (
            <UploadZone
              compact={false}
              isUploading={isUploading}
              uploadCount={uploadCount}
              uploadDone={uploadDone}
              uploadPercent={uploadPercent}
              uploadSpeedBps={uploadSpeedBps}
              onFilesSelected={handleFilesSelected}
              onOpenPicker={openFilePicker}
            />
          ) : (
            <section className="mx-auto mt-10 flex min-h-[380px] max-w-2xl flex-col items-center justify-center rounded-2xl border border-border-subtle bg-surface/60 px-6 py-16 text-center sm:mt-16">
              <Images className="mb-5 h-10 w-10 text-ink-subtle" aria-hidden="true" />
              <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
                لا توجد صور أو فيديوهات منشورة بعد
              </h1>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-ink-muted">
                عندما يقوم صاحب المعرض برفع الملفات ستظهر هنا مباشرة، ويمكنك حفظها على جهازك لمشاهدتها بدون إنترنت.
              </p>
              {!isNonOwnerSignedIn && (
                <button
                  type="button"
                  onClick={() => setShowOwnerLogin(true)}
                  disabled={isSigningIn}
                  className="mt-7 min-h-[42px] rounded-lg border border-border-strong bg-surface-elevated px-5 py-2 text-sm font-medium text-ink transition-colors hover:border-ink-subtle hover:bg-surface-hover cursor-pointer"
                >
                  {isSigningIn ? 'جارٍ الدخول...' : 'هل أنت المالك؟ سجّل الدخول للرفع'}
                </button>
              )}
            </section>
          )
        ) : (
          <div className="space-y-6">
            {isOwner && (
              <UploadZone
                compact
                isUploading={isUploading}
                uploadCount={uploadCount}
                uploadDone={uploadDone}
                uploadPercent={uploadPercent}
                uploadSpeedBps={uploadSpeedBps}
                onFilesSelected={handleFilesSelected}
                onOpenPicker={openFilePicker}
              />
            )}

            <Toolbar
              totalImages={stats.images}
              totalVideos={stats.videos}
              totalSize={stats.totalSize}
              totalCount={items.length}
              cachedCount={stats.cachedCount}
              isCachingOffline={isCachingOffline}
              cacheProgress={cacheProgress}
              onCacheAllOffline={() => {
                void handleCacheAllOffline();
              }}
              isOnline={isOnline}
              isOwner={isOwner}
              filteredCount={filteredItems.length}
              activeFilter={activeFilter}
              onFilterChange={setActiveFilter}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              sortBy={sortBy}
              onSortChange={setSortBy}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              selectMode={selectMode}
              onToggleSelectMode={handleToggleSelectMode}
              selectedCount={selectedIds.size}
              onSelectAllFiltered={() =>
                setSelectedIds(new Set(filteredItems.map((i) => i.id)))
              }
              onClearSelection={() => setSelectedIds(new Set())}
              onDeleteSelected={() =>
                setConfirmState({ mode: 'bulk-delete', count: selectedIds.size })
              }
            />

            {filteredItems.length === 0 && emptyFilterCopy ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-border-subtle bg-surface/50 px-6 py-20 text-center">
                <FolderOpen className="mb-4 h-9 w-9 text-ink-subtle" aria-hidden="true" />
                <h2 className="font-display text-xl font-bold text-ink">
                  {emptyFilterCopy.title}
                </h2>
                <p className="mt-2 max-w-sm text-sm text-ink-muted">
                  {emptyFilterCopy.description}
                </p>
                <button
                  type="button"
                  onClick={emptyFilterCopy.onAction}
                  className="mt-6 min-h-[40px] rounded-lg border border-border-strong bg-surface-elevated px-5 py-2 text-sm font-medium text-ink transition-colors hover:border-ink-subtle hover:bg-surface-hover cursor-pointer"
                >
                  {emptyFilterCopy.actionLabel}
                </button>
              </div>
            ) : viewMode === 'list' ? (
              <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface/50">
                {filteredItems.map((item) => (
                  <MediaListRow
                    key={item.id}
                    item={item}
                    isOwner={isOwner}
                    isCached={cachedUrls.has(item.mediaUrl)}
                    selected={selectedIds.has(item.id)}
                    selectMode={selectMode}
                    onOpen={(clicked) => setLightboxId(clicked.id)}
                    onToggleSelect={handleToggleSelect}
                    onToggleFavorite={(id) => {
                      void handleToggleFavorite(id);
                    }}
                    onDownload={handleDownload}
                    onDelete={(target) => {
                      void handleDeleteSingle(target);
                    }}
                  />
                ))}
              </div>
            ) : viewMode === 'masonry' ? (
              <div className="columns-1 gap-5 sm:columns-2 sm:gap-6 lg:columns-3 xl:columns-4">
                {filteredItems.map((item) => (
                  <MediaCard
                    key={item.id}
                    item={item}
                    layout="masonry"
                    isOwner={isOwner}
                    isCached={cachedUrls.has(item.mediaUrl)}
                    selected={selectedIds.has(item.id)}
                    selectMode={selectMode}
                    logoUrl={activeLogoUrl}
                    onOpen={(clicked) => setLightboxId(clicked.id)}
                    onToggleSelect={handleToggleSelect}
                    onToggleFavorite={(id) => {
                      void handleToggleFavorite(id);
                    }}
                    onDownload={handleDownload}
                    onDelete={(target) => {
                      void handleDeleteSingle(target);
                    }}
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4">
                {filteredItems.map((item) => (
                  <MediaCard
                    key={item.id}
                    item={item}
                    layout="grid"
                    isOwner={isOwner}
                    isCached={cachedUrls.has(item.mediaUrl)}
                    selected={selectedIds.has(item.id)}
                    selectMode={selectMode}
                    logoUrl={activeLogoUrl}
                    onOpen={(clicked) => setLightboxId(clicked.id)}
                    onToggleSelect={handleToggleSelect}
                    onToggleFavorite={(id) => {
                      void handleToggleFavorite(id);
                    }}
                    onDownload={handleDownload}
                    onDelete={(target) => {
                      void handleDeleteSingle(target);
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-border-subtle">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-5 text-xs text-ink-subtle sm:px-6 lg:px-8">
          <span>
            {isOwner
              ? 'وضع المالك مفعّل — يمكنك الرفع والتعديل والحذف.'
              : 'معرض للعرض العام — تُحفظ الملفات تلقائيًا للمشاهدة بدون إنترنت.'}
          </span>

          <div className="flex items-center gap-5">
            {isOwner && (
              <>
                <button
                  type="button"
                  onClick={() => setManagerTab('ads')}
                  className="text-ink-muted underline-offset-4 transition-colors hover:text-accent-hover hover:underline cursor-pointer"
                >
                  إدارة الإعلانات
                </button>
                <button
                  type="button"
                  onClick={() => setManagerTab('logo')}
                  className="text-ink-muted underline-offset-4 transition-colors hover:text-brand-red-hover hover:underline cursor-pointer"
                >
                  تغيير اللوجو
                </button>
              </>
            )}
            {isOwner && items.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmState({ mode: 'clear-all', count: items.length })}
                className="text-ink-muted underline-offset-4 transition-colors hover:text-danger hover:underline cursor-pointer"
              >
                تفريغ المعرض بالكامل
              </button>
            )}
            {user && (
              <button
                type="button"
                onClick={() => {
                  void handleSignOut();
                }}
                className="inline-flex items-center gap-1.5 text-ink-muted transition-colors hover:text-ink cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>تسجيل الخروج</span>
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Full-Window Drop Overlay (Owner Only) */}
      {isOwner && isWindowDrag && (
        <div
          aria-live="assertive"
          className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-canvas/85 p-6 backdrop-blur-sm"
        >
          <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-accent bg-accent-soft px-12 py-10 text-center">
            <Upload className="h-10 w-10 text-accent-hover" aria-hidden="true" />
            <p className="font-display text-2xl font-bold text-ink">
              أفلت الملفات لنشرها في المعرض
            </p>
            <p className="text-sm text-ink-muted">يدعم الصور والفيديوهات المتعددة</p>
          </div>
        </div>
      )}

      {/* Lightbox Media Viewer */}
      {activeLightboxItem && (
        <LightboxModal
          item={activeLightboxItem}
          isOwner={isOwner}
          isCached={cachedUrls.has(activeLightboxItem.mediaUrl)}
          currentIndex={lightboxIndex}
          totalCount={filteredItems.length}
          logoUrl={activeLogoUrl}
          onClose={() => setLightboxId(null)}
          onPrev={handlePrevLightbox}
          onNext={handleNextLightbox}
          onToggleFavorite={(id) => {
            void handleToggleFavorite(id);
          }}
          onRename={(id, name) => {
            void handleRename(id, name);
          }}
          onDownload={handleDownload}
          onDelete={(target) => {
            void handleDeleteSingle(target);
          }}
        />
      )}

      {/* Accessible Confirm Dialog */}
      <ConfirmDialog
        open={confirmState !== null}
        title={
          confirmState?.mode === 'clear-all'
            ? 'تفريغ المعرض بالكامل؟'
            : `حذف ${formatCountLabel(
                confirmState?.count ?? 0,
                'ملف',
                'ملفين',
                'ملفات'
              )}؟`
        }
        description={
          confirmState?.mode === 'clear-all'
            ? 'سيتم حذف جميع الصور والفيديوهات المنشورة نهائيًا لجميع الزوار.'
            : 'سيتم حذف الملفات المحددة نهائيًا من المعرض.'
        }
        confirmLabel={
          confirmState?.mode === 'clear-all' ? 'تفريغ المعرض' : 'حذف الملفات'
        }
        onConfirm={() => {
          void handleConfirmAction();
        }}
        onCancel={() => setConfirmState(null)}
      />

      {isOwner && managerTab !== null && (
        <AdsManagerModal
          ads={ads}
          logoSettings={logoSettings}
          initialTab={managerTab}
          onClose={() => setManagerTab(null)}
          onNotify={(msg) => showToast(msg)}
        />
      )}

      {!isOwner && showOwnerLogin && (
        <OwnerLoginModal
          logoUrl={activeLogoUrl}
          isSigningIn={isSigningIn}
          onGoogleSignIn={() => {
            void handleSignIn();
          }}
          onClose={() => setShowOwnerLogin(false)}
        />
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
