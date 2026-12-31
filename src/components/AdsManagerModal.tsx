import { useEffect, useRef, useState } from 'react';
import {
  X,
  Upload,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  ExternalLink,
  ImagePlus,
} from 'lucide-react';
import {
  AD_DESC_MAX,
  AD_LINK_MAX,
  AD_TITLE_MAX,
  createAdItem,
  deleteAdItem,
  isSupportedAdImage,
  updateAdActive,
  type AdItem,
} from '../services/adsStore';

interface AdsManagerModalProps {
  ads: AdItem[];
  onClose: () => void;
  onNotify: (message: string) => void;
}

export function AdsManagerModal({ ads, onClose, onNotify }: AdsManagerModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleSelectImage = (file: File | undefined) => {
    if (!file) return;
    if (!isSupportedAdImage(file)) {
      setErrorMsg('صيغة الصورة غير مدعومة. اختر JPG أو PNG أو WEBP.');
      return;
    }
    setErrorMsg(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setImageFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!title.trim()) {
      setErrorMsg('أدخل عنوان الإعلان.');
      return;
    }
    if (!imageFile) {
      setErrorMsg('اختر صورة للإعلان.');
      return;
    }

    setIsSaving(true);
    try {
      await createAdItem({
        title,
        description,
        linkUrl,
        imageFile,
      });
      setTitle('');
      setDescription('');
      setLinkUrl('');
      setImageFile(null);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      onNotify('تم نشر الإعلان الجديد بنجاح.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذّر إضافة الإعلان.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggle = async (ad: AdItem) => {
    setBusyId(ad.id);
    try {
      await updateAdActive(ad.id, !ad.active);
      onNotify(ad.active ? 'تم إخفاء الإعلان.' : 'تم تفعيل الإعلان وإظهاره.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذّر تحديث حالة الإعلان.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (ad: AdItem) => {
    setBusyId(ad.id);
    try {
      await deleteAdItem(ad);
      setConfirmDeleteId(null);
      onNotify('تم حذف الإعلان.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذّر حذف الإعلان.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="إدارة الإعلانات"
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-canvas/85 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-scale-in relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border-strong bg-surface shadow-2xl">
        <div
          aria-hidden="true"
          className="h-[3px] w-full bg-gradient-to-l from-brand-red via-accent to-brand-red"
        />

        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-border-subtle px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-extrabold text-white">
              إدارة الإعلانات وصور الإعلانات
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              أضف إعلانًا جديدًا بصورته ليظهر مباشرة للزوار في أعلى الموقع.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق إدارة الإعلانات"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-border-subtle text-ink-muted transition-colors hover:border-brand-red/60 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {/* Add Ad Form */}
          <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-border-subtle bg-canvas/55 p-4">
            <h3 className="flex items-center gap-2 font-display text-sm font-bold text-ink">
              <Plus className="h-4 w-4 text-accent-hover" aria-hidden="true" />
              <span>إضافة إعلان جديد</span>
            </h3>

            {errorMsg && (
              <div className="rounded-lg border border-brand-red/40 bg-brand-red-soft px-3 py-2 text-xs font-medium text-[#fecaca]">
                {errorMsg}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[140px_1fr]">
              {/* Image Picker */}
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/bmp"
                  className="sr-only"
                  onChange={(e) => {
                    handleSelectImage(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex h-36 w-full flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-border-strong bg-surface transition-colors hover:border-accent hover:bg-surface-hover cursor-pointer"
                >
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt="معاينة صورة الإعلان"
                      className="h-full w-full bg-white object-contain p-1"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1.5 px-2 text-center text-ink-muted">
                      <ImagePlus className="h-6 w-6 text-accent-hover" aria-hidden="true" />
                      <span className="text-xs font-semibold">اختر صورة</span>
                    </div>
                  )}
                </button>
              </div>

              {/* Fields */}
              <div className="space-y-3">
                <div>
                  <label htmlFor="ad-title" className="mb-1 block text-xs font-semibold text-ink-muted">
                    عنوان الإعلان *
                  </label>
                  <input
                    id="ad-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={AD_TITLE_MAX}
                    placeholder="مثال: عرض خاص أو اسم المنتج"
                    className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="ad-desc" className="mb-1 block text-xs font-semibold text-ink-muted">
                    وصف مختصر (اختياري)
                  </label>
                  <input
                    id="ad-desc"
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    maxLength={AD_DESC_MAX}
                    placeholder="جملة قصيرة تظهر بجانب صورة الإعلان"
                    className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="ad-link" className="mb-1 block text-xs font-semibold text-ink-muted">
                    رابط عند الضغط (اختياري)
                  </label>
                  <input
                    id="ad-link"
                    type="url"
                    dir="ltr"
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    maxLength={AD_LINK_MAX}
                    placeholder="https://example.com"
                    className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-left text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-gradient-to-l from-brand-red to-accent px-5 py-2 text-sm font-bold text-white transition-opacity hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{isSaving ? 'جارٍ رفع الإعلان...' : 'نشر الإعلان'}</span>
              </button>
            </div>
          </form>

          {/* Existing Custom Ads */}
          <div className="space-y-3">
            <h3 className="font-display text-sm font-bold text-ink">
              الإعلانات المضافة ({ads.length})
            </h3>

            {ads.length === 0 ? (
              <p className="rounded-xl border border-border-subtle bg-canvas/35 px-4 py-6 text-center text-xs text-ink-muted">
                لم تُضف إعلانات مخصصة بعد. استخدم النموذج أعلاه لإضافة إعلان بصورته.
              </p>
            ) : (
              <div className="space-y-2.5">
                {ads.map((ad) => {
                  const isBusy = busyId === ad.id;
                  return (
                    <div
                      key={ad.id}
                      className="flex flex-wrap items-center gap-3 rounded-xl border border-border-subtle bg-canvas/55 p-3"
                    >
                      <div className="h-14 w-16 shrink-0 overflow-hidden rounded-lg bg-white p-1">
                        <img
                          src={ad.imageUrl}
                          alt={ad.title}
                          className="h-full w-full object-contain"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-bold text-ink">{ad.title}</p>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              ad.active
                                ? 'bg-accent-soft text-accent-hover'
                                : 'bg-surface-elevated text-ink-subtle'
                            }`}
                          >
                            {ad.active ? 'ظاهر' : 'مخفي'}
                          </span>
                        </div>
                        {ad.description && (
                          <p className="mt-0.5 truncate text-xs text-ink-muted">{ad.description}</p>
                        )}
                        {ad.linkUrl && (
                          <a
                            href={ad.linkUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-accent-hover hover:underline"
                          >
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            <span>رابط الإعلان</span>
                          </a>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            void handleToggle(ad);
                          }}
                          aria-label={ad.active ? 'إخفاء الإعلان' : 'إظهار الإعلان'}
                          className="inline-flex h-9 items-center gap-1 rounded-lg border border-border-strong bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:border-accent disabled:opacity-50 cursor-pointer"
                        >
                          {ad.active ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>إخفاء</span>
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>إظهار</span>
                            </>
                          )}
                        </button>

                        {confirmDeleteId === ad.id ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              void handleDelete(ad);
                            }}
                            className="inline-flex h-9 items-center rounded-lg bg-brand-red px-2.5 text-xs font-bold text-white hover:bg-brand-red-hover disabled:opacity-50 cursor-pointer"
                          >
                            تأكيد الحذف
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(ad.id)}
                            aria-label={`حذف ${ad.title}`}
                            className="flex h-9 w-9 items-center justify-center rounded-lg border border-border-strong bg-surface text-ink-subtle transition-colors hover:border-brand-red/60 hover:text-brand-red-hover disabled:opacity-50 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
