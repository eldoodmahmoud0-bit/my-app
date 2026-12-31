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
  Megaphone,
  Sparkles,
  RotateCcw,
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
import {
  DEFAULT_LOGO_URL,
  resetSiteLogo,
  uploadAndSaveSiteLogo,
  type SiteLogoSettings,
} from '../services/siteSettingsStore';

interface SelectedImageEntry {
  id: string;
  file: File;
  previewUrl: string;
}

interface AdsManagerModalProps {
  ads: AdItem[];
  logoSettings: SiteLogoSettings | null;
  initialTab?: 'ads' | 'logo';
  onClose: () => void;
  onNotify: (message: string) => void;
}

export function AdsManagerModal({
  ads,
  logoSettings,
  initialTab = 'ads',
  onClose,
  onNotify,
}: AdsManagerModalProps) {
  const [activeTab, setActiveTab] = useState<'ads' | 'logo'>(initialTab);

  // Ads state (supports selecting & uploading multiple ad images together)
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [selectedImages, setSelectedImages] = useState<SelectedImageEntry[]>([]);
  const [isSavingAds, setIsSavingAds] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Logo state
  const [pendingLogoFile, setPendingLogoFile] = useState<File | null>(null);
  const [pendingLogoPreview, setPendingLogoPreview] = useState<string | null>(null);
  const [isSavingLogo, setIsSavingLogo] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);

  const adFileInputRef = useRef<HTMLInputElement>(null);
  const logoFileInputRef = useRef<HTMLInputElement>(null);
  const selectedImagesRef = useRef<SelectedImageEntry[]>([]);
  selectedImagesRef.current = selectedImages;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    return () => {
      selectedImagesRef.current.forEach((entry) => URL.revokeObjectURL(entry.previewUrl));
      if (pendingLogoPreview) URL.revokeObjectURL(pendingLogoPreview);
    };
  }, [pendingLogoPreview]);

  const handleSelectAdImages = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const valid: SelectedImageEntry[] = [];
    let skipped = 0;

    for (const file of files) {
      if (!isSupportedAdImage(file)) {
        skipped += 1;
        continue;
      }
      valid.push({
        id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (skipped > 0) {
      setErrorMsg(`تم تجاهل ${skipped} ملف غير مدعوم. اختر صور JPG أو PNG أو WEBP.`);
    } else {
      setErrorMsg(null);
    }

    if (valid.length > 0) {
      setSelectedImages((prev) => [...prev, ...valid]);
    }
  };

  const removeSelectedImage = (entryId: string) => {
    setSelectedImages((prev) => {
      const target = prev.find((i) => i.id === entryId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((i) => i.id !== entryId);
    });
  };

  const handleSubmitAds = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (selectedImages.length === 0) {
      setErrorMsg('اختر صورة واحدة أو عدة صور للإعلان.');
      return;
    }

    const baseTitle = title.trim();
    if (!baseTitle && selectedImages.length === 1) {
      setErrorMsg('أدخل عنوان الإعلان.');
      return;
    }

    setIsSavingAds(true);
    setUploadProgress({ done: 0, total: selectedImages.length });

    let createdCount = 0;
    let failedCount = 0;

    try {
      for (let i = 0; i < selectedImages.length; i += 1) {
        const entry = selectedImages[i];
        const fallbackName = entry.file.name.replace(/\.[^/.]+$/, '').trim() || 'إعلان';
        const resolvedTitle =
          baseTitle && selectedImages.length > 1
            ? `${baseTitle} (${i + 1})`
            : baseTitle || fallbackName;

        try {
          await createAdItem({
            title: resolvedTitle,
            description,
            linkUrl,
            imageFile: entry.file,
          });
          createdCount += 1;
        } catch {
          failedCount += 1;
        } finally {
          setUploadProgress({ done: i + 1, total: selectedImages.length });
        }
      }

      if (createdCount > 0) {
        selectedImages.forEach((entry) => URL.revokeObjectURL(entry.previewUrl));
        setSelectedImages([]);
        setTitle('');
        setDescription('');
        setLinkUrl('');
        onNotify(
          failedCount > 0
            ? `تم نشر ${createdCount} إعلان (تعذّر رفع ${failedCount}).`
            : createdCount === 1
            ? 'تم نشر الإعلان الجديد بنجاح.'
            : `تم نشر ${createdCount} إعلانات بنجاح.`
        );
      } else {
        setErrorMsg('تعذّر رفع الإعلانات. تحقق من الصور وحاول مجددًا.');
      }
    } finally {
      setIsSavingAds(false);
      setUploadProgress(null);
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

  const handleSelectLogo = (file: File | undefined) => {
    if (!file) return;
    if (!isSupportedAdImage(file)) {
      setLogoError('صيغة صورة اللوجو غير مدعومة. اختر JPG أو PNG أو WEBP.');
      return;
    }
    setLogoError(null);
    if (pendingLogoPreview) URL.revokeObjectURL(pendingLogoPreview);
    setPendingLogoFile(file);
    setPendingLogoPreview(URL.createObjectURL(file));
  };

  const handleSaveLogo = async () => {
    if (!pendingLogoFile) return;
    setLogoError(null);
    setIsSavingLogo(true);
    try {
      await uploadAndSaveSiteLogo(pendingLogoFile, logoSettings?.logoStorageFile);
      if (pendingLogoPreview) URL.revokeObjectURL(pendingLogoPreview);
      setPendingLogoFile(null);
      setPendingLogoPreview(null);
      onNotify('تم تغيير لوجو الموقع بنجاح.');
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'تعذّر حفظ اللوجو الجديد.');
    } finally {
      setIsSavingLogo(false);
    }
  };

  const handleResetLogo = async () => {
    setLogoError(null);
    setIsSavingLogo(true);
    try {
      await resetSiteLogo(logoSettings?.logoStorageFile);
      if (pendingLogoPreview) URL.revokeObjectURL(pendingLogoPreview);
      setPendingLogoFile(null);
      setPendingLogoPreview(null);
      onNotify('تمت استعادة اللوجو الافتراضي.');
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'تعذّر استعادة اللوجو الافتراضي.');
    } finally {
      setIsSavingLogo(false);
    }
  };

  const currentLogoDisplay = pendingLogoPreview || logoSettings?.logoUrl || DEFAULT_LOGO_URL;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="إدارة التطبيق"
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
              إدارة التطبيق
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              إضافة الإعلانات ورفع عدة صور معًا، وتغيير لوجو الموقع في أي وقت.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق إدارة التطبيق"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-border-subtle text-ink-muted transition-colors hover:border-brand-red/60 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 border-b border-border-subtle px-5 py-2.5">
          <button
            type="button"
            onClick={() => setActiveTab('ads')}
            className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'ads'
                ? 'bg-accent text-white'
                : 'text-ink-muted hover:bg-surface-hover hover:text-ink'
            }`}
          >
            <Megaphone className="h-4 w-4" aria-hidden="true" />
            <span>الإعلانات ({ads.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('logo')}
            className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'logo'
                ? 'bg-brand-red text-white'
                : 'text-ink-muted hover:bg-surface-hover hover:text-ink'
            }`}
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>تغيير اللوجو</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {activeTab === 'ads' ? (
            <>
              {/* Add Ad(s) Form */}
              <form
                onSubmit={handleSubmitAds}
                className="space-y-4 rounded-xl border border-border-subtle bg-canvas/55 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 font-display text-sm font-bold text-ink">
                    <Plus className="h-4 w-4 text-accent-hover" aria-hidden="true" />
                    <span>إضافة إعلان أو عدة صور معًا</span>
                  </h3>
                  <span className="text-[11px] text-ink-muted">
                    يمكنك تحديد أكثر من صورة دفعة واحدة
                  </span>
                </div>

                {errorMsg && (
                  <div className="rounded-lg border border-brand-red/40 bg-brand-red-soft px-3 py-2 text-xs font-medium text-[#fecaca]">
                    {errorMsg}
                  </div>
                )}

                {/* Multi-image picker */}
                <div>
                  <input
                    ref={adFileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/bmp"
                    multiple
                    className="sr-only"
                    onChange={(e) => {
                      handleSelectAdImages(e.target.files);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => adFileInputRef.current?.click()}
                    className="flex min-h-[84px] w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border-strong bg-surface px-4 py-4 text-center transition-colors hover:border-accent hover:bg-surface-hover cursor-pointer"
                  >
                    <ImagePlus className="h-6 w-6 text-accent-hover" aria-hidden="true" />
                    <span className="text-xs font-bold text-ink">
                      اضغط لاختيار صورة أو عدة صور إعلانات معًا
                    </span>
                    <span className="text-[11px] text-ink-subtle">
                      JPG · PNG · WEBP · GIF
                    </span>
                  </button>

                  {selectedImages.length > 0 && (
                    <div className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                      {selectedImages.map((entry) => (
                        <div
                          key={entry.id}
                          className="group relative h-20 overflow-hidden rounded-lg border border-border-strong bg-white p-1"
                        >
                          <img
                            src={entry.previewUrl}
                            alt={entry.file.name}
                            className="h-full w-full object-contain"
                          />
                          <button
                            type="button"
                            onClick={() => removeSelectedImage(entry.id)}
                            aria-label={`إزالة ${entry.file.name}`}
                            className="absolute top-1 left-1 flex h-6 w-6 items-center justify-center rounded-full bg-brand-red text-white shadow hover:bg-brand-red-hover cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Shared Fields */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="ad-title"
                      className="mb-1 block text-xs font-semibold text-ink-muted"
                    >
                      {selectedImages.length > 1
                        ? 'عنوان عام للإعلانات (اختياري عند رفع عدة صور)'
                        : 'عنوان الإعلان *'}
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
                    <label
                      htmlFor="ad-link"
                      className="mb-1 block text-xs font-semibold text-ink-muted"
                    >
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

                <div>
                  <label
                    htmlFor="ad-desc"
                    className="mb-1 block text-xs font-semibold text-ink-muted"
                  >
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

                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-ink-muted tabular-nums">
                    {selectedImages.length > 0
                      ? `تم اختيار ${selectedImages.length} ${selectedImages.length === 1 ? 'صورة' : 'صور'}`
                      : ''}
                  </span>
                  <button
                    type="submit"
                    disabled={isSavingAds}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-gradient-to-l from-brand-red to-accent px-5 py-2 text-sm font-bold text-white transition-opacity hover:opacity-95 disabled:opacity-50 cursor-pointer"
                  >
                    <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {isSavingAds && uploadProgress
                        ? `جارٍ رفع ${uploadProgress.done} من ${uploadProgress.total}...`
                        : selectedImages.length > 1
                        ? `نشر ${selectedImages.length} إعلانات`
                        : 'نشر الإعلان'}
                    </span>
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
                    لم تُضف إعلانات مخصصة بعد. استخدم النموذج أعلاه لإضافة إعلان أو عدة صور إعلانات.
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
                              <p className="mt-0.5 truncate text-xs text-ink-muted">
                                {ad.description}
                              </p>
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
            </>
          ) : (
            <div className="space-y-5 rounded-xl border border-border-subtle bg-canvas/55 p-5">
              <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-right">
                <div className="h-24 w-24 shrink-0 overflow-hidden rounded-2xl border border-border-strong bg-surface p-1 shadow-lg">
                  <img
                    src={currentLogoDisplay}
                    alt="لوجو الموقع الحالي"
                    className="h-full w-full rounded-xl object-cover"
                  />
                </div>
                <div className="flex-1 space-y-1.5">
                  <h3 className="font-display text-base font-extrabold text-white">
                    لوجو الموقع (x مترجم)
                  </h3>
                  <p className="text-xs leading-relaxed text-ink-muted">
                    يظهر اللوجو الجديد فورًا في الشريط العلوي، أيقونة تبويب المتصفح، والعلامة المائية على جميع الصور والفيديوهات لجميع الزوار.
                  </p>
                </div>
              </div>

              {logoError && (
                <div className="rounded-lg border border-brand-red/40 bg-brand-red-soft px-3 py-2 text-xs font-medium text-[#fecaca]">
                  {logoError}
                </div>
              )}

              <input
                ref={logoFileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/bmp"
                className="sr-only"
                onChange={(e) => {
                  handleSelectLogo(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={isSavingLogo}
                  onClick={() => logoFileInputRef.current?.click()}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-border-strong bg-surface px-4 py-2 text-sm font-semibold text-ink transition-colors hover:border-accent hover:bg-surface-hover disabled:opacity-50 cursor-pointer"
                >
                  <ImagePlus className="h-4 w-4 text-accent-hover" aria-hidden="true" />
                  <span>{pendingLogoFile ? 'اختيار صورة أخرى' : 'اختيار لوجو جديد'}</span>
                </button>

                {pendingLogoFile && (
                  <button
                    type="button"
                    disabled={isSavingLogo}
                    onClick={() => {
                      void handleSaveLogo();
                    }}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-gradient-to-l from-brand-red to-accent px-5 py-2 text-sm font-bold text-white transition-opacity hover:opacity-95 disabled:opacity-50 cursor-pointer"
                  >
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    <span>{isSavingLogo ? 'جارٍ الحفظ...' : 'حفظ اللوجو الجديد'}</span>
                  </button>
                )}

                {logoSettings && (
                  <button
                    type="button"
                    disabled={isSavingLogo}
                    onClick={() => {
                      void handleResetLogo();
                    }}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-border-strong bg-surface px-4 py-2 text-xs font-semibold text-ink-muted transition-colors hover:border-brand-red/60 hover:text-white disabled:opacity-50 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>استعادة اللوجو الافتراضي</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
