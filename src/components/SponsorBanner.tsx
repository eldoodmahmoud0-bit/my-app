import { useState } from 'react';
import { Info, X, Megaphone, ExternalLink } from 'lucide-react';
import type { AdItem } from '../services/adsStore';

interface SponsorBannerProps {
  customAds?: AdItem[];
  isOwner?: boolean;
  onManageAds?: () => void;
}

export function SponsorBanner({
  customAds = [],
  isOwner = false,
  onManageAds,
}: SponsorBannerProps) {
  const [dismissed, setDismissed] = useState(false);
  const [showAdvice, setShowAdvice] = useState(false);

  const visibleAds = customAds.filter((ad) => ad.active);

  if (dismissed) return null;

  return (
    <aside
      aria-label="إعلان توعوي وصحي"
      className="relative overflow-hidden rounded-2xl border border-border-subtle bg-gradient-to-l from-brand-red-soft via-surface to-accent-soft p-4 sm:p-5"
    >
      {/* Top red-to-blue accent line */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-l from-brand-red via-accent to-brand-red"
      />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center rounded bg-brand-red px-2 py-0.5 text-[11px] font-bold text-white">
              إعلان · +18
            </span>
            <h2 className="font-display text-base font-extrabold text-white sm:text-lg">
              مارس وأنت مرتاح
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Built-in default sponsor cards */}
            <div className="flex items-center gap-3 rounded-xl border border-accent/30 bg-canvas/65 p-2.5">
              <div className="h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-white p-1 sm:h-20 sm:w-24">
                <img
                  src="/assets/aistudio/images__25__f26e55ae.jpg"
                  alt="الواقي الذكري"
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-ink">الواقي الذكري</p>
                <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                  وسيلة وقاية وحماية آمنة متوفرة في الصيدليات — يُنصح بالتحقق من المقاس وتاريخ الصلاحية.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-brand-red/35 bg-canvas/65 p-2.5">
              <div className="h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-white p-1 sm:h-20 sm:w-24">
                <img
                  src="/assets/aistudio/images__28__a0f2049d.jpg"
                  alt="أقراص الفياجرا"
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-ink">أقراص الفياجرا (سيلدينافيل)</p>
                <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                  للبالغين فقط وبتوصية طبية — استشر الطبيب أو الصيدلي قبل الاستخدام.
                </p>
              </div>
            </div>

            {/* Dynamic owner-managed custom ads from Firestore */}
            {visibleAds.map((ad, idx) => {
              const borderClass =
                idx % 2 === 0 ? 'border-accent/35' : 'border-brand-red/35';
              const cardContent = (
                <>
                  <div className="h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-white p-1 sm:h-20 sm:w-24">
                    <img
                      src={ad.imageUrl}
                      alt={ad.title}
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-bold text-ink">{ad.title}</p>
                      {ad.linkUrl && (
                        <ExternalLink
                          className="h-3.5 w-3.5 shrink-0 text-accent-hover"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    {ad.description && (
                      <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-ink-muted">
                        {ad.description}
                      </p>
                    )}
                  </div>
                </>
              );

              if (ad.linkUrl) {
                return (
                  <a
                    key={ad.id}
                    href={ad.linkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`flex items-center gap-3 rounded-xl border ${borderClass} bg-canvas/65 p-2.5 transition-colors hover:bg-surface-hover`}
                  >
                    {cardContent}
                  </a>
                );
              }

              return (
                <div
                  key={ad.id}
                  className={`flex items-center gap-3 rounded-xl border ${borderClass} bg-canvas/65 p-2.5`}
                >
                  {cardContent}
                </div>
              );
            })}
          </div>

          {showAdvice && (
            <div className="rounded-xl border border-border-strong bg-canvas/80 px-3.5 py-2.5 text-xs leading-relaxed text-ink-muted">
              <strong className="text-ink">إرشاد طبي هام:</strong> هذا الإعلان للتعريف العام فقط ولا يُغني عن استشارة الطبيب أو الصيدلي لتحديد الجرعة المناسبة أو التحقق من التداخلات الدوائية، ويُحفظ أي مستحضر طبي بعيدًا عن متناول الأطفال.
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 self-end lg:self-start shrink-0">
          {isOwner && onManageAds && (
            <button
              type="button"
              onClick={onManageAds}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-brand-red/50 bg-brand-red/20 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-brand-red/35 cursor-pointer"
            >
              <Megaphone className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>إدارة الإعلانات</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAdvice((prev) => !prev)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-accent-hover cursor-pointer"
          >
            <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{showAdvice ? 'إخفاء الإرشادات' : 'إرشادات الاستخدام'}</span>
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="إغلاق الإعلان"
            className="flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-border-strong bg-surface/80 text-ink-muted transition-colors hover:border-brand-red/60 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
}
