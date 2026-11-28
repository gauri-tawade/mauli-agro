import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  BarChart3,
  Check,
  Copy,
  Edit3,
  FileDown,
  FolderArchive,
  Package,
  Printer,
  QrCode,
  RefreshCw,
  Save,
  Search,
  ToggleLeft,
  ToggleRight,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { formatUnitShort, pickLang, type Product, type QRCodeItem, type QRCodeType, type QRScanAnalytics } from '../types.ts';
import {
  downloadBulkProductQrsZip,
  downloadBulkQrManifestZip,
  downloadQrPdf,
  downloadQrPng,
  downloadQrSvg,
  printQrLayout,
  renderQrPosterCanvas,
  type BulkQrManifestEntry,
  type QRPrintLayout,
  type QRRenderOptions,
} from '../utils/qrExport.ts';

const QrMiniPreview: React.FC<{ url: string; fgColor?: string }> = ({ url, fgColor = '#2E7D32' }) => {
  const [src, setSrc] = useState('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(url, {
      width: 96,
      margin: 1,
      errorCorrectionLevel: 'H',
      color: { dark: fgColor, light: '#FFFFFF' },
    })
      .then((dataUrl) => {
        if (active) setSrc(dataUrl);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [url, fgColor]);

  if (!src) {
    return <div className="h-12 w-12 rounded border border-[#E6DEC8] bg-[#FDFBF7]" />;
  }
  return <img src={src} alt="QR preview" className="h-12 w-12 rounded border border-[#E6DEC8] bg-white p-0.5 object-contain shrink-0" />;
};

interface AdminQRTabProps {
  isAdmin: boolean;
  onFlash: (msg: string) => void;
}

interface LookupResult {
  query: string;
  products: Product[];
  orders: Array<{ id: number; order_number: string; product_name: string; quantity_kg: number; total_inr: number; status: string; tracking_note: string }>;
  quotations: Array<{ id: number; quote_number: string; customer_name: string; customer_mobile: string; product_name: string; quantity_kg: number; total_inr: number; status: string }>;
  customers: Array<{ id: number; name: string; mobile: string; company_name: string; district: string; gst_number: string; corporate_code: string }>;
}

const QR_TYPE_LABELS: Array<{ type: QRCodeType; label: string }> = [
  { type: 'website', label: 'Website Home' },
  { type: 'product', label: 'Product (Live Rate)' },
  { type: 'rates', label: "Today's Rates" },
  { type: 'whatsapp', label: 'WhatsApp Pre-filled' },
  { type: 'call', label: 'Direct Phone Call' },
  { type: 'maps', label: 'Google Maps (Vasmat)' },
  { type: 'vcard', label: 'Contact vCard (Babarao Kadam)' },
  { type: 'review', label: 'Google Review' },
  { type: 'registration', label: 'Customer Registration' },
];

export const AdminQRTab: React.FC<AdminQRTabProps> = ({ isAdmin, onFlash }) => {
  const { apiFetch, products, rates, business, lang, navigate, refreshBootstrap } = useApp();

  const [scannerEnabled, setScannerEnabled] = useState<boolean>(business.scanner_enabled !== false);
  const [qrList, setQrList] = useState<QRCodeItem[]>([]);
  const [analytics, setAnalytics] = useState<QRScanAnalytics | null>(null);
  const [loading, setLoading] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  // Warehouse / Delivery QR Lookup (available to both Admin & Staff)
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupData, setLookupData] = useState<LookupResult | null>(null);

  // Generator / Builder Form State
  const [qrType, setQrType] = useState<QRCodeType>('rates');
  const [selectedProdId, setSelectedProdId] = useState<number>(products[0]?.id || 1);
  const [codeSlug, setCodeSlug] = useState('custom-rate-qr');
  const [targetUrl, setTargetUrl] = useState('/rates');
  const [titleMr, setTitleMr] = useState('आजचे हळद दर');
  const [titleHi, setTitleHi] = useState('आज के हल्दी भाव');
  const [titleEn, setTitleEn] = useState("Today's Turmeric Rates");
  const [frameMr, setFrameMr] = useState('आजचा भाव पाहण्यासाठी स्कॅन करा');
  const [frameHi, setFrameHi] = useState('आज का भाव देखने के लिए स्कैन करें');
  const [frameEn, setFrameEn] = useState("Scan for Today's Rate");
  const [fgColor, setFgColor] = useState('#2E7D32');
  const [accentColor, setAccentColor] = useState('#F4C430');
  const [includeLogo, setIncludeLogo] = useState(true);
  const [printLayout, setPrintLayout] = useState<QRPrintLayout>('product_sticker');
  const [savingQr, setSavingQr] = useState(false);
  const [bulkZipBusy, setBulkZipBusy] = useState(false);
  const [manifestZipBusy, setManifestZipBusy] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [builderIsDynamic, setBuilderIsDynamic] = useState(true);
  const [dynamicByCode, setDynamicByCode] = useState<Record<string, boolean>>({});

  // Edit Existing Dynamic QR Destination Modal/Card
  const [editingQr, setEditingQr] = useState<QRCodeItem | null>(null);
  const [editTarget, setEditTarget] = useState('');
  const [editTitleMr, setEditTitleMr] = useState('');
  const [editTitleHi, setEditTitleHi] = useState('');
  const [editTitleEn, setEditTitleEn] = useState('');
  const [editFrameMr, setEditFrameMr] = useState('');
  const [editFrameHi, setEditFrameHi] = useState('');
  const [editFrameEn, setEditFrameEn] = useState('');
  const [editActive, setEditActive] = useState(true);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const loadAdminQrData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const res = await apiFetch<{
        scannerEnabled: boolean;
        qrCodes: QRCodeItem[];
        analytics: QRScanAnalytics;
      }>('/api/admin/qr');
      setScannerEnabled(res.scannerEnabled);
      setQrList(res.qrCodes);
      setAnalytics(res.analytics);
    } catch (err) {
      setErrMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [apiFetch, isAdmin]);

  useEffect(() => {
    void loadAdminQrData();
  }, [loadAdminQrData]);

  // Preset helper when admin picks a QR type
  const applyTypePreset = (nextType: QRCodeType, prodOverrideId?: number) => {
    setQrType(nextType);
    const waNum = (business.whatsapp || '919822558922').replace(/\D/g, '');
    const p = products.find((item) => item.id === (prodOverrideId || selectedProdId)) || products[0];

    if (nextType === 'website') {
      setCodeSlug(`website-${Date.now().toString().slice(-4)}`);
      setTargetUrl('/');
      setTitleMr(business.business_name_mr || 'माऊली अ‍ॅग्रो');
      setTitleHi(business.business_name_hi || 'माउली एग्रो');
      setTitleEn(business.business_name_en || 'Mauli Agro Website');
      setFrameMr('वेबसाइट पाहण्यासाठी स्कॅन करा');
      setFrameHi('वेबसाइट देखने के लिए स्कैन करें');
      setFrameEn('Scan to Visit Mauli Agro');
    } else if (nextType === 'product' && p) {
      setSelectedProdId(p.id);
      setCodeSlug(`${p.slug}-${Date.now().toString().slice(-3)}`);
      setTargetUrl(`/products/${p.slug}`);
      setTitleMr(p.title_mr);
      setTitleHi(p.title_hi);
      setTitleEn(p.title_en);
      setFrameMr('आजचा दर व गुणवत्ता पाहण्यासाठी स्कॅन करा');
      setFrameHi('आज का भाव व गुणवत्ता देखने के लिए स्कैन करें');
      setFrameEn("Scan for Today's Rate");
    } else if (nextType === 'rates') {
      setCodeSlug(`rates-${Date.now().toString().slice(-4)}`);
      setTargetUrl('/rates');
      setTitleMr('आजचे ताजे हळद भाव');
      setTitleHi('आज के ताज़ा हल्दी भाव');
      setTitleEn("Today's Live Mandi Rates");
      setFrameMr('आजचा भाव पाहण्यासाठी स्कॅन करा');
      setFrameHi('आज का भाव देखने के लिए स्कैन करें');
      setFrameEn("Scan for Today's Rate");
    } else if (nextType === 'whatsapp') {
      setCodeSlug(`whatsapp-${Date.now().toString().slice(-4)}`);
      setTargetUrl(`https://wa.me/${waNum}?text=${encodeURIComponent('Hello Mauli Agro, I want today wholesale turmeric rates.')}`);
      setTitleMr('WhatsApp थेट संपर्क');
      setTitleHi('WhatsApp सीधा संपर्क');
      setTitleEn('WhatsApp Wholesale Inquiry');
      setFrameMr('थेट WhatsApp वर भाव विचारा');
      setFrameHi('सीधे WhatsApp पर भाव पूछें');
      setFrameEn('Scan to Chat on WhatsApp');
    } else if (nextType === 'call') {
      setCodeSlug(`call-${Date.now().toString().slice(-4)}`);
      setTargetUrl(`tel:${(business.phones[0] || '+919822558922').replace(/\s+/g, '')}`);
      setTitleMr('थेट फोन कॉल');
      setTitleHi('सीधा फ़ोन कॉल');
      setTitleEn('Call Mauli Agro Desk');
      setFrameMr('थेट कॉल करण्यासाठी स्कॅन करा');
      setFrameHi('कॉल करने के लिए स्कैन करें');
      setFrameEn('Scan to Call Babarao Kadam');
    } else if (nextType === 'maps') {
      setCodeSlug(`maps-${Date.now().toString().slice(-4)}`);
      setTargetUrl('https://maps.google.com/?q=Gat+No+44+Nanded+Road+Malvata+Vasmat+Hingoli+431512');
      setTitleMr('वसमत गोदाम पत्ता (Maps)');
      setTitleHi('वसमत गोदाम लोकेशन (Maps)');
      setTitleEn('Vasmat Warehouse Location');
      setFrameMr('गोदाम मार्ग पाहण्यासाठी स्कॅन करा');
      setFrameHi('गोदाम रास्ता देखने के लिए स्कैन करें');
      setFrameEn('Scan for Google Maps Directions');
    } else if (nextType === 'vcard') {
      setCodeSlug(`vcard-${Date.now().toString().slice(-4)}`);
      setTargetUrl(
        `BEGIN:VCARD\nVERSION:3.0\nFN:${business.owner} - ${business.name}\nORG:${business.name}\nTEL;TYPE=WORK,VOICE:${(business.phones[0] || '+919822558922').replace(/\s+/g, '')}\nTEL;TYPE=CELL:${(business.phones[1] || '+917447239908').replace(/\s+/g, '')}\nADR;TYPE=WORK:;;Gat No. 44, Nanded Road, Malvata;Vasmat;Hingoli;431512;India\nEND:VCARD`
      );
      setTitleMr('बाबाराव कदम संपर्क कार्ड');
      setTitleHi('बाबाराव कदम संपर्क कार्ड');
      setTitleEn('Babarao Kadam Contact vCard');
      setFrameMr('नंबर फोनमध्ये सेव्ह करा');
      setFrameHi('नंबर फ़ोन में सेव करें');
      setFrameEn('Scan to Save Contact');
    } else if (nextType === 'review') {
      setCodeSlug(`review-${Date.now().toString().slice(-4)}`);
      setTargetUrl('https://search.google.com/local/writereview?placeid=ChIJMauliAgroVasmatHingoli');
      setTitleMr('Google अभिप्राय द्या');
      setTitleHi('Google समीक्षा दें');
      setTitleEn('Google Business Review');
      setFrameMr('तुमचा अनुभव शेअर करा');
      setFrameHi('अपना अनुभव साझा करें');
      setFrameEn('Scan to Review Mauli Agro');
    } else if (nextType === 'registration') {
      setCodeSlug(`register-${Date.now().toString().slice(-4)}`);
      setTargetUrl('/dashboard');
      setTitleMr('व्यापारी व शेतकरी नोंदणी');
      setTitleHi('व्यापारी व किसान पंजीकरण');
      setTitleEn('Customer Portal Registration');
      setFrameMr('नोंदणीसाठी स्कॅन करा');
      setFrameHi('पंजीकरण के लिए स्कैन करें');
      setFrameEn('Scan to Register & Get Rates');
    }
  };

  const resolveStaticDestination = useCallback(
    (rawTarget: string) => {
      if (rawTarget.startsWith('/') && !rawTarget.startsWith('//')) {
        return `${window.location.origin}/${lang}${rawTarget === '/' ? '' : rawTarget}`;
      }
      return rawTarget || window.location.origin;
    },
    [lang]
  );

  const previewShortUrl = useMemo(() => {
    if (!builderIsDynamic) {
      return resolveStaticDestination(targetUrl);
    }
    const clean = codeSlug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-') || 'mauli-qr';
    return `${window.location.origin}/r/${clean}`;
  }, [builderIsDynamic, codeSlug, resolveStaticDestination, targetUrl]);

  const previewRateText = useMemo(() => {
    if (qrType !== 'product') return undefined;
    const rt = rates.find((r) => r.product_id === selectedProdId);
    if (!rt) return undefined;
    return `₹${rt.rate_inr.toLocaleString('en-IN')} / ${formatUnitShort(rt.unit)}`;
  }, [qrType, rates, selectedProdId]);

  const builderRenderOpts: QRRenderOptions = useMemo(
    () => ({
      url: previewShortUrl,
      title: lang === 'mr' ? titleMr : lang === 'hi' ? titleHi : titleEn,
      frameText: lang === 'mr' ? frameMr : lang === 'hi' ? frameHi : frameEn,
      fgColor,
      accentColor,
      includeLogo,
      logoUrl: business.logo_url,
      brandName: business.name,
      phoneText: business.phones.join(' · '),
      addressText: business.address,
      rateText: previewRateText,
      layout: printLayout,
    }),
    [accentColor, business.address, business.logo_url, business.name, business.phones, fgColor, frameEn, frameHi, frameMr, includeLogo, lang, previewRateText, previewShortUrl, printLayout, titleEn, titleHi, titleMr]
  );

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    renderQrPosterCanvas(builderRenderOpts).then((generated) => {
      if (cancelled || !previewCanvasRef.current) return;
      const dest = previewCanvasRef.current;
      dest.width = generated.width;
      dest.height = generated.height;
      const ctx = dest.getContext('2d');
      ctx?.drawImage(generated, 0, 0);
    });
    return () => {
      cancelled = true;
    };
  }, [builderRenderOpts, isAdmin]);

  const handleToggleScanner = async () => {
    try {
      const res = await apiFetch<{ scannerEnabled: boolean }>('/api/admin/scanner-toggle', {
        method: 'PATCH',
        body: JSON.stringify({ enabled: !scannerEnabled }),
      });
      setScannerEnabled(res.scannerEnabled);
      await refreshBootstrap();
      onFlash(`Website QR Scanner turned ${res.scannerEnabled ? 'ON' : 'OFF'}.`);
    } catch (err) {
      setErrMsg((err as Error).message);
    }
  };

  const handleCreateDynamicQr = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg('');
    setSavingQr(true);
    try {
      await apiFetch('/api/admin/qr', {
        method: 'POST',
        body: JSON.stringify({
          code: codeSlug,
          qr_type: qrType,
          product_id: qrType === 'product' ? selectedProdId : null,
          target_url: targetUrl,
          title_mr: titleMr,
          title_hi: titleHi,
          title_en: titleEn,
          frame_text_mr: frameMr,
          frame_text_hi: frameHi,
          frame_text_en: frameEn,
          fg_color: fgColor,
          accent_color: accentColor,
          include_logo: includeLogo,
        }),
      });
      onFlash(`Dynamic QR /q/${codeSlug} saved!`);
      await loadAdminQrData();
    } catch (err) {
      setErrMsg((err as Error).message);
    } finally {
      setSavingQr(false);
    }
  };

  const handleUpdateQrDestination = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingQr) return;
    setErrMsg('');
    try {
      await apiFetch(`/api/admin/qr/${editingQr.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          target_url: editTarget,
          title_mr: editTitleMr,
          title_hi: editTitleHi,
          title_en: editTitleEn,
          frame_text_mr: editFrameMr,
          frame_text_hi: editFrameHi,
          frame_text_en: editFrameEn,
          is_active: editActive,
        }),
      });
      setEditingQr(null);
      onFlash(`Updated destination for /q/${editingQr.code} without reprinting.`);
      await loadAdminQrData();
    } catch (err) {
      setErrMsg((err as Error).message);
    }
  };

  const handleDeleteQr = async (qr: QRCodeItem) => {
    try {
      await apiFetch(`/api/admin/qr/${qr.id}`, { method: 'DELETE' });
      onFlash(`Deleted dynamic QR /q/${qr.code}.`);
      await loadAdminQrData();
    } catch (err) {
      setErrMsg((err as Error).message);
    }
  };

  const isRowDynamic = useCallback(
    (code: string) => dynamicByCode[code] !== false,
    [dynamicByCode]
  );

  const allRowsDynamic = useMemo(
    () => qrList.length === 0 || qrList.every((q) => isRowDynamic(q.code)),
    [isRowDynamic, qrList]
  );

  const toggleAllRowsDynamic = (checked: boolean) => {
    const next: Record<string, boolean> = {};
    for (const q of qrList) {
      next[q.code] = checked;
    }
    setDynamicByCode(next);
  };

  const getRowEncodedUrl = useCallback(
    (qr: QRCodeItem) => {
      if (isRowDynamic(qr.code)) {
        return `${window.location.origin}/r/${qr.code}`;
      }
      return resolveStaticDestination(qr.target_url);
    },
    [isRowDynamic, resolveStaticDestination]
  );

  const getRowRenderOpts = useCallback(
    (qr: QRCodeItem): QRRenderOptions => {
      const rt = qr.product_id ? rates.find((r) => r.product_id === qr.product_id) : undefined;
      return {
        url: getRowEncodedUrl(qr),
        title: (lang === 'mr' ? qr.title_mr : lang === 'hi' ? qr.title_hi : qr.title_en) || qr.title_en,
        frameText: (lang === 'mr' ? qr.frame_text_mr : lang === 'hi' ? qr.frame_text_hi : qr.frame_text_en) || qr.frame_text_en,
        fgColor: qr.fg_color || '#2E7D32',
        accentColor: qr.accent_color || '#F4C430',
        includeLogo: qr.include_logo,
        logoUrl: business.logo_url,
        brandName: business.name,
        phoneText: business.phones.join(' · '),
        addressText: business.address,
        rateText: rt ? `₹${rt.rate_inr.toLocaleString('en-IN')} / ${formatUnitShort(rt.unit)}` : undefined,
        layout: printLayout,
      };
    },
    [business.address, business.logo_url, business.name, business.phones, getRowEncodedUrl, lang, printLayout, rates]
  );

  const handleBulkZipProducts = async () => {
    if (!products.length) return;
    setBulkZipBusy(true);
    try {
      const items: QRRenderOptions[] = products.map((p) => {
        const rt = rates.find((r) => r.product_id === p.id);
        return {
          url: `${window.location.origin}/r/${p.slug}`,
          title: p.title_en,
          frameText: lang === 'mr' ? frameMr : lang === 'hi' ? frameHi : frameEn,
          fgColor,
          accentColor,
          includeLogo,
          logoUrl: business.logo_url,
          brandName: business.name,
          phoneText: business.phones[0],
          addressText: business.address,
          rateText: rt ? `₹${rt.rate_inr.toLocaleString('en-IN')} / ${formatUnitShort(rt.unit)}` : undefined,
          layout: 'product_sticker',
        };
      });
      await downloadBulkProductQrsZip(items);
      onFlash(`Generated ZIP pack for all ${products.length} products.`);
    } catch (err) {
      setErrMsg((err as Error).message);
    } finally {
      setBulkZipBusy(false);
    }
  };

  const handleDownloadAllManifestZip = async () => {
    setManifestZipBusy(true);
    try {
      const entries: BulkQrManifestEntry[] = qrList.map((qr) => ({
        code: qr.code,
        title: qr.title_en || qr.code,
        qrType: qr.qr_type,
        isDynamic: isRowDynamic(qr.code),
        targetUrl: qr.target_url,
        qrEncodedUrl: getRowEncodedUrl(qr),
        renderOpts: getRowRenderOpts(qr),
      }));

      // Ensure every product also appears even if not yet added as a custom QR row
      const coveredProdIds = new Set(qrList.map((q) => q.product_id).filter(Boolean));
      for (const p of products) {
        if (coveredProdIds.has(p.id)) continue;
        const rt = rates.find((r) => r.product_id === p.id);
        const dyn = isRowDynamic(p.slug);
        const target = `/products/${p.slug}`;
        const qrUrl = dyn ? `${window.location.origin}/r/${p.slug}` : resolveStaticDestination(target);
        entries.push({
          code: p.slug,
          title: p.title_en,
          qrType: 'product',
          isDynamic: dyn,
          targetUrl: target,
          qrEncodedUrl: qrUrl,
          renderOpts: {
            url: qrUrl,
            title: p.title_en,
            frameText: frameEn,
            fgColor,
            accentColor,
            includeLogo,
            logoUrl: business.logo_url,
            brandName: business.name,
            phoneText: business.phones.join(' · '),
            addressText: business.address,
            rateText: rt ? `₹${rt.rate_inr.toLocaleString('en-IN')} / ${formatUnitShort(rt.unit)}` : undefined,
            layout: 'product_sticker',
          },
        });
      }

      await downloadBulkQrManifestZip(entries);
      onFlash(`Downloaded ZIP with ${entries.length} QR PNG/SVG files and manifest.csv.`);
    } catch (err) {
      setErrMsg((err as Error).message);
    } finally {
      setManifestZipBusy(false);
    }
  };

  const handleWarehouseLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupQuery.trim()) return;
    setLookupBusy(true);
    try {
      const res = await apiFetch<LookupResult>(`/api/qr/lookup?q=${encodeURIComponent(lookupQuery.trim())}`);
      setLookupData(res);
    } catch (err) {
      setErrMsg((err as Error).message);
    } finally {
      setLookupBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {errMsg && (
        <div className="rounded-xl border border-[#C62828]/40 bg-[#C62828]/5 px-4 py-3 text-xs font-semibold text-[#C62828]">
          {errMsg}
        </div>
      )}

      {/* Top Row: Global Scanner Switch + Staff/Admin Warehouse Lookup */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#3E2723]">Website QR Scanner Switch</h2>
              <p className="text-xs text-[#6D4C41]">
                Show or hide the camera &quot;Scan QR&quot; button in the website header and mobile quick bar immediately.
              </p>
            </div>
            {isAdmin ? (
              <button
                type="button"
                onClick={handleToggleScanner}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold cursor-pointer shrink-0 ${
                  scannerEnabled ? 'bg-[#2E7D32] text-white' : 'bg-[#EFE7D6] text-[#5D4037]'
                }`}
              >
                {scannerEnabled ? <ToggleRight className="h-4 w-4" /> : <ToggleLeft className="h-4 w-4" />}
                <span>{scannerEnabled ? 'Scanner: ON' : 'Scanner: OFF'}</span>
              </button>
            ) : (
              <span className="font-mono-num text-xs font-bold text-[#2E7D32]">
                {scannerEnabled ? 'Scanner: ON' : 'Scanner: OFF'}
              </span>
            )}
          </div>
          {isAdmin && (
            <div className="pt-2 border-t border-[#F5EFE2] flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[#5D4037]">Generate print-ready PNG + SVG stickers for every turmeric variety:</span>
              <button
                type="button"
                disabled={bulkZipBusy}
                onClick={handleBulkZipProducts}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4C430] px-3.5 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#EAA221] cursor-pointer"
              >
                <FolderArchive className="h-4 w-4" />
                <span>{bulkZipBusy ? 'Building ZIP...' : `Generate QR for all products (${products.length} ZIP)`}</span>
              </button>
            </div>
          )}
        </div>

        {/* Warehouse & Delivery QR Lookup (Admin + Staff) */}
        <div className="lg:col-span-7 rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-[#3E2723]">Warehouse &amp; Delivery QR Lookup</h2>
              <p className="text-xs text-[#6D4C41]">
                Admin &amp; Staff can look up a scanned bag SKU, order number (<span className="font-mono-num">MA-ORD-...</span>), quote, or buyer mobile.
              </p>
            </div>
          </div>
          <form onSubmit={handleWarehouseLookup} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#EAA221]" />
              <input
                type="text"
                value={lookupQuery}
                onChange={(e) => setLookupQuery(e.target.value)}
                placeholder="Scan or type product code, /q/slug, MA-ORD-..., mobile..."
                className="w-full rounded-lg border border-[#D7CCB8] pl-9 pr-3 py-2 text-xs font-mono-num"
              />
            </div>
            <button type="submit" disabled={lookupBusy} className="rounded-lg bg-[#3E2723] px-4 py-2 text-xs font-semibold text-white cursor-pointer">
              {lookupBusy ? 'Checking...' : 'Lookup QR'}
            </button>
          </form>

          {lookupData && (
            <div className="rounded-xl border border-[#EFE7D6] bg-[#FDFBF7] p-3 space-y-2 text-xs">
              {lookupData.products.length === 0 &&
              lookupData.orders.length === 0 &&
              lookupData.quotations.length === 0 &&
              lookupData.customers.length === 0 ? (
                <div className="text-[#6D4C41]">No matching product, order, quotation, or customer found for &quot;{lookupData.query}&quot;.</div>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {lookupData.products.map((p) => (
                    <div key={p.id} className="rounded-lg border border-[#E6DEC8] bg-white p-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-[#3E2723] flex items-center gap-1">
                          <Package className="h-3.5 w-3.5 text-[#EAA221]" />
                          <span>{pickLang(p as unknown as Record<string, unknown>, 'title', lang)}</span>
                        </div>
                        <div className="font-mono-num text-[#6D4C41]">
                          {p.product_code} · {p.stock_status}
                        </div>
                      </div>
                      <button type="button" onClick={() => navigate(`/products/${p.slug}`)} className="rounded bg-[#3E2723] px-2.5 py-1 text-white cursor-pointer">
                        Open
                      </button>
                    </div>
                  ))}
                  {lookupData.orders.map((o) => (
                    <div key={o.id} className="rounded-lg border border-[#E6DEC8] bg-white p-2.5">
                      <div className="font-mono-num font-bold text-[#2E7D32]">
                        {o.order_number} · {o.status}
                      </div>
                      <div className="font-semibold text-[#3E2723]">
                        {o.product_name} ({o.quantity_kg} kg · ₹{o.total_inr.toLocaleString('en-IN')})
                      </div>
                      <div className="text-[#6D4C41]">{o.tracking_note}</div>
                    </div>
                  ))}
                  {lookupData.customers.map((c) => (
                    <div key={c.id} className="rounded-lg border border-[#E6DEC8] bg-white p-2.5">
                      <div className="font-bold text-[#3E2723] flex items-center gap-1">
                        <UserCheck className="h-3.5 w-3.5 text-[#2E7D32]" />
                        <span>{c.name}</span>
                      </div>
                      <div className="font-mono-num text-[#6D4C41]">
                        +91 {c.mobile} · {c.company_name || c.district}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Admin-Only QR Studio, Dynamic QR Table & Analytics */}
      {isAdmin && (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Builder Controls */}
            <form onSubmit={handleCreateDynamicQr} className="lg:col-span-7 rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#EFE7D6] pb-3">
                <div className="flex items-center gap-2">
                  <QrCode className="h-5 w-5 text-[#2E7D32]" />
                  <h3 className="font-display text-lg font-bold text-[#3E2723]">Create Dynamic QR Code</h3>
                </div>
                <span className="text-[11px] text-[#6D4C41]">Level H Error Correction · Editable Later</span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">QR Type</label>
                  <select
                    value={qrType}
                    onChange={(e) => applyTypePreset(e.target.value as QRCodeType)}
                    className="w-full rounded-lg border border-[#D7CCB8] bg-white px-3 py-2 text-xs font-medium"
                  >
                    {QR_TYPE_LABELS.map((item) => (
                      <option key={item.type} value={item.type}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>

                {qrType === 'product' ? (
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Select Product</label>
                    <select
                      value={selectedProdId}
                      onChange={(e) => applyTypePreset('product', Number(e.target.value))}
                      className="w-full rounded-lg border border-[#D7CCB8] bg-white px-3 py-2 text-xs font-medium"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title_en}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Short Link Slug (/q/...)</label>
                    <input
                      type="text"
                      required
                      value={codeSlug}
                      onChange={(e) => setCodeSlug(e.target.value)}
                      className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num text-xs"
                    />
                  </div>
                )}
              </div>

              {qrType === 'product' && (
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Short Link Slug (/q/...)</label>
                  <input
                    type="text"
                    required
                    value={codeSlug}
                    onChange={(e) => setCodeSlug(e.target.value)}
                    className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num text-xs"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Destination URL / vCard / Tel</label>
                <textarea
                  rows={qrType === 'vcard' ? 3 : 1}
                  required
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                  className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num text-xs"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Header Title (MR)</label>
                  <input type="text" value={titleMr} onChange={(e) => setTitleMr(e.target.value)} className="w-full rounded-lg border border-[#D7CCB8] px-2.5 py-1.5 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Header Title (HI)</label>
                  <input type="text" value={titleHi} onChange={(e) => setTitleHi(e.target.value)} className="w-full rounded-lg border border-[#D7CCB8] px-2.5 py-1.5 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Header Title (EN)</label>
                  <input type="text" value={titleEn} onChange={(e) => setTitleEn(e.target.value)} className="w-full rounded-lg border border-[#D7CCB8] px-2.5 py-1.5 text-xs" />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Frame Text (MR)</label>
                  <input type="text" value={frameMr} onChange={(e) => setFrameMr(e.target.value)} className="w-full rounded-lg border border-[#D7CCB8] px-2.5 py-1.5 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Frame Text (HI)</label>
                  <input type="text" value={frameHi} onChange={(e) => setFrameHi(e.target.value)} className="w-full rounded-lg border border-[#D7CCB8] px-2.5 py-1.5 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Frame Text (EN)</label>
                  <input type="text" value={frameEn} onChange={(e) => setFrameEn(e.target.value)} className="w-full rounded-lg border border-[#D7CCB8] px-2.5 py-1.5 text-xs" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 items-end">
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">QR Matrix Color</label>
                  <input type="color" value={fgColor} onChange={(e) => setFgColor(e.target.value)} className="h-9 w-full rounded border border-[#D7CCB8] cursor-pointer" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Frame Accent</label>
                  <input type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} className="h-9 w-full rounded border border-[#D7CCB8] cursor-pointer" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Print Layout</label>
                  <select value={printLayout} onChange={(e) => setPrintLayout(e.target.value as QRPrintLayout)} className="h-9 w-full rounded-lg border border-[#D7CCB8] bg-white px-2 text-xs">
                    <option value="product_sticker">Product Sticker (2.5cm+)</option>
                    <option value="bag_label">25/50kg Bag Label</option>
                    <option value="visiting_card">Visiting Card</option>
                    <option value="a4_poster">A4 Shop Poster</option>
                    <option value="square">Square Stamp</option>
                  </select>
                </div>
                <label className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#E6DEC8] bg-[#FDFBF7] px-3 text-xs font-medium cursor-pointer">
                  <input type="checkbox" checked={includeLogo} onChange={(e) => setIncludeLogo(e.target.checked)} />
                  <span>Center Logo</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EFE7D6]">
                <div className="space-y-1 min-w-0">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#3E2723] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={builderIsDynamic}
                      onChange={(e) => setBuilderIsDynamic(e.target.checked)}
                    />
                    <span>{'Dynamic Short Link (/r/<code> — scan analytics enabled)'}</span>
                  </label>
                  {!builderIsDynamic && (
                    <div className="flex items-center gap-1 text-[11px] font-semibold text-[#B45309]">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>Static QR scans cannot be counted</span>
                    </div>
                  )}
                  <div className="font-mono-num text-[11px] text-[#6D4C41] truncate">{previewShortUrl}</div>
                </div>
                <button
                  type="submit"
                  disabled={savingQr}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#2E7D32] px-5 py-2 text-xs font-semibold text-white hover:bg-[#236327] cursor-pointer shrink-0"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{savingQr ? 'Saving...' : 'Save Dynamic QR'}</span>
                </button>
              </div>
            </form>

            {/* Live High-Contrast Preview & Export Box */}
            <div className="lg:col-span-5 rounded-2xl border border-[#E6DEC8] bg-white p-5 flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-[#3E2723]">Live 300+ DPI Print Preview</h3>
                <span className="text-[11px] font-mono-num text-[#2E7D32]">{printLayout.replace('_', ' ')}</span>
              </div>

              <div className="flex flex-1 items-center justify-center rounded-xl border border-[#E6DEC8] bg-[#FDFBF7] p-4">
                <canvas ref={previewCanvasRef} className="max-h-72 w-auto rounded-lg bg-white shadow-xs" />
              </div>

              <div className="grid grid-cols-4 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => downloadQrPng(builderRenderOpts, `${codeSlug}.png`)}
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#F4C430] px-2 py-2 font-semibold text-[#3E2723] hover:bg-[#EAA221] cursor-pointer"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span>PNG</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadQrSvg(builderRenderOpts, `${codeSlug}.svg`)}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#D7CCB8] bg-white px-2 py-2 font-semibold text-[#3E2723] cursor-pointer"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span>SVG</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadQrPdf(builderRenderOpts, `${codeSlug}-${printLayout}.pdf`)}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#D7CCB8] bg-white px-2 py-2 font-semibold text-[#3E2723] cursor-pointer"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => printQrLayout(builderRenderOpts)}
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#3E2723] px-2 py-2 font-semibold text-white cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print</span>
                </button>
              </div>
            </div>
          </div>

          {/* Dynamic & Static QR Library Table with Miniature Previews + manifest.csv ZIP */}
          <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[#3E2723]">QR Code Library &amp; Batch Export ({qrList.length})</h3>
                <p className="text-xs text-[#6D4C41]">
                  Live miniature preview for website, products &amp; categories. Edit dynamic destinations anytime without reprinting.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="inline-flex items-center gap-2 rounded-lg border border-[#E6DEC8] bg-[#FDFBF7] px-3 py-1.5 text-xs font-semibold text-[#3E2723] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allRowsDynamic}
                    onChange={(e) => toggleAllRowsDynamic(e.target.checked)}
                  />
                  <span>Master: All Dynamic (/r/ tracked)</span>
                </label>
                <button
                  type="button"
                  disabled={manifestZipBusy}
                  onClick={() => void handleDownloadAllManifestZip()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#2E7D32] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#236327] cursor-pointer"
                >
                  <FolderArchive className="h-3.5 w-3.5" />
                  <span>{manifestZipBusy ? 'Building ZIP...' : 'Download All (ZIP + manifest.csv)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void loadAdminQrData()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7CCB8] px-3 py-1.5 text-xs font-semibold text-[#3E2723] cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {!allRowsDynamic && (
              <div className="flex items-center gap-2 rounded-xl border border-[#EAA221]/50 bg-[#FDFBF7] px-3.5 py-2 text-xs font-semibold text-[#B45309]">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>Static QR scans cannot be counted — unchecked rows encode direct target URLs instead of tracked /r/ short links.</span>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#EFE7D6] bg-[#FDFBF7] text-[11px] uppercase text-[#6D4C41]">
                  <tr>
                    <th className="px-3 py-2.5">Preview</th>
                    <th className="px-3 py-2.5">Short Link &amp; Mode</th>
                    <th className="px-3 py-2.5">Type &amp; Title</th>
                    <th className="px-3 py-2.5">Live Destination</th>
                    <th className="px-3 py-2.5 text-right">Scans</th>
                    <th className="px-3 py-2.5 text-right">Export / Edit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F5EFE2]">
                  {qrList.map((qr) => {
                    const rowDynamic = isRowDynamic(qr.code);
                    const encodedUrl = getRowEncodedUrl(qr);
                    const shortPath = `/r/${qr.code}`;
                    return (
                      <tr key={qr.id} className={!qr.is_active ? 'opacity-60' : ''}>
                        <td className="px-3 py-2.5">
                          <QrMiniPreview url={encodedUrl} fgColor={qr.fg_color || '#2E7D32'} />
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap space-y-1">
                          <div className="flex items-center gap-1.5 font-mono-num font-bold text-[#2E7D32]">
                            <span>{rowDynamic ? shortPath : 'Static URL'}</span>
                            <button
                              type="button"
                              onClick={async () => {
                                await navigator.clipboard.writeText(encodedUrl);
                                setCopiedCode(qr.code);
                                window.setTimeout(() => setCopiedCode(null), 1500);
                              }}
                              aria-label="Copy encoded link"
                              className="text-[#5D4037] hover:text-[#3E2723] cursor-pointer"
                            >
                              {copiedCode === qr.code ? <Check className="h-3 w-3 text-[#2E7D32]" /> : <Copy className="h-3 w-3" />}
                            </button>
                          </div>
                          <label className="inline-flex items-center gap-1.5 text-[11px] text-[#5D4037] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={rowDynamic}
                              onChange={(e) => setDynamicByCode((prev) => ({ ...prev, [qr.code]: e.target.checked }))}
                            />
                            <span>{rowDynamic ? 'Dynamic (Tracked)' : 'Static (Direct)'}</span>
                          </label>
                          {!rowDynamic && (
                            <div className="text-[10px] font-semibold text-[#B45309]">Static QR scans cannot be counted</div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-[#3E2723]">{qr.title_en}</div>
                          <div className="text-[10px] uppercase text-[#6D4C41]">
                            {qr.qr_type} · {qr.is_active ? 'Active' : 'Paused'}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono-num text-[11px] text-[#5D4037] max-w-xs truncate" title={encodedUrl}>
                          {qr.target_url}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num font-bold text-[#3E2723]">
                          {rowDynamic ? qr.scan_count.toLocaleString('en-IN') : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => downloadQrPng(getRowRenderOpts(qr), `${qr.code}.png`)}
                              className="rounded border border-[#D7CCB8] px-2 py-1 font-semibold text-[#3E2723] hover:bg-[#FDFBF7] cursor-pointer"
                            >
                              PNG
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadQrSvg(getRowRenderOpts(qr), `${qr.code}.svg`)}
                              className="rounded border border-[#D7CCB8] px-2 py-1 font-semibold text-[#3E2723] hover:bg-[#FDFBF7] cursor-pointer"
                            >
                              SVG
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadQrPdf(getRowRenderOpts(qr), `${qr.code}.pdf`)}
                              className="rounded border border-[#D7CCB8] px-2 py-1 font-semibold text-[#3E2723] hover:bg-[#FDFBF7] cursor-pointer"
                            >
                              PDF
                            </button>
                            <button
                              type="button"
                              onClick={() => printQrLayout(getRowRenderOpts(qr))}
                              aria-label="Print QR"
                              className="rounded border border-[#D7CCB8] p-1 text-[#3E2723] hover:bg-[#FDFBF7] cursor-pointer"
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingQr(qr);
                                setEditTarget(qr.target_url);
                                setEditTitleMr(qr.title_mr);
                                setEditTitleHi(qr.title_hi);
                                setEditTitleEn(qr.title_en);
                                setEditFrameMr(qr.frame_text_mr);
                                setEditFrameHi(qr.frame_text_hi);
                                setEditFrameEn(qr.frame_text_en);
                                setEditActive(qr.is_active);
                              }}
                              aria-label="Edit QR destination"
                              className="rounded border border-[#EAA221] px-2 py-1 font-semibold text-[#3E2723] hover:bg-[#F4C430]/20 cursor-pointer inline-flex items-center gap-1"
                            >
                              <Edit3 className="h-3 w-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteQr(qr)}
                              aria-label="Delete QR"
                              className="rounded border border-[#D7CCB8] p-1 text-[#C62828] hover:bg-[#C62828]/10 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Dynamic QR Edit Destination Modal */}
          {editingQr && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true">
              <form onSubmit={handleUpdateQrDestination} className="w-full max-w-lg rounded-2xl border border-[#E6DEC8] bg-white p-6 space-y-4 shadow-2xl">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#3E2723]">Edit Dynamic QR (/q/{editingQr.code})</h3>
                    <p className="text-xs text-[#6D4C41]">Updates live redirect immediately without reprinting existing QR codes.</p>
                  </div>
                  <button type="button" onClick={() => setEditingQr(null)} className="rounded-lg border border-[#E6DEC8] p-1.5 cursor-pointer">
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#5D4037] mb-1">Live Destination URL / Payload</label>
                  <textarea rows={2} required value={editTarget} onChange={(e) => setEditTarget(e.target.value)} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num text-xs" />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <input type="text" value={editTitleMr} onChange={(e) => setEditTitleMr(e.target.value)} placeholder="Title MR" className="rounded-lg border border-[#D7CCB8] px-2.5 py-1.5 text-xs" />
                  <input type="text" value={editTitleHi} onChange={(e) => setEditTitleHi(e.target.value)} placeholder="Title HI" className="rounded-lg border border-[#D7CCB8] px-2.5 py-1.5 text-xs" />
                  <input type="text" value={editTitleEn} onChange={(e) => setEditTitleEn(e.target.value)} placeholder="Title EN" className="rounded-lg border border-[#D7CCB8] px-2.5 py-1.5 text-xs" />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <input type="text" value={editFrameMr} onChange={(e) => setEditFrameMr(e.target.value)} placeholder="Frame MR" className="rounded-lg border border-[#D7CCB8] px-2.5 py-1.5 text-xs" />
                  <input type="text" value={editFrameHi} onChange={(e) => setEditFrameHi(e.target.value)} placeholder="Frame HI" className="rounded-lg border border-[#D7CCB8] px-2.5 py-1.5 text-xs" />
                  <input type="text" value={editFrameEn} onChange={(e) => setEditFrameEn(e.target.value)} placeholder="Frame EN" className="rounded-lg border border-[#D7CCB8] px-2.5 py-1.5 text-xs" />
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#3E2723] cursor-pointer">
                  <input type="checkbox" checked={editActive} onChange={(e) => setEditActive(e.target.checked)} />
                  <span>QR Active (Uncheck to pause redirects temporarily)</span>
                </label>

                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setEditingQr(null)} className="rounded-lg border border-[#D7CCB8] px-4 py-2 text-xs font-semibold text-[#3E2723] cursor-pointer">
                    Cancel
                  </button>
                  <button type="submit" className="rounded-lg bg-[#2E7D32] px-5 py-2 text-xs font-semibold text-white cursor-pointer">
                    Save Live Redirect
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* QR Scan Analytics Dashboard */}
          {analytics && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-[#2E7D32]" />
                <h3 className="font-display text-lg font-bold text-[#3E2723]">
                  QR Scan Analytics ({analytics.totalScans.toLocaleString('en-IN')} Total Scans)
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                <div className="rounded-2xl border border-[#E6DEC8] bg-white p-4 space-y-2">
                  <div className="text-xs font-bold uppercase text-[#6D4C41]">By Device</div>
                  <div className="space-y-1.5 text-xs">
                    {analytics.byDevice.map((d) => (
                      <div key={d.device} className="flex justify-between">
                        <span className="text-[#3E2723] font-medium">{d.device}</span>
                        <span className="font-mono-num font-bold text-[#2E7D32]">{d.count}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E6DEC8] bg-white p-4 space-y-2">
                  <div className="text-xs font-bold uppercase text-[#6D4C41]">By District</div>
                  <div className="space-y-1.5 text-xs">
                    {analytics.byDistrict.map((d) => (
                      <div key={d.district} className="flex justify-between">
                        <span className="text-[#3E2723] font-medium">{d.district}</span>
                        <span className="font-mono-num font-bold text-[#3E2723]">{d.count}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E6DEC8] bg-white p-4 space-y-2">
                  <div className="text-xs font-bold uppercase text-[#6D4C41]">By Language</div>
                  <div className="space-y-1.5 text-xs">
                    {analytics.byLang.map((d) => (
                      <div key={d.lang} className="flex justify-between">
                        <span className="uppercase text-[#3E2723] font-medium">{d.lang}</span>
                        <span className="font-mono-num font-bold text-[#EAA221]">{d.count}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E6DEC8] bg-white p-4 space-y-2">
                  <div className="text-xs font-bold uppercase text-[#6D4C41]">Top Scanned Products</div>
                  <div className="space-y-1.5 text-xs">
                    {analytics.topProducts.slice(0, 5).map((p) => (
                      <div key={p.product_id} className="flex justify-between gap-2">
                        <span className="text-[#3E2723] font-medium truncate">{p.title_en}</span>
                        <span className="font-mono-num font-bold text-[#2E7D32] shrink-0">{p.count}</span>
                      </div>
                    ))}
                    {analytics.topProducts.length === 0 && <span className="text-[#6D4C41]">No product scans yet.</span>}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#6D4C41] mb-3">Recent QR Scans</h4>
                <div className="max-h-56 overflow-y-auto divide-y divide-[#F5EFE2] text-xs font-mono-num">
                  {analytics.recentScans.map((s) => (
                    <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span>
                        <strong className="text-[#2E7D32]">/q/{s.code || 'scan'}</strong> · {s.scan_source} · {s.device} · {s.district} · [{s.lang.toUpperCase()}]
                      </span>
                      <span className="text-[#6D4C41]">{s.scanned_at.slice(0, 19).replace('T', ' ')}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
