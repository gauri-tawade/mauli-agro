import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Camera,
  Check,
  Crop,
  Edit3,
  Eye,
  EyeOff,
  Film,
  FolderOpen,
  ImagePlus,
  Link2,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { MediaAuditEntry, MediaItem, MediaUsageRef } from '../types.ts';
import {
  fileToDataUrl,
  processImageForUpload,
  validateClientMediaFile,
  type ImageCropRect,
} from '../utils/imageCompress.ts';

const MEDIA_CATEGORIES = [
  'Our Farm',
  'Harvesting',
  'Boiling & Drying',
  'Polishing',
  'Packing',
  'Warehouse',
  'Premium Products',
  'Happy Farmers',
  'Certificates',
] as const;

interface MediaLibraryTabProps {
  isAdmin: boolean;
  canUpload: boolean;
  onNotify: (msg: string) => void;
  onWorkspaceRefresh: () => Promise<void>;
}

interface EditorState {
  mode: 'upload' | 'replace';
  replaceId?: number;
  file: File;
  previewDataUrl: string;
  isVideo: boolean;
  rotation: 0 | 90 | 180 | 270;
  cropPreset: 'original' | '16:9' | '4:3' | '1:1' | 'custom';
  cropTop: number;
  cropBottom: number;
  cropLeft: number;
  cropRight: number;
  maxWidth: number;
  watermark: boolean;
  seoFilename: string;
  category: string;
  tags: string;
  title_mr: string;
  title_hi: string;
  title_en: string;
  alt_mr: string;
  alt_hi: string;
  alt_en: string;
}

export const MediaLibraryTab: React.FC<MediaLibraryTabProps> = ({
  isAdmin,
  canUpload,
  onNotify,
  onWorkspaceRefresh,
}) => {
  const { apiFetch, products, blogPosts, galleryItems, business, testimonials, refreshBootstrap } = useApp();

  const [items, setItems] = useState<MediaItem[]>([]);
  const [trashCount, setTrashCount] = useState(0);
  const [viewTrash, setViewTrash] = useState(false);
  const [searchQ, setSearchQ] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState<'all' | 'photo' | 'video'>('all');
  const [bulkWatermark, setBulkWatermark] = useState(false);
  const [auditLogs, setAuditLogs] = useState<MediaAuditEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [bulkQueueCount, setBulkQueueCount] = useState(0);

  // Interactive Upload / Replace Studio Modal
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [busyUpload, setBusyUpload] = useState(false);

  // Edit Metadata Modal
  const [editingMeta, setEditingMeta] = useState<MediaItem | null>(null);
  const [metaDraft, setMetaDraft] = useState<Partial<MediaItem>>({});

  // Assign Modal
  const [assigningItem, setAssigningItem] = useState<MediaItem | null>(null);
  const [assignType, setAssignType] = useState<
    'product_main' | 'product_gallery' | 'hero' | 'hero_banner' | 'about' | 'logo' | 'gallery' | 'blog' | 'testimonial'
  >('product_main');
  const [assignTargetId, setAssignTargetId] = useState<number>(products[0]?.id || 1);

  // Delete Protection Modal
  const [deleteWarning, setDeleteWarning] = useState<{ item: MediaItem; usedIn: MediaUsageRef[] } | null>(null);

  // Hidden replace file picker ref
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [replaceTargetId, setReplaceTargetId] = useState<number | null>(null);

  const loadMedia = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (viewTrash) params.set('trash', '1');
      if (searchQ.trim()) params.set('q', searchQ.trim());
      if (catFilter !== 'All') params.set('category', catFilter);
      const res = await apiFetch<{ items: MediaItem[]; trashCount: number }>(`/api/admin/media?${params.toString()}`);
      setItems(res.items);
      setTrashCount(res.trashCount);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [apiFetch, viewTrash, searchQ, catFilter]);

  const loadAuditLogs = useCallback(async () => {
    try {
      const res = await apiFetch<{ logs: MediaAuditEntry[] }>('/api/admin/media/audit');
      setAuditLogs(res.logs || []);
    } catch {
      // ignore if unavailable
    }
  }, [apiFetch]);

  useEffect(() => {
    loadMedia();
    loadAuditLogs();
  }, [loadMedia, loadAuditLogs]);

  const openEditorForFile = async (file: File, mode: 'upload' | 'replace', replaceId?: number) => {
    setErrorMsg('');
    const err = validateClientMediaFile(file);
    if (err) {
      setErrorMsg(err);
      return;
    }
    const isVideo = file.type === 'video/mp4' || file.name.toLowerCase().endsWith('.mp4');
    const previewDataUrl = await fileToDataUrl(file);
    const cleanBase = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9\s_-]+/g, ' ').trim();
    setEditor({
      mode,
      replaceId,
      file,
      previewDataUrl,
      isVideo,
      rotation: 0,
      cropPreset: 'original',
      cropTop: 0,
      cropBottom: 0,
      cropLeft: 0,
      cropRight: 0,
      maxWidth: 1400,
      watermark: false,
      seoFilename: cleanBase || 'mauli-agro-turmeric',
      category: catFilter !== 'All' ? catFilter : 'Premium Products',
      tags: 'turmeric, mauli agro, vasmat',
      title_mr: cleanBase || 'माऊली अ‍ॅग्रो हळद',
      title_hi: cleanBase || 'माउली एग्रो हल्दी',
      title_en: cleanBase || 'Mauli Agro Turmeric',
      alt_mr: `${cleanBase || 'माऊली अ‍ॅग्रो हळद'} - वसमत हिंगोली`,
      alt_hi: `${cleanBase || 'माउली एग्रो हल्दी'} - वसमत हिंगोली`,
      alt_en: `${cleanBase || 'Mauli Agro Turmeric'} - Vasmat Hingoli`,
    });
  };

  const handleBulkFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg('');
    const files = Array.from(fileList);

    // Single file -> open full interactive Crop / Rotate / Resize / Watermark / MR-HI-EN Studio
    if (files.length === 1) {
      await openEditorForFile(files[0], 'upload');
      return;
    }

    // Multiple files -> validate each, auto-process to WebP + thumb/medium/large variants and bulk upload
    setBulkQueueCount(files.length);
    let uploadedCount = 0;
    const errors: string[] = [];

    for (const f of files) {
      const valErr = validateClientMediaFile(f);
      if (valErr) {
        errors.push(valErr);
        continue;
      }
      try {
        const processed = await processImageForUpload(f, {
          maxWidth: 1400,
          watermark: bulkWatermark,
          logoUrl: business.logo_url,
        });
        const baseName = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Turmeric Photo';
        await apiFetch('/api/admin/media/upload', {
          method: 'POST',
          body: JSON.stringify({
            dataUrl: processed.dataUrl,
            thumbDataUrl: processed.thumbDataUrl,
            mediumDataUrl: processed.mediumDataUrl,
            largeDataUrl: processed.largeDataUrl,
            width: processed.width,
            height: processed.height,
            watermarked: bulkWatermark,
            seoFilename: baseName,
            category: catFilter !== 'All' ? catFilter : 'Premium Products',
            tags: 'turmeric, bulk upload',
            title_mr: baseName,
            title_hi: baseName,
            title_en: baseName,
            alt_mr: `${baseName} - Mauli Agro`,
            alt_hi: `${baseName} - Mauli Agro`,
            alt_en: `${baseName} - Mauli Agro`,
          }),
        });
        uploadedCount += 1;
      } catch (e) {
        errors.push((e as Error).message);
      }
    }
    setBulkQueueCount(0);
    if (errors.length) {
      setErrorMsg(errors.join(' | '));
    }
    if (uploadedCount > 0) {
      onNotify(`Bulk uploaded ${uploadedCount} WebP media asset(s) to Media Library.`);
      await Promise.all([loadMedia(), loadAuditLogs(), refreshBootstrap(), onWorkspaceRefresh()]);
    }
  };

  const computeCropRect = (ed: EditorState): ImageCropRect => {
    if (ed.cropPreset === 'original') return { x: 0, y: 0, w: 1, h: 1 };
    if (ed.cropPreset === '16:9') return { x: 0, y: 0.14, w: 1, h: 0.72 };
    if (ed.cropPreset === '4:3') return { x: 0.04, y: 0.05, w: 0.92, h: 0.9 };
    if (ed.cropPreset === '1:1') return { x: 0.12, y: 0.04, w: 0.76, h: 0.92 };
    const x = Math.min(0.4, ed.cropLeft / 100);
    const y = Math.min(0.4, ed.cropTop / 100);
    const w = Math.max(0.2, 1 - x - Math.min(0.4, ed.cropRight / 100));
    const h = Math.max(0.2, 1 - y - Math.min(0.4, ed.cropBottom / 100));
    return { x, y, w, h };
  };

  const handleSubmitEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editor) return;
    setBusyUpload(true);
    setErrorMsg('');
    try {
      const cropRect = computeCropRect(editor);
      const processed = await processImageForUpload(editor.file, {
        rotation: editor.rotation,
        crop: cropRect,
        maxWidth: editor.maxWidth,
        watermark: editor.watermark,
        logoUrl: business.logo_url,
      });

      if (editor.mode === 'replace' && editor.replaceId) {
        await apiFetch(`/api/admin/media/${editor.replaceId}/replace`, {
          method: 'POST',
          body: JSON.stringify({
            dataUrl: processed.dataUrl,
            thumbDataUrl: processed.thumbDataUrl,
            mediumDataUrl: processed.mediumDataUrl,
            largeDataUrl: processed.largeDataUrl,
            width: processed.width,
            height: processed.height,
            watermarked: editor.watermark,
          }),
        });
        onNotify('Photo replaced once and updated across every product, banner, and gallery where used!');
      } else {
        await apiFetch('/api/admin/media/upload', {
          method: 'POST',
          body: JSON.stringify({
            dataUrl: processed.dataUrl,
            thumbDataUrl: processed.thumbDataUrl,
            mediumDataUrl: processed.mediumDataUrl,
            largeDataUrl: processed.largeDataUrl,
            width: processed.width,
            height: processed.height,
            watermarked: editor.watermark,
            seoFilename: editor.seoFilename,
            category: editor.category,
            tags: editor.tags,
            title_mr: editor.title_mr,
            title_hi: editor.title_hi,
            title_en: editor.title_en,
            alt_mr: editor.alt_mr,
            alt_hi: editor.alt_hi,
            alt_en: editor.alt_en,
          }),
        });
        onNotify(`Uploaded "${editor.seoFilename}" (WebP + thumb/medium/large sizes) to Media Library.`);
      }

      setEditor(null);
      await Promise.all([loadMedia(), loadAuditLogs(), refreshBootstrap(), onWorkspaceRefresh()]);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusyUpload(false);
    }
  };

  const handleSaveMetadata = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMeta) return;
    await apiFetch(`/api/admin/media/${editingMeta.id}`, {
      method: 'PATCH',
      body: JSON.stringify(metaDraft),
    });
    setEditingMeta(null);
    await Promise.all([loadMedia(), loadAuditLogs(), refreshBootstrap(), onWorkspaceRefresh()]);
    onNotify('Updated photo SEO title, filename, alt text & tags.');
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assigningItem) return;
    await apiFetch(`/api/admin/media/${assigningItem.id}/assign`, {
      method: 'POST',
      body: JSON.stringify({
        targetType: assignType,
        targetId: ['product_main', 'product_gallery', 'blog', 'testimonial'].includes(assignType)
          ? assignTargetId
          : undefined,
      }),
    });
    setAssigningItem(null);
    await Promise.all([loadMedia(), loadAuditLogs(), refreshBootstrap(), onWorkspaceRefresh()]);
    onNotify(`Assigned "${assigningItem.title_en}" to ${assignType.replace('_', ' ')} live!`);
  };

  const handleDeleteClick = async (item: MediaItem, force = false, permanent = false) => {
    try {
      const q = permanent ? '?permanent=1' : force ? '?force=1' : '';
      await apiFetch(`/api/admin/media/${item.id}${q}`, { method: 'DELETE' });
      setDeleteWarning(null);
      await Promise.all([loadMedia(), loadAuditLogs()]);
      onNotify(permanent ? 'Photo permanently deleted.' : 'Photo moved to 30-day Trash.');
    } catch (err) {
      const msg = (err as Error).message;
      // Check if 409 conflict with active usages
      if (!force && !permanent && (item.usedIn?.length || 0) > 0) {
        setDeleteWarning({ item, usedIn: item.usedIn || [] });
      } else {
        setErrorMsg(msg);
      }
    }
  };

  const handleRestore = async (id: number) => {
    await apiFetch(`/api/admin/media/${id}/restore`, { method: 'POST' });
    await Promise.all([loadMedia(), loadAuditLogs()]);
    onNotify('Photo restored from Trash.');
  };

  const moveGalleryOrder = async (index: number, dir: -1 | 1) => {
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= galleryItems.length) return;
    const arr = [...galleryItems];
    const [moved] = arr.splice(index, 1);
    arr.splice(targetIdx, 0, moved);
    await apiFetch('/api/admin/gallery/reorder', {
      method: 'PATCH',
      body: JSON.stringify({ orderedIds: arr.map((g) => g.id) }),
    });
    await refreshBootstrap();
    onNotify('Gallery display order updated.');
  };

  const toggleGalleryVisible = async (id: number, current: number | undefined) => {
    const next = current === 0 ? 1 : 0;
    await apiFetch(`/api/admin/gallery/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_visible: next }),
    });
    await refreshBootstrap();
    onNotify(next ? 'Photo shown on public Gallery page.' : 'Photo hidden from public Gallery page.');
  };

  return (
    <div className="space-y-6">
      {/* Header & Upload Dropzone */}
      <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#3E2723]">
              Central Media Library (WebP Auto-Compression · Multi-Size · SEO Alt Tags)
            </h2>
            <p className="text-xs text-[#6D4C41]">
              Upload photos/videos once, crop/rotate/watermark, and assign or replace globally across Products, Hero, About, Gallery &amp; Blog.
              {!isAdmin && ' (Staff Upload Mode: Upload & search enabled)'}
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setViewTrash((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                viewTrash ? 'bg-[#C62828] text-white' : 'border border-[#D7CCB8] bg-[#FDFBF7] text-[#3E2723]'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{viewTrash ? 'Back to Active Library' : `30-Day Trash (${trashCount})`}</span>
            </button>
          )}
        </div>

        {errorMsg && (
          <div className="flex items-start justify-between gap-2 rounded-xl border border-[#C62828]/40 bg-[#C62828]/5 p-3 text-xs text-[#C62828]">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg('')} className="cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {canUpload && !viewTrash && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              handleBulkFilesSelected(e.dataTransfer.files);
            }}
            className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
              dragOver ? 'border-[#2E7D32] bg-[#2E7D32]/5' : 'border-[#D7CCB8] bg-[#FDFBF7]'
            }`}
          >
            <Upload className="mx-auto h-7 w-7 text-[#EAA221]" />
            <div className="mt-2 text-sm font-semibold text-[#3E2723]">
              {bulkQueueCount > 0
                ? `Compressing & uploading ${bulkQueueCount} files to WebP...`
                : 'Drag & drop turmeric photos or videos here'}
            </div>
            <div className="mt-1 text-xs text-[#6D4C41]">
              Supports JPG, PNG, WebP, HEIC &amp; MP4 · Max 10 MB per file · Auto EXIF orientation &amp; Thumb/Medium/Large WebP generation
            </div>

            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <label className="inline-flex items-center gap-2 rounded-lg bg-[#3E2723] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2A1A17] cursor-pointer">
                <FolderOpen className="h-4 w-4" />
                <span>Choose from Phone / Computer (Single or Bulk)</span>
                <input
                  type="file"
                  accept="image/*,.heic,.heif,video/mp4"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    handleBulkFilesSelected(e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>

              <label className="inline-flex items-center gap-2 rounded-lg bg-[#2E7D32] px-4 py-2 text-xs font-semibold text-white hover:bg-[#236327] cursor-pointer">
                <Camera className="h-4 w-4" />
                <span>Take Photo (Mobile Camera)</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    handleBulkFilesSelected(e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            <label className="mt-3 inline-flex items-center justify-center gap-2 text-xs text-[#5D4037] cursor-pointer">
              <input
                type="checkbox"
                checked={bulkWatermark}
                onChange={(e) => setBulkWatermark(e.target.checked)}
              />
              <span>Apply Mauli Agro Logo Watermark to Bulk Photos</span>
            </label>
          </div>
        )}

        {/* Hidden file input for 1-click Global Replace */}
        <input
          ref={replaceInputRef}
          type="file"
          accept="image/*,.heic,.heif,video/mp4"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f && replaceTargetId) {
              openEditorForFile(f, 'replace', replaceTargetId);
            }
            e.target.value = '';
          }}
        />

        {/* Search, Type Filter & Category Filter */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-[#EFE7D6] pt-4">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6D4C41]" />
              <input
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Search filename, title (MR/HI/EN), or tag..."
                className="w-full rounded-lg border border-[#D7CCB8] bg-white pl-9 pr-3 py-2 text-xs text-[#3E2723]"
              />
            </div>

            <div className="inline-flex rounded-lg border border-[#E6DEC8] bg-[#FDFBF7] p-0.5 text-[11px] font-semibold">
              {(['all', 'photo', 'video'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`rounded-md px-2.5 py-1 capitalize cursor-pointer ${
                    typeFilter === t ? 'bg-[#3E2723] text-white' : 'text-[#5D4037] hover:text-[#3E2723]'
                  }`}
                >
                  {t === 'all' ? 'All' : t === 'photo' ? 'Photos' : 'Videos'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {['All', ...MEDIA_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                  catFilter === cat ? 'bg-[#3E2723] text-white' : 'border border-[#E6DEC8] bg-[#FDFBF7] text-[#5D4037]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Media Grid */}
        {loading ? (
          <div className="py-10 text-center text-xs text-[#6D4C41]">Loading media library...</div>
        ) : items.filter((m) =>
            typeFilter === 'all' ? true : typeFilter === 'video' ? m.mime_type.startsWith('video/') : !m.mime_type.startsWith('video/')
          ).length === 0 ? (
          <div className="py-10 text-center text-xs text-[#6D4C41]">
            {viewTrash ? 'Trash is empty. Deleted photos stay recoverable here for 30 days.' : 'No media items match this filter.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items
              .filter((m) =>
                typeFilter === 'all'
                  ? true
                  : typeFilter === 'video'
                  ? m.mime_type.startsWith('video/')
                  : !m.mime_type.startsWith('video/')
              )
              .map((m) => {
                const isVideo = m.mime_type.startsWith('video/');
                return (
                  <div key={m.id} className="flex flex-col overflow-hidden rounded-2xl border border-[#E6DEC8] bg-[#FDFBF7]">
                    <div className="relative aspect-[4/3] bg-white border-b border-[#EFE7D6] overflow-hidden">
                      {isVideo ? (
                        <div className="flex h-full w-full flex-col items-center justify-center bg-[#FAF6EE] text-[#3E2723]">
                          <Film className="h-8 w-8 text-[#EAA221]" />
                          <span className="mt-1 text-xs font-semibold">MP4 Video</span>
                        </div>
                      ) : (
                        <img
                          src={m.thumb_url || m.url}
                          alt={m.alt_en || m.title_en}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>

                    <div className="flex flex-1 flex-col p-4 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#6D4C41]">
                        <span className="font-semibold text-[#2E7D32]">{m.category}</span>
                        <span className="font-mono-num">
                          {m.width ? `${m.width}×${m.height}` : 'Asset'} · {Math.max(1, Math.round(m.file_size / 1024))} KB
                        </span>
                      </div>

                      <div className="font-bold text-sm text-[#3E2723] truncate">{m.title_en || m.filename}</div>
                      <div className="font-mono-num text-[11px] text-[#6D4C41] truncate">{m.filename}</div>
                      <div className="font-mono-num text-[10px] text-[#8D7B68]">Uploaded: {m.created_at.slice(0, 10)}</div>
                      {m.tags && <div className="text-[11px] text-[#6D4C41] truncate">Tags: {m.tags}</div>}

                      <div className="text-[11px] text-[#5D4037]">
                        {m.usedIn && m.usedIn.length > 0 ? (
                          <span>
                            Used in <strong className="text-[#2E7D32]">{m.usedIn.length}</strong> place(s):{' '}
                            {m.usedIn.map((u) => u.label).slice(0, 2).join(', ')}
                          </span>
                        ) : (
                          <span className="text-[#8D7B68]">Not assigned yet</span>
                        )}
                      </div>

                    {isAdmin && !viewTrash && (
                      <div className="mt-auto grid grid-cols-2 gap-1.5 pt-2 border-t border-[#EFE7D6]">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMeta(m);
                            setMetaDraft(m);
                          }}
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#D7CCB8] bg-white py-1.5 text-[11px] font-semibold text-[#3E2723] hover:bg-[#EFE7D6] cursor-pointer"
                        >
                          <Edit3 className="h-3 w-3" />
                          <span>SEO / Rename</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAssigningItem(m);
                            setAssignTargetId(products[0]?.id || 1);
                          }}
                          className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#3E2723] py-1.5 text-[11px] font-semibold text-white hover:bg-[#2A1A17] cursor-pointer"
                        >
                          <Link2 className="h-3 w-3" />
                          <span>Assign To</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReplaceTargetId(m.id);
                            replaceInputRef.current?.click();
                          }}
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#D7CCB8] bg-white py-1.5 text-[11px] font-semibold text-[#2E7D32] hover:bg-[#EFE7D6] cursor-pointer"
                        >
                          <RefreshCw className="h-3 w-3" />
                          <span>Replace Once</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteClick(m)}
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#C62828]/30 bg-white py-1.5 text-[11px] font-semibold text-[#C62828] hover:bg-[#C62828]/5 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Trash</span>
                        </button>
                      </div>
                    )}

                    {isAdmin && viewTrash && (
                      <div className="mt-auto grid grid-cols-2 gap-1.5 pt-2 border-t border-[#EFE7D6]">
                        <button
                          type="button"
                          onClick={() => handleRestore(m.id)}
                          className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#2E7D32] py-1.5 text-[11px] font-semibold text-white cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Restore</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteClick(m, true, true)}
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#C62828] py-1.5 text-[11px] font-semibold text-[#C62828] cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Purge Now</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Gallery Page Show/Hide & Reorder Manager */}
      {isAdmin && (
        <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-3">
          <div>
            <h3 className="font-display text-lg font-bold text-[#3E2723]">
              Public Gallery Page — Show / Hide &amp; Reorder Photos ({galleryItems.length})
            </h3>
            <p className="text-xs text-[#6D4C41]">Control visibility and sequence on /gallery directly.</p>
          </div>
          <div className="divide-y divide-[#F5EFE2] text-xs">
            {galleryItems.map((g, idx) => (
              <div key={g.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={g.image_url}
                    alt={g.caption_en}
                    className="h-12 w-16 rounded-lg border border-[#E6DEC8] object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-[#3E2723] truncate">{g.caption_en || g.caption_mr}</div>
                    <div className="text-[11px] text-[#6D4C41]">{g.category} · Order #{idx + 1}</div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => moveGalleryOrder(idx, -1)}
                    disabled={idx === 0}
                    className="rounded border border-[#D7CCB8] p-1.5 text-[#3E2723] disabled:opacity-40 cursor-pointer"
                    aria-label="Move up"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveGalleryOrder(idx, 1)}
                    disabled={idx === galleryItems.length - 1}
                    className="rounded border border-[#D7CCB8] p-1.5 text-[#3E2723] disabled:opacity-40 cursor-pointer"
                    aria-label="Move down"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleGalleryVisible(g.id, g.is_visible)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                      g.is_visible === 0 ? 'border border-[#D7CCB8] text-[#6D4C41]' : 'bg-[#2E7D32]/10 text-[#2E7D32]'
                    }`}
                  >
                    {g.is_visible === 0 ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                    <span>{g.is_visible === 0 ? 'Hidden' : 'Visible'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pre-Upload Crop / Rotate / Resize / Watermark Studio Modal */}
      {editor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <form onSubmit={handleSubmitEditor} className="w-full max-w-3xl rounded-2xl bg-white p-6 space-y-4 my-6">
            <div className="flex items-center justify-between border-b border-[#EFE7D6] pb-3">
              <div className="flex items-center gap-2">
                <Crop className="h-5 w-5 text-[#2E7D32]" />
                <h3 className="font-display text-lg font-bold text-[#3E2723]">
                  {editor.mode === 'replace' ? 'Replace Photo Everywhere (Auto-WebP)' : 'Image Crop, Rotate, Resize & SEO Tagging'}
                </h3>
              </div>
              <button type="button" onClick={() => setEditor(null)} className="text-xs font-semibold text-[#5D4037] cursor-pointer">
                Close ✕
              </button>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
              <div className="md:col-span-5 space-y-3">
                <div className="relative overflow-hidden rounded-xl border border-[#E6DEC8] bg-[#FAF6EE] aspect-[4/3] flex items-center justify-center">
                  {editor.isVideo ? (
                    <video src={editor.previewDataUrl} controls className="max-h-full max-w-full" />
                  ) : (
                    <>
                      <img
                        src={editor.previewDataUrl}
                        alt="Upload Preview"
                        style={{
                          transform: `rotate(${editor.rotation}deg)`,
                        }}
                        className="max-h-full max-w-full object-contain transition-transform"
                      />
                      {(() => {
                        const rect = computeCropRect(editor);
                        if (rect.w >= 0.99 && rect.h >= 0.99) return null;
                        return (
                          <div
                            className="pointer-events-none absolute border-2 border-dashed border-[#F4C430] shadow-[0_0_0_9999px_rgba(0,0,0,0.38)]"
                            style={{
                              left: `${rect.x * 100}%`,
                              top: `${rect.y * 100}%`,
                              width: `${rect.w * 100}%`,
                              height: `${rect.h * 100}%`,
                            }}
                          />
                        );
                      })()}
                    </>
                  )}
                  {editor.watermark && !editor.isVideo && (
                    <div className="absolute bottom-2 right-2 inline-flex items-center gap-1.5 rounded bg-[#3E2723]/85 px-2 py-0.5 text-[10px] font-bold text-[#F4C430]">
                      <img
                        src={business.logo_url || '/assets/aistudio/17_87aab12c.png'}
                        alt="Logo watermark"
                        className="h-3.5 w-3.5 rounded-sm object-contain bg-white"
                      />
                      <span>MAULI AGRO · VASMAT</span>
                    </div>
                  )}
                </div>

                {!editor.isVideo && (
                  <div className="space-y-2 rounded-xl border border-[#EFE7D6] bg-[#FDFBF7] p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#3E2723]">Rotate &amp; Crop ({editor.rotation}°)</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setEditor({ ...editor, rotation: ((editor.rotation + 270) % 360) as 0 | 90 | 180 | 270 })
                          }
                          className="inline-flex items-center gap-1 rounded border border-[#D7CCB8] bg-white px-2 py-1 font-semibold cursor-pointer"
                          title="Rotate Left 90°"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>-90°</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setEditor({ ...editor, rotation: ((editor.rotation + 90) % 360) as 0 | 90 | 180 | 270 })
                          }
                          className="inline-flex items-center gap-1 rounded border border-[#D7CCB8] bg-white px-2 py-1 font-semibold cursor-pointer"
                          title="Rotate Right 90°"
                        >
                          <RotateCw className="h-3.5 w-3.5" />
                          <span>+90°</span>
                        </button>
                      </div>
                    </div>
                    <div className="font-mono-num text-[10px] text-[#6D4C41]">
                      Crop: {editor.cropPreset} ({Math.round(computeCropRect(editor).w * 100)}%×{Math.round(computeCropRect(editor).h * 100)}%) · Output max {editor.maxWidth}px WebP
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {(['original', '16:9', '4:3', '1:1', 'custom'] as const).map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setEditor({ ...editor, cropPreset: preset })}
                          className={`rounded px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                            editor.cropPreset === preset ? 'bg-[#3E2723] text-white' : 'bg-white border border-[#D7CCB8]'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>

                    {editor.cropPreset === 'custom' && (
                      <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                        <label>
                          Top {editor.cropTop}%
                          <input type="range" min={0} max={35} value={editor.cropTop} onChange={(e) => setEditor({ ...editor, cropTop: Number(e.target.value) })} className="w-full" />
                        </label>
                        <label>
                          Bottom {editor.cropBottom}%
                          <input type="range" min={0} max={35} value={editor.cropBottom} onChange={(e) => setEditor({ ...editor, cropBottom: Number(e.target.value) })} className="w-full" />
                        </label>
                        <label>
                          Left {editor.cropLeft}%
                          <input type="range" min={0} max={35} value={editor.cropLeft} onChange={(e) => setEditor({ ...editor, cropLeft: Number(e.target.value) })} className="w-full" />
                        </label>
                        <label>
                          Right {editor.cropRight}%
                          <input type="range" min={0} max={35} value={editor.cropRight} onChange={(e) => setEditor({ ...editor, cropRight: Number(e.target.value) })} className="w-full" />
                        </label>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-1">
                      <span className="font-semibold text-[#5D4037]">Resize Max Width</span>
                      <select
                        value={editor.maxWidth}
                        onChange={(e) => setEditor({ ...editor, maxWidth: Number(e.target.value) })}
                        className="rounded border border-[#D7CCB8] bg-white px-2 py-1 text-xs font-mono-num"
                      >
                        <option value={1400}>1400px (Large WebP)</option>
                        <option value={1000}>1000px (Standard WebP)</option>
                        <option value={800}>800px (Fast 3G WebP)</option>
                      </select>
                    </div>

                    <label className="flex items-center gap-2 pt-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editor.watermark}
                        onChange={(e) => setEditor({ ...editor, watermark: e.target.checked })}
                      />
                      <span className="font-semibold text-[#3E2723]">Add Mauli Agro Watermark Badge</span>
                    </label>
                  </div>
                )}
              </div>

              <div className="md:col-span-7 space-y-2.5 text-xs">
                {editor.mode === 'upload' && (
                  <>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block font-semibold text-[#5D4037] mb-1">SEO Filename</label>
                        <input
                          type="text"
                          required
                          value={editor.seoFilename}
                          onChange={(e) => setEditor({ ...editor, seoFilename: e.target.value })}
                          placeholder="waigaon-turmeric-polished"
                          className="w-full rounded-lg border border-[#D7CCB8] px-3 py-1.5 font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#5D4037] mb-1">Category</label>
                        <select
                          value={editor.category}
                          onChange={(e) => setEditor({ ...editor, category: e.target.value })}
                          className="w-full rounded-lg border border-[#D7CCB8] px-3 py-1.5"
                        >
                          {MEDIA_CATEGORIES.map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold text-[#5D4037] mb-1">Tags (comma separated)</label>
                      <input
                        type="text"
                        value={editor.tags}
                        onChange={(e) => setEditor({ ...editor, tags: e.target.value })}
                        className="w-full rounded-lg border border-[#D7CCB8] px-3 py-1.5"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input type="text" placeholder="Title (MR)" value={editor.title_mr} onChange={(e) => setEditor({ ...editor, title_mr: e.target.value })} className="rounded-lg border border-[#D7CCB8] px-2.5 py-1.5" />
                      <input type="text" placeholder="Title (HI)" value={editor.title_hi} onChange={(e) => setEditor({ ...editor, title_hi: e.target.value })} className="rounded-lg border border-[#D7CCB8] px-2.5 py-1.5" />
                      <input type="text" placeholder="Title (EN)" value={editor.title_en} onChange={(e) => setEditor({ ...editor, title_en: e.target.value })} className="rounded-lg border border-[#D7CCB8] px-2.5 py-1.5" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input type="text" placeholder="SEO Alt (MR)" value={editor.alt_mr} onChange={(e) => setEditor({ ...editor, alt_mr: e.target.value })} className="rounded-lg border border-[#D7CCB8] px-2.5 py-1.5" />
                      <input type="text" placeholder="SEO Alt (HI)" value={editor.alt_hi} onChange={(e) => setEditor({ ...editor, alt_hi: e.target.value })} className="rounded-lg border border-[#D7CCB8] px-2.5 py-1.5" />
                      <input type="text" placeholder="SEO Alt (EN)" value={editor.alt_en} onChange={(e) => setEditor({ ...editor, alt_en: e.target.value })} className="rounded-lg border border-[#D7CCB8] px-2.5 py-1.5" />
                    </div>
                  </>
                )}

                {editor.mode === 'replace' && (
                  <div className="rounded-xl border border-[#2E7D32]/30 bg-[#2E7D32]/5 p-4 text-xs text-[#3E2723]">
                    Replacing this photo generates new compressed WebP variants and updates every Product, Gallery item, Hero/About banner, and Blog post referencing the old file automatically.
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-3">
                  <button type="button" onClick={() => setEditor(null)} className="rounded-lg border border-[#D7CCB8] px-4 py-2 text-xs font-semibold cursor-pointer">
                    Cancel
                  </button>
                  <button type="submit" disabled={busyUpload} className="inline-flex items-center gap-1.5 rounded-lg bg-[#2E7D32] px-5 py-2 text-xs font-semibold text-white cursor-pointer">
                    <ImagePlus className="h-4 w-4" />
                    <span>{busyUpload ? 'Processing WebP...' : editor.mode === 'replace' ? 'Replace Everywhere' : 'Save to Media Library'}</span>
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Edit SEO Metadata & Rename Modal */}
      {editingMeta && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 overflow-y-auto">
          <form onSubmit={handleSaveMetadata} className="w-full max-w-xl rounded-2xl bg-white p-6 space-y-3 my-8 text-xs">
            <h3 className="font-display text-lg font-bold text-[#3E2723]">Edit SEO Filename, Titles &amp; Alt Texts</h3>
            <div className="grid grid-cols-2 gap-3">
              <input type="text" value={metaDraft.filename || ''} onChange={(e) => setMetaDraft({ ...metaDraft, filename: e.target.value })} placeholder="SEO Filename" className="rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num" />
              <select value={metaDraft.category || 'Premium Products'} onChange={(e) => setMetaDraft({ ...metaDraft, category: e.target.value })} className="rounded-lg border border-[#D7CCB8] px-3 py-2">
                {MEDIA_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <input type="text" value={metaDraft.tags || ''} onChange={(e) => setMetaDraft({ ...metaDraft, tags: e.target.value })} placeholder="Tags" className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2" />
            <div className="grid grid-cols-3 gap-2">
              <input type="text" value={metaDraft.title_mr || ''} onChange={(e) => setMetaDraft({ ...metaDraft, title_mr: e.target.value })} placeholder="Title MR" className="rounded-lg border border-[#D7CCB8] px-2.5 py-2" />
              <input type="text" value={metaDraft.title_hi || ''} onChange={(e) => setMetaDraft({ ...metaDraft, title_hi: e.target.value })} placeholder="Title HI" className="rounded-lg border border-[#D7CCB8] px-2.5 py-2" />
              <input type="text" value={metaDraft.title_en || ''} onChange={(e) => setMetaDraft({ ...metaDraft, title_en: e.target.value })} placeholder="Title EN" className="rounded-lg border border-[#D7CCB8] px-2.5 py-2" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input type="text" value={metaDraft.alt_mr || ''} onChange={(e) => setMetaDraft({ ...metaDraft, alt_mr: e.target.value })} placeholder="Alt Text MR" className="rounded-lg border border-[#D7CCB8] px-2.5 py-2" />
              <input type="text" value={metaDraft.alt_hi || ''} onChange={(e) => setMetaDraft({ ...metaDraft, alt_hi: e.target.value })} placeholder="Alt Text HI" className="rounded-lg border border-[#D7CCB8] px-2.5 py-2" />
              <input type="text" value={metaDraft.alt_en || ''} onChange={(e) => setMetaDraft({ ...metaDraft, alt_en: e.target.value })} placeholder="Alt Text EN" className="rounded-lg border border-[#D7CCB8] px-2.5 py-2" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingMeta(null)} className="rounded-lg border border-[#D7CCB8] px-4 py-2 font-semibold cursor-pointer">Cancel</button>
              <button type="submit" className="rounded-lg bg-[#3E2723] px-4 py-2 font-semibold text-white cursor-pointer">Save Metadata</button>
            </div>
          </form>
        </div>
      )}

      {/* Assign Media Anywhere Modal */}
      {assigningItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <form onSubmit={handleAssignSubmit} className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4 text-xs">
            <h3 className="font-display text-lg font-bold text-[#3E2723]">Assign Photo to Website Section</h3>
            <img src={assigningItem.thumb_url || assigningItem.url} alt={assigningItem.title_en} className="h-32 w-full rounded-xl object-cover border border-[#E6DEC8]" />
            <div>
              <label className="block font-semibold text-[#5D4037] mb-1">Destination Slot</label>
              <select
                value={assignType}
                onChange={(e) => {
                  const next = e.target.value as typeof assignType;
                  setAssignType(next);
                  if (next === 'blog') setAssignTargetId(blogPosts[0]?.id || 1);
                  else if (next === 'testimonial') setAssignTargetId(testimonials[0]?.id || 1);
                  else setAssignTargetId(products[0]?.id || 1);
                }}
                className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2"
              >
                <option value="product_main">Product Main Photo</option>
                <option value="product_gallery">Add to Product Multi-Image Gallery</option>
                <option value="hero">Home Page Hero Main Photo</option>
                <option value="hero_banner">Home Hero Slider Banner</option>
                <option value="about">About Us Farm Story Photo</option>
                <option value="logo">Mauli Agro Brand Logo</option>
                <option value="gallery">Public Facility Gallery (/gallery)</option>
                <option value="blog">Blog Article Cover Image</option>
                <option value="testimonial">Customer Testimonial Photo</option>
              </select>
            </div>

            {(assignType === 'product_main' || assignType === 'product_gallery') && (
              <div>
                <label className="block font-semibold text-[#5D4037] mb-1">Choose Product</label>
                <select value={assignTargetId} onChange={(e) => setAssignTargetId(Number(e.target.value))} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2">
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{p.title_en}</option>
                  ))}
                </select>
              </div>
            )}

            {assignType === 'blog' && (
              <div>
                <label className="block font-semibold text-[#5D4037] mb-1">Choose Blog Post</label>
                <select value={assignTargetId} onChange={(e) => setAssignTargetId(Number(e.target.value))} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2">
                  {blogPosts.map((b) => (
                    <option key={b.id} value={b.id}>{b.title_en}</option>
                  ))}
                </select>
              </div>
            )}

            {assignType === 'testimonial' && (
              <div>
                <label className="block font-semibold text-[#5D4037] mb-1">Choose Customer Testimonial</label>
                <select value={assignTargetId} onChange={(e) => setAssignTargetId(Number(e.target.value))} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2">
                  {testimonials.map((tm) => (
                    <option key={tm.id} value={tm.id}>{tm.author_name} · {tm.organization}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAssigningItem(null)} className="rounded-lg border border-[#D7CCB8] px-4 py-2 font-semibold cursor-pointer">Cancel</button>
              <button type="submit" className="inline-flex items-center gap-1 rounded-lg bg-[#2E7D32] px-4 py-2 font-semibold text-white cursor-pointer">
                <Check className="h-3.5 w-3.5" />
                <span>Assign Now</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Protection Warning Modal */}
      {deleteWarning && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4">
            <div className="flex items-center gap-2 text-[#C62828]">
              <AlertTriangle className="h-5 w-5" />
              <h3 className="font-display text-lg font-bold">Photo Currently In Use</h3>
            </div>
            <p className="text-xs text-[#5D4037]">
              <strong>{deleteWarning.item.title_en}</strong> is actively displayed in these places:
            </p>
            <ul className="space-y-1 rounded-xl border border-[#EFE7D6] bg-[#FDFBF7] p-3 text-xs text-[#3E2723]">
              {deleteWarning.usedIn.map((u, i) => (
                <li key={i}>• {u.type}: {u.label}</li>
              ))}
            </ul>
            <p className="text-[11px] text-[#6D4C41]">
              Tip: Use &ldquo;Replace Once&rdquo; if you want to swap the photo safely everywhere. Moving to Trash keeps it recoverable for 30 days.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteWarning(null)} className="rounded-lg border border-[#D7CCB8] px-4 py-2 text-xs font-semibold cursor-pointer">
                Keep Photo
              </button>
              <button
                type="button"
                onClick={() => handleDeleteClick(deleteWarning.item, true, false)}
                className="rounded-lg bg-[#C62828] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Move to 30-Day Trash
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Media Audit Log */}
      <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-lg font-bold text-[#3E2723]">Media Activity &amp; Audit Log</h3>
            <p className="text-xs text-[#6D4C41]">Tracks who uploaded, renamed, replaced, assigned, or deleted each media asset.</p>
          </div>
          <span className="font-mono-num text-xs font-semibold text-[#6D4C41]">{auditLogs.length} events</span>
        </div>
        {auditLogs.length === 0 ? (
          <div className="py-4 text-xs text-[#6D4C41]">No media changes recorded yet.</div>
        ) : (
          <div className="max-h-60 overflow-y-auto divide-y divide-[#F5EFE2] text-xs font-mono-num">
            {auditLogs.map((log) => (
              <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="text-[#3E2723]">
                  <strong className="text-[#2E7D32]">{log.action}</strong> · {log.actor_name} ({log.actor_role}) — {log.details}
                </span>
                <span className="text-[11px] text-[#6D4C41]">{log.created_at}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
