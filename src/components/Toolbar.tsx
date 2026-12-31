import {
  Search,
  LayoutGrid,
  Columns3,
  List,
  CheckSquare,
  Trash2,
  X,
  ArrowUpDown,
  CloudDownload,
  Check,
} from 'lucide-react';
import type { MediaFilter, SortOption, ViewMode } from '../types/media';
import { formatCountLabel, formatFileSize } from '../utils/format';
import { PWAInstallButton } from './PWAInstallButton';

interface ToolbarProps {
  totalImages: number;
  totalVideos: number;
  totalSize: number;
  totalCount: number;
  cachedCount: number;
  isCachingOffline: boolean;
  cacheProgress: { done: number; total: number } | null;
  onCacheAllOffline: () => void;
  isOnline: boolean;
  isOwner: boolean;
  filteredCount: number;
  activeFilter: MediaFilter;
  onFilterChange: (filter: MediaFilter) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  sortBy: SortOption;
  onSortChange: (value: SortOption) => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  selectMode: boolean;
  onToggleSelectMode: () => void;
  selectedCount: number;
  onSelectAllFiltered: () => void;
  onClearSelection: () => void;
  onDeleteSelected: () => void;
}

export function Toolbar({
  totalImages,
  totalVideos,
  totalSize,
  totalCount,
  cachedCount,
  isCachingOffline,
  cacheProgress,
  onCacheAllOffline,
  isOnline,
  isOwner,
  filteredCount,
  activeFilter,
  onFilterChange,
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
  viewMode,
  onViewModeChange,
  selectMode,
  onToggleSelectMode,
  selectedCount,
  onSelectAllFiltered,
  onClearSelection,
  onDeleteSelected,
}: ToolbarProps) {
  const mobileFilters: { id: MediaFilter; label: string }[] = isOwner
    ? [
        { id: 'all', label: 'الكل' },
        { id: 'image', label: 'الصور' },
        { id: 'video', label: 'الفيديوهات' },
        { id: 'favorites', label: 'المفضلة' },
      ]
    : [
        { id: 'all', label: 'الكل' },
        { id: 'image', label: 'الصور' },
        { id: 'video', label: 'الفيديوهات' },
      ];

  const allCached = totalCount > 0 && cachedCount >= totalCount;

  return (
    <div className="space-y-4 border-b border-border-subtle pb-4">
      {/* Mobile Filter Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto pb-1 md:hidden" role="tablist">
        {mobileFilters.map((item) => {
          const active = activeFilter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onFilterChange(item.id)}
              className={`min-h-[40px] rounded-lg px-3.5 py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active ? 'bg-surface-elevated text-ink' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Main Toolbar Row */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Clean unboxed stats line */}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-ink-muted tabular-nums">
          <span>{formatCountLabel(totalImages, 'صورة', 'صورتان', 'صور')}</span>
          <span aria-hidden="true" className="text-border-strong">
            ·
          </span>
          <span>{formatCountLabel(totalVideos, 'فيديو', 'فيديوهان', 'فيديوهات')}</span>
          <span aria-hidden="true" className="text-border-strong">
            ·
          </span>
          <span className="font-mono text-xs">{formatFileSize(totalSize)}</span>
          {cachedCount > 0 && (
            <>
              <span aria-hidden="true" className="text-border-strong">
                ·
              </span>
              <span className="text-xs text-ink-subtle">
                {allCached
                  ? 'كل الملفات محفوظة بدون نت'
                  : `${cachedCount} من ${totalCount} محفوظ بدون نت`}
              </span>
            </>
          )}
        </div>

        {/* Search, Sort, View, Offline Save, Install & Owner Select Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Save all for offline */}
          {totalCount > 0 && (
            <button
              type="button"
              onClick={onCacheAllOffline}
              disabled={isCachingOffline || allCached || !isOnline}
              className={`inline-flex h-10 items-center gap-2 rounded-lg border px-3.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                allCached
                  ? 'border-border-subtle bg-surface/60 text-ink-muted cursor-default'
                  : 'border-border-subtle bg-surface text-ink hover:border-border-strong hover:bg-surface-hover disabled:opacity-50 cursor-pointer'
              }`}
            >
              {allCached ? (
                <Check className="h-4 w-4 shrink-0 text-accent-hover" aria-hidden="true" />
              ) : (
                <CloudDownload className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>
                {isCachingOffline && cacheProgress
                  ? `جارٍ الحفظ ${cacheProgress.done}/${cacheProgress.total}`
                  : allCached
                  ? 'متاح بدون نت'
                  : 'حفظ بدون نت'}
              </span>
            </button>
          )}

          <PWAInstallButton />

          {/* Search Input */}
          <div className="relative flex-1 min-w-[180px] sm:flex-initial sm:w-56">
            <Search
              className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="ابحث باسم الملف..."
              aria-label="ابحث باسم الملف"
              className="h-10 w-full rounded-lg border border-border-subtle bg-surface pr-9 pl-8 text-sm text-ink placeholder:text-ink-subtle transition-colors hover:border-border-strong focus:border-accent focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="مسح البحث"
                className="absolute left-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-subtle hover:text-ink cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Sort Select */}
          <div className="relative">
            <ArrowUpDown
              className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle"
              aria-hidden="true"
            />
            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as SortOption)}
              aria-label="ترتيب الملفات"
              className="h-10 appearance-none rounded-lg border border-border-subtle bg-surface pr-8 pl-4 text-sm text-ink transition-colors hover:border-border-strong focus:border-accent focus:outline-none cursor-pointer"
            >
              <option value="newest">الأحدث أولًا</option>
              <option value="oldest">الأقدم أولًا</option>
              <option value="name">حسب الاسم</option>
              <option value="size">الأكبر حجمًا</option>
            </select>
          </div>

          {/* View Mode Segmented Control */}
          <div
            className="flex h-10 items-center gap-0.5 rounded-lg border border-border-subtle bg-surface p-1"
            role="group"
            aria-label="طريقة العرض"
          >
            <button
              type="button"
              onClick={() => onViewModeChange('grid')}
              aria-label="عرض شبكي"
              aria-pressed={viewMode === 'grid'}
              title="شبكة منتظمة"
              className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-surface-elevated text-ink'
                  : 'text-ink-subtle hover:text-ink'
              }`}
            >
              <LayoutGrid className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('masonry')}
              aria-label="عرض متدرج"
              aria-pressed={viewMode === 'masonry'}
              title="معرض متدرج"
              className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors cursor-pointer ${
                viewMode === 'masonry'
                  ? 'bg-surface-elevated text-ink'
                  : 'text-ink-subtle hover:text-ink'
              }`}
            >
              <Columns3 className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('list')}
              aria-label="عرض قائمة"
              aria-pressed={viewMode === 'list'}
              title="قائمة تفصيلية"
              className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-surface-elevated text-ink'
                  : 'text-ink-subtle hover:text-ink'
              }`}
            >
              <List className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Multi-select Toggle (Owner Only) */}
          {isOwner && (
            <button
              type="button"
              onClick={onToggleSelectMode}
              aria-pressed={selectMode}
              className={`inline-flex h-10 items-center gap-2 rounded-lg border px-3.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectMode
                  ? 'border-accent bg-accent-soft text-ink'
                  : 'border-border-subtle bg-surface text-ink-muted hover:border-border-strong hover:text-ink'
              }`}
            >
              <CheckSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>تحديد</span>
            </button>
          )}
        </div>
      </div>

      {/* Contextual Batch Action Bar (Owner Only) */}
      {isOwner && (selectMode || selectedCount > 0) && (
        <div className="animate-fade-in flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-elevated px-4 py-2.5 text-sm">
          <div className="flex items-center gap-4">
            <span className="font-medium text-ink tabular-nums">
              {selectedCount === 0
                ? 'اضغط على العناصر لتحديدها'
                : `تم تحديد ${formatCountLabel(selectedCount, 'عنصر', 'عنصرين', 'عناصر')}`}
            </span>
            {filteredCount > 0 && selectedCount < filteredCount && (
              <button
                type="button"
                onClick={onSelectAllFiltered}
                className="text-accent-hover underline-offset-4 hover:underline cursor-pointer whitespace-nowrap"
              >
                تحديد الكل ({filteredCount})
              </button>
            )}
            {selectedCount > 0 && (
              <button
                type="button"
                onClick={onClearSelection}
                className="text-ink-muted hover:text-ink cursor-pointer whitespace-nowrap"
              >
                إلغاء التحديد
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {selectedCount > 0 && (
              <button
                type="button"
                onClick={onDeleteSelected}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-danger px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-danger-hover cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>حذف المحدد</span>
              </button>
            )}
            <button
              type="button"
              onClick={onToggleSelectMode}
              className="inline-flex min-h-[36px] items-center rounded-md px-3 py-1.5 text-xs font-medium text-ink-muted hover:text-ink cursor-pointer whitespace-nowrap"
            >
              تم
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
