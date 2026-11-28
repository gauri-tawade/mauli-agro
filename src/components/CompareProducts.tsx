import React, { useEffect, useMemo } from 'react';
import { ArrowLeftRight, CheckCircle2, MessageCircle, Plus, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { formatUnitShort, pickLang, rateToPerKg, type Lang, type Product } from '../types.ts';

function parseNumericPct(val: string): number {
  const matches = val.match(/\d+(?:\.\d+)?/g);
  if (!matches || matches.length === 0) return 0;
  return Math.max(...matches.map(Number));
}

function parseMinNumericPct(val: string): number {
  const matches = val.match(/\d+(?:\.\d+)?/g);
  if (!matches || matches.length === 0) return Number.POSITIVE_INFINITY;
  return Math.min(...matches.map(Number));
}

function localizeStockStatus(status: Product['stock_status'], lang: Lang): string {
  if (lang === 'mr') {
    if (status === 'In Stock') return 'स्टॉक उपलब्ध';
    if (status === 'Limited Stock') return 'मर्यादित साठा';
    if (status === 'Seasonal Pre-Order') return 'हंगामी प्री-ऑर्डर';
    return 'स्टॉक संपला';
  }
  if (lang === 'hi') {
    if (status === 'In Stock') return 'स्टॉक उपलब्ध';
    if (status === 'Limited Stock') return 'सीमित स्टॉक';
    if (status === 'Seasonal Pre-Order') return 'मौसमी प्री-ऑर्डर';
    return 'स्टॉक समाप्त';
  }
  return status;
}

const COMPARE_COPY: Record<
  Lang,
  {
    trayLabel: string;
    clearAll: string;
    compareNow: string;
    kicker: string;
    heading: string;
    addGrade: string;
    pickSideBySide: string;
    pickPrompt: string;
    attributeCol: string;
    rateRow: string;
    lowestRate: string;
    curcuminRow: string;
    highestCurcumin: string;
    moistureRow: string;
    lowestMoisture: string;
    gradeRow: string;
    originRow: string;
    packagingRow: string;
    moqRow: string;
    minPrefix: string;
    purityRow: string;
    purityValue: string;
    actionRow: string;
    quoteCta: string;
    waCta: string;
    perKgUnit: string;
  }
> = {
  mr: {
    trayLabel: 'तुलना सूची',
    clearAll: 'साफ करा',
    compareNow: 'तुलना पहा',
    kicker: 'गुणवत्ता व दर तुलना',
    heading: 'हळद प्रकार व दर्जा तुलनात्मक तक्ता',
    addGrade: '+ आणखी प्रकार जोडा',
    pickSideBySide: 'शेजारी तुलना करण्यासाठी प्रकार जोडा',
    pickPrompt: 'तुलनेसाठी खालीलपैकी हळद प्रकार निवडा:',
    attributeCol: 'तपशील',
    rateRow: 'आजचा दर (₹/क्विंटल)',
    lowestRate: 'सर्वात किफायतशीर दर',
    curcuminRow: 'कर्क्युमिन (HPLC)',
    highestCurcumin: 'सर्वोच्च कर्क्युमिन',
    moistureRow: 'कमाल ओलावा (%)',
    lowestMoisture: 'कमीत कमी ओलावा',
    gradeRow: 'दर्जा (Grade)',
    originRow: 'प्रकार व उगमस्थान',
    packagingRow: 'पॅकेजिंग पर्याय',
    moqRow: 'किमान ऑर्डर व साठा',
    minPrefix: 'किमान',
    purityRow: 'शुद्धता हमी',
    purityValue: '१००% रसायनमुक्त · लेड-क्रोमेट मुक्त',
    actionRow: 'कृती',
    quoteCta: 'कोटेशन काढा',
    waCta: 'WhatsApp चौकशी',
    perKgUnit: 'किलो',
  },
  hi: {
    trayLabel: 'तुलना सूची',
    clearAll: 'हटाएं',
    compareNow: 'तुलना देखें',
    kicker: 'गुणवत्ता एवं भाव तुलना',
    heading: 'हल्दी किस्म एवं ग्रेड तुलना तालिका',
    addGrade: '+ और किस्म जोड़ें',
    pickSideBySide: 'साथ में तुलना के लिए किस्म जोड़ें',
    pickPrompt: 'तुलना के लिए नीचे से एक अन्य किस्म चुनें:',
    attributeCol: 'विवरण',
    rateRow: 'आज का भाव (₹/क्विंटल)',
    lowestRate: 'सबसे किफायती भाव',
    curcuminRow: 'कर्क्यूमिन (HPLC)',
    highestCurcumin: 'उच्चतम कर्क्यूमिन',
    moistureRow: 'अधिकतम नमी (%)',
    lowestMoisture: 'न्यूनतम नमी',
    gradeRow: 'ग्रेड',
    originRow: 'श्रेणी एवं उत्पत्ति',
    packagingRow: 'पैकेजिंग विकल्प',
    moqRow: 'न्यूनतम ऑर्डर व स्टॉक',
    minPrefix: 'न्यूनतम',
    purityRow: 'शुद्धता गारंटी',
    purityValue: '100% रसायन-मुक्त · लेड-क्रोमेट मुक्त',
    actionRow: 'कार्रवाई',
    quoteCta: 'कोटेशन निकालें',
    waCta: 'WhatsApp पूछताछ',
    perKgUnit: 'किलो',
  },
  en: {
    trayLabel: 'Compare List',
    clearAll: 'Clear',
    compareNow: 'Open Comparison',
    kicker: 'Side-by-Side Wholesale Comparison',
    heading: 'Compare Turmeric Grades, Moisture & Pricing',
    addGrade: '+ Add Grade to Compare',
    pickSideBySide: 'Add Another Grade Side-by-Side',
    pickPrompt: 'Select a variety below to compare specs immediately:',
    attributeCol: 'Specification',
    rateRow: 'Price / Rate (₹/qtl)',
    lowestRate: 'Lowest Rate',
    curcuminRow: 'Curcumin (HPLC)',
    highestCurcumin: 'Highest Curcumin',
    moistureRow: 'Moisture Max',
    lowestMoisture: 'Lowest Moisture',
    gradeRow: 'Wholesale Grade',
    originRow: 'Category & Origin',
    packagingRow: 'Packaging',
    moqRow: 'MOQ & Stock',
    minPrefix: 'Min',
    purityRow: 'Purity Assurance',
    purityValue: '100% Chemical-Free · Lead-Chromate Free',
    actionRow: 'Action',
    quoteCta: 'Inspect & Bulk Quote',
    waCta: 'WhatsApp Inquiry',
    perKgUnit: 'kg',
  },
};

export const CompareProducts: React.FC = () => {
  const {
    lang,
    navigate,
    products,
    rates,
    business,
    registerModalBackHandler,
    compareIds,
    compareModalOpen,
    compareNotice,
    toggleCompareProduct,
    removeFromCompare,
    clearCompare,
    openCompareModal,
    closeCompareModal,
  } = useApp();

  const L = COMPARE_COPY[lang] || COMPARE_COPY.en;

  useEffect(() => {
    if (!compareModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeCompareModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const unregister = registerModalBackHandler(closeCompareModal);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      unregister();
    };
  }, [compareModalOpen, closeCompareModal, registerModalBackHandler]);

  const compareProducts = useMemo(
    () =>
      compareIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p)),
    [compareIds, products]
  );

  const remainingProducts = useMemo(
    () => products.filter((p) => !compareIds.includes(p.id)),
    [products, compareIds]
  );

  const bestMetrics = useMemo(() => {
    if (compareProducts.length < 2) return { minRate: -1, maxCurcumin: -1, minMoisture: -1 };
    const rateValues = compareProducts.map((p) => rates.find((r) => r.product_id === p.id)?.rate_inr || 16000);
    const curValues = compareProducts.map((p) => parseNumericPct(p.curcumin_pct));
    const moistureValues = compareProducts
      .map((p) => parseMinNumericPct(p.moisture_pct))
      .filter((n) => Number.isFinite(n));
    return {
      minRate: Math.min(...rateValues),
      maxCurcumin: Math.max(...curValues),
      minMoisture: moistureValues.length ? Math.min(...moistureValues) : -1,
    };
  }, [compareProducts, rates]);

  if (compareProducts.length === 0) return null;

  return (
    <>
      {/* Persistent Comparison Bar when modal is minimized */}
      {!compareModalOpen && (
        <div className="fixed bottom-16 left-4 right-4 z-30 sm:bottom-4 sm:right-auto sm:max-w-xl rounded-2xl border border-[#E6DEC8] bg-white/95 px-3.5 py-2.5 shadow-lg backdrop-blur-sm">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#3E2723] mr-1 whitespace-nowrap">
                <ArrowLeftRight className="h-3.5 w-3.5 text-[#2E7D32]" />
                <span className="font-mono-num">{compareProducts.length}/4</span>
              </span>
              {compareProducts.map((p) => {
                const shortTitle = pickLang(p as unknown as Record<string, unknown>, 'title', lang);
                return (
                  <div
                    key={p.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEC8] bg-[#FDFBF7] px-2 py-1 text-xs font-medium text-[#3E2723]"
                  >
                    <img
                      src={p.image_url}
                      alt={shortTitle}
                      referrerPolicy="no-referrer"
                      className="h-4 w-4 rounded object-cover"
                    />
                    <span className="max-w-[100px] truncate">{shortTitle}</span>
                    <button
                      type="button"
                      onClick={() => removeFromCompare(p.id)}
                      aria-label={`Remove ${shortTitle}`}
                      className="text-[#6D4C41] hover:text-[#C62828] cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={clearCompare}
                className="rounded-lg border border-[#D7CCB8] px-2.5 py-1.5 text-xs font-semibold text-[#5D4037] hover:bg-[#FDFBF7] cursor-pointer whitespace-nowrap"
              >
                {L.clearAll}
              </button>
              <button
                type="button"
                onClick={openCompareModal}
                className="rounded-lg bg-[#2E7D32] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#236327] whitespace-nowrap cursor-pointer"
              >
                {L.compareNow} ({compareProducts.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Side-by-Side Comparison Matrix Modal */}
      {compareModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6"
          onClick={closeCompareModal}
          role="dialog"
          aria-modal="true"
          aria-label={L.heading}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[#E6DEC8] bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE7D6] bg-[#FDFBF7] px-5 py-4">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#2E7D32]">{L.kicker}</div>
                <h2 className="font-display text-xl font-bold text-[#3E2723]">{L.heading}</h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {compareProducts.length < 4 && remainingProducts.length > 0 && (
                  <select
                    value=""
                    aria-label={L.addGrade}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (val) toggleCompareProduct(val);
                    }}
                    className="rounded-lg border border-[#D7CCB8] bg-white px-3 py-1.5 text-xs font-medium text-[#3E2723] cursor-pointer"
                  >
                    <option value="">{L.addGrade}</option>
                    {remainingProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {pickLang(p as unknown as Record<string, unknown>, 'title', lang)}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={clearCompare}
                  className="rounded-lg border border-[#D7CCB8] bg-white px-3 py-1.5 text-xs font-semibold text-[#5D4037] hover:bg-[#EFE7D6] cursor-pointer whitespace-nowrap"
                >
                  {L.clearAll}
                </button>
                <button
                  type="button"
                  onClick={closeCompareModal}
                  aria-label="Close comparison"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D7CCB8] bg-white text-[#3E2723] hover:bg-[#EFE7D6] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {compareNotice && (
              <div className="border-b border-[#EFE7D6] bg-[#FDFBF7] px-5 py-2 text-xs font-medium text-[#C62828]">
                {compareNotice}
              </div>
            )}

            {/* Side-by-Side Comparison Matrix Table */}
            <div className="flex-1 overflow-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#EFE7D6]">
                    <th className="sticky left-0 z-10 min-w-[165px] bg-[#FDFBF7] px-4 py-4 text-xs font-semibold uppercase tracking-wider text-[#6D4C41] align-top">
                      {L.attributeCol}
                      <div className="mt-1 font-mono-num text-[11px] font-normal normal-case text-[#8D7B68]">
                        {compareProducts.length}/4
                      </div>
                    </th>
                    {compareProducts.map((p) => {
                      const pTitle = pickLang(p as unknown as Record<string, unknown>, 'title', lang);
                      return (
                        <th key={p.id} className="min-w-[215px] border-l border-[#F5EFE2] bg-white px-4 py-4 align-top">
                          <div className="flex items-start justify-between gap-2">
                            <img
                              src={p.image_url}
                              alt={pTitle}
                              referrerPolicy="no-referrer"
                              onClick={() => {
                                closeCompareModal();
                                navigate(`/products/${p.slug}`);
                              }}
                              className="h-24 w-32 rounded-xl border border-[#E6DEC8] bg-[#FAF6EE] object-cover cursor-pointer"
                            />
                            <button
                              type="button"
                              onClick={() => removeFromCompare(p.id)}
                              aria-label={`Remove ${pTitle}`}
                              className="rounded-md p-1 text-[#6D4C41] hover:bg-[#FDFBF7] hover:text-[#C62828] cursor-pointer"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              closeCompareModal();
                              navigate(`/products/${p.slug}`);
                            }}
                            className="mt-2.5 block text-left font-display text-base font-bold text-[#3E2723] hover:text-[#2E7D32] cursor-pointer"
                          >
                            {pTitle}
                          </button>
                          <div className="text-xs font-normal text-[#6D4C41]">{p.variety}</div>
                        </th>
                      );
                    })}

                    {/* Quick-Add Side-by-Side Column when only 1 item is selected */}
                    {compareProducts.length === 1 && remainingProducts.length > 0 && (
                      <th
                        rowSpan={10}
                        className="min-w-[240px] border-l border-dashed border-[#D7CCB8] bg-[#FDFBF7]/60 px-4 py-4 align-top font-normal"
                      >
                        <div className="text-xs font-bold text-[#3E2723]">{L.pickSideBySide}</div>
                        <p className="mt-1 text-xs text-[#6D4C41]">{L.pickPrompt}</p>
                        <div className="mt-3 space-y-2">
                          {remainingProducts.slice(0, 5).map((cand) => {
                            const candTitle = pickLang(cand as unknown as Record<string, unknown>, 'title', lang);
                            const candRate = rates.find((r) => r.product_id === cand.id)?.rate_inr || 16000;
                            return (
                              <button
                                key={cand.id}
                                type="button"
                                onClick={() => toggleCompareProduct(cand.id)}
                                className="flex w-full items-center gap-2.5 rounded-xl border border-[#E6DEC8] bg-white p-2 text-left hover:border-[#2E7D32] transition-colors cursor-pointer"
                              >
                                <img
                                  src={cand.image_url}
                                  alt={candTitle}
                                  referrerPolicy="no-referrer"
                                  className="h-10 w-10 shrink-0 rounded-lg object-cover bg-[#FAF6EE]"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-xs font-semibold text-[#3E2723]">{candTitle}</div>
                                  <div className="font-mono-num text-[11px] text-[#2E7D32]">
                                    ₹{candRate.toLocaleString('en-IN')}{formatUnitShort(rates.find((x) => x.product_id === cand.id)?.unit)} · {cand.curcumin_pct}
                                  </div>
                                </div>
                                <Plus className="h-4 w-4 shrink-0 text-[#2E7D32]" />
                              </button>
                            );
                          })}
                        </div>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F5EFE2] text-xs sm:text-sm">
                  {/* Live Price / Quintal */}
                  <tr>
                    <td className="sticky left-0 bg-[#FDFBF7] px-4 py-3.5 font-semibold text-[#5D4037]">{L.rateRow}</td>
                    {compareProducts.map((p) => {
                      const r = rates.find((x) => x.product_id === p.id);
                      const val = r?.rate_inr || 16000;
                      const perKg = rateToPerKg(val, r?.unit);
                      const isBestPrice = bestMetrics.minRate > 0 && val === bestMetrics.minRate;
                      return (
                        <td key={p.id} className="border-l border-[#F5EFE2] px-4 py-3.5 font-mono-num">
                          <div className="text-base font-bold text-[#3E2723]">
                            ₹{val.toLocaleString('en-IN')}
                            <span className="ml-1 text-xs font-normal text-[#6D4C41]">{formatUnitShort(r?.unit)}</span>
                          </div>
                          <div className="text-xs text-[#6D4C41]">
                            ₹{perKg.toFixed(2)} / {L.perKgUnit}
                          </div>
                          {isBestPrice && (
                            <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#2E7D32]">
                              <CheckCircle2 className="h-3 w-3" />
                              <span>{L.lowestRate}</span>
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>

                  {/* Grade */}
                  <tr>
                    <td className="sticky left-0 bg-[#FDFBF7] px-4 py-3.5 font-semibold text-[#5D4037]">{L.gradeRow}</td>
                    {compareProducts.map((p) => (
                      <td key={p.id} className="border-l border-[#F5EFE2] px-4 py-3.5 font-medium text-[#3E2723]">
                        {pickLang(p as unknown as Record<string, unknown>, 'grade', lang)}
                      </td>
                    ))}
                  </tr>

                  {/* Moisture */}
                  <tr>
                    <td className="sticky left-0 bg-[#FDFBF7] px-4 py-3.5 font-semibold text-[#5D4037]">{L.moistureRow}</td>
                    {compareProducts.map((p) => {
                      const num = parseMinNumericPct(p.moisture_pct);
                      const isLowestMoisture =
                        bestMetrics.minMoisture > 0 && Number.isFinite(num) && num === bestMetrics.minMoisture;
                      return (
                        <td key={p.id} className="border-l border-[#F5EFE2] px-4 py-3.5 font-mono-num text-[#3E2723]">
                          <div className="font-semibold">{p.moisture_pct}</div>
                          {isLowestMoisture && (
                            <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#2E7D32]">
                              <CheckCircle2 className="h-3 w-3" />
                              <span>{L.lowestMoisture}</span>
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>

                  {/* Curcumin % */}
                  <tr>
                    <td className="sticky left-0 bg-[#FDFBF7] px-4 py-3.5 font-semibold text-[#5D4037]">{L.curcuminRow}</td>
                    {compareProducts.map((p) => {
                      const num = parseNumericPct(p.curcumin_pct);
                      const isHighest = bestMetrics.maxCurcumin > 0 && num === bestMetrics.maxCurcumin;
                      return (
                        <td key={p.id} className="border-l border-[#F5EFE2] px-4 py-3.5 font-mono-num">
                          <span className="font-bold text-[#2E7D32]">{p.curcumin_pct}</span>
                          {isHighest && (
                            <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#2E7D32]">
                              <CheckCircle2 className="h-3 w-3" />
                              <span>{L.highestCurcumin}</span>
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>

                  {/* Category & Origin */}
                  <tr>
                    <td className="sticky left-0 bg-[#FDFBF7] px-4 py-3.5 font-semibold text-[#5D4037]">{L.originRow}</td>
                    {compareProducts.map((p) => (
                      <td key={p.id} className="border-l border-[#F5EFE2] px-4 py-3.5 text-[#3E2723]">
                        <div>{p.category}</div>
                        <div className="text-xs text-[#6D4C41]">{p.origin}</div>
                      </td>
                    ))}
                  </tr>

                  {/* Packaging */}
                  <tr>
                    <td className="sticky left-0 bg-[#FDFBF7] px-4 py-3.5 font-semibold text-[#5D4037]">{L.packagingRow}</td>
                    {compareProducts.map((p) => (
                      <td key={p.id} className="border-l border-[#F5EFE2] px-4 py-3.5 text-[#5D4037]">
                        {pickLang(p as unknown as Record<string, unknown>, 'packaging', lang)}
                      </td>
                    ))}
                  </tr>

                  {/* Min Order & Stock */}
                  <tr>
                    <td className="sticky left-0 bg-[#FDFBF7] px-4 py-3.5 font-semibold text-[#5D4037]">{L.moqRow}</td>
                    {compareProducts.map((p) => {
                      const r = rates.find((x) => x.product_id === p.id);
                      return (
                        <td key={p.id} className="border-l border-[#F5EFE2] px-4 py-3.5 text-[#3E2723]">
                          <div className="font-mono-num font-semibold">
                            {L.minPrefix} {r?.min_order_kg || 100} {L.perKgUnit}
                          </div>
                          <div className="text-xs text-[#2E7D32]">{localizeStockStatus(p.stock_status, lang)}</div>
                        </td>
                      );
                    })}
                  </tr>

                  {/* Purity */}
                  <tr>
                    <td className="sticky left-0 bg-[#FDFBF7] px-4 py-3.5 font-semibold text-[#5D4037]">{L.purityRow}</td>
                    {compareProducts.map((p) => (
                      <td key={p.id} className="border-l border-[#F5EFE2] px-4 py-3.5 text-xs text-[#3E2723]">
                        {L.purityValue}
                      </td>
                    ))}
                  </tr>

                  {/* Actions */}
                  <tr>
                    <td className="sticky left-0 bg-[#FDFBF7] px-4 py-4 font-semibold text-[#5D4037]">{L.actionRow}</td>
                    {compareProducts.map((p) => {
                      const r = rates.find((x) => x.product_id === p.id);
                      const waUrl = `https://wa.me/${business.whatsapp}?text=${encodeURIComponent(
                        `Hello ${business.owner} Ji, please share quote for ${p.title_en} (₹${r?.rate_inr || 16000}${formatUnitShort(r?.unit)}).`
                      )}`;
                      return (
                        <td key={p.id} className="border-l border-[#F5EFE2] px-4 py-4">
                          <div className="flex flex-col gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                closeCompareModal();
                                navigate(`/products/${p.slug}`);
                              }}
                              className="w-full rounded-lg bg-[#F4C430] px-3 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#EAA221] cursor-pointer whitespace-nowrap"
                            >
                              {L.quoteCta}
                            </button>
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#2E7D32] px-3 py-2 text-xs font-semibold text-white hover:bg-[#236327] whitespace-nowrap"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              <span>{L.waCta}</span>
                            </a>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
