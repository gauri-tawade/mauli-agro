import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Crop,
  ExternalLink,
  Eye,
  Film,
  GripVertical,
  ImagePlus,
  Images,
  Plus,
  RefreshCw,
  RotateCw,
  Save,
  Send,
  Star,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  processImageForUpload,
  uploadMediaWithProgress,
  validateClientMediaFile,
  type ImageCropRect,
} from '../utils/imageCompress.ts';
import type { MediaItem, ProductGalleryPhoto } from '../types.ts';

interface AddProductFormProps {
  onCancel: () => void;
  onSaved: (created: { id: number; slug: string; status: 'draft' | 'published'; title_en: string }) => void;
  onDirtyChange?: (dirty: boolean) => void;
}

interface ImageSlotItem {
  localId: string;
  file?: File;
  previewUrl: string;
  remoteUrl: string;
  progress: number;
  status: 'uploading' | 'ready' | 'failed';
  errorMsg?: string;
  width?: number;
  height?: number;
  rotation: 0 | 90 | 180 | 270;
  crop: ImageCropRect;
  title_mr: string;
  title_hi: string;
  title_en: string;
  alt_mr: string;
  alt_hi: string;
  alt_en: string;
}

const CATEGORIES = [
  'Raw',
  'Polished',
  'Polished Fingers',
  'Turmeric Powder',
  'Organic',
  'Mother Rhizomes / Gatha',
];

const VARIETIES = ['Waigaon', 'Salem', 'Alleppey', 'Lakadong', 'Rajapuri', 'Nizamabad'];

const PACKAGING_PRESETS = [
  {
    label: '25 kg PP Bag',
    mr: '२५ किलो फूड-ग्रेड पीपी बॅग',
    hi: '25 किलो फूड-ग्रेड पीपी बैग',
    en: '25 kg Food-Grade PP Bag',
  },
  {
    label: '50 kg Jute / PP',
    mr: '५० किलो जूट व पीपी बारदान',
    hi: '50 किलो जूट और पीपी बैग',
    en: '50 kg PP / Jute Bag',
  },
  {
    label: '25 kg & 50 kg Bulk',
    mr: '२५ किलो / ५० किलो जूट व पीपी बारदान',
    hi: '25 किलो / 50 किलो जूट और पीपी बैग',
    en: '25 kg / 50 kg Jute & Food-Grade PP Bags',
  },
];

function slugifyText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

function makeProductCode(variety: string): string {
  const prefix = (variety || 'TRM').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 3) || 'TRM';
  const rand = Math.floor(100 + Math.random() * 900);
  return `MA-${prefix}-${rand}`;
}

export const AddProductForm: React.FC<AddProductFormProps> = ({ onCancel, onSaved, onDirtyChange }) => {
  const { token, apiFetch, navigate, business } = useApp();

  // 1. BASIC INFO
  const [titleMr, setTitleMr] = useState('');
  const [titleHi, setTitleHi] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [shortDescMr, setShortDescMr] = useState('');
  const [shortDescHi, setShortDescHi] = useState('');
  const [shortDescEn, setShortDescEn] = useState('');
  const [descMr, setDescMr] = useState('');
  const [descHi, setDescHi] = useState('');
  const [descEn, setDescEn] = useState('');
  const [category, setCategory] = useState('Polished Fingers');
  const [customCategory, setCustomCategory] = useState('');
  const [variety, setVariety] = useState('Waigaon');
  const [customVariety, setCustomVariety] = useState('');
  const [gradeMr, setGradeMr] = useState('सुपर बोल्ड · सिंगल पॉलिश');
  const [gradeHi, setGradeHi] = useState('सुपर बोल्ड · सिंगल पॉलिश');
  const [gradeEn, setGradeEn] = useState('Super Bold · Single Polished');
  const [curcuminPct, setCurcuminPct] = useState('5.8% – 6.2%');
  const [moisturePct, setMoisturePct] = useState('8.5%');
  const [origin, setOrigin] = useState('Hingoli, Maharashtra');
  const [productCode, setProductCode] = useState(() => makeProductCode('Waigaon'));
  const [codeManuallyEdited, setCodeManuallyEdited] = useState(false);

  // 2. PRICE & STOCK
  const [rateInr, setRateInr] = useState('16500');
  const [unit, setUnit] = useState<'Quintal' | 'Kg' | 'Tonne'>('Quintal');
  const [minOrderKg, setMinOrderKg] = useState('100');
  const [stockStatus, setStockStatus] = useState<'In Stock' | 'Limited Stock' | 'Seasonal Pre-Order' | 'Out of Stock'>('In Stock');
  const [packagingMr, setPackagingMr] = useState('२५ किलो / ५० किलो जूट व पीपी बारदान');
  const [packagingHi, setPackagingHi] = useState('25 किलो / 50 किलो जूट और पीपी बैग');
  const [packagingEn, setPackagingEn] = useState('25 kg / 50 kg PP / Jute Bag');

  // 3. IMAGES & VIDEO
  const [images, setImages] = useState<ImageSlotItem[]>([]);
  const [watermarkOnUpload, setWatermarkOnUpload] = useState(true);
  const [dropActive, setDropActive] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [expandedAltId, setExpandedAltId] = useState<string | null>(null);
  const [uploadErrorBanner, setUploadErrorBanner] = useState('');

  const [videoMode, setVideoMode] = useState<'youtube' | 'mp4'>('youtube');
  const [videoUrl, setVideoUrl] = useState('');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoProgress, setVideoProgress] = useState(0);
  const [videoStatus, setVideoStatus] = useState<'idle' | 'uploading' | 'ready' | 'failed'>('idle');
  const [videoError, setVideoError] = useState('');

  // Crop & Rotate Modal state
  const [cropSlotId, setCropSlotId] = useState<string | null>(null);
  const [cropRotation, setCropRotation] = useState<0 | 90 | 180 | 270>(0);
  const [cropRect, setCropRect] = useState<ImageCropRect>({ x: 0, y: 0, w: 1, h: 1 });
  const [cropPreviewUrl, setCropPreviewUrl] = useState('');

  // Media Library Picker Modal
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryTargetMode, setLibraryTargetMode] = useState<'cover' | 'gallery'>('gallery');
  const [libraryItems, setLibraryItems] = useState<MediaItem[]>([]);
  const [librarySearch, setLibrarySearch] = useState('');
  const [libraryLoading, setLibraryLoading] = useState(false);

  // 4. SEO
  const [slug, setSlug] = useState('');
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [seoLangTab, setSeoLangTab] = useState<'mr' | 'hi' | 'en'>('en');
  const [seoTitleMr, setSeoTitleMr] = useState('');
  const [seoTitleHi, setSeoTitleHi] = useState('');
  const [seoTitleEn, setSeoTitleEn] = useState('');
  const [seoDescMr, setSeoDescMr] = useState('');
  const [seoDescHi, setSeoDescHi] = useState('');
  const [seoDescEn, setSeoDescEn] = useState('');
  const [seoKeywordsMr, setSeoKeywordsMr] = useState('');
  const [seoKeywordsHi, setSeoKeywordsHi] = useState('');
  const [seoKeywordsEn, setSeoKeywordsEn] = useState('');

  // 5. VISIBILITY
  const [status, setStatus] = useState<'draft' | 'published'>('published');
  const [isVisible, setIsVisible] = useState(true);
  const [scheduledPublishAt, setScheduledPublishAt] = useState('');
  const [isFeatured, setIsFeatured] = useState(true);

  // FORM STATE / VALIDATION / PREVIEW / SUCCESS
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [unsavedConfirmOpen, setUnsavedConfirmOpen] = useState(false);
  const [savedResult, setSavedResult] = useState<{
    id: number;
    slug: string;
    product_code: string;
    status: 'draft' | 'published';
    scheduled?: string;
    title_en: string;
  } | null>(null);

  const mainFileRef = useRef<HTMLInputElement>(null);
  const mainCamRef = useRef<HTMLInputElement>(null);
  const galleryFileRef = useRef<HTMLInputElement>(null);
  const galleryCamRef = useRef<HTMLInputElement>(null);
  const mp4Ref = useRef<HTMLInputElement>(null);

  const effectiveCategory = category === '__custom__' ? customCategory.trim() : category;
  const effectiveVariety = variety === '__custom__' ? customVariety.trim() : variety;

  const isDirty = useMemo(() => {
    if (savedResult) return false;
    return Boolean(
      titleMr.trim() ||
        titleHi.trim() ||
        titleEn.trim() ||
        shortDescEn.trim() ||
        descEn.trim() ||
        images.length > 0 ||
        videoUrl.trim()
    );
  }, [savedResult, titleMr, titleHi, titleEn, shortDescEn, descEn, images.length, videoUrl]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!isDirty) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    if (!slugManuallyEdited) {
      setSlug(slugifyText(titleEn || titleMr));
    }
  }, [titleEn, titleMr, slugManuallyEdited]);

  useEffect(() => {
    if (!codeManuallyEdited && effectiveVariety) {
      const randPart = productCode.split('-').pop() || '101';
      const prefix = effectiveVariety.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 3) || 'TRM';
      setProductCode(`MA-${prefix}-${randPart}`);
    }
  }, [effectiveVariety, codeManuallyEdited]);

  // Process & upload one image slot
  const runImageUpload = async (
    localId: string,
    file: File,
    opts?: { rotation?: 0 | 90 | 180 | 270; crop?: ImageCropRect; watermark?: boolean }
  ) => {
    setImages((prev) =>
      prev.map((img) =>
        img.localId === localId ? { ...img, status: 'uploading', progress: 12, errorMsg: undefined } : img
      )
    );
    try {
      const processed = await processImageForUpload(file, {
        minWidth: 800,
        minHeight: 800,
        maxWidth: 1400,
        quality: 0.85,
        rotation: opts?.rotation ?? 0,
        crop: opts?.crop ?? { x: 0, y: 0, w: 1, h: 1 },
        watermark: opts?.watermark ?? watermarkOnUpload,
        logoUrl: business.logo_url,
      });

      setImages((prev) =>
        prev.map((img) =>
          img.localId === localId
            ? {
                ...img,
                previewUrl: processed.mediumDataUrl || processed.dataUrl,
                width: processed.width,
                height: processed.height,
                progress: 40,
              }
            : img
        )
      );

      const seoBase = slug || titleEn || file.name.replace(/\.[^.]+$/, '') || 'mauli-agro-turmeric';
      const uploadRes = await uploadMediaWithProgress(
        {
          dataUrl: processed.dataUrl,
          thumbDataUrl: processed.thumbDataUrl,
          mediumDataUrl: processed.mediumDataUrl,
          largeDataUrl: processed.largeDataUrl,
          filename: file.name,
          seoFilename: seoBase,
          category: 'Premium Products',
          tags: [effectiveVariety, effectiveCategory, 'turmeric'].filter(Boolean).join(', '),
          width: processed.width,
          height: processed.height,
          watermarked: opts?.watermark ?? watermarkOnUpload,
          title_mr: titleMr || file.name,
          title_hi: titleHi || titleEn || file.name,
          title_en: titleEn || file.name,
          alt_mr: `${titleMr || effectiveVariety} - माऊली अ‍ॅग्रो`,
          alt_hi: `${titleHi || effectiveVariety} - माउली एग्रो`,
          alt_en: `${titleEn || effectiveVariety} wholesale turmeric - Mauli Agro`,
        },
        token,
        (netPct) => {
          const scaled = 40 + Math.round((netPct / 100) * 60);
          setImages((prev) => prev.map((img) => (img.localId === localId ? { ...img, progress: scaled } : img)));
        }
      );

      const item = uploadRes.item as Record<string, unknown>;
      const remoteUrl = String(item?.url || '');
      if (!remoteUrl) {
        throw new Error('Server did not return an uploaded image URL.');
      }

      setImages((prev) =>
        prev.map((img) =>
          img.localId === localId
            ? {
                ...img,
                remoteUrl,
                previewUrl: remoteUrl,
                progress: 100,
                status: 'ready',
                errorMsg: undefined,
              }
            : img
        )
      );
    } catch (err) {
      const msg = (err as Error).message || 'Image upload failed.';
      setUploadErrorBanner(msg);
      setImages((prev) =>
        prev.map((img) =>
          img.localId === localId ? { ...img, status: 'failed', progress: 0, errorMsg: msg } : img
        )
      );
    }
  };

  const enqueueImageFiles = (files: FileList | File[], insertAsMain = false) => {
    setUploadErrorBanner('');
    const fileArr = Array.from(files);
    if (!fileArr.length) return;

    const maxAllowed = 9;
    const availableSlots = maxAllowed - images.length;
    if (availableSlots <= 0 && !insertAsMain) {
      setUploadErrorBanner('Maximum 9 images reached (1 Main + 8 Gallery). Remove an image to add another.');
      return;
    }

    const toProcess = insertAsMain ? fileArr.slice(0, 1) : fileArr.slice(0, availableSlots);
    if (!insertAsMain && fileArr.length > availableSlots) {
      setUploadErrorBanner(`Only ${availableSlots} image slot(s) remaining (max 1 Main + 8 Gallery images).`);
    }

    const newSlots: ImageSlotItem[] = toProcess.map((file, idx) => {
      const localId = `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${idx}`;
      const quickErr = validateClientMediaFile(file);
      const blobPreview = URL.createObjectURL(file);
      return {
        localId,
        file,
        previewUrl: blobPreview,
        remoteUrl: '',
        progress: quickErr ? 0 : 8,
        status: quickErr ? 'failed' : 'uploading',
        errorMsg: quickErr || undefined,
        rotation: 0,
        crop: { x: 0, y: 0, w: 1, h: 1 },
        title_mr: titleMr || '',
        title_hi: titleHi || '',
        title_en: titleEn || file.name.replace(/\.[^.]+$/, ''),
        alt_mr: titleMr ? `${titleMr} - माऊली अ‍ॅग्रो` : '',
        alt_hi: titleHi ? `${titleHi} - माउली एग्रो` : '',
        alt_en: titleEn ? `${titleEn} - Mauli Agro` : '',
      };
    });

    setImages((prev) => {
      if (insertAsMain && prev.length > 0) {
        const replaced = [newSlots[0], ...prev.slice(1)].slice(0, 9);
        return replaced;
      }
      return [...prev, ...newSlots].slice(0, 9);
    });

    for (const slot of newSlots) {
      if (slot.status !== 'failed' && slot.file) {
        void runImageUpload(slot.localId, slot.file, { rotation: 0, crop: slot.crop, watermark: watermarkOnUpload });
      } else if (slot.errorMsg) {
        setUploadErrorBanner(slot.errorMsg);
      }
    }
  };

  const retrySlotUpload = (slot: ImageSlotItem) => {
    setUploadErrorBanner('');
    if (!slot.file) {
      setImages((prev) => prev.filter((x) => x.localId !== slot.localId));
      return;
    }
    void runImageUpload(slot.localId, slot.file, {
      rotation: slot.rotation,
      crop: slot.crop,
      watermark: watermarkOnUpload,
    });
  };

  const openMediaLibraryPicker = async (mode: 'cover' | 'gallery') => {
    setLibraryTargetMode(mode);
    setLibraryOpen(true);
    setLibraryLoading(true);
    try {
      const res = await apiFetch<{ items: MediaItem[] }>('/api/admin/media');
      setLibraryItems(res.items.filter((m) => !m.mime_type?.startsWith('video/')));
    } catch {
      setLibraryItems([]);
    } finally {
      setLibraryLoading(false);
    }
  };

  const pickFromLibrary = (item: MediaItem) => {
    setUploadErrorBanner('');
    if (images.some((x) => x.remoteUrl === item.url)) {
      if (libraryTargetMode === 'cover') {
        setAsCoverByUrl(item.url);
      }
      setLibraryOpen(false);
      return;
    }

    const slot: ImageSlotItem = {
      localId: `lib-${item.id}-${Date.now()}`,
      previewUrl: item.url,
      remoteUrl: item.url,
      progress: 100,
      status: 'ready',
      width: item.width,
      height: item.height,
      rotation: 0,
      crop: { x: 0, y: 0, w: 1, h: 1 },
      title_mr: item.title_mr || titleMr,
      title_hi: item.title_hi || titleHi,
      title_en: item.title_en || titleEn || item.filename,
      alt_mr: item.alt_mr || item.title_mr || titleMr,
      alt_hi: item.alt_hi || item.title_hi || titleHi,
      alt_en: item.alt_en || item.title_en || titleEn,
    };

    setImages((prev) => {
      if (libraryTargetMode === 'cover') {
        if (prev.length === 0) return [slot];
        return [slot, ...prev].slice(0, 9);
      }
      if (prev.length >= 9) {
        setUploadErrorBanner('Maximum 9 images reached (1 Main + 8 Gallery).');
        return prev;
      }
      return [...prev, slot];
    });
    setLibraryOpen(false);
  };

  const setAsCover = (idx: number) => {
    if (idx === 0 || idx >= images.length) return;
    setImages((prev) => {
      const next = [...prev];
      const [chosen] = next.splice(idx, 1);
      return [chosen, ...next];
    });
  };

  const setAsCoverByUrl = (url: string) => {
    setImages((prev) => {
      const idx = prev.findIndex((x) => x.remoteUrl === url);
      if (idx <= 0) return prev;
      const next = [...prev];
      const [chosen] = next.splice(idx, 1);
      return [chosen, ...next];
    });
  };

  const openCropStudio = (slot: ImageSlotItem) => {
    setCropSlotId(slot.localId);
    setCropRotation(slot.rotation);
    setCropRect(slot.crop);
    setCropPreviewUrl(slot.previewUrl);
  };

  const applyCropAndRotate = async () => {
    const target = images.find((x) => x.localId === cropSlotId);
    if (!target) return;
    setImages((prev) =>
      prev.map((x) => (x.localId === target.localId ? { ...x, rotation: cropRotation, crop: cropRect } : x))
    );
    setCropSlotId(null);

    if (target.file) {
      await runImageUpload(target.localId, target.file, {
        rotation: cropRotation,
        crop: cropRect,
        watermark: watermarkOnUpload,
      });
    } else if (target.remoteUrl) {
      // Re-process existing image URL through canvas when rotated/cropped
      try {
        const resp = await fetch(target.remoteUrl);
        const blob = await resp.blob();
        const syntheticFile = new File([blob], 'edited-turmeric-photo.webp', { type: blob.type || 'image/webp' });
        await runImageUpload(target.localId, syntheticFile, {
          rotation: cropRotation,
          crop: cropRect,
          watermark: watermarkOnUpload,
        });
      } catch {
        setUploadErrorBanner('Unable to re-process library photo; try uploading local file for crop.');
      }
    }
  };

  const handleVideoFileUpload = async (file: File) => {
    setVideoError('');
    const err = validateClientMediaFile(file);
    if (err || (!file.type.includes('mp4') && !file.name.toLowerCase().endsWith('.mp4'))) {
      setVideoError(err || 'Only MP4 video files (max 10 MB) are supported.');
      setVideoStatus('failed');
      return;
    }
    setVideoFile(file);
    setVideoStatus('uploading');
    setVideoProgress(15);
    try {
      const processed = await processImageForUpload(file);
      setVideoProgress(45);
      const res = await uploadMediaWithProgress(
        {
          dataUrl: processed.dataUrl,
          filename: file.name,
          seoFilename: `${slug || 'turmeric'}-video`,
          category: 'Premium Products',
          title_en: `${titleEn || 'Turmeric'} Video`,
        },
        token,
        (pct) => setVideoProgress(45 + Math.round((pct / 100) * 55))
      );
      const url = String((res.item as Record<string, unknown>)?.url || '');
      if (!url) throw new Error('Video upload returned empty URL.');
      setVideoUrl(url);
      setVideoProgress(100);
      setVideoStatus('ready');
    } catch (e) {
      setVideoError((e as Error).message || 'MP4 upload failed. Retry.');
      setVideoStatus('failed');
    }
  };

  const validateForSubmit = (targetStatus: 'draft' | 'published'): string | null => {
    if (images.some((img) => img.status === 'uploading') || videoStatus === 'uploading') {
      return 'Please wait for active file uploads to complete before saving.';
    }
    if (images.some((img) => img.status === 'failed')) {
      return 'One or more image uploads failed. Click "Retry Upload" or remove the failed image before saving.';
    }
    if (targetStatus === 'draft') {
      if (!titleEn.trim() && !titleMr.trim()) {
        return 'Enter at least an English or Marathi product title to save as a draft.';
      }
      return null;
    }

    // Strict Publish Validation (Section 18B)
    if (!titleEn.trim() || !titleMr.trim()) {
      return 'To publish a product, both English and Marathi titles are required.';
    }
    if (!effectiveCategory) {
      return 'Please select or enter a product category before publishing.';
    }
    const numRate = Number(rateInr);
    if (!Number.isFinite(numRate) || numRate <= 0) {
      return "Please enter a valid positive rate in ₹ for Today's Rate before publishing.";
    }
    const readyMain = images.find((x) => x.status === 'ready' && x.remoteUrl);
    if (!readyMain) {
      return 'Please upload or select at least 1 Main Product Image (min 800×800 px) before publishing.';
    }
    return null;
  };

  const handleSave = async (targetStatus: 'draft' | 'published') => {
    setFormError('');
    const err = validateForSubmit(targetStatus);
    if (err) {
      setFormError(err);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const readyImages = images.filter((x) => x.status === 'ready' && x.remoteUrl);
    const mainImg = readyImages[0]?.remoteUrl || '';
    const galleryPayload: ProductGalleryPhoto[] = readyImages.slice(1, 9).map((img) => ({
      url: img.remoteUrl,
      title_mr: img.title_mr || titleMr,
      title_hi: img.title_hi || titleHi,
      title_en: img.title_en || titleEn,
      alt_mr: img.alt_mr || img.title_mr || titleMr,
      alt_hi: img.alt_hi || img.title_hi || titleHi,
      alt_en: img.alt_en || img.title_en || titleEn,
    }));

    setSubmitting(true);
    try {
      const res = await apiFetch<{
        id: number;
        slug: string;
        product_code: string;
        status: 'draft' | 'published';
      }>('/api/admin/products', {
        method: 'POST',
        body: JSON.stringify({
          title_mr: titleMr.trim() || titleEn.trim(),
          title_hi: titleHi.trim() || titleEn.trim() || titleMr.trim(),
          title_en: titleEn.trim() || titleMr.trim(),
          short_desc_mr: shortDescMr.trim(),
          short_desc_hi: shortDescHi.trim(),
          short_desc_en: shortDescEn.trim(),
          desc_mr: descMr.trim() || shortDescMr.trim() || titleMr.trim(),
          desc_hi: descHi.trim() || shortDescHi.trim() || titleHi.trim(),
          desc_en: descEn.trim() || shortDescEn.trim() || titleEn.trim(),
          category: effectiveCategory || 'Polished Fingers',
          variety: effectiveVariety || 'Waigaon',
          grade_mr: gradeMr.trim(),
          grade_hi: gradeHi.trim(),
          grade_en: gradeEn.trim(),
          product_code: productCode.trim(),
          curcumin_pct: curcuminPct.trim(),
          moisture_pct: moisturePct.trim(),
          origin: origin.trim(),
          rate_inr: Number(rateInr) || 0,
          unit,
          min_order_kg: Number(minOrderKg) || 100,
          stock_status: stockStatus,
          packaging_mr: packagingMr.trim(),
          packaging_hi: packagingHi.trim(),
          packaging_en: packagingEn.trim(),
          image_url: mainImg,
          gallery_images: galleryPayload,
          uploaded_media_urls: readyImages.map((x) => x.remoteUrl),
          video_url: videoUrl.trim(),
          slug: slug.trim() || slugifyText(titleEn || titleMr),
          seo_title_mr: seoTitleMr.trim() || titleMr.trim(),
          seo_title_hi: seoTitleHi.trim() || titleHi.trim(),
          seo_title_en: seoTitleEn.trim() || titleEn.trim(),
          seo_desc_mr: seoDescMr.trim() || shortDescMr.trim(),
          seo_desc_hi: seoDescHi.trim() || shortDescHi.trim(),
          seo_desc_en: seoDescEn.trim() || shortDescEn.trim(),
          seo_keywords_mr: seoKeywordsMr.trim(),
          seo_keywords_hi: seoKeywordsHi.trim(),
          seo_keywords_en: seoKeywordsEn.trim(),
          status: targetStatus,
          is_visible: isVisible ? 1 : 0,
          is_featured: isFeatured ? 1 : 0,
          scheduled_publish_at: scheduledPublishAt ? scheduledPublishAt : null,
        }),
      });

      setStatus(res.status);
      setSavedResult({
        id: res.id,
        slug: res.slug,
        product_code: res.product_code,
        status: res.status,
        scheduled: scheduledPublishAt || undefined,
        title_en: titleEn.trim() || titleMr.trim(),
      });
      onSaved({ id: res.id, slug: res.slug, status: res.status, title_en: titleEn.trim() || titleMr.trim() });
    } catch (e) {
      setFormError((e as Error).message || 'Failed to save product.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSubmitting(false);
    }
  };

  const resetForAnother = () => {
    setTitleMr('');
    setTitleHi('');
    setTitleEn('');
    setShortDescMr('');
    setShortDescHi('');
    setShortDescEn('');
    setDescMr('');
    setDescHi('');
    setDescEn('');
    setProductCode(makeProductCode(effectiveVariety));
    setCodeManuallyEdited(false);
    setRateInr('16500');
    setImages([]);
    setVideoUrl('');
    setVideoFile(null);
    setVideoStatus('idle');
    setSlug('');
    setSlugManuallyEdited(false);
    setSeoTitleMr('');
    setSeoTitleHi('');
    setSeoTitleEn('');
    setSeoDescMr('');
    setSeoDescHi('');
    setSeoDescEn('');
    setSeoKeywordsMr('');
    setSeoKeywordsHi('');
    setSeoKeywordsEn('');
    setScheduledPublishAt('');
    setStatus('published');
    setIsVisible(true);
    setIsFeatured(true);
    setFormError('');
    setUploadErrorBanner('');
    setSavedResult(null);
  };

  const attemptCancel = () => {
    if (isDirty) {
      setUnsavedConfirmOpen(true);
    } else {
      onCancel();
    }
  };

  // Post-save success screen (Section 18C)
  if (savedResult) {
    const isLiveNow = savedResult.status === 'published' && isVisible && !savedResult.scheduled;
    return (
      <div className="rounded-2xl border border-[#2E7D32]/30 bg-white p-8 text-center space-y-5">
        <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#2E7D32]/10 text-[#2E7D32]">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <div className="space-y-1.5">
          <div className="font-mono-num text-xs font-semibold uppercase tracking-wider text-[#2E7D32]">
            {savedResult.product_code} · {savedResult.status === 'draft' ? 'SAVED AS DRAFT' : savedResult.scheduled ? 'SCHEDULED' : 'PUBLISHED LIVE'}
          </div>
          <h3 className="font-display text-2xl font-bold text-[#3E2723]">{savedResult.title_en}</h3>
          <p className="mx-auto max-w-xl text-sm text-[#5D4037]">
            {savedResult.status === 'draft'
              ? 'Product saved safely as a Draft. It stays hidden from customers until you publish it.'
              : savedResult.scheduled
              ? `Product scheduled for automatic release on ${savedResult.scheduled.replace('T', ' ')}.`
              : 'Published instantly across Home Page, Products Catalog, Live Search Index, Live Rates Board, Sitemap, and Google Product Schema.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {isLiveNow && (
            <button
              type="button"
              onClick={() => navigate(`/products/${savedResult.slug}`)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#2E7D32] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#236327] whitespace-nowrap cursor-pointer"
            >
              <ExternalLink className="h-4 w-4" />
              <span>View on Website</span>
            </button>
          )}
          <button
            type="button"
            onClick={resetForAnother}
            className="inline-flex items-center gap-2 rounded-lg bg-[#F4C430] px-5 py-2.5 text-xs font-semibold text-[#3E2723] hover:bg-[#EAA221] whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add Another Product</span>
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-2 rounded-lg border border-[#D7CCB8] bg-white px-5 py-2.5 text-xs font-semibold text-[#3E2723] hover:bg-[#FDFBF7] whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Product List</span>
          </button>
        </div>
      </div>
    );
  }

  const mainImageSlot = images[0] || null;
  const filteredLib = libraryItems.filter((m) => {
    if (!librarySearch.trim()) return true;
    const q = librarySearch.toLowerCase();
    return `${m.filename} ${m.title_en} ${m.title_mr} ${m.category} ${m.tags}`.toLowerCase().includes(q);
  });

  return (
    <div className="rounded-2xl border border-[#E6DEC8] bg-white shadow-xs">
      {/* Top Form Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EFE7D6] bg-[#FDFBF7] px-6 py-4 rounded-t-2xl">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={attemptCancel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7CCB8] bg-white px-3 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#EFE7D6] whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Product List</span>
          </button>
          <div>
            <h2 className="font-display text-xl font-bold text-[#3E2723]">Add New Turmeric Product</h2>
            <p className="text-xs text-[#6D4C41]">
              Complete all details, upload photos (min 800×800 px), configure SEO &amp; publish in one save.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {isDirty && (
            <span className="text-xs font-semibold text-[#B45309]">Unsaved changes</span>
          )}
          <span className="font-mono-num text-xs font-semibold text-[#5D4037]">Code: {productCode}</span>
        </div>
      </div>

      {formError && (
        <div className="mx-6 mt-5 flex items-start gap-2.5 rounded-xl border border-[#C62828]/30 bg-[#C62828]/5 px-4 py-3 text-xs font-medium text-[#C62828]">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{formError}</span>
        </div>
      )}

      <div className="divide-y divide-[#EFE7D6]">
        {/* ── SECTION 1: BASIC INFO ───────────────────────────────────────── */}
        <section className="p-6 space-y-5">
          <div className="flex items-baseline justify-between">
            <h3 className="font-display text-lg font-bold text-[#3E2723]">1. Basic Info</h3>
            <span className="text-xs text-[#6D4C41]">Titles &amp; descriptions in Marathi, Hindi &amp; English</span>
          </div>

          {/* Product Titles (MR / HI / EN) */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">
                Marathi Title (मराठी नाव) <span className="text-[#C62828]">*</span>
              </label>
              <input
                type="text"
                value={titleMr}
                onChange={(e) => setTitleMr(e.target.value)}
                placeholder="उदा. वायगाव हळद कांड्या (प्रीमियम)"
                className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-sm text-[#3E2723] focus:border-[#EAA221] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">Hindi Title (हिंदी नाम)</label>
              <input
                type="text"
                value={titleHi}
                onChange={(e) => setTitleHi(e.target.value)}
                placeholder="उदा. वायगांव हल्दी फिंगर (प्रीमियम)"
                className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-sm text-[#3E2723] focus:border-[#EAA221] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">
                English Title <span className="text-[#C62828]">*</span>
              </label>
              <input
                type="text"
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                placeholder="e.g. Waigaon Double Polished Fingers"
                className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-sm text-[#3E2723] focus:border-[#EAA221] focus:outline-none"
              />
            </div>
          </div>

          {/* Short Descriptions */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">Short Summary (MR)</label>
              <input
                type="text"
                value={shortDescMr}
                onChange={(e) => setShortDescMr(e.target.value)}
                placeholder="थोडक्‍यात वैशिष्ट्ये (१ ओळ)"
                className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs text-[#3E2723]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">Short Summary (HI)</label>
              <input
                type="text"
                value={shortDescHi}
                onChange={(e) => setShortDescHi(e.target.value)}
                placeholder="संक्षिप्त विवरण (1 पंक्ति)"
                className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs text-[#3E2723]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">Short Summary (EN)</label>
              <input
                type="text"
                value={shortDescEn}
                onChange={(e) => setShortDescEn(e.target.value)}
                placeholder="1-line summary shown on cards & search"
                className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs text-[#3E2723]"
              />
            </div>
          </div>

          {/* Full Descriptions */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">Full Description (MR)</label>
              <textarea
                rows={3}
                value={descMr}
                onChange={(e) => setDescMr(e.target.value)}
                placeholder="प्रक्रिया, सुगंध, रंग व उपयोगाची संपूर्ण माहिती..."
                className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs text-[#3E2723]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">Full Description (HI)</label>
              <textarea
                rows={3}
                value={descHi}
                onChange={(e) => setDescHi(e.target.value)}
                placeholder="प्रोसेसिंग, रंग, सुगंध और उपयोग का पूरा विवरण..."
                className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs text-[#3E2723]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">Full Description (EN)</label>
              <textarea
                rows={3}
                value={descEn}
                onChange={(e) => setDescEn(e.target.value)}
                placeholder="Detailed processing, aroma, curcumin richness & mill applications..."
                className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs text-[#3E2723]"
              />
            </div>
          </div>

          {/* Category, Variety, Product Code, Specs */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">
                Category <span className="text-[#C62828]">*</span>
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-[#D7CCB8] bg-white px-3 py-2 text-sm text-[#3E2723]"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
                <option value="__custom__">+ Custom Category</option>
              </select>
              {category === '__custom__' && (
                <input
                  type="text"
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  placeholder="Enter custom category"
                  className="mt-2 w-full rounded-lg border border-[#D7CCB8] px-3 py-1.5 text-xs"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">Variety</label>
              <select
                value={variety}
                onChange={(e) => setVariety(e.target.value)}
                className="w-full rounded-lg border border-[#D7CCB8] bg-white px-3 py-2 text-sm text-[#3E2723]"
              >
                {VARIETIES.map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
                <option value="__custom__">+ Custom Variety</option>
              </select>
              {variety === '__custom__' && (
                <input
                  type="text"
                  value={customVariety}
                  onChange={(e) => setCustomVariety(e.target.value)}
                  placeholder="Enter custom variety"
                  className="mt-2 w-full rounded-lg border border-[#D7CCB8] px-3 py-1.5 text-xs"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">Product Code (SKU)</label>
              <input
                type="text"
                value={productCode}
                onChange={(e) => {
                  setCodeManuallyEdited(true);
                  setProductCode(e.target.value);
                }}
                className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num text-sm text-[#3E2723]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">Origin</label>
              <input
                type="text"
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">Grade (MR)</label>
              <input type="text" value={gradeMr} onChange={(e) => setGradeMr(e.target.value)} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">Grade (HI)</label>
              <input type="text" value={gradeHi} onChange={(e) => setGradeHi(e.target.value)} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">Grade (EN)</label>
              <input type="text" value={gradeEn} onChange={(e) => setGradeEn(e.target.value)} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">Curcumin % (HPLC)</label>
              <input type="text" value={curcuminPct} onChange={(e) => setCurcuminPct(e.target.value)} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num text-xs" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">Moisture Max</label>
              <input type="text" value={moisturePct} onChange={(e) => setMoisturePct(e.target.value)} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num text-xs" />
            </div>
          </div>
        </section>

        {/* ── SECTION 2: PRICE & STOCK ────────────────────────────────────── */}
        <section className="p-6 space-y-5">
          <div className="flex items-baseline justify-between">
            <h3 className="font-display text-lg font-bold text-[#3E2723]">2. Price &amp; Stock</h3>
            <span className="text-xs text-[#6D4C41]">Synced automatically with Live Rates &amp; Quotation PDF</span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">
                Today&apos;s Rate (₹) <span className="text-[#C62828]">*</span>
              </label>
              <input
                type="number"
                min={1}
                step="any"
                value={rateInr}
                onChange={(e) => setRateInr(e.target.value)}
                className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num text-sm font-bold text-[#3E2723]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">Pricing Unit</label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as 'Quintal' | 'Kg' | 'Tonne')}
                className="w-full rounded-lg border border-[#D7CCB8] bg-white px-3 py-2 text-sm text-[#3E2723]"
              >
                <option value="Quintal">Per Quintal (100 kg)</option>
                <option value="Kg">Per Kg (1 kg)</option>
                <option value="Tonne">Per Tonne (1,000 kg)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">Min Order Qty (kg)</label>
              <input
                type="number"
                min={1}
                value={minOrderKg}
                onChange={(e) => setMinOrderKg(e.target.value)}
                className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num text-sm text-[#3E2723]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">Stock Status</label>
              <select
                value={stockStatus}
                onChange={(e) => setStockStatus(e.target.value as typeof stockStatus)}
                className="w-full rounded-lg border border-[#D7CCB8] bg-white px-3 py-2 text-sm text-[#3E2723]"
              >
                <option value="In Stock">In Stock</option>
                <option value="Limited Stock">Limited Stock</option>
                <option value="Seasonal Pre-Order">Seasonal Pre-Order</option>
                <option value="Out of Stock">Out of Stock</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[#5D4037]">Packaging Options (MR / HI / EN)</label>
              <div className="flex flex-wrap gap-1.5">
                {PACKAGING_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setPackagingMr(preset.mr);
                      setPackagingHi(preset.hi);
                      setPackagingEn(preset.en);
                    }}
                    className="rounded border border-[#E6DEC8] bg-[#FDFBF7] px-2.5 py-1 text-[11px] font-medium text-[#3E2723] hover:bg-[#EFE7D6] cursor-pointer"
                  >
                    + {preset.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <input type="text" value={packagingMr} onChange={(e) => setPackagingMr(e.target.value)} placeholder="Marathi Packaging" className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
              <input type="text" value={packagingHi} onChange={(e) => setPackagingHi(e.target.value)} placeholder="Hindi Packaging" className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
              <input type="text" value={packagingEn} onChange={(e) => setPackagingEn(e.target.value)} placeholder="English Packaging" className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs" />
            </div>
          </div>
        </section>

        {/* ── SECTION 3: IMAGE & VIDEO UPLOAD ─────────────────────────────── */}
        <section className="p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold text-[#3E2723]">
                3. Product Photos &amp; Video <span className="text-xs font-normal text-[#6D4C41]">(1 Main + up to 8 Gallery)</span>
              </h3>
              <p className="text-xs text-[#6D4C41]">
                JPG, PNG, WebP, HEIC · Max 10 MB · Min 800×800 px · Auto-WebP compression, EXIF phone rotation &amp; thumbnail/medium/large variants.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#3E2723] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={watermarkOnUpload}
                onChange={(e) => setWatermarkOnUpload(e.target.checked)}
                className="h-4 w-4 accent-[#2E7D32]"
              />
              <span>Add Mauli Agro Logo Watermark</span>
            </label>
          </div>

          {uploadErrorBanner && (
            <div className="flex items-start justify-between gap-3 rounded-xl border border-[#C62828]/30 bg-[#C62828]/5 px-4 py-3 text-xs text-[#C62828]">
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{uploadErrorBanner}</span>
              </div>
              <button type="button" onClick={() => setUploadErrorBanner('')} className="font-semibold cursor-pointer">
                ✕
              </button>
            </div>
          )}

          {/* Main Cover Uploader + Unified Drag-Drop Zone */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left: Main Cover Slot */}
            <div className="lg:col-span-5 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#5D4037]">
                <span>Main Cover Image <span className="text-[#C62828]">*</span></span>
                {mainImageSlot?.width ? (
                  <span className="font-mono-num text-[11px] text-[#2E7D32]">{mainImageSlot.width}×{mainImageSlot.height} px</span>
                ) : null}
              </div>

              {mainImageSlot ? (
                <div className="overflow-hidden rounded-xl border border-[#E6DEC8] bg-[#FAF6EE]">
                  <div className="relative aspect-[4/3]">
                    <img
                      src={mainImageSlot.previewUrl}
                      alt={mainImageSlot.alt_en || titleEn || 'Main product cover'}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute top-2.5 left-2.5 rounded bg-[#2E7D32] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                      Cover Photo
                    </span>
                    {mainImageSlot.status === 'uploading' && (
                      <div className="absolute inset-x-0 bottom-0 bg-black/65 px-3 py-2 text-white">
                        <div className="flex justify-between text-[11px] mb-1">
                          <span>Processing &amp; Uploading WebP...</span>
                          <span className="font-mono-num">{mainImageSlot.progress}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/30">
                          <div className="h-full bg-[#F4C430] transition-all" style={{ width: `${mainImageSlot.progress}%` }} />
                        </div>
                      </div>
                    )}
                  </div>
                  {mainImageSlot.status === 'failed' && (
                    <div className="bg-[#C62828]/10 px-3 py-2 text-xs text-[#C62828] flex items-center justify-between gap-2">
                      <span className="truncate">{mainImageSlot.errorMsg}</span>
                      <button
                        type="button"
                        onClick={() => retrySlotUpload(mainImageSlot)}
                        className="inline-flex items-center gap-1 rounded bg-[#C62828] px-2.5 py-1 text-[11px] font-semibold text-white whitespace-nowrap cursor-pointer"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>Retry Upload</span>
                      </button>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6DEC8] bg-white px-3 py-2 text-xs">
                    <button
                      type="button"
                      onClick={() => openCropStudio(mainImageSlot)}
                      className="inline-flex items-center gap-1 font-semibold text-[#3E2723] hover:text-[#2E7D32] cursor-pointer"
                    >
                      <Crop className="h-3.5 w-3.5" />
                      <span>Crop / Rotate</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedAltId(expandedAltId === mainImageSlot.localId ? null : mainImageSlot.localId)}
                      className="font-semibold text-[#5D4037] hover:underline cursor-pointer"
                    >
                      {expandedAltId === mainImageSlot.localId ? 'Hide Alt/Title' : 'SEO Alt & Title (MR/HI/EN)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((x) => x.localId !== mainImageSlot.localId))}
                      className="text-[#C62828] hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDropActive(true);
                  }}
                  onDragLeave={() => setDropActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDropActive(false);
                    if (e.dataTransfer.files?.length) enqueueImageFiles(e.dataTransfer.files, false);
                  }}
                  className={`flex aspect-[4/3] flex-col items-center justify-center rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
                    dropActive ? 'border-[#2E7D32] bg-[#2E7D32]/5' : 'border-[#D7CCB8] bg-[#FDFBF7]'
                  }`}
                >
                  <UploadCloud className="h-8 w-8 text-[#EAA221] mb-2" />
                  <p className="text-xs font-semibold text-[#3E2723]">Drag &amp; drop main product photo here</p>
                  <p className="mt-1 text-[11px] text-[#6D4C41]">Minimum 800×800 px · Max 10 MB</p>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <input
                  ref={mainFileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) enqueueImageFiles(e.target.files, true);
                    e.target.value = '';
                  }}
                />
                <input
                  ref={mainCamRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) enqueueImageFiles(e.target.files, true);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => mainFileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#3E2723] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2A1A17] whitespace-nowrap cursor-pointer"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>Choose Cover File</span>
                </button>
                <button
                  type="button"
                  onClick={() => mainCamRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7CCB8] bg-white px-3 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#FDFBF7] whitespace-nowrap cursor-pointer"
                >
                  <Camera className="h-3.5 w-3.5 text-[#2E7D32]" />
                  <span>Phone Camera</span>
                </button>
                <button
                  type="button"
                  onClick={() => openMediaLibraryPicker('cover')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-3 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#EFE7D6] whitespace-nowrap cursor-pointer"
                >
                  <Images className="h-3.5 w-3.5 text-[#EAA221]" />
                  <span>From Media Library</span>
                </button>
              </div>
            </div>

            {/* Right: Gallery Strip (up to 8 extra images, drag to reorder, Set as Cover) */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#5D4037]">
                  Gallery Images ({Math.max(0, images.length - 1)} / 8 extra) — Drag to reorder
                </span>
                <div className="flex flex-wrap gap-2">
                  <input
                    ref={galleryFileRef}
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.length) enqueueImageFiles(e.target.files, false);
                      e.target.value = '';
                    }}
                  />
                  <input
                    ref={galleryCamRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.length) enqueueImageFiles(e.target.files, false);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => galleryFileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7CCB8] bg-white px-3 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#FDFBF7] whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Gallery Files</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => galleryCamRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7CCB8] bg-white px-3 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#FDFBF7] whitespace-nowrap cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5 text-[#2E7D32]" />
                    <span>Camera</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openMediaLibraryPicker('gallery')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-3 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#EFE7D6] whitespace-nowrap cursor-pointer"
                  >
                    <Images className="h-3.5 w-3.5 text-[#EAA221]" />
                    <span>Select from Media Library</span>
                  </button>
                </div>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropActive(true);
                }}
                onDragLeave={() => setDropActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDropActive(false);
                  if (e.dataTransfer.files?.length) enqueueImageFiles(e.dataTransfer.files, false);
                }}
                className={`min-h-[220px] rounded-xl border-2 border-dashed p-3 transition-colors ${
                  dropActive ? 'border-[#2E7D32] bg-[#2E7D32]/5' : 'border-[#E6DEC8] bg-[#FDFBF7]'
                }`}
              >
                {images.length === 0 ? (
                  <div className="flex h-48 flex-col items-center justify-center text-center text-xs text-[#6D4C41]">
                    <Images className="h-7 w-7 text-[#D7CCB8] mb-2" />
                    <p className="font-medium text-[#3E2723]">Drop up to 9 photos here (1 Cover + 8 Gallery)</p>
                    <p className="mt-1">Every photo can be cropped, rotated, reordered, and tagged in MR / HI / EN.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {images.map((slot, idx) => (
                      <div
                        key={slot.localId}
                        draggable
                        onDragStart={() => setDragIdx(idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.stopPropagation();
                          if (dragIdx === null || dragIdx === idx) return;
                          setImages((prev) => {
                            const next = [...prev];
                            const [moved] = next.splice(dragIdx, 1);
                            next.splice(idx, 0, moved);
                            return next;
                          });
                          setDragIdx(null);
                        }}
                        onDragEnd={() => setDragIdx(null)}
                        className={`rounded-xl border bg-white p-2.5 transition-opacity cursor-grab ${
                          dragIdx === idx ? 'border-[#2E7D32] opacity-60' : idx === 0 ? 'border-[#2E7D32]/60' : 'border-[#E6DEC8]'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <GripVertical className="h-4 w-4 text-[#8D7B68] shrink-0 mt-1" />
                          <img
                            src={slot.previewUrl}
                            alt={slot.alt_en || `Product photo ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="h-16 w-16 rounded-lg border border-[#E6DEC8] object-cover shrink-0"
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[11px] font-bold text-[#3E2723]">
                                {idx === 0 ? 'Cover Image' : `Gallery #${idx}`}
                              </span>
                              {slot.width ? (
                                <span className="font-mono-num text-[10px] text-[#6D4C41]">{slot.width}×{slot.height}</span>
                              ) : null}
                            </div>

                            {slot.status === 'uploading' && (
                              <div className="space-y-1">
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFE7D6]">
                                  <div className="h-full bg-[#2E7D32] transition-all" style={{ width: `${slot.progress}%` }} />
                                </div>
                                <div className="font-mono-num text-[10px] text-[#5D4037]">Uploading {slot.progress}%</div>
                              </div>
                            )}

                            {slot.status === 'failed' && (
                              <div className="space-y-1">
                                <p className="text-[10px] text-[#C62828] line-clamp-2">{slot.errorMsg}</p>
                                <button
                                  type="button"
                                  onClick={() => retrySlotUpload(slot)}
                                  className="inline-flex items-center gap-1 rounded bg-[#C62828] px-2 py-0.5 text-[10px] font-semibold text-white cursor-pointer"
                                >
                                  <RefreshCw className="h-3 w-3" />
                                  <span>Retry Upload</span>
                                </button>
                              </div>
                            )}

                            {slot.status === 'ready' && (
                              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                {idx > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setAsCover(idx)}
                                    className="rounded border border-[#2E7D32]/40 bg-[#2E7D32]/5 px-1.5 py-0.5 text-[10px] font-semibold text-[#2E7D32] hover:bg-[#2E7D32] hover:text-white cursor-pointer"
                                  >
                                    Set as Cover
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openCropStudio(slot)}
                                  className="rounded border border-[#D7CCB8] px-1.5 py-0.5 text-[10px] font-semibold text-[#3E2723] cursor-pointer"
                                >
                                  Crop/Rotate
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setExpandedAltId(expandedAltId === slot.localId ? null : slot.localId)}
                                  className="rounded border border-[#D7CCB8] px-1.5 py-0.5 text-[10px] font-semibold text-[#5D4037] cursor-pointer"
                                >
                                  Alt/Title
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setImages((prev) => prev.filter((x) => x.localId !== slot.localId))}
                                  aria-label="Remove image"
                                  className="ml-auto text-[#C62828] p-0.5 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Inline Alt Text & Image Title in MR / HI / EN */}
                        {expandedAltId === slot.localId && (
                          <div className="mt-2.5 border-t border-[#EFE7D6] pt-2.5 grid grid-cols-1 gap-1.5 text-[11px]">
                            <input
                              type="text"
                              value={slot.title_mr}
                              onChange={(e) =>
                                setImages((prev) =>
                                  prev.map((x) => (x.localId === slot.localId ? { ...x, title_mr: e.target.value } : x))
                                )
                              }
                              placeholder="Image Title (MR)"
                              className="rounded border border-[#D7CCB8] px-2 py-1"
                            />
                            <input
                              type="text"
                              value={slot.title_hi}
                              onChange={(e) =>
                                setImages((prev) =>
                                  prev.map((x) => (x.localId === slot.localId ? { ...x, title_hi: e.target.value } : x))
                                )
                              }
                              placeholder="Image Title (HI)"
                              className="rounded border border-[#D7CCB8] px-2 py-1"
                            />
                            <input
                              type="text"
                              value={slot.title_en}
                              onChange={(e) =>
                                setImages((prev) =>
                                  prev.map((x) => (x.localId === slot.localId ? { ...x, title_en: e.target.value } : x))
                                )
                              }
                              placeholder="Image Title (EN)"
                              className="rounded border border-[#D7CCB8] px-2 py-1"
                            />
                            <input
                              type="text"
                              value={slot.alt_mr}
                              onChange={(e) =>
                                setImages((prev) =>
                                  prev.map((x) => (x.localId === slot.localId ? { ...x, alt_mr: e.target.value } : x))
                                )
                              }
                              placeholder="SEO Alt Text (MR)"
                              className="rounded border border-[#D7CCB8] px-2 py-1"
                            />
                            <input
                              type="text"
                              value={slot.alt_hi}
                              onChange={(e) =>
                                setImages((prev) =>
                                  prev.map((x) => (x.localId === slot.localId ? { ...x, alt_hi: e.target.value } : x))
                                )
                              }
                              placeholder="SEO Alt Text (HI)"
                              className="rounded border border-[#D7CCB8] px-2 py-1"
                            />
                            <input
                              type="text"
                              value={slot.alt_en}
                              onChange={(e) =>
                                setImages((prev) =>
                                  prev.map((x) => (x.localId === slot.localId ? { ...x, alt_en: e.target.value } : x))
                                )
                              }
                              placeholder="SEO Alt Text (EN)"
                              className="rounded border border-[#D7CCB8] px-2 py-1"
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Optional Product Video (MP4 or YouTube URL) */}
          <div className="border-t border-[#EFE7D6] pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#5D4037]">
                <Film className="h-4 w-4 text-[#2E7D32]" />
                <span>Optional Product Processing / Farm Video</span>
              </div>
              <div className="inline-flex rounded-lg border border-[#E6DEC8] bg-[#FDFBF7] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setVideoMode('youtube')}
                  className={`rounded-md px-3 py-1 font-semibold cursor-pointer ${
                    videoMode === 'youtube' ? 'bg-[#3E2723] text-white' : 'text-[#5D4037]'
                  }`}
                >
                  YouTube Link
                </button>
                <button
                  type="button"
                  onClick={() => setVideoMode('mp4')}
                  className={`rounded-md px-3 py-1 font-semibold cursor-pointer ${
                    videoMode === 'mp4' ? 'bg-[#3E2723] text-white' : 'text-[#5D4037]'
                  }`}
                >
                  Upload MP4 (Max 10 MB)
                </button>
              </div>
            </div>

            {videoMode === 'youtube' ? (
              <input
                type="url"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=... (optional)"
                className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs text-[#3E2723]"
              />
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <input
                  ref={mp4Ref}
                  type="file"
                  accept="video/mp4"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleVideoFileUpload(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => mp4Ref.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-3.5 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#EFE7D6] cursor-pointer"
                >
                  <Film className="h-3.5 w-3.5 text-[#2E7D32]" />
                  <span>{videoStatus === 'uploading' ? `Uploading ${videoProgress}%...` : 'Choose MP4 File'}</span>
                </button>
                {videoStatus === 'ready' && videoUrl && (
                  <span className="font-mono-num text-xs text-[#2E7D32] font-semibold">Ready: {videoUrl}</span>
                )}
                {videoStatus === 'failed' && (
                  <div className="flex items-center gap-2 text-xs text-[#C62828]">
                    <span>{videoError}</span>
                    {videoFile && (
                      <button
                        type="button"
                        onClick={() => void handleVideoFileUpload(videoFile)}
                        className="rounded bg-[#C62828] px-2 py-0.5 text-[11px] font-semibold text-white cursor-pointer"
                      >
                        Retry MP4
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* ── SECTION 4: SEO ──────────────────────────────────────────────── */}
        <section className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold text-[#3E2723]">4. Search Engine Optimization (SEO)</h3>
              <p className="text-xs text-[#6D4C41]">Auto-updates Google Product Schema, Sitemap XML &amp; Multilingual Search Index.</p>
            </div>
            <div className="inline-flex rounded-lg border border-[#E6DEC8] bg-[#FDFBF7] p-0.5 text-xs">
              {(['mr', 'hi', 'en'] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setSeoLangTab(l)}
                  className={`rounded-md px-3 py-1 font-semibold uppercase cursor-pointer ${
                    seoLangTab === l ? 'bg-[#3E2723] text-white' : 'text-[#5D4037]'
                  }`}
                >
                  {l === 'mr' ? 'मराठी' : l === 'hi' ? 'हिंदी' : 'English'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-[#5D4037]">URL Slug</label>
                {slugManuallyEdited && (
                  <button
                    type="button"
                    onClick={() => {
                      setSlugManuallyEdited(false);
                      setSlug(slugifyText(titleEn || titleMr));
                    }}
                    className="text-[11px] font-semibold text-[#2E7D32] hover:underline cursor-pointer"
                  >
                    Reset from English Title
                  </button>
                )}
              </div>
              <div className="flex items-center rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] overflow-hidden">
                <span className="px-3 text-xs font-mono-num text-[#6D4C41] border-r border-[#E6DEC8]">/products/</span>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => {
                    setSlugManuallyEdited(true);
                    setSlug(slugifyText(e.target.value));
                  }}
                  placeholder="waigaon-polished-turmeric"
                  className="w-full bg-white px-3 py-2 font-mono-num text-xs text-[#3E2723] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">
                Keywords ({seoLangTab.toUpperCase()})
              </label>
              <input
                type="text"
                value={seoLangTab === 'mr' ? seoKeywordsMr : seoLangTab === 'hi' ? seoKeywordsHi : seoKeywordsEn}
                onChange={(e) => {
                  if (seoLangTab === 'mr') setSeoKeywordsMr(e.target.value);
                  else if (seoLangTab === 'hi') setSeoKeywordsHi(e.target.value);
                  else setSeoKeywordsEn(e.target.value);
                }}
                placeholder="e.g. wholesale turmeric hingoli, waigaon halad, high curcumin"
                className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs text-[#3E2723]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">
                SEO Title ({seoLangTab.toUpperCase()})
              </label>
              <input
                type="text"
                value={seoLangTab === 'mr' ? seoTitleMr : seoLangTab === 'hi' ? seoTitleHi : seoTitleEn}
                onChange={(e) => {
                  if (seoLangTab === 'mr') setSeoTitleMr(e.target.value);
                  else if (seoLangTab === 'hi') setSeoTitleHi(e.target.value);
                  else setSeoTitleEn(e.target.value);
                }}
                placeholder="Defaults to product title if left blank"
                className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs text-[#3E2723]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">
                Meta Description ({seoLangTab.toUpperCase()})
              </label>
              <input
                type="text"
                value={seoLangTab === 'mr' ? seoDescMr : seoLangTab === 'hi' ? seoDescHi : seoDescEn}
                onChange={(e) => {
                  if (seoLangTab === 'mr') setSeoDescMr(e.target.value);
                  else if (seoLangTab === 'hi') setSeoDescHi(e.target.value);
                  else setSeoDescEn(e.target.value);
                }}
                placeholder="150–160 char search snippet description"
                className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs text-[#3E2723]"
              />
            </div>
          </div>
        </section>

        {/* ── SECTION 5: VISIBILITY & SCHEDULING ──────────────────────────── */}
        <section className="p-6 space-y-4">
          <h3 className="font-display text-lg font-bold text-[#3E2723]">5. Visibility &amp; Home Featured Placement</h3>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 items-end">
            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">Publish Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'draft' | 'published')}
                className="w-full rounded-lg border border-[#D7CCB8] bg-white px-3 py-2 text-sm text-[#3E2723]"
              >
                <option value="published">Published (Live Catalog)</option>
                <option value="draft">Draft (Admin Only)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#5D4037] mb-1">Schedule Publish Date (Optional, UTC)</label>
              <input
                type="datetime-local"
                value={scheduledPublishAt}
                onChange={(e) => setScheduledPublishAt(e.target.value)}
                className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs text-[#3E2723]"
              />
            </div>

            <label className="flex items-center gap-2.5 rounded-lg border border-[#E6DEC8] bg-[#FDFBF7] px-3.5 py-2.5 text-xs font-semibold text-[#3E2723] cursor-pointer">
              <input
                type="checkbox"
                checked={isVisible}
                onChange={(e) => setIsVisible(e.target.checked)}
                className="h-4 w-4 accent-[#2E7D32]"
              />
              <span>Visible on Website</span>
            </label>

            <label className="flex items-center gap-2.5 rounded-lg border border-[#EAA221]/40 bg-[#FDFBF7] px-3.5 py-2.5 text-xs font-semibold text-[#3E2723] cursor-pointer">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="h-4 w-4 accent-[#EAA221]"
              />
              <Star className="h-3.5 w-3.5 text-[#EAA221]" />
              <span>Show in Home Featured Products</span>
            </label>
          </div>
        </section>
      </div>

      {/* ── ACTION BAR: Save as Draft, Save & Publish, Preview, Cancel ─── */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EFE7D6] bg-[#FDFBF7] px-6 py-4 rounded-b-2xl">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={attemptCancel}
            disabled={submitting}
            className="rounded-lg border border-[#D7CCB8] bg-white px-4 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#EFE7D6] whitespace-nowrap cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#3E2723] bg-white px-4 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#FDFBF7] whitespace-nowrap cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Preview</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSave('draft')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7CCB8] bg-white px-4 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#EFE7D6] disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save as Draft</span>
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSave('published')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2E7D32] px-5 py-2 text-xs font-semibold text-white hover:bg-[#236327] disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{submitting ? 'Saving Product...' : 'Save & Publish'}</span>
          </button>
        </div>
      </div>

      {/* ── CROP & ROTATE STUDIO MODAL ────────────────────────────────── */}
      {cropSlotId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#EFE7D6] pb-3">
              <h3 className="font-display text-lg font-bold text-[#3E2723]">Crop &amp; Rotate Product Image</h3>
              <button type="button" onClick={() => setCropSlotId(null)} className="text-[#5D4037] cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl border border-[#E6DEC8] bg-[#FAF6EE]">
              <img
                src={cropPreviewUrl}
                alt="Crop preview"
                style={{ transform: `rotate(${cropRotation}deg)` }}
                className="max-h-full max-w-full object-contain transition-transform duration-200"
              />
              <div
                className="pointer-events-none absolute border-2 border-[#F4C430] bg-[#F4C430]/10"
                style={{
                  left: `${cropRect.x * 100}%`,
                  top: `${cropRect.y * 100}%`,
                  width: `${cropRect.w * 100}%`,
                  height: `${cropRect.h * 100}%`,
                }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => setCropRotation((r) => (((r + 90) % 360) as 0 | 90 | 180 | 270))}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-3 py-1.5 font-semibold text-[#3E2723] cursor-pointer"
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span>Rotate 90° ({cropRotation}°)</span>
              </button>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setCropRect({ x: 0, y: 0, w: 1, h: 1 })}
                  className="rounded border border-[#D7CCB8] px-2.5 py-1 font-medium cursor-pointer"
                >
                  Full Frame
                </button>
                <button
                  type="button"
                  onClick={() => setCropRect({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 })}
                  className="rounded border border-[#D7CCB8] px-2.5 py-1 font-medium cursor-pointer"
                >
                  Center 80%
                </button>
                <button
                  type="button"
                  onClick={() => setCropRect({ x: 0.15, y: 0.15, w: 0.7, h: 0.7 })}
                  className="rounded border border-[#D7CCB8] px-2.5 py-1 font-medium cursor-pointer"
                >
                  Tight 70%
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-[11px] text-[#5D4037]">
              <label>
                Horizontal Offset ({Math.round(cropRect.x * 100)}%)
                <input
                  type="range"
                  min={0}
                  max={0.4}
                  step={0.05}
                  value={cropRect.x}
                  onChange={(e) => {
                    const nx = Number(e.target.value);
                    setCropRect((c) => ({ ...c, x: nx, w: Math.min(c.w, 1 - nx) }));
                  }}
                  className="w-full accent-[#2E7D32]"
                />
              </label>
              <label>
                Vertical Offset ({Math.round(cropRect.y * 100)}%)
                <input
                  type="range"
                  min={0}
                  max={0.4}
                  step={0.05}
                  value={cropRect.y}
                  onChange={(e) => {
                    const ny = Number(e.target.value);
                    setCropRect((c) => ({ ...c, y: ny, h: Math.min(c.h, 1 - ny) }));
                  }}
                  className="w-full accent-[#2E7D32]"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCropSlotId(null)}
                className="rounded-lg border border-[#D7CCB8] px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void applyCropAndRotate()}
                className="rounded-lg bg-[#2E7D32] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Apply &amp; Re-encode WebP
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MEDIA LIBRARY PICKER MODAL ────────────────────────────────── */}
      {libraryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-3xl rounded-2xl bg-white p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#EFE7D6] pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[#3E2723]">
                  Select from Media Library ({libraryTargetMode === 'cover' ? 'Set as Cover' : 'Add to Gallery'})
                </h3>
                <p className="text-xs text-[#6D4C41]">Reuse existing optimized photos without re-uploading.</p>
              </div>
              <button type="button" onClick={() => setLibraryOpen(false)} className="text-[#5D4037] cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <input
              type="text"
              value={librarySearch}
              onChange={(e) => setLibrarySearch(e.target.value)}
              placeholder="Search library by filename, variety, category, or tag..."
              className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs"
            />

            {libraryLoading ? (
              <div className="py-10 text-center text-xs text-[#6D4C41]">Loading Media Library...</div>
            ) : (
              <div className="grid max-h-80 grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-4">
                {filteredLib.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => pickFromLibrary(m)}
                    className="group overflow-hidden rounded-xl border border-[#E6DEC8] bg-[#FDFBF7] text-left hover:border-[#2E7D32] cursor-pointer"
                  >
                    <img
                      src={m.thumb_url || m.url}
                      alt={m.alt_en || m.filename}
                      referrerPolicy="no-referrer"
                      className="h-24 w-full object-cover"
                    />
                    <div className="p-2">
                      <div className="truncate text-[11px] font-semibold text-[#3E2723]">{m.title_en || m.filename}</div>
                      <div className="truncate text-[10px] text-[#6D4C41]">{m.category}</div>
                    </div>
                  </button>
                ))}
                {filteredLib.length === 0 && (
                  <div className="col-span-full py-8 text-center text-xs text-[#6D4C41]">
                    No matching photos in Media Library.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── LIVE PREVIEW MODAL ────────────────────────────────────────── */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto">
          <div className="w-full max-w-3xl rounded-2xl bg-white p-6 space-y-5 my-8">
            <div className="flex items-center justify-between border-b border-[#EFE7D6] pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[#3E2723]">Website Card &amp; Google Schema Preview</h3>
                <p className="text-xs text-[#6D4C41]">Live preview before publishing to customers</p>
              </div>
              <button type="button" onClick={() => setPreviewOpen(false)} className="text-[#5D4037] cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
              <div className="md:col-span-5">
                <div className="overflow-hidden rounded-2xl border border-[#E6DEC8] bg-white">
                  <div className="aspect-[4/3] bg-[#FAF6EE]">
                    {mainImageSlot ? (
                      <img src={mainImageSlot.previewUrl} alt="Preview" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-[#6D4C41]">No cover photo yet</div>
                    )}
                  </div>
                  <div className="p-4 space-y-2">
                    <div className="text-[11px] font-semibold text-[#2E7D32]">
                      {effectiveCategory} · {curcuminPct} · {stockStatus}
                    </div>
                    <div className="font-display text-base font-bold text-[#3E2723]">
                      {titleEn || titleMr || 'Untitled Turmeric Product'}
                    </div>
                    <p className="text-xs text-[#5D4037] line-clamp-2">
                      {shortDescEn || descEn || shortDescMr || descMr || 'Description will appear here.'}
                    </p>
                    <div className="border-t border-[#F5EFE2] pt-2 font-mono-num text-base font-bold text-[#3E2723]">
                      ₹{Number(rateInr || 0).toLocaleString('en-IN')}{' '}
                      <span className="text-xs font-normal text-[#6D4C41]">/ {unit}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="md:col-span-7 space-y-4 text-xs">
                <div className="rounded-xl border border-[#E6DEC8] bg-[#FDFBF7] p-4 space-y-1">
                  <div className="text-[11px] font-semibold text-[#2E7D32]">Google Search Snippet</div>
                  <div className="text-sm font-semibold text-[#1a0dab]">{seoTitleEn || titleEn || 'Product Title'}</div>
                  <div className="font-mono-num text-[11px] text-[#006621]">
                    mauliagro.in/en/products/{slug || 'product-slug'}
                  </div>
                  <p className="text-[#5D4037]">
                    {seoDescEn || shortDescEn || descEn || 'Meta description snippet.'}
                  </p>
                </div>

                <div className="rounded-xl border border-[#E6DEC8] bg-white p-4 space-y-2">
                  <div className="font-semibold text-[#3E2723]">Specifications &amp; Media Summary</div>
                  <div className="grid grid-cols-2 gap-2 text-[#5D4037]">
                    <div>Product Code: <strong className="font-mono-num text-[#3E2723]">{productCode}</strong></div>
                    <div>Min Order: <strong className="font-mono-num text-[#3E2723]">{minOrderKg} kg</strong></div>
                    <div>Photos Attached: <strong className="font-mono-num text-[#3E2723]">{images.length}</strong></div>
                    <div>Home Featured: <strong className="text-[#3E2723]">{isFeatured ? 'Yes' : 'No'}</strong></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── UNSAVED CHANGES GUARD MODAL ──────────────────────────────── */}
      {unsavedConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-[#B45309] shrink-0 mt-0.5" />
              <div>
                <h3 className="font-display text-lg font-bold text-[#3E2723]">Leave without saving?</h3>
                <p className="mt-1 text-xs text-[#5D4037]">
                  You have unsaved product information or uploaded images. Save as Draft first or discard your changes.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUnsavedConfirmOpen(false)}
                className="rounded-lg border border-[#D7CCB8] px-4 py-2 text-xs font-semibold text-[#3E2723] cursor-pointer"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setUnsavedConfirmOpen(false);
                  void handleSave('draft');
                }}
                className="rounded-lg bg-[#3E2723] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Save as Draft
              </button>
              <button
                type="button"
                onClick={() => {
                  setUnsavedConfirmOpen(false);
                  onCancel();
                }}
                className="rounded-lg bg-[#C62828] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Discard &amp; Leave
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
