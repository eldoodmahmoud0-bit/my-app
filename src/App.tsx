import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Upload, FolderOpen } from 'lucide-react';
import type {
  MediaFilter,
  MediaItem,
  SortOption,
  StoredMediaRecord,
  ViewMode,
} from './types/media';
import {
  clearAllMediaRecords,
  createRecordFromFile,
  deleteMediaRecord,
  deleteMediaRecords,
  getAllMediaRecords,
  isSupportedMediaFile,
  saveMediaRecord,
} from './services/mediaStore';
import { formatCountLabel } from './utils/format';
import { Header } from './components/Header';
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
    // ignore storage access issues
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
    // ignore storage access issues
  }
  return 'newest';
}

export default function App() {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadCount, setUploadCount] = useState(0);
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

  const fileInputRef = useRef<HTMLInputElement>(null);
  const urlsRef = useRef<Map<string, string>>(new Map());
  const toastTimerRef = useRef<number | null>(null);
  const dragDepthRef = useRef(0);
  const storageAvailableRef = useRef(true);

  const showToast = useCallback(
    (message: string, options?: { tone?: 'neutral' | 'error'; onUndo?: () => void }) => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({
        id: Date.now(),
        message,
        tone: options?.tone ?? 'neutral',
        onUndo: options?.onUndo,
      });
      toastTimerRef.current = window.setTimeout(
        () => {
          setToast(null);
        },
        options?.onUndo ? 6000 : 3500
      );
    },
    []
  );

  // Load persisted records on mount
  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const records = await getAllMediaRecords();
        if (!active) return;
        const mapped: MediaItem[] = records.map((record) => {
          const url = URL.createObjectURL(record.blob);
          urlsRef.current.set(record.id, url);
          return { ...record, url };
        });
        setItems(mapped);
      } catch {
        storageAvailableRef.current = false;
      } finally {
        if (active) setIsLoading(false);
      }
    }

    load();

    return () => {
      active = false;
      urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      urlsRef.current.clear();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Persist lightweight UI preferences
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

  const handleFilesSelected = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const supported = files.filter(isSupportedMediaFile);
      const skippedCount = files.length - supported.length;

      if (supported.length === 0) {
        showToast('لم يتم العثور على صور أو فيديوهات مدعومة.', { tone: 'error' });
        return;
      }

      setIsUploading(true);
      setUploadCount(supported.length);

      const addedItems: MediaItem[] = [];
      let failedCount = 0;

      for (const file of supported) {
        try {
          const { record, url } = await createRecordFromFile(file);
          if (storageAvailableRef.current) {
            try {
              await saveMediaRecord(record);
            } catch {
              // Keep working in current session if storage quota is reached
              failedCount += 1;
            }
          }
          urlsRef.current.set(record.id, url);
          addedItems.push({ ...record, url });
        } catch {
          failedCount += 1;
        }
      }

      if (addedItems.length > 0) {
        setItems((prev) => [...addedItems.reverse(), ...prev]);
        const summary = `تمت إضافة ${formatCountLabel(
          addedItems.length,
          'ملف',
          'ملفين',
          'ملفات'
        )} بنجاح`;
        if (skippedCount > 0) {
          showToast(`${summary} (تم تجاهل ${skippedCount} غير مدعوم).`);
        } else if (failedCount > 0) {
          showToast(`${summary} — قد لا يُحفظ بعضها بعد تحديث الصفحة.`);
        } else {
          showToast(summary);
        }
      } else {
        showToast('تعذّر قراءة الملفات المختارة.', { tone: 'error' });
      }

      setIsUploading(false);
      setUploadCount(0);
    },
    [showToast]
  );

  // Full-window drag-and-drop overlay
  useEffect(() => {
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
        handleFilesSelected(e.dataTransfer.files);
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
  }, [handleFilesSelected]);

  const openFilePicker = () => {
    fileInputRef.current?.click();
  };

  const handleToggleFavorite = useCallback(
    async (id: string) => {
      const target = items.find((item) => item.id === id);
      if (!target) return;
      const nextFav = !target.favorite;
      const { url: _url, ...record } = target;
      const updatedRecord: StoredMediaRecord = { ...record, favorite: nextFav };

      setItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, favorite: nextFav } : item))
      );

      if (storageAvailableRef.current) {
        try {
          await saveMediaRecord(updatedRecord);
        } catch {
          // ignore
        }
      }
    },
    [items]
  );

  const handleRename = useCallback(
    async (id: string, newName: string) => {
      const target = items.find((item) => item.id === id);
      if (!target) return;
      const { url: _url, ...record } = target;
      const updatedRecord: StoredMediaRecord = { ...record, name: newName };

      setItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, name: newName } : item))
      );

      if (storageAvailableRef.current) {
        try {
          await saveMediaRecord(updatedRecord);
        } catch {
          // ignore
        }
      }
      showToast('تم تحديث اسم الملف');
    },
    [items, showToast]
  );

  const handleDownload = useCallback((item: MediaItem) => {
    const link = document.createElement('a');
    link.href = item.url;
    link.download = item.name || item.originalName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }, []);

  const restoreDeletedItem = useCallback(async (item: MediaItem) => {
    const { url: _oldUrl, ...record } = item;
    const url = URL.createObjectURL(record.blob);
    urlsRef.current.set(record.id, url);
    setItems((prev) => [{ ...record, url }, ...prev].sort((a, b) => b.createdAt - a.createdAt));
    if (storageAvailableRef.current) {
      try {
        await saveMediaRecord(record);
      } catch {
        // ignore
      }
    }
  }, []);

  const handleDeleteSingle = useCallback(
    async (target: MediaItem) => {
      setItems((prev) => prev.filter((item) => item.id !== target.id));
      setSelectedIds((prev) => {
        if (!prev.has(target.id)) return prev;
        const next = new Set(prev);
        next.delete(target.id);
        return next;
      });
      setLightboxId((prev) => (prev === target.id ? null : prev));

      if (storageAvailableRef.current) {
        try {
          await deleteMediaRecord(target.id);
        } catch {
          // ignore
        }
      }

      showToast(`تم حذف "${target.name}"`, {
        onUndo: () => {
          void restoreDeletedItem(target);
        },
      });

      // Revoke URL slightly after undo window if permanently deleted
      const existingUrl = urlsRef.current.get(target.id);
      if (existingUrl) {
        urlsRef.current.delete(target.id);
        window.setTimeout(() => {
          if (!urlsRef.current.has(target.id)) {
            URL.revokeObjectURL(existingUrl);
          }
        }, 7000);
      }
    },
    [restoreDeletedItem, showToast]
  );

  const handleToggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const handleToggleSelectMode = () => {
    setSelectMode((prev) => {
      if (prev) setSelectedIds(new Set());
      return !prev;
    });
  };

  const handleConfirmAction = async () => {
    if (!confirmState) return;

    if (confirmState.mode === 'bulk-delete') {
      const ids = Array.from(selectedIds);
      setItems((prev) => prev.filter((item) => !selectedIds.has(item.id)));
      ids.forEach((id) => {
        const url = urlsRef.current.get(id);
        if (url) {
          URL.revokeObjectURL(url);
          urlsRef.current.delete(id);
        }
      });
      if (lightboxId && selectedIds.has(lightboxId)) {
        setLightboxId(null);
      }
      setSelectedIds(new Set());
      setSelectMode(false);
      if (storageAvailableRef.current) {
        try {
          await deleteMediaRecords(ids);
        } catch {
          // ignore
        }
      }
      showToast(`تم حذف ${formatCountLabel(ids.length, 'ملف', 'ملفين', 'ملفات')}`);
    } else if (confirmState.mode === 'clear-all') {
      urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      urlsRef.current.clear();
      setItems([]);
      setSelectedIds(new Set());
      setSelectMode(false);
      setLightboxId(null);
      if (storageAvailableRef.current) {
        try {
          await clearAllMediaRecords();
        } catch {
          // ignore
        }
      }
      showToast('تم تفريغ المعرض بالكامل');
    }

    setConfirmState(null);
  };

  // Real counts from loaded items
  const stats = useMemo(() => {
    let images = 0;
    let videos = 0;
    let totalSize = 0;
    for (const item of items) {
      if (item.kind === 'image') images += 1;
      else videos += 1;
      totalSize += item.size;
    }
    return { images, videos, totalSize };
  }, [items]);

  // Filtered and sorted list
  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const list = items.filter((item) => {
      if (activeFilter === 'image' && item.kind !== 'image') return false;
      if (activeFilter === 'video' && item.kind !== 'video') return false;
      if (activeFilter === 'favorites' && !item.favorite) return false;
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
  }, [activeFilter, items, searchQuery, sortBy]);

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
        description: 'ارفع صورًا من جهازك أو بدّل العرض لمشاهدة الفيديوهات.',
        actionLabel: 'رفع صور',
        onAction: openFilePicker,
      };
    }
    if (activeFilter === 'video') {
      return {
        title: 'لا توجد فيديوهات مضافة بعد',
        description: 'ارفع مقاطع فيديو بصيغ MP4 أو WebM أو MOV لمعاينتها هنا.',
        actionLabel: 'رفع فيديوهات',
        onAction: openFilePicker,
      };
    }
    if (activeFilter === 'favorites') {
      return {
        title: 'قائمة المفضلة فارغة',
        description: 'اضغط على أيقونة القلب بجانب أي صورة أو فيديو لحفظه هنا.',
        actionLabel: 'عرض الكل',
        onAction: () => setActiveFilter('all'),
      };
    }
    return null;
  }, [activeFilter, searchQuery]);

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      {/* Hidden multi-file input */}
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

      <Header
        activeFilter={activeFilter}
        onFilterChange={setActiveFilter}
        onUploadClick={openFilePicker}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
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
          <UploadZone
            compact={false}
            isUploading={isUploading}
            uploadCount={uploadCount}
            onFilesSelected={handleFilesSelected}
            onOpenPicker={openFilePicker}
          />
        ) : (
          <div className="space-y-6">
            <UploadZone
              compact
              isUploading={isUploading}
              uploadCount={uploadCount}
              onFilesSelected={handleFilesSelected}
              onOpenPicker={openFilePicker}
            />

            <Toolbar
              totalImages={stats.images}
              totalVideos={stats.videos}
              totalSize={stats.totalSize}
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
              <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface/40">
                {filteredItems.map((item) => (
                  <MediaListRow
                    key={item.id}
                    item={item}
                    selected={selectedIds.has(item.id)}
                    selectMode={selectMode}
                    onOpen={(clicked) => setLightboxId(clicked.id)}
                    onToggleSelect={handleToggleSelect}
                    onToggleFavorite={handleToggleFavorite}
                    onDownload={handleDownload}
                    onDelete={handleDeleteSingle}
                  />
                ))}
              </div>
            ) : viewMode === 'masonry' ? (
              <div className="columns-1 gap-5 sm:columns-2 lg:columns-3 xl:columns-4">
                {filteredItems.map((item) => (
                  <MediaCard
                    key={item.id}
                    item={item}
                    layout="masonry"
                    selected={selectedIds.has(item.id)}
                    selectMode={selectMode}
                    onOpen={(clicked) => setLightboxId(clicked.id)}
                    onToggleSelect={handleToggleSelect}
                    onToggleFavorite={handleToggleFavorite}
                    onDelete={handleDeleteSingle}
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filteredItems.map((item) => (
                  <MediaCard
                    key={item.id}
                    item={item}
                    layout="grid"
                    selected={selectedIds.has(item.id)}
                    selectMode={selectMode}
                    onOpen={(clicked) => setLightboxId(clicked.id)}
                    onToggleSelect={handleToggleSelect}
                    onToggleFavorite={handleToggleFavorite}
                    onDelete={handleDeleteSingle}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Quiet Footer */}
      {items.length > 0 && (
        <footer className="border-t border-border-subtle">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-5 text-xs text-ink-subtle sm:px-6 lg:px-8">
            <span>تُحفظ جميع الملفات محليًا على هذا المتصفح فقط.</span>
            <button
              type="button"
              onClick={() => setConfirmState({ mode: 'clear-all', count: items.length })}
              className="text-ink-muted underline-offset-4 transition-colors hover:text-danger hover:underline cursor-pointer"
            >
              تفريغ المعرض بالكامل
            </button>
          </div>
        </footer>
      )}

      {/* Full-Window Drop Overlay */}
      {isWindowDrag && (
        <div
          aria-live="assertive"
          className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-canvas/85 p-6 backdrop-blur-sm"
        >
          <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-accent bg-accent-soft px-12 py-10 text-center">
            <Upload className="h-10 w-10 text-accent-hover" aria-hidden="true" />
            <p className="font-display text-2xl font-bold text-ink">
              أفلت الملفات لإضافتها إلى المعرض
            </p>
            <p className="text-sm text-ink-muted">يدعم الصور والفيديوهات المتعددة</p>
          </div>
        </div>
      )}

      {/* Lightbox Media Viewer */}
      {activeLightboxItem && (
        <LightboxModal
          item={activeLightboxItem}
          currentIndex={lightboxIndex}
          totalCount={filteredItems.length}
          onClose={() => setLightboxId(null)}
          onPrev={handlePrevLightbox}
          onNext={handleNextLightbox}
          onToggleFavorite={handleToggleFavorite}
          onRename={handleRename}
          onDownload={handleDownload}
          onDelete={handleDeleteSingle}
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
            ? 'سيتم حذف جميع الصور والفيديوهات المحفوظة من هذا المتصفح نهائيًا ولا يمكن التراجع عن ذلك.'
            : 'سيتم حذف الملفات المحددة نهائيًا من المعرض المحلي في المتصفح.'
        }
        confirmLabel={
          confirmState?.mode === 'clear-all' ? 'تفريغ المعرض' : 'حذف الملفات'
        }
        onConfirm={() => {
          void handleConfirmAction();
        }}
        onCancel={() => setConfirmState(null)}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
