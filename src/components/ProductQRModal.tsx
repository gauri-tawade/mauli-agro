import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, FileDown, MessageCircle, Printer, QrCode, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { formatUnitShort, pickLang, type Product } from '../types.ts';
import { downloadQrPdf, downloadQrPng, downloadQrSvg, printQrLayout, renderQrPosterCanvas } from '../utils/qrExport.ts';

interface ProductQRModalProps {
  product: Product | null;
  rateInr?: number;
  unit?: string;
  onClose: () => void;
}

export const ProductQRModal: React.FC<ProductQRModalProps> = ({ product, rateInr, unit, onClose }) => {
  const { lang, business, registerModalBackHandler } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!product) return;
    return registerModalBackHandler(onClose);
  }, [product, onClose, registerModalBackHandler]);

  const title = product ? pickLang(product as unknown as Record<string, unknown>, 'title', lang) : '';
  const shortUrl = product ? `${window.location.origin}/q/${product.slug}` : '';
  const frameText =
    lang === 'mr'
      ? 'आजचा दर व तपशील पाहण्यासाठी स्कॅन करा'
      : lang === 'hi'
      ? 'आज का भाव व विवरण देखने के लिए स्कैन करें'
      : "Scan for Today's Rate";
  const rateText = rateInr ? `₹${rateInr.toLocaleString('en-IN')} / ${formatUnitShort(unit)}` : undefined;

  const qrOpts = {
    url: shortUrl,
    title,
    rateText,
    frameText,
    fgColor: '#2E7D32',
    accentColor: '#F4C430',
    includeLogo: true,
    logoUrl: business.logo_url,
    brandName: business.name,
    phoneText: business.phones[0],
    addressText: business.address,
    layout: 'product_sticker' as const,
  };

  useEffect(() => {
    if (!product) return;
    let cancelled = false;
    renderQrPosterCanvas(qrOpts).then((generated) => {
      if (cancelled || !canvasRef.current) return;
      const dest = canvasRef.current;
      dest.width = generated.width;
      dest.height = generated.height;
      const ctx = dest.getContext('2d');
      ctx?.drawImage(generated, 0, 0);
    });
    return () => {
      cancelled = true;
    };
  }, [product?.id, lang, rateInr]);

  if (!product) return null;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shortUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard fallback ignored
    }
  };

  const waShareUrl = `https://wa.me/?text=${encodeURIComponent(
    `${title} — ${rateText || ''}\n${business.name}\n${shortUrl}`
  )}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Product QR Code"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#E6DEC8] bg-white p-5 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-[#2E7D32] shrink-0" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#3E2723]">{title}</h2>
              <p className="text-xs text-[#6D4C41]">
                {lang === 'mr'
                  ? 'व्यापारी आणि ग्राहकांसोबत थेट QR शेअर करा'
                  : lang === 'hi'
                  ? 'व्यापारियों और ग्राहकों के साथ उत्पाद QR साझा करें'
                  : 'Share dynamic product QR with dealers & buyers'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR Modal"
            className="rounded-lg border border-[#E6DEC8] p-1.5 text-[#5D4037] hover:bg-[#FDFBF7] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col items-center rounded-xl border border-[#E6DEC8] bg-[#FDFBF7] p-4">
          <canvas ref={canvasRef} className="w-56 h-auto rounded-lg bg-white shadow-xs" />
          <div className="mt-2 font-mono-num text-[11px] text-[#5D4037] break-all text-center">{shortUrl}</div>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <button
            type="button"
            onClick={copyLink}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D7CCB8] bg-white px-3 py-2 font-semibold text-[#3E2723] hover:bg-[#FDFBF7] cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#2E7D32]" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copied' : 'Copy Link'}</span>
          </button>
          <a
            href={waShareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2E7D32] px-3 py-2 font-semibold text-white hover:bg-[#236327]"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>Share WhatsApp</span>
          </a>
        </div>

        <div className="grid grid-cols-4 gap-2 text-[11px]">
          <button
            type="button"
            onClick={() => downloadQrPng(qrOpts, `${product.slug}-qr.png`)}
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#F4C430] px-2 py-2 font-semibold text-[#3E2723] hover:bg-[#EAA221] cursor-pointer"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>PNG</span>
          </button>
          <button
            type="button"
            onClick={() => downloadQrSvg(qrOpts, `${product.slug}-qr.svg`)}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#D7CCB8] bg-white px-2 py-2 font-semibold text-[#3E2723] hover:bg-[#FDFBF7] cursor-pointer"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>SVG</span>
          </button>
          <button
            type="button"
            onClick={() => downloadQrPdf(qrOpts, `${product.slug}-sticker.pdf`)}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#D7CCB8] bg-white px-2 py-2 font-semibold text-[#3E2723] hover:bg-[#FDFBF7] cursor-pointer"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={() => printQrLayout(qrOpts)}
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#3E2723] px-2 py-2 font-semibold text-white hover:bg-[#2A1A17] cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>
    </div>
  );
};
