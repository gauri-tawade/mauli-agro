export interface ImageCropRect {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  w: number; // normalized 0..1
  h: number; // normalized 0..1
}

export interface ProcessMediaOptions {
  rotation?: 0 | 90 | 180 | 270;
  crop?: ImageCropRect;
  maxWidth?: number;
  minWidth?: number;
  minHeight?: number;
  quality?: number;
  watermark?: boolean;
  watermarkLabel?: string;
  logoUrl?: string;
}

export interface ProcessedMediaResult {
  dataUrl: string;
  thumbDataUrl: string;
  mediumDataUrl: string;
  largeDataUrl: string;
  width: number;
  height: number;
  isVideo?: boolean;
}

export const MAX_MEDIA_BYTES = 10 * 1024 * 1024;

export function validateClientMediaFile(file: File): string | null {
  if (file.size > MAX_MEDIA_BYTES) {
    return `"${file.name}" is ${(file.size / (1024 * 1024)).toFixed(1)} MB. Max allowed file size is 10 MB.`;
  }
  const lower = file.name.toLowerCase();
  const isImage =
    file.type.startsWith('image/') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.png') ||
    lower.endsWith('.webp') ||
    lower.endsWith('.heic') ||
    lower.endsWith('.heif');
  const isMp4 = file.type === 'video/mp4' || lower.endsWith('.mp4');
  if (!isImage && !isMp4) {
    return `"${file.name}" format is unsupported. Allowed: JPG, PNG, WebP, HEIC, or MP4 video.`;
  }
  return null;
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

async function decodeWithOrientation(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; cleanup?: () => void }> {
  if ('createImageBitmap' in window) {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement if browser cannot decode EXIF/HEIC natively via createImageBitmap
    }
  }

  const dataUrl = await fileToDataUrl(file);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error(`Unable to decode "${file.name}". If HEIC from iPhone, convert or ensure Safari/Chrome HEIC support.`));
    el.src = dataUrl;
  });
  return { source: img, width: img.naturalWidth || img.width, height: img.naturalHeight || img.height };
}

function drawResizedVariant(sourceCanvas: HTMLCanvasElement, targetMaxWidth: number, quality: number): string {
  const scale = sourceCanvas.width > targetMaxWidth ? targetMaxWidth / sourceCanvas.width : 1;
  const w = Math.max(1, Math.round(sourceCanvas.width * scale));
  const h = Math.max(1, Math.round(sourceCanvas.height * scale));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return sourceCanvas.toDataURL('image/webp', quality);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sourceCanvas, 0, 0, w, h);
  return c.toDataURL('image/webp', quality);
}

export async function processImageForUpload(file: File, options: ProcessMediaOptions = {}): Promise<ProcessedMediaResult> {
  const err = validateClientMediaFile(file);
  if (err) throw new Error(err);

  const lower = file.name.toLowerCase();
  if (file.type === 'video/mp4' || lower.endsWith('.mp4')) {
    const dataUrl = await fileToDataUrl(file);
    return {
      dataUrl,
      thumbDataUrl: '',
      mediumDataUrl: '',
      largeDataUrl: '',
      width: 0,
      height: 0,
      isVideo: true,
    };
  }

  const decoded = await decodeWithOrientation(file);
  try {
    if (
      (options.minWidth && decoded.width < options.minWidth) ||
      (options.minHeight && decoded.height < options.minHeight)
    ) {
      const reqW = options.minWidth || 800;
      const reqH = options.minHeight || 800;
      throw new Error(
        `"${file.name}" is ${decoded.width}×${decoded.height} px. Minimum required dimensions for product photos are ${reqW}×${reqH} px.`
      );
    }

    const rot = options.rotation || 0;
    const rotatedSwap = rot === 90 || rot === 270;
    const rotW = rotatedSwap ? decoded.height : decoded.width;
    const rotH = rotatedSwap ? decoded.width : decoded.height;

    const rotCanvas = document.createElement('canvas');
    rotCanvas.width = rotW;
    rotCanvas.height = rotH;
    const rCtx = rotCanvas.getContext('2d');
    if (!rCtx) throw new Error('Canvas context unavailable');

    rCtx.save();
    rCtx.translate(rotW / 2, rotH / 2);
    rCtx.rotate((rot * Math.PI) / 180);
    rCtx.drawImage(decoded.source, -decoded.width / 2, -decoded.height / 2);
    rCtx.restore();

    // Crop rect
    const crop = options.crop || { x: 0, y: 0, w: 1, h: 1 };
    const sx = Math.max(0, Math.round(crop.x * rotW));
    const sy = Math.max(0, Math.round(crop.y * rotH));
    const sw = Math.max(20, Math.min(rotW - sx, Math.round(crop.w * rotW)));
    const sh = Math.max(20, Math.min(rotH - sy, Math.round(crop.h * rotH)));

    const maxWidth = options.maxWidth || 1400;
    const quality = options.quality || 0.85;
    const finalScale = sw > maxWidth ? maxWidth / sw : 1;
    const outW = Math.max(1, Math.round(sw * finalScale));
    const outH = Math.max(1, Math.round(sh * finalScale));

    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const oCtx = outCanvas.getContext('2d');
    if (!oCtx) throw new Error('Canvas context unavailable');
    oCtx.imageSmoothingEnabled = true;
    oCtx.imageSmoothingQuality = 'high';
    oCtx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, outW, outH);

    // Optional Mauli Agro logo + text watermark badge
    if (options.watermark) {
      const label = options.watermarkLabel || 'MAULI AGRO · VASMAT';
      const padX = Math.max(14, Math.round(outW * 0.018));
      const padY = Math.max(12, Math.round(outH * 0.025));
      const fontSize = Math.max(13, Math.round(outW * 0.021));
      const logoSrc = options.logoUrl || '/assets/aistudio/17_87aab12c.png';

      let logoImg: HTMLImageElement | null = null;
      try {
        logoImg = await new Promise<HTMLImageElement | null>((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          const timer = window.setTimeout(() => resolve(null), 1500);
          img.onload = () => {
            window.clearTimeout(timer);
            resolve(img);
          };
          img.onerror = () => {
            window.clearTimeout(timer);
            resolve(null);
          };
          img.src = logoSrc;
        });
      } catch {
        logoImg = null;
      }

      oCtx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`;
      const textWidth = oCtx.measureText(label).width;
      const logoSize = logoImg ? Math.round(fontSize * 1.45) : 0;
      const logoGap = logoImg ? Math.round(fontSize * 0.5) : 0;
      const pillW = textWidth + logoSize + logoGap + padX * 1.4;
      const pillH = Math.max(fontSize + 14, logoSize + 10);
      const bx = outW - pillW - padX;
      const by = outH - pillH - padY;

      oCtx.fillStyle = 'rgba(62, 39, 35, 0.78)';
      oCtx.beginPath();
      oCtx.roundRect(bx, by, pillW, pillH, 8);
      oCtx.fill();

      let textX = bx + padX * 0.7;
      if (logoImg) {
        const ly = by + (pillH - logoSize) / 2;
        oCtx.save();
        oCtx.beginPath();
        oCtx.roundRect(textX, ly, logoSize, logoSize, 4);
        oCtx.clip();
        oCtx.drawImage(logoImg, textX, ly, logoSize, logoSize);
        oCtx.restore();
        textX += logoSize + logoGap;
      }

      oCtx.fillStyle = '#F4C430';
      oCtx.textBaseline = 'middle';
      oCtx.fillText(label, textX, by + pillH / 2 + 1);
    }

    const dataUrl = outCanvas.toDataURL('image/webp', quality);
    const thumbDataUrl = drawResizedVariant(outCanvas, 320, 0.78);
    const mediumDataUrl = drawResizedVariant(outCanvas, 800, 0.82);
    const largeDataUrl = drawResizedVariant(outCanvas, 1400, quality);

    return {
      dataUrl,
      thumbDataUrl,
      mediumDataUrl,
      largeDataUrl,
      width: outW,
      height: outH,
    };
  } finally {
    decoded.cleanup?.();
  }
}

export async function compressImageToWebP(file: File, maxWidth = 1400, quality = 0.84): Promise<string> {
  const res = await processImageForUpload(file, { maxWidth, quality });
  return res.dataUrl;
}

export function uploadMediaWithProgress(
  payload: Record<string, unknown>,
  token: string | null,
  onProgress: (pct: number) => void
): Promise<{ item: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/admin/media/upload');
    xhr.setRequestHeader('Content-Type', 'application/json');
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress(Math.min(95, Math.round((ev.loaded / ev.total) * 100)));
      }
    };
    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress(100);
          resolve(parsed);
        } else {
          reject(new Error(parsed.error || `Upload failed with status ${xhr.status}`));
        }
      } catch {
        reject(new Error(`Upload failed with status ${xhr.status}`));
      }
    };
    xhr.onerror = () => reject(new Error('Network connection error during upload. Please retry.'));
    xhr.onabort = () => reject(new Error('Upload aborted.'));
    xhr.send(JSON.stringify(payload));
  });
}

