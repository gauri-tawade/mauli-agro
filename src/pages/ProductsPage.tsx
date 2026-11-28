import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Bookmark,
  Check,
  CheckCircle2,
  MessageCircle,
  Plus,
  QrCode,
  Search,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { useSEO } from '../hooks/useSEO.ts';
import { formatUnitShort, pickLang, rateToPerKg, type Product, type ProductGalleryPhoto } from '../types.ts';
import { BulkCalculator } from '../components/BulkCalculator.tsx';
import { RateTrendChart } from '../components/RateTrendChart.tsx';
import { Turmeric3DViewer } from '../components/Turmeric3DViewer.tsx';
import { PageTopBar } from '../components/PageTopBar.tsx';
import { ProductQRModal } from '../components/ProductQRModal.tsx';

export const ProductsPage: React.FC = () => {
  const {
    lang,
    route,
    navigate,
    products,
    rates,
    historyByProduct,
    seoMeta,
    savedIds,
    toggleSavedProduct,
    compareIds,
    compareNotice,
    addAndOpenCompare,
    openCompareModal,
    business,
  } = useApp();

  const [selectedCat, setSelectedCat] = useState<string>('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [show3D, setShow3D] = useState(false);
  const [selectedPhotoUrl, setSelectedPhotoUrl] = useState<string | null>(null);
  const [qrProduct, setQrProduct] = useState<Product | null>(null);

  const slug = route.startsWith('/products/') ? route.replace('/products/', '').split('/')[0] : null;
  const activeProduct = useMemo(() => (slug ? products.find((p) => p.slug === slug) || null : null), [products, slug]);
  const activeRate = useMemo(
    () => (activeProduct ? rates.find((r) => r.product_id === activeProduct.id) || null : null),
    [activeProduct, rates]
  );

  useEffect(() => {
    setSelectedPhotoUrl(activeProduct ? activeProduct.image_url : null);
    setShow3D(false);
  }, [activeProduct?.id, activeProduct?.image_url]);

  const activeGalleryPhotos = useMemo<ProductGalleryPhoto[]>(() => {
    if (!activeProduct) return [];
    const list: ProductGalleryPhoto[] = [{ url: activeProduct.image_url, alt_en: activeProduct.title_en, alt_mr: activeProduct.title_mr, alt_hi: activeProduct.title_hi }];
    if (activeProduct.gallery_images_json) {
      try {
        const parsed = JSON.parse(activeProduct.gallery_images_json);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            const url = typeof item === 'string' ? item : item?.url;
            if (url && !list.some((x) => x.url === url)) {
              list.push(typeof item === 'string' ? { url } : item);
            }
          }
        }
      } catch {
        // ignore invalid json
      }
    }
    return list;
  }, [activeProduct]);

  useSEO({
    lang,
    pageKey: 'products',
    seoMetaList: seoMeta,
    customTitle: activeProduct ? pickLang(activeProduct as unknown as Record<string, unknown>, 'seo_title', lang) : undefined,
    customDescription: activeProduct ? pickLang(activeProduct as unknown as Record<string, unknown>, 'seo_desc', lang) : undefined,
    product: activeProduct,
    productRate: activeRate?.rate_inr,
    business,
  });

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    products.forEach((p) => set.add(p.category));
    return Array.from(set);
  }, [products]);

  const filtered = useMemo(() => {
    return products.filter((p) => {
      if (selectedCat !== 'All' && p.category !== selectedCat) return false;
      if (!searchTerm.trim()) return true;
      const q = searchTerm.toLowerCase();
      return (
        p.title_en.toLowerCase().includes(q) ||
        p.title_mr.toLowerCase().includes(q) ||
        p.title_hi.toLowerCase().includes(q) ||
        p.variety.toLowerCase().includes(q)
      );
    });
  }, [products, selectedCat, searchTerm]);

  const catalogLabel = lang === 'mr' ? 'उत्पादने' : lang === 'hi' ? 'उत्पाद' : 'Products';

  const labels = {
    compare: lang === 'mr' ? 'तुलना करा' : lang === 'hi' ? 'तुलना करें' : 'Compare',
    comparing: lang === 'mr' ? 'निवडलेले' : lang === 'hi' ? 'चयनित' : 'Comparing',
    compareNow: lang === 'mr' ? 'तुलना पहा' : lang === 'hi' ? 'तुलना देखें' : 'Compare Now',
    addAndCompare: lang === 'mr' ? 'तुलनेत जोडा' : lang === 'hi' ? 'तुलना में जोड़ें' : 'Add & Compare Grades',
    addedPickAnother:
      lang === 'mr'
        ? 'जोडले — दुसरा प्रकार निवडा'
        : lang === 'hi'
        ? 'जोड़ा गया — दूसरी किस्म चुनें'
        : 'Added — Pick Another Grade',
    liveRateLabel: lang === 'mr' ? 'आजचा मंडी दर' : lang === 'hi' ? 'आज का मंडी भाव' : 'Live Mandi Rate',
    curcuminWord: lang === 'mr' ? 'कर्क्युमिन' : lang === 'hi' ? 'कर्क्यूमिन' : 'Curcumin',
  };

  // Unknown product slug -> friendly 404 with Go Back & Go Home
  if (slug && products.length > 0 && !activeProduct) {
    return (
      <div className="bg-white py-14">
        <div className="mx-auto max-w-2xl px-4 text-center space-y-4">
          <PageTopBar crumbs={[{ label: catalogLabel, path: '/products' }, { label: '404' }]} />
          <div className="font-mono-num text-4xl font-bold text-[#EAA221]">404</div>
          <h1 className="font-display text-2xl font-bold text-[#3E2723]">Product Variety Not Found</h1>
          <p className="text-sm text-[#6D4C41]">The requested turmeric variety link may have moved or been updated.</p>
          <div className="flex justify-center gap-3 pt-2">
            <button type="button" onClick={() => navigate('/products')} className="rounded-lg bg-[#F4C430] px-5 py-2.5 text-sm font-semibold text-[#3E2723] cursor-pointer">
              Browse All Varieties
            </button>
            <button type="button" onClick={() => navigate('/')} className="rounded-lg border border-[#D7CCB8] px-5 py-2.5 text-sm font-semibold text-[#3E2723] cursor-pointer">
              Go Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── SINGLE PRODUCT DETAIL VIEW ───────────────────────────────────────────
  if (activeProduct) {
    const title = pickLang(activeProduct as unknown as Record<string, unknown>, 'title', lang);
    const desc = pickLang(activeProduct as unknown as Record<string, unknown>, 'desc', lang);
    const grade = pickLang(activeProduct as unknown as Record<string, unknown>, 'grade', lang);
    const packaging = pickLang(activeProduct as unknown as Record<string, unknown>, 'packaging', lang);
    const isSaved = savedIds.includes(activeProduct.id);
    const isCompared = compareIds.includes(activeProduct.id);
    const points = historyByProduct[activeProduct.id] || [];

    const waText = encodeURIComponent(
      `Hello ${business.owner} Ji (${business.name}), I need wholesale quotation for ${activeProduct.title_en} (₹${activeRate?.rate_inr || 16000}${formatUnitShort(activeRate?.unit)}).`
    );

    return (
      <div className="bg-white py-10 pb-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <PageTopBar crumbs={[{ label: catalogLabel, path: '/products' }, { label: title }]} />

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Media Column */}
            <div className="lg:col-span-6 space-y-4">
              <div className="overflow-hidden rounded-2xl border border-[#E6DEC8] bg-[#FAF6EE]">
                {show3D ? (
                  <Turmeric3DViewer />
                ) : (
                  <img
                    src={selectedPhotoUrl || activeProduct.image_url}
                    alt={title}
                    referrerPolicy="no-referrer"
                    className="aspect-[4/3] w-full object-cover"
                  />
                )}
              </div>
              {activeGalleryPhotos.length > 1 && (
                <div className="flex flex-wrap gap-2">
                  {activeGalleryPhotos.map((gp, idx) => {
                    const isCurrent = !show3D && (selectedPhotoUrl || activeProduct.image_url) === gp.url;
                    const altTxt = (lang === 'mr' ? gp.alt_mr : lang === 'hi' ? gp.alt_hi : gp.alt_en) || title;
                    return (
                      <button
                        key={`${gp.url}-${idx}`}
                        type="button"
                        onClick={() => {
                          setSelectedPhotoUrl(gp.url);
                          setShow3D(false);
                        }}
                        className={`overflow-hidden rounded-lg border-2 transition-colors cursor-pointer ${
                          isCurrent ? 'border-[#2E7D32]' : 'border-[#E6DEC8] hover:border-[#EAA221]'
                        }`}
                      >
                        <img src={gp.url} alt={altTxt} referrerPolicy="no-referrer" className="h-14 w-16 object-cover" />
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShow3D((v) => !v)}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#E6DEC8] bg-[#FDFBF7] px-4 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#EFE7D6] cursor-pointer"
                >
                  <Sparkles className="h-4 w-4 text-[#EAA221]" />
                  <span>{show3D ? 'Show Product Photo' : 'Inspect 3D Rhizome & Powder'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => addAndOpenCompare(activeProduct.id)}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#E6DEC8] bg-[#FDFBF7] px-4 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#EFE7D6] cursor-pointer"
                >
                  <ArrowLeftRight className="h-4 w-4 text-[#2E7D32]" />
                  <span>
                    {isCompared
                      ? `${labels.compareNow} (${compareIds.length})`
                      : labels.addAndCompare}
                  </span>
                </button>
                {activeProduct.video_url && (
                  activeProduct.video_url.endsWith('.mp4') || activeProduct.video_url.startsWith('/uploads/') ? (
                    <span className="text-xs font-semibold text-[#2E7D32]">MP4 Product Video Attached ↓</span>
                  ) : (
                    <a
                      href={activeProduct.video_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-[#E6DEC8] px-4 py-2 text-xs font-semibold text-[#2E7D32] hover:underline"
                    >
                      Watch Processing Video
                    </a>
                  )
                )}
              </div>
              {activeProduct.video_url && (activeProduct.video_url.endsWith('.mp4') || activeProduct.video_url.startsWith('/uploads/')) && (
                <div className="overflow-hidden rounded-xl border border-[#E6DEC8] bg-black">
                  <video controls preload="metadata" className="w-full max-h-72">
                    <source src={activeProduct.video_url} type="video/mp4" />
                  </video>
                </div>
              )}
            </div>

            {/* Info & Specifications Column */}
            <div className="lg:col-span-6 space-y-6">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#2E7D32]">
                  {activeProduct.category} · {activeProduct.variety} · {activeProduct.stock_status}
                  {activeProduct.product_code ? ` · ${activeProduct.product_code}` : ''}
                </div>
                <h1 className="mt-2 font-display text-3xl font-bold text-[#3E2723]">{title}</h1>
                {pickLang(activeProduct as unknown as Record<string, unknown>, 'short_desc', lang) && (
                  <p className="mt-2 text-sm font-medium text-[#6D4C41]">
                    {pickLang(activeProduct as unknown as Record<string, unknown>, 'short_desc', lang)}
                  </p>
                )}
                <p className="mt-3 text-base leading-relaxed text-[#5D4037]">{desc}</p>
              </div>

              {/* Rate Callout Box */}
              <div className="rounded-2xl border border-[#E6DEC8] bg-[#FDFBF7] p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-medium text-[#6D4C41]">
                    {lang === 'mr' ? 'आजचा घाऊक दर (वसमत गोदाम)' : lang === 'hi' ? 'आज का थोक भाव (वसमत गोदाम)' : "Today's Wholesale Rate"}
                  </div>
                  <div className="mt-1 font-mono-num text-3xl font-bold text-[#3E2723]">
                    ₹{(activeRate?.rate_inr || 16000).toLocaleString('en-IN')}{' '}
                    <span className="text-sm font-normal text-[#6D4C41]">/ {activeRate?.unit || 'Quintal'}</span>
                  </div>
                  <div className="mt-1 font-mono-num text-xs text-[#2E7D32]">
                    ₹{rateToPerKg(activeRate?.rate_inr || 16000, activeRate?.unit).toFixed(2)} / kg · Min Order: {activeRate?.min_order_kg || 100} kg
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <a
                    href={`https://wa.me/${business.whatsapp}?text=${waText}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#2E7D32] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#236327]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>WhatsApp Inquiry</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => toggleSavedProduct(activeProduct.id)}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#D7CCB8] bg-white px-4 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#FDFBF7] cursor-pointer"
                  >
                    <Bookmark className="h-3.5 w-3.5" fill={isSaved ? '#EAA221' : 'none'} />
                    <span>{isSaved ? 'Saved' : 'Save Variety'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrProduct(activeProduct)}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#2E7D32]/40 bg-white px-4 py-2 text-xs font-semibold text-[#2E7D32] hover:bg-[#FDFBF7] cursor-pointer"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    <span>{lang === 'mr' ? 'QR शेअर / पहा' : lang === 'hi' ? 'QR दिखाएं / साझा करें' : 'Share / Show QR'}</span>
                  </button>
                </div>
              </div>

              {/* Lab & Packaging Specs Table */}
              <div className="overflow-hidden rounded-xl border border-[#E6DEC8]">
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-[#EFE7D6]">
                    {activeProduct.product_code && (
                      <tr>
                        <td className="bg-[#FDFBF7] px-4 py-3 font-medium text-[#6D4C41] w-40">Product Code</td>
                        <td className="px-4 py-3 font-mono-num font-semibold text-[#3E2723]">{activeProduct.product_code}</td>
                      </tr>
                    )}
                    <tr>
                      <td className="bg-[#FDFBF7] px-4 py-3 font-medium text-[#6D4C41] w-40">Grade</td>
                      <td className="px-4 py-3 font-semibold text-[#3E2723]">{grade}</td>
                    </tr>
                    <tr>
                      <td className="bg-[#FDFBF7] px-4 py-3 font-medium text-[#6D4C41]">Curcumin (HPLC)</td>
                      <td className="px-4 py-3 font-mono-num font-semibold text-[#2E7D32]">{activeProduct.curcumin_pct}</td>
                    </tr>
                    <tr>
                      <td className="bg-[#FDFBF7] px-4 py-3 font-medium text-[#6D4C41]">Moisture Max</td>
                      <td className="px-4 py-3 font-mono-num text-[#3E2723]">{activeProduct.moisture_pct}</td>
                    </tr>
                    <tr>
                      <td className="bg-[#FDFBF7] px-4 py-3 font-medium text-[#6D4C41]">Origin</td>
                      <td className="px-4 py-3 text-[#3E2723]">{activeProduct.origin}</td>
                    </tr>
                    <tr>
                      <td className="bg-[#FDFBF7] px-4 py-3 font-medium text-[#6D4C41]">Packaging</td>
                      <td className="px-4 py-3 text-[#3E2723]">{packaging}</td>
                    </tr>
                    <tr>
                      <td className="bg-[#FDFBF7] px-4 py-3 font-medium text-[#6D4C41]">Purity Assurance</td>
                      <td className="px-4 py-3 text-[#3E2723] flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4 text-[#2E7D32]" />
                        <span>100% Chemical-Free · Lead-Chromate Free</span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="mt-12 space-y-10">
            <RateTrendChart points={points} productName={title} />
            <BulkCalculator defaultProductId={activeProduct.id} />
          </div>
        </div>
        <ProductQRModal
          product={qrProduct}
          rateInr={qrProduct ? rates.find((r) => r.product_id === qrProduct.id)?.rate_inr : undefined}
          unit={qrProduct ? rates.find((r) => r.product_id === qrProduct.id)?.unit : undefined}
          onClose={() => setQrProduct(null)}
        />
      </div>
    );
  }

  // ── CATALOG LISTING VIEW ─────────────────────────────────────────────────
  return (
    <div className="bg-white py-10 pb-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <PageTopBar crumbs={[{ label: catalogLabel }]} />
        <div className="border-b border-[#EFE7D6] pb-6">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#2E7D32]">
            {lang === 'mr' ? 'हिंगोली व वसमत मंडी पुरवठा' : lang === 'hi' ? 'हिंगोली व वसमत थोक कैटलॉग' : 'Farm-Fresh Wholesale Catalog'}
          </div>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-4">
            <h1 className="font-display text-3xl font-bold text-[#3E2723] sm:text-4xl">
              {lang === 'mr'
                ? 'माऊली अ‍ॅग्रो — हळद उत्पादने व प्रकार'
                : lang === 'hi'
                ? 'माउली एग्रो — हल्दी उत्पाद एवं किस्में'
                : 'Wholesale Turmeric Varieties & Grades'}
            </h1>
            {compareIds.length >= 1 && (
              <button
                type="button"
                onClick={openCompareModal}
                className="inline-flex items-center gap-2 rounded-lg bg-[#2E7D32] px-4 py-2 text-xs font-semibold text-white hover:bg-[#236327] whitespace-nowrap cursor-pointer"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                <span>
                  {labels.compareNow} ({compareIds.length})
                </span>
              </button>
            )}
          </div>

          {/* Filters + Search */}
          <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCat(cat)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    selectedCat === cat
                      ? 'bg-[#3E2723] text-white'
                      : 'border border-[#E6DEC8] bg-[#FDFBF7] text-[#5D4037] hover:bg-[#EFE7D6]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6D4C41]" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={lang === 'mr' ? 'हळद शोधा (उदा. वायगाव, सेलम)...' : lang === 'hi' ? 'हल्दी खोजें...' : 'Search varieties...'}
                className="w-full rounded-lg border border-[#D7CCB8] bg-white pl-9 pr-3.5 py-2 text-sm text-[#3E2723] focus:border-[#EAA221] focus:outline-none"
              />
            </div>
          </div>

          {compareNotice && (
            <div className="mt-3 rounded-lg border border-[#EAA221]/40 bg-[#FDFBF7] px-3.5 py-2 text-xs font-medium text-[#3E2723]">
              {compareNotice}
            </div>
          )}
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((prod) => {
            const rateObj = rates.find((r) => r.product_id === prod.id);
            const title = pickLang(prod as unknown as Record<string, unknown>, 'title', lang);
            const isSaved = savedIds.includes(prod.id);
            const isCompared = compareIds.includes(prod.id);
            return (
              <article
                key={prod.id}
                className={`flex flex-col overflow-hidden rounded-2xl border transition-all ${
                  isCompared ? 'border-[#2E7D32] bg-[#FDFBF7]' : 'border-[#E6DEC8] bg-white hover:shadow-md'
                }`}
              >
                <div className="relative aspect-[4/3] bg-[#FAF6EE]">
                  <img
                    src={prod.image_url}
                    alt={title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onClick={() => navigate(`/products/${prod.slug}`)}
                    className="h-full w-full object-cover cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => toggleSavedProduct(prod.id)}
                    aria-label="Save product"
                    className="absolute top-3 right-3 inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E6DEC8] bg-white/95 text-[#5D4037] shadow-sm cursor-pointer"
                  >
                    <Bookmark className="h-4 w-4" fill={isSaved ? '#EAA221' : 'none'} />
                  </button>
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <div className="text-xs font-medium text-[#6D4C41]">
                    {prod.category} · {prod.curcumin_pct} {labels.curcuminWord} · {prod.stock_status}
                  </div>
                  <h2
                    onClick={() => navigate(`/products/${prod.slug}`)}
                    className="mt-1.5 font-display text-lg font-bold text-[#3E2723] cursor-pointer hover:text-[#2E7D32]"
                  >
                    {title}
                  </h2>
                  <p className="mt-2 line-clamp-3 text-sm text-[#5D4037]">
                    {pickLang(prod as unknown as Record<string, unknown>, 'short_desc', lang) ||
                      pickLang(prod as unknown as Record<string, unknown>, 'desc', lang)}
                  </p>
                  <div className="mt-3 text-xs text-[#6D4C41]">
                    {pickLang(prod as unknown as Record<string, unknown>, 'packaging', lang)}
                  </div>

                  <div className="mt-auto pt-4 flex items-center justify-between gap-2 border-t border-[#F5EFE2]">
                    <div>
                      <div className="text-[11px] text-[#6D4C41]">{labels.liveRateLabel}</div>
                      <div className="font-mono-num text-lg font-bold text-[#3E2723]">
                        ₹{(rateObj?.rate_inr || 16000).toLocaleString('en-IN')}{' '}
                        <span className="text-xs font-normal text-[#6D4C41]">/{formatUnitShort(rateObj?.unit)}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setQrProduct(prod)}
                        aria-label="Share or Show Product QR"
                        title="Share / Show QR"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] text-[#2E7D32] hover:bg-[#EFE7D6] cursor-pointer"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => addAndOpenCompare(prod.id)}
                        className={`inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          isCompared
                            ? 'bg-[#2E7D32] text-white'
                            : 'border border-[#D7CCB8] bg-[#FDFBF7] text-[#3E2723] hover:bg-[#EFE7D6]'
                        }`}
                      >
                        {isCompared ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                        <span>{isCompared ? labels.comparing : labels.compare}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/products/${prod.slug}`)}
                        className="rounded-lg bg-[#F4C430] px-3.5 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#EAA221] whitespace-nowrap cursor-pointer"
                      >
                        {lang === 'mr' ? 'तपशील' : lang === 'hi' ? 'विवरण' : 'Details'}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
      <ProductQRModal
        product={qrProduct}
        rateInr={qrProduct ? rates.find((r) => r.product_id === qrProduct.id)?.rate_inr : undefined}
        unit={qrProduct ? rates.find((r) => r.product_id === qrProduct.id)?.unit : undefined}
        onClose={() => setQrProduct(null)}
      />
    </div>
  );
};
