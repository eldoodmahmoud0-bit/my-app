import { Upload, LogIn } from 'lucide-react';
import type { MediaFilter } from '../types/media';
import { DEFAULT_LOGO_URL } from '../services/siteSettingsStore';

interface HeaderProps {
  activeFilter: MediaFilter;
  onFilterChange: (filter: MediaFilter) => void;
  isOwner: boolean;
  isSigningIn: boolean;
  logoUrl?: string;
  onUploadClick: () => void;
  onSignInClick: () => void;
}

export function Header({
  activeFilter,
  onFilterChange,
  isOwner,
  isSigningIn,
  logoUrl,
  onUploadClick,
  onSignInClick,
}: HeaderProps) {
  const navItems: { id: MediaFilter; label: string }[] = isOwner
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

  return (
    <header className="sticky top-0 z-30 border-b border-border-subtle bg-canvas/90 backdrop-blur-md">
      <div
        aria-hidden="true"
        className="h-[2px] w-full bg-gradient-to-l from-brand-red via-accent to-brand-red"
      />
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6 lg:px-8">
        {/* Zone 1: Brand logo & wordmark */}
        <button
          type="button"
          onClick={() => onFilterChange('all')}
          className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-ink whitespace-nowrap shrink-0 transition-colors hover:text-white cursor-pointer"
        >
          <img
            src={logoUrl || DEFAULT_LOGO_URL}
            alt="شعار x مترجم"
            className="h-8 w-8 rounded-lg object-cover ring-1 ring-border-subtle shrink-0"
          />
          <span>x مترجم</span>
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav aria-label="تصفية الوسائط" className="hidden md:flex items-center gap-7">
          {navItems.map((item) => {
            const isActive = activeFilter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onFilterChange(item.id)}
                className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive ? 'text-ink' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[21px] h-[2px] rounded-full bg-gradient-to-l from-brand-red to-accent"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action (Upload for owner, Sign in for owner access) */}
        {isOwner ? (
          <button
            type="button"
            onClick={onUploadClick}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-accent-hover cursor-pointer"
          >
            <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>رفع ملفات</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onSignInClick}
            disabled={isSigningIn}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink whitespace-nowrap shrink-0 transition-colors hover:border-ink-subtle hover:bg-surface-hover disabled:opacity-50 cursor-pointer"
          >
            <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{isSigningIn ? 'جارٍ الدخول...' : 'دخول المالك'}</span>
          </button>
        )}
      </div>
    </header>
  );
}
