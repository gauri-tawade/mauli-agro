import QRCode from 'qrcode';
import JSZip from 'jszip';

export type QRPrintLayout = 'square' | 'visiting_card' | 'a4_poster' | 'product_sticker' | 'bag_label';

export interface QRRenderOptions {
  url: string;
  title: string;
  subtitle?: string;
  frameText: string;
  fgColor?: string;
  accentColor?: string;
  includeLogo?: boolean;
  logoUrl?: string;
  brandName?: string;
  phoneText?: string;
  addressText?: string;
  rateText?: string;
  layout?: QRPrintLayout;
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function renderQrPosterCanvas(opts: QRRenderOptions): Promise<HTMLCanvasElement> {
  const layout = opts.layout || 'square';
  const fgColor = opts.fgColor || '#2E7D32';
  const accentColor = opts.accentColor || '#F4C430';
  const brand = opts.brandName || 'Mauli Agro';

  // Physical print-grade 300+ DPI canvas sizes
  const dims: Record<QRPrintLayout, { w: number; h: number }> = {
    square: { w: 1000, h: 1180 },
    product_sticker: { w: 1000, h: 1180 }, // > 3.3 in @ 300 DPI (exceeds 2.5x2.5 cm minimum)
    bag_label: { w: 1200, h: 1500 }, // 4 x 5 in @ 300 DPI
    visiting_card: { w: 1050, h: 600 }, // 3.5 x 2 in @ 300 DPI
    a4_poster: { w: 1240, h: 1754 }, // A4 crisp print sheet
  };
  const { w, h } = dims[layout];

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Crisp pure white background for maximum QR contrast
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);

  // Subtle brand border
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = layout === 'visiting_card' ? 10 : 16;
  ctx.strokeRect(16, 16, w - 32, h - 32);

  const logoImg = opts.includeLogo !== false ? await loadImageSafe(opts.logoUrl || '/assets/aistudio/17_87aab12c.png') : null;

  if (layout === 'visiting_card') {
    // Left Info Zone + Right QR Zone
    ctx.fillStyle = '#3E2723';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText(brand, 60, 120);

    ctx.fillStyle = fgColor;
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(opts.title.slice(0, 38), 60, 170);

    ctx.fillStyle = '#5D4037';
    ctx.font = '22px sans-serif';
    if (opts.phoneText) ctx.fillText(opts.phoneText, 60, 240);
    if (opts.addressText) {
      const words = opts.addressText.split(' ');
      let line1 = '';
      let line2 = '';
      for (const word of words) {
        if ((line1 + ' ' + word).length <= 36) line1 = (line1 + ' ' + word).trim();
        else line2 = (line2 + ' ' + word).trim();
      }
      ctx.fillText(line1, 60, 290);
      if (line2) ctx.fillText(line2.slice(0, 38), 60, 324);
    }

    // Bottom frame pill banner
    ctx.fillStyle = accentColor;
    drawRoundedRect(ctx, 60, 440, 500, 68, 12);
    ctx.fill();
    ctx.fillStyle = '#3E2723';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(opts.frameText.slice(0, 34), 84, 483);

    const qrSize = 400;
    const qrX = w - qrSize - 64;
    const qrY = (h - qrSize) / 2;
    await drawQrMatrixWithLogo(ctx, opts.url, qrX, qrY, qrSize, fgColor, opts.includeLogo !== false, logoImg);
    return canvas;
  }

  // Vertical layouts: square, product_sticker, bag_label, a4_poster
  const topPad = layout === 'a4_poster' ? 95 : 64;
  ctx.textAlign = 'center';

  // Top Header Strip
  ctx.fillStyle = fgColor;
  ctx.font = `bold ${layout === 'a4_poster' ? 54 : 38}px sans-serif`;
  ctx.fillText(brand.toUpperCase(), w / 2, topPad + 24);

  ctx.fillStyle = '#3E2723';
  ctx.font = `bold ${layout === 'a4_poster' ? 40 : 30}px sans-serif`;
  ctx.fillText(opts.title.slice(0, 40), w / 2, topPad + (layout === 'a4_poster' ? 84 : 70));

  if (opts.rateText || opts.subtitle) {
    ctx.fillStyle = '#5D4037';
    ctx.font = `${layout === 'a4_poster' ? 30 : 24}px sans-serif`;
    ctx.fillText((opts.rateText || opts.subtitle || '').slice(0, 52), w / 2, topPad + (layout === 'a4_poster' ? 132 : 110));
  }

  // QR Code centered
  const qrSize = layout === 'a4_poster' ? 860 : layout === 'bag_label' ? 780 : 680;
  const qrX = (w - qrSize) / 2;
  const qrY = layout === 'a4_poster' ? 300 : layout === 'bag_label' ? 245 : 205;
  await drawQrMatrixWithLogo(ctx, opts.url, qrX, qrY, qrSize, fgColor, opts.includeLogo !== false, logoImg);

  // Frame CTA Strip below QR
  const bannerY = qrY + qrSize + (layout === 'a4_poster' ? 75 : 40);
  const bannerW = w - 120;
  const bannerH = layout === 'a4_poster' ? 110 : 88;
  ctx.fillStyle = accentColor;
  drawRoundedRect(ctx, 60, bannerY, bannerW, bannerH, 18);
  ctx.fill();

  ctx.fillStyle = '#3E2723';
  ctx.font = `bold ${layout === 'a4_poster' ? 38 : 30}px sans-serif`;
  ctx.fillText(opts.frameText.slice(0, 42), w / 2, bannerY + bannerH * 0.62);

  if (layout === 'a4_poster' || layout === 'bag_label') {
    ctx.fillStyle = '#5D4037';
    ctx.font = `${layout === 'a4_poster' ? 26 : 22}px sans-serif`;
    if (opts.phoneText) {
      ctx.fillText(opts.phoneText, w / 2, bannerY + bannerH + (layout === 'a4_poster' ? 75 : 58));
    }
    if (opts.addressText) {
      ctx.fillText(opts.addressText.slice(0, 62), w / 2, bannerY + bannerH + (layout === 'a4_poster' ? 120 : 96));
    }
  }

  ctx.textAlign = 'left';
  return canvas;
}

async function drawQrMatrixWithLogo(
  ctx: CanvasRenderingContext2D,
  url: string,
  x: number,
  y: number,
  size: number,
  fgColor: string,
  includeLogo: boolean,
  logoImg: HTMLImageElement | null
) {
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, url, {
    width: size,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: {
      dark: fgColor,
      light: '#FFFFFF',
    },
  });
  ctx.drawImage(qrCanvas, x, y, size, size);

  if (includeLogo) {
    const badgeSize = Math.round(size * 0.2);
    const bx = x + (size - badgeSize) / 2;
    const by = y + (size - badgeSize) / 2;
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRect(ctx, bx - 8, by - 8, badgeSize + 16, badgeSize + 16, 16);
    ctx.fill();
    ctx.strokeStyle = '#F4C430';
    ctx.lineWidth = 4;
    ctx.stroke();

    if (logoImg) {
      ctx.drawImage(logoImg, bx, by, badgeSize, badgeSize);
    } else {
      ctx.fillStyle = '#3E2723';
      ctx.textAlign = 'center';
      ctx.font = `bold ${Math.round(badgeSize * 0.34)}px sans-serif`;
      ctx.fillText('MA', bx + badgeSize / 2, by + badgeSize * 0.62);
      ctx.textAlign = 'left';
    }
  }
}

export async function generateBrandedQrSvg(opts: QRRenderOptions): Promise<string> {
  const fgColor = opts.fgColor || '#2E7D32';
  const accentColor = opts.accentColor || '#F4C430';
  const rawSvg = await QRCode.toString(opts.url, {
    type: 'svg',
    errorCorrectionLevel: 'H',
    margin: 2,
    width: 600,
    color: { dark: fgColor, light: '#FFFFFF' },
  });

  const innerMatch = /<svg[^>]*viewBox="([^"]+)"[^>]*>([\s\S]*?)<\/svg>/i.exec(rawSvg);
  const viewBox = innerMatch?.[1] || '0 0 41 41';
  const inner = innerMatch?.[2] || rawSvg;

  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const logoOverlay =
    opts.includeLogo !== false
      ? `<rect x="238" y="298" width="124" height="124" rx="16" fill="#FFFFFF" stroke="${esc(accentColor)}" stroke-width="5"/>
         <text x="300" y="370" text-anchor="middle" font-family="sans-serif" font-size="34" font-weight="bold" fill="#3E2723">MA</text>`
      : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="600" height="720" viewBox="0 0 600 720">
  <rect x="0" y="0" width="600" height="720" fill="#FFFFFF"/>
  <rect x="10" y="10" width="580" height="700" rx="18" fill="none" stroke="${esc(accentColor)}" stroke-width="10"/>
  <text x="300" y="54" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="bold" fill="${esc(fgColor)}">${esc((opts.brandName || 'Mauli Agro').toUpperCase())}</text>
  <text x="300" y="88" text-anchor="middle" font-family="sans-serif" font-size="18" font-weight="bold" fill="#3E2723">${esc(opts.title.slice(0, 42))}</text>
  <svg x="60" y="110" width="480" height="480" viewBox="${esc(viewBox)}">
    ${inner}
  </svg>
  ${logoOverlay}
  <rect x="44" y="616" width="512" height="62" rx="12" fill="${esc(accentColor)}"/>
  <text x="300" y="655" text-anchor="middle" font-family="sans-serif" font-size="20" font-weight="bold" fill="#3E2723">${esc(opts.frameText.slice(0, 40))}</text>
</svg>`;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadQrPng(opts: QRRenderOptions, filename: string) {
  const canvas = await renderQrPosterCanvas(opts);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png', 1.0);
  });
  triggerDownload(blob, filename.endsWith('.png') ? filename : `${filename}.png`);
}

export async function downloadQrSvg(opts: QRRenderOptions, filename: string) {
  const svg = await generateBrandedQrSvg(opts);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  triggerDownload(blob, filename.endsWith('.svg') ? filename : `${filename}.svg`);
}

// Build a standards-compliant 300+ DPI PDF-1.4 document embedding a high-res JPEG canvas
function buildPdfFromJpeg(jpegBytes: Uint8Array, imgPxW: number, imgPxH: number, pagePtW: number, pagePtH: number): Blob {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let offset = 0;
  const xrefOffsets: number[] = [0];

  const pushStr = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    offset += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    offset += b.length;
  };

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  // 1: Catalog
  xrefOffsets.push(offset);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages
  xrefOffsets.push(offset);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  // 3: Page
  xrefOffsets.push(offset);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pagePtW} ${pagePtH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  // 4: Image XObject (DCTDecode = JPEG)
  xrefOffsets.push(offset);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgPxW} /Height ${imgPxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  // 5: Content stream placing image full-bleed inside page bounds
  const contentStr = `q\n${pagePtW} 0 0 ${pagePtH} 0 0 cm\n/Im0 Do\nQ\n`;
  xrefOffsets.push(offset);
  pushStr(`5 0 obj\n<< /Length ${contentStr.length} >>\nstream\n${contentStr}endstream\nendobj\n`);

  const xrefPos = offset;
  pushStr(`xref\n0 ${xrefOffsets.length}\n0000000000 65535 f \n`);
  for (let i = 1; i < xrefOffsets.length; i++) {
    pushStr(`${String(xrefOffsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${xrefOffsets.length} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`);

  const blobParts: BlobPart[] = chunks.map((u) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer);
  return new Blob(blobParts, { type: 'application/pdf' });
}

export async function downloadQrPdf(opts: QRRenderOptions, filename: string) {
  const layout = opts.layout || 'a4_poster';
  const canvas = await renderQrPosterCanvas({ ...opts, layout });
  const jpegBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PDF JPEG encode failed'))), 'image/jpeg', 0.95);
  });
  const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());

  // Exact PDF points (1 in = 72 pt) so 1000+ px canvas prints at 300+ DPI
  const ptDims: Record<QRPrintLayout, { w: number; h: number }> = {
    square: { w: 240, h: 283 }, // ~8.5 x 10 cm @ 300 DPI
    product_sticker: { w: 216, h: 255 }, // 3 x 3.5 in (> 2.5 cm minimum)
    bag_label: { w: 288, h: 360 }, // 4 x 5 in
    visiting_card: { w: 252, h: 144 }, // 3.5 x 2 in
    a4_poster: { w: 595, h: 842 }, // Standard A4
  };
  const pt = ptDims[layout];
  const pdfBlob = buildPdfFromJpeg(jpegBytes, canvas.width, canvas.height, pt.w, pt.h);
  triggerDownload(pdfBlob, filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

export async function printQrLayout(opts: QRRenderOptions) {
  const canvas = await renderQrPosterCanvas(opts);
  const dataUrl = canvas.toDataURL('image/png', 1.0);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) return;
  doc.open();
  doc.write(
    `<!doctype html><html><head><title>Print QR - ${opts.title}</title><style>@page{margin:12mm;}body{margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#fff;}img{max-width:100%;max-height:95vh;object-fit:contain;}</style></head><body><img src="${dataUrl}" onload="window.focus();window.print();" /></body></html>`
  );
  doc.close();
  window.setTimeout(() => {
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
  }, 15000);
}

export interface BulkQrManifestEntry {
  code: string;
  title: string;
  qrType: string;
  isDynamic: boolean;
  targetUrl: string;
  qrEncodedUrl: string;
  renderOpts: QRRenderOptions;
}

function csvCell(val: string | boolean): string {
  const str = String(val ?? '').replace(/"/g, '""');
  return `"${str}"`;
}

export async function downloadBulkQrManifestZip(
  entries: BulkQrManifestEntry[],
  zipFilename = 'mauli-agro-qr-manifest-pack.zip'
) {
  const zip = new JSZip();
  const folder = zip.folder('mauli-agro-qrs')!;
  const csvRows = [
    ['code', 'title', 'type', 'mode', 'target_url', 'encoded_qr_url', 'png_file', 'svg_file', 'tracking_note'].join(','),
  ];

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const safeSlug =
      entry.code
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-|-$/g, '') || `qr-${i + 1}`;
    const pngName = `${safeSlug}.png`;
    const svgName = `${safeSlug}.svg`;

    const canvas = await renderQrPosterCanvas({ ...entry.renderOpts, layout: entry.renderOpts.layout || 'product_sticker' });
    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png', 1.0);
    });
    const svgText = await generateBrandedQrSvg(entry.renderOpts);

    folder.file(pngName, pngBlob);
    folder.file(svgName, svgText);

    csvRows.push(
      [
        csvCell(entry.code),
        csvCell(entry.title),
        csvCell(entry.qrType),
        csvCell(entry.isDynamic ? 'Dynamic (/r/ tracked)' : 'Static (Direct URL)'),
        csvCell(entry.targetUrl),
        csvCell(entry.qrEncodedUrl),
        csvCell(`mauli-agro-qrs/${pngName}`),
        csvCell(`mauli-agro-qrs/${svgName}`),
        csvCell(entry.isDynamic ? 'Scan count & analytics recorded' : 'Static QR scans cannot be counted'),
      ].join(',')
    );
  }

  zip.file('manifest.csv', '\uFEFF' + csvRows.join('\n'));
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(zipBlob, zipFilename);
}

export async function downloadBulkProductQrsZip(items: QRRenderOptions[], zipFilename = 'mauli-agro-product-qrs.zip') {
  const zip = new JSZip();
  const folder = zip.folder('mauli-agro-product-qrs')!;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const safeSlug = item.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || `product-${i + 1}`;
    const canvas = await renderQrPosterCanvas({ ...item, layout: 'product_sticker' });
    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png', 1.0);
    });
    const svgText = await generateBrandedQrSvg(item);
    folder.file(`${safeSlug}.png`, pngBlob);
    folder.file(`${safeSlug}.svg`, svgText);
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(zipBlob, zipFilename);
}
