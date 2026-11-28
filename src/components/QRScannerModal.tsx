import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertTriangle,
  Camera,
  ExternalLink,
  Flashlight,
  FlashlightOff,
  ImageUp,
  Package,
  Phone,
  QrCode,
  UserCheck,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { pickLang, type Product } from '../types.ts';

interface QRScannerModalProps {
  open: boolean;
  onClose: () => void;
}

interface ScanResolution {
  resolvedTarget: string;
  actionType: 'internal' | 'trusted_external' | 'unknown_external' | 'vcard';
  qrSourceLabel: string;
  product: Product | null;
}

interface LookupResult {
  query: string;
  products: Product[];
  orders: Array<{ id: number; order_number: string; product_name: string; quantity_kg: number; total_inr: number; status: string; tracking_note: string }>;
  quotations: Array<{ id: number; quote_number: string; customer_name: string; customer_mobile: string; product_name: string; quantity_kg: number; total_inr: number; status: string }>;
  customers: Array<{ id: number; name: string; mobile: string; company_name: string; district: string; gst_number: string; corporate_code: string }>;
}

export const QRScannerModal: React.FC<QRScannerModalProps> = ({ open, onClose }) => {
  const { lang, user, navigate, apiFetch, setActiveQrSource, registerModalBackHandler } = useApp();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const handledRef = useRef(false);

  const [cameraError, setCameraError] = useState('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [scanningText, setScanningText] = useState('');
  const [pendingExternal, setPendingExternal] = useState<ScanResolution | null>(null);
  const [lookupResult, setLookupResult] = useState<LookupResult | null>(null);
  const [vcardPayload, setVcardPayload] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState('');

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }
    return registerModalBackHandler(() => {
      stopCamera();
      onClose();
    });
  }, [open, onClose, stopCamera, registerModalBackHandler]);

  const handleDecodedValue = useCallback(
    async (rawVal: string) => {
      if (handledRef.current) return;
      handledRef.current = true;
      stopCamera();
      setScanningText(rawVal);

      try {
        const res = await apiFetch<ScanResolution>('/api/qr/scan', {
          method: 'POST',
          body: JSON.stringify({ raw_value: rawVal, lang }),
        });

        setActiveQrSource(res.qrSourceLabel || 'QR Scan');

        // Privileged staff/admin warehouse lookup if matching product/order/customer/quote
        if (user && (user.role === 'admin' || user.role === 'staff')) {
          try {
            const lk = await apiFetch<LookupResult>(`/api/qr/lookup?q=${encodeURIComponent(rawVal)}`);
            if (lk.orders.length || lk.quotations.length || lk.customers.length || lk.products.length) {
              setLookupResult(lk);
              return;
            }
          } catch {
            // fallback to normal action
          }
        }

        if (res.actionType === 'vcard') {
          setVcardPayload(res.resolvedTarget);
          return;
        }

        if (res.actionType === 'internal') {
          onClose();
          navigate(res.resolvedTarget);
          return;
        }

        if (res.actionType === 'trusted_external') {
          setPendingExternal(res);
          return;
        }

        setPendingExternal(res);
      } catch (err) {
        setCameraError((err as Error).message);
        handledRef.current = false;
      }
    },
    [apiFetch, lang, navigate, onClose, setActiveQrSource, stopCamera, user]
  );

  const startCamera = useCallback(async () => {
    handledRef.current = false;
    setCameraError('');
    setPendingExternal(null);
    setLookupResult(null);
    setVcardPayload(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        lang === 'mr'
          ? 'या ब्राउझरमध्ये थेट कॅमेरा उपलब्ध नाही. कृपया खाली QR फोटो अपलोड करा.'
          : lang === 'hi'
          ? 'इस ब्राउज़र में लाइव कैमरा उपलब्ध नहीं है। कृपया नीचे QR फोटो अपलोड करें।'
          : 'Live camera is unavailable here. Please upload a QR image below.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;

      const track = stream.getVideoTracks()[0];
      const caps = (track.getCapabilities ? track.getCapabilities() : {}) as { torch?: boolean };
      setTorchSupported(Boolean(caps.torch));

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      const tick = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas || handledRef.current) return;
        if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const decoded = jsQR(imgData.data, imgData.width, imgData.height, { inversionAttempts: 'attemptBoth' });
            if (decoded?.data) {
              void handleDecodedValue(decoded.data);
              return;
            }
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      setCameraError(
        lang === 'mr'
          ? 'कॅमेरा परवानगी नाकारली गेली किंवा कॅमेरा सापडला नाही. तुम्ही गॅलरीतून QR फोटो अपलोड करू शकता.'
          : lang === 'hi'
          ? 'कैमरा अनुमति नहीं मिली। आप नीचे गैलरी से QR फ़ोटो अपलोड कर सकते हैं।'
          : 'Camera permission was denied or no camera was detected. Use "Upload QR Image" below.'
      );
    }
  }, [handleDecodedValue, lang]);

  useEffect(() => {
    if (open) {
      void startCamera();
    }
    return () => stopCamera();
  }, [open, startCamera, stopCamera]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleUploadQrImage = async (file: File) => {
    setCameraError('');
    try {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          const data = ctx.getImageData(0, 0, c.width, c.height);
          const code = jsQR(data.data, data.width, data.height, { inversionAttempts: 'attemptBoth' });
          URL.revokeObjectURL(url);
          if (code?.data) {
            handledRef.current = false;
            void handleDecodedValue(code.data);
          } else {
            setCameraError(
              lang === 'mr'
                ? 'या फोटोमध्ये स्पष्ट QR कोड सापडला नाही. कृपया स्पष्ट फोटो निवडा.'
                : lang === 'hi'
                ? 'इस फ़ोटो में कोई स्पष्ट QR कोड नहीं मिला।'
                : 'No readable QR code found in the uploaded image.'
            );
          }
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        setCameraError('Could not read uploaded image.');
      };
      img.src = url;
    } catch {
      setCameraError('Failed to process uploaded image.');
    }
  };

  const downloadVcf = (vcf: string) => {
    const blob = new Blob([vcf], { type: 'text/vcard;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mauli-agro-contact.vcf';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="QR Code Scanner"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#E6DEC8] bg-white p-5 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <QrCode className="h-5 w-5 text-[#2E7D32] shrink-0" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#3E2723]">
                {lang === 'mr' ? 'माऊली अ‍ॅग्रो QR स्कॅनर' : lang === 'hi' ? 'माउली एग्रो QR स्कैनर' : 'Mauli Agro QR Scanner'}
              </h2>
              <p className="text-xs text-[#6D4C41]">
                {lang === 'mr'
                  ? 'हळदीचे उत्पादन, आजचा भाव किंवा पोत्याचा QR कोड स्कॅन करा.'
                  : lang === 'hi'
                  ? 'उत्पाद, आज का भाव या बैग QR कोड स्कैन करें।'
                  : 'Point camera at any product, rate board, or bag QR code.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close Scanner"
            className="rounded-lg border border-[#E6DEC8] p-1.5 text-[#5D4037] hover:bg-[#FDFBF7] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Camera Viewport */}
        {!pendingExternal && !lookupResult && !vcardPayload && (
          <div className="space-y-3">
            <div className="relative overflow-hidden rounded-xl border border-[#E6DEC8] bg-[#1C1412] aspect-[4/3] flex items-center justify-center">
              <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
              <canvas ref={canvasRef} className="hidden" />
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="h-44 w-44 rounded-2xl border-2 border-[#F4C430] shadow-[0_0_0_9999px_rgba(0,0,0,0.32)]" />
              </div>

              {torchSupported && (
                <button
                  type="button"
                  onClick={toggleTorch}
                  className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  {torchOn ? <FlashlightOff className="h-4 w-4 text-[#F4C430]" /> : <Flashlight className="h-4 w-4" />}
                  <span>{torchOn ? 'Flash Off' : 'Torch'}</span>
                </button>
              )}
            </div>

            {cameraError && (
              <div className="rounded-xl border border-[#EAA221]/40 bg-[#FDFBF7] p-3 text-xs text-[#5D4037] space-y-2">
                <div className="flex items-start gap-2">
                  <Camera className="h-4 w-4 text-[#C62828] shrink-0 mt-0.5" />
                  <span>{cameraError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="rounded-lg border border-[#D7CCB8] bg-white px-3 py-1.5 text-xs font-semibold text-[#3E2723] cursor-pointer"
                >
                  {lang === 'mr' ? 'पुन्हा कॅमेरा सुरू करा' : lang === 'hi' ? 'कैमरा पुनः प्रयास करें' : 'Retry Camera'}
                </button>
              </div>
            )}

            {/* Upload QR Image Fallback */}
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadQrImage(f);
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#F4C430] px-4 py-2.5 text-xs font-semibold text-[#3E2723] hover:bg-[#EAA221] cursor-pointer"
              >
                <ImageUp className="h-4 w-4" />
                <span>
                  {lang === 'mr' ? 'QR फोटो अपलोड करा' : lang === 'hi' ? 'QR इमेज अपलोड करें' : 'Upload QR Image'}
                </span>
              </button>
            </div>

            {/* Direct Code Lookup / Test Entry */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!manualInput.trim()) return;
                handledRef.current = false;
                void handleDecodedValue(manualInput.trim());
              }}
              className="flex gap-2 pt-1 border-t border-[#EFE7D6]"
            >
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder={
                  lang === 'mr'
                    ? 'किंवा QR कोड / लिंक टाका (उदा. /q/rates)'
                    : lang === 'hi'
                    ? 'या QR कोड / लिंक दर्ज करें (जैसे /q/rates)'
                    : 'Or paste QR link / code (e.g. /q/rates)'
                }
                className="flex-1 rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs font-mono-num"
              />
              <button type="submit" className="rounded-lg bg-[#3E2723] px-4 py-2 text-xs font-semibold text-white cursor-pointer">
                {lang === 'mr' ? 'तपासा' : lang === 'hi' ? 'खोलें' : 'Open'}
              </button>
            </form>
          </div>
        )}

        {/* vCard Download View */}
        {vcardPayload && (
          <div className="rounded-xl border border-[#E6DEC8] bg-[#FDFBF7] p-4 space-y-3">
            <div className="flex items-center gap-2 font-bold text-[#3E2723]">
              <Phone className="h-4 w-4 text-[#2E7D32]" />
              <span>Mauli Agro Contact Card (vCard)</span>
            </div>
            <p className="text-xs text-[#5D4037]">Babarao Kadam · +91 9822558922 · Gat No. 44, Malvata, Vasmat, Hingoli</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => downloadVcf(vcardPayload)}
                className="flex-1 rounded-lg bg-[#2E7D32] py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Save Contact (.vcf)
              </button>
              <button
                type="button"
                onClick={() => void startCamera()}
                className="rounded-lg border border-[#D7CCB8] bg-white px-4 py-2 text-xs font-semibold text-[#3E2723] cursor-pointer"
              >
                Scan Another
              </button>
            </div>
          </div>
        )}

        {/* External / Action Warning Confirmation */}
        {pendingExternal && (
          <div className="rounded-xl border border-[#EAA221] bg-[#FDFBF7] p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-5 w-5 text-[#EAA221] shrink-0 mt-0.5" />
              <div className="space-y-1 min-w-0">
                <div className="text-sm font-bold text-[#3E2723]">
                  {pendingExternal.actionType === 'unknown_external'
                    ? lang === 'mr'
                      ? 'बाह्य लिंक सावधानता'
                      : lang === 'hi'
                      ? 'बाहरी लिंक चेतावनी'
                      : 'External Link Warning'
                    : lang === 'mr'
                    ? 'लिंक उघडायची का?'
                    : lang === 'hi'
                    ? 'लिंक खोलें?'
                    : 'Open Scanned Destination'}
                </div>
                <p className="text-xs text-[#5D4037]">
                  {pendingExternal.actionType === 'unknown_external'
                    ? 'This QR points to an external domain outside Mauli Agro. Only continue if you trust this destination.'
                    : 'Ready to open verified contact/map action:'}
                </p>
                <div className="rounded border border-[#E6DEC8] bg-white px-2.5 py-1.5 font-mono-num text-[11px] text-[#3E2723] break-all">
                  {pendingExternal.resolvedTarget}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => void startCamera()}
                className="rounded-lg border border-[#D7CCB8] bg-white px-4 py-2 text-xs font-semibold text-[#3E2723] cursor-pointer"
              >
                Cancel
              </button>
              <a
                href={
                  pendingExternal.resolvedTarget.startsWith('http://') ||
                  pendingExternal.resolvedTarget.startsWith('https://') ||
                  pendingExternal.resolvedTarget.startsWith('tel:')
                    ? pendingExternal.resolvedTarget
                    : '#'
                }
                target={pendingExternal.resolvedTarget.startsWith('tel:') ? undefined : '_blank'}
                rel="noopener noreferrer"
                onClick={() => onClose()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#2E7D32] px-4 py-2 text-xs font-semibold text-white"
              >
                <span>Continue</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        )}

        {/* Admin / Staff Warehouse & Delivery Lookup Results */}
        {lookupResult && (
          <div className="rounded-xl border border-[#2E7D32]/30 bg-[#FDFBF7] p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#2E7D32]">Staff Warehouse / Delivery Lookup: {lookupResult.query}</span>
              <button type="button" onClick={() => void startCamera()} className="text-[#3E2723] underline cursor-pointer">
                Scan Next
              </button>
            </div>
            {lookupResult.products.map((p) => (
              <div key={p.id} className="rounded-lg border border-[#E6DEC8] bg-white p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-[#3E2723] flex items-center gap-1.5">
                    <Package className="h-3.5 w-3.5 text-[#EAA221]" />
                    <span>{pickLang(p as unknown as Record<string, unknown>, 'title', lang)}</span>
                  </div>
                  <div className="text-[#6D4C41] font-mono-num">
                    {p.product_code} · {p.stock_status}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate(`/products/${p.slug}`);
                  }}
                  className="rounded bg-[#3E2723] px-2.5 py-1.5 font-semibold text-white cursor-pointer"
                >
                  View
                </button>
              </div>
            ))}
            {lookupResult.orders.map((o) => (
              <div key={o.id} className="rounded-lg border border-[#E6DEC8] bg-white p-3 space-y-1">
                <div className="font-mono-num font-bold text-[#2E7D32]">
                  {o.order_number} · {o.status}
                </div>
                <div className="font-semibold text-[#3E2723]">
                  {o.product_name} ({o.quantity_kg} kg · ₹{o.total_inr.toLocaleString('en-IN')})
                </div>
                <div className="text-[#6D4C41]">{o.tracking_note}</div>
              </div>
            ))}
            {lookupResult.customers.map((c) => (
              <div key={c.id} className="rounded-lg border border-[#E6DEC8] bg-white p-3 space-y-1">
                <div className="font-bold text-[#3E2723] flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5 text-[#2E7D32]" />
                  <span>{c.name}</span>
                </div>
                <div className="font-mono-num text-[#6D4C41]">
                  +91 {c.mobile} · {c.company_name || c.district}
                </div>
              </div>
            ))}
            {scanningText && <div className="text-[10px] font-mono-num text-[#6D4C41]">Scanned: {scanningText}</div>}
          </div>
        )}
      </div>
    </div>
  );
};
