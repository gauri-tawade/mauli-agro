import React, { useEffect, useMemo, useState } from 'react';
import { Award, CheckCircle2, FileCheck2, FlaskConical, MapPin, ShieldCheck, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { useSEO } from '../hooks/useSEO.ts';
import { pickLang } from '../types.ts';
import { PageTopBar } from '../components/PageTopBar.tsx';

export const AboutPage: React.FC = () => {
  const { lang, t, seoMeta, business, navigate } = useApp();
  useSEO({ lang, pageKey: 'about', seoMetaList: seoMeta, business });

  const brandName =
    lang === 'mr'
      ? business.business_name_mr || business.name
      : lang === 'hi'
      ? business.business_name_hi || business.name
      : business.business_name_en || business.name;
  const ownerName =
    lang === 'mr'
      ? business.owner_name_mr || business.owner
      : lang === 'hi'
      ? business.owner_name_hi || business.owner
      : business.owner_name_en || business.owner;
  const addr =
    lang === 'mr'
      ? business.address_mr || business.address
      : lang === 'hi'
      ? business.address_hi || business.address
      : business.address_en || business.address;

  return (
    <div className="bg-white py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
        <PageTopBar crumbs={[{ label: t('nav.about', 'About Us') }]} />
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-5">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#2E7D32]">
              {lang === 'mr' ? 'शेतकरी व व्यापाऱ्यांचा सेतू' : lang === 'hi' ? 'किसान से बाज़ार तक भरोसा' : 'Marathwada Heritage · Vasmat APMC'}
            </div>
            <h1 className="font-display text-3xl font-bold text-[#3E2723] sm:text-4xl">
              {t('about.story_title', 'Mauli Agro — Hingoli’s Trusted Turmeric Hub')}
            </h1>
            <p className="text-base leading-relaxed text-[#5D4037]">
              {t('about.story_body')}
            </p>
            <div className="grid grid-cols-2 gap-4 pt-2">
              <div className="rounded-xl border border-[#E6DEC8] bg-[#FDFBF7] p-4">
                <div className="font-mono-num text-2xl font-bold text-[#3E2723]">1,200+</div>
                <div className="text-xs text-[#6D4C41]">
                  {lang === 'mr' ? 'जोडलेले शेतकरी' : lang === 'hi' ? 'जुड़े हुए किसान' : 'Partner Farmers in Hingoli Belt'}
                </div>
              </div>
              <div className="rounded-xl border border-[#E6DEC8] bg-[#FDFBF7] p-4">
                <div className="font-mono-num text-2xl font-bold text-[#2E7D32]">22 States</div>
                <div className="text-xs text-[#6D4C41]">
                  {lang === 'mr' ? 'संपूर्ण भारतात माल पुरवठा' : lang === 'hi' ? 'पूरे भारत में ट्रक सप्लाई' : 'Pan-India Wholesale Logistics'}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate('/rates')}
                className="rounded-lg bg-[#F4C430] px-5 py-2.5 text-sm font-semibold text-[#3E2723] hover:bg-[#EAA221] cursor-pointer"
              >
                {t('hero.cta_rates', "View Today's Rates")}
              </button>
              <button
                type="button"
                onClick={() => navigate('/contact')}
                className="rounded-lg border border-[#D7CCB8] px-5 py-2.5 text-sm font-semibold text-[#3E2723] hover:bg-[#FDFBF7] cursor-pointer"
              >
                {t('nav.contact', 'Contact Babarao Kadam')}
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 grid grid-cols-2 gap-4">
            <img
              src={business.about_image_url || '/assets/aistudio/about-image_b101e142.png'}
              alt={`${ownerName} and ${brandName} Farmers`}
              className="col-span-2 h-64 w-full rounded-2xl border border-[#E6DEC8] object-cover"
            />
            <img
              src="/assets/aistudio/warehouse_56eaf6c8.png"
              alt={`${brandName} Warehouse`}
              className="h-44 w-full rounded-2xl border border-[#E6DEC8] object-cover"
            />
            <img
              src="/assets/aistudio/farm-workers_08d0e294.png"
              alt="Turmeric Sorting and Grading Team"
              className="h-44 w-full rounded-2xl border border-[#E6DEC8] object-cover"
            />
          </div>
        </div>

        <div className="rounded-2xl border border-[#E6DEC8] bg-[#FDFBF7] p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="font-display text-xl font-bold text-[#3E2723]">{brandName} · {ownerName}</div>
            <div className="flex items-center gap-2 text-sm text-[#5D4037]">
              <MapPin className="h-4 w-4 text-[#2E7D32]" />
              <span>{addr}</span>
            </div>
          </div>
          <div className="font-mono-num text-sm font-semibold text-[#3E2723]">{business.phones.join(' · ')}</div>
        </div>
      </div>
    </div>
  );
};

export const QualityPage: React.FC = () => {
  const { lang, t, seoMeta, business } = useApp();
  useSEO({ lang, pageKey: 'quality', seoMetaList: seoMeta, business });

  const labRows = [
    { param: 'Curcumin Content (HPLC)', spec: '5.8% – 8.2% (Variety Dependent)', result: '6.14% (Waigaon Batch #MA-2604)', method: 'ASTA 18.0' },
    { param: 'Moisture Content', spec: 'Max 10.0%', result: '8.4%', method: 'AOAC 934.01' },
    { param: 'Total Ash', spec: 'Max 7.0%', result: '5.6%', method: 'FSSAI Lab' },
    { param: 'Acid Insoluble Ash', spec: 'Max 1.5%', result: '0.42%', method: 'IS 1797' },
    { param: 'Lead Chromate / Artificial Dye', spec: 'Absent (Negative)', result: 'Negative / Zero Dye', method: 'Spot & ICP-OES' },
    { param: 'Aflatoxin (B1+B2+G1+G2)', spec: '< 10 ppb', result: 'Not Detected (< 1 ppb)', method: 'LC-MS/MS' },
  ];

  return (
    <div className="bg-white py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
        <PageTopBar crumbs={[{ label: t('nav.quality', 'Quality & Lab') }]} />
        <div className="border-b border-[#EFE7D6] pb-6">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#2E7D32]">
            FSSAI · APMC · HPLC Curcumin Lab
          </div>
          <h1 className="mt-1 font-display text-3xl font-bold text-[#3E2723] sm:text-4xl">
            {lang === 'mr'
              ? 'गुणवत्ता प्रमाणपत्रे व प्रयोगशाळा तपासणी (Lab Report)'
              : lang === 'hi'
              ? 'गुणवत्ता प्रमाणन एवं लैब परीक्षण रिपोर्ट'
              : 'Quality Standards, Licences & Lab Report'}
          </h1>
        </div>

        {/* Licence Cards */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <div className="rounded-2xl border border-[#E6DEC8] bg-[#FDFBF7] p-6 space-y-2">
            <ShieldCheck className="h-7 w-7 text-[#2E7D32]" />
            <div className="text-xs font-semibold uppercase text-[#6D4C41]">FSSAI Central/State Licence</div>
            <div className="font-mono-num text-xl font-bold text-[#3E2723]">{business.fssai}</div>
            <p className="text-xs text-[#5D4037]">Food Safety and Standards Authority of India compliant clean processing & food-grade bagging.</p>
          </div>
          <div className="rounded-2xl border border-[#E6DEC8] bg-[#FDFBF7] p-6 space-y-2">
            <Award className="h-7 w-7 text-[#EAA221]" />
            <div className="text-xs font-semibold uppercase text-[#6D4C41]">APMC Vasmat Mandi Licence</div>
            <div className="font-mono-num text-xl font-bold text-[#3E2723]">{business.apmc}</div>
            <p className="text-xs text-[#5D4037]">Registered Krishi Utpanna Bazar Samiti merchant issuing official mandi cess & transport permits.</p>
          </div>
          <div className="rounded-2xl border border-[#E6DEC8] bg-[#FDFBF7] p-6 space-y-2">
            <FileCheck2 className="h-7 w-7 text-[#3E2723]" />
            <div className="text-xs font-semibold uppercase text-[#6D4C41]">GSTIN Wholesale Registration</div>
            <div className="font-mono-num text-xl font-bold text-[#3E2723]">{business.gst}</div>
            <p className="text-xs text-[#5D4037]">HSN 0910 3010 / 0910 3030 tax-compliant B2B invoicing with Input Tax Credit for spice mills & exporters.</p>
          </div>
        </div>

        {/* Sample Lab Report + Visual */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
          <div className="lg:col-span-7 overflow-hidden rounded-2xl border border-[#E6DEC8] bg-white">
            <div className="flex items-center justify-between border-b border-[#EFE7D6] bg-[#FDFBF7] px-5 py-4">
              <div className="flex items-center gap-2 font-bold text-[#3E2723]">
                <FlaskConical className="h-5 w-5 text-[#2E7D32]" />
                <span>Sample Certificate of Analysis (Batch #MA-2604)</span>
              </div>
              <span className="font-mono-num text-xs font-semibold text-[#2E7D32]">PASSED</span>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#EFE7D6] text-xs uppercase text-[#6D4C41]">
                <tr>
                  <th className="px-5 py-3">Parameter</th>
                  <th className="px-4 py-3">Mauli Standard</th>
                  <th className="px-4 py-3">Observed Result</th>
                  <th className="px-5 py-3">Method</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5EFE2]">
                {labRows.map((row) => (
                  <tr key={row.param}>
                    <td className="px-5 py-3 font-medium text-[#3E2723]">{row.param}</td>
                    <td className="px-4 py-3 text-xs text-[#6D4C41]">{row.spec}</td>
                    <td className="px-4 py-3 font-mono-num text-xs font-semibold text-[#2E7D32] flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span>{row.result}</span>
                    </td>
                    <td className="px-5 py-3 font-mono-num text-xs text-[#6D4C41]">{row.method}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <img
              src="/assets/aistudio/quality-check_86148619.png"
              alt="Mauli Agro Turmeric Moisture and Curcumin Inspection"
              className="w-full rounded-2xl border border-[#E6DEC8] object-cover aspect-[4/3]"
            />
            <p className="text-xs text-[#6D4C41] leading-relaxed">
              Every 5 MT+ dispatch carries a lot-specific moisture reading, clean mesh sieve report, and non-chemical guarantee signed by our Vasmat quality desk.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export const GalleryPage: React.FC = () => {
  const { lang, t, galleryItems, seoMeta, business, registerModalBackHandler } = useApp();
  const [cat, setCat] = useState('All');
  const [lightboxImg, setLightboxImg] = useState<{ url: string; caption: string } | null>(null);

  useSEO({ lang, pageKey: 'gallery', seoMetaList: seoMeta, business });

  // Register lightbox close handler so browser Back button closes lightbox cleanly
  useEffect(() => {
    if (!lightboxImg) return;
    return registerModalBackHandler(() => setLightboxImg(null));
  }, [lightboxImg, registerModalBackHandler]);

  const categories = useMemo(() => {
    const s = new Set<string>(['All']);
    galleryItems.forEach((g) => s.add(g.category));
    return Array.from(s);
  }, [galleryItems]);

  const items = useMemo(
    () => galleryItems.filter((g) => cat === 'All' || g.category === cat),
    [galleryItems, cat]
  );

  return (
    <div className="bg-white py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
        <PageTopBar crumbs={[{ label: t('nav.gallery', 'Gallery') }]} />
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#EFE7D6] pb-6">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#2E7D32]">Malvata · Vasmat Facility</div>
            <h1 className="mt-1 font-display text-3xl font-bold text-[#3E2723] sm:text-4xl">
              {lang === 'mr' ? 'शेत, प्रक्रिया व गोदाम गॅलरी' : lang === 'hi' ? 'फार्म, प्रोसेसिंग एवं गोदाम गैलरी' : 'Farms, Boiling, Drying & Godown Gallery'}
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCat(c)}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                  cat === c ? 'bg-[#3E2723] text-white' : 'border border-[#E6DEC8] bg-[#FDFBF7] text-[#5D4037]'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((item) => {
            const cap = pickLang(item as unknown as Record<string, unknown>, 'caption', lang);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setLightboxImg({ url: item.image_url, caption: cap })}
                className="group overflow-hidden rounded-2xl border border-[#E6DEC8] bg-[#FDFBF7] text-left cursor-pointer"
              >
                <div className="aspect-[4/3] overflow-hidden">
                  <img
                    src={item.image_url}
                    alt={cap}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="p-3.5">
                  <div className="text-[11px] font-semibold uppercase text-[#2E7D32]">{item.category}</div>
                  <div className="mt-1 text-xs font-medium text-[#3E2723] line-clamp-2">{cap}</div>
                </div>
              </button>
            );
          })}
        </div>

        {lightboxImg && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
            onClick={() => setLightboxImg(null)}
          >
            <div className="relative max-w-4xl w-full rounded-2xl bg-white p-3" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => setLightboxImg(null)}
                className="absolute top-4 right-4 rounded-full bg-white p-2 text-[#3E2723] shadow cursor-pointer"
                aria-label="Close lightbox"
              >
                <X className="h-5 w-5" />
              </button>
              <img src={lightboxImg.url} alt={lightboxImg.caption} className="max-h-[75vh] w-full rounded-xl object-contain" />
              <div className="px-2 py-3 text-sm font-medium text-[#3E2723]">{lightboxImg.caption}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const BlogPage: React.FC = () => {
  const { lang, t, route, blogPosts, seoMeta, navigate, business } = useApp();
  useSEO({ lang, pageKey: 'blog', seoMetaList: seoMeta, business });

  const slug = route.startsWith('/blog/') ? route.replace('/blog/', '').split('/')[0] : null;
  const selected = useMemo(
    () => (slug ? blogPosts.find((b) => b.slug === slug) || null : null),
    [blogPosts, slug]
  );

  return (
    <div className="bg-white py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
        <PageTopBar
          crumbs={
            selected
              ? [
                  { label: t('nav.blog', 'Blog'), path: '/blog' },
                  { label: pickLang(selected as unknown as Record<string, unknown>, 'title', lang) },
                ]
              : [{ label: t('nav.blog', 'Blog') }]
          }
          onBack={selected ? () => navigate('/blog') : undefined}
        />
        <div className="border-b border-[#EFE7D6] pb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#2E7D32]">APMC Market Intelligence</div>
            <h1 className="mt-1 font-display text-3xl font-bold text-[#3E2723] sm:text-4xl">
              {lang === 'mr' ? 'हळद बाजार विश्लेषण व शेती मार्गदर्शन' : lang === 'hi' ? 'हल्दी मंडी समाचार एवं कृषि गाइड' : 'Mandi Reports & Curcumin Sourcing Guides'}
            </h1>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <button type="button" onClick={() => navigate('/mandi/hingoli')} className="rounded-lg border border-[#E6DEC8] bg-[#FDFBF7] px-3 py-1.5 font-semibold text-[#3E2723] cursor-pointer">
              Hingoli Mandi
            </button>
            <button type="button" onClick={() => navigate('/mandi/vasmat')} className="rounded-lg border border-[#E6DEC8] bg-[#FDFBF7] px-3 py-1.5 font-semibold text-[#3E2723] cursor-pointer">
              Vasmat Mandi
            </button>
            <button type="button" onClick={() => navigate('/mandi/nanded')} className="rounded-lg border border-[#E6DEC8] bg-[#FDFBF7] px-3 py-1.5 font-semibold text-[#3E2723] cursor-pointer">
              Nanded Supply
            </button>
          </div>
        </div>

        {selected ? (
          <article className="mx-auto max-w-3xl space-y-5">
            <button type="button" onClick={() => navigate('/blog')} className="text-xs font-semibold text-[#2E7D32] hover:underline cursor-pointer">
              ← Back to all articles
            </button>
            <img src={selected.image_url} alt={pickLang(selected as unknown as Record<string, unknown>, 'title', lang)} className="h-72 w-full rounded-2xl object-cover border border-[#E6DEC8]" />
            <div className="text-xs font-medium text-[#6D4C41]">{selected.category} · {selected.published_date} · {selected.read_minutes} min read</div>
            <h2 className="font-display text-3xl font-bold text-[#3E2723]">{pickLang(selected as unknown as Record<string, unknown>, 'title', lang)}</h2>
            <p className="text-base leading-relaxed text-[#3E2723] whitespace-pre-line">{pickLang(selected as unknown as Record<string, unknown>, 'body', lang)}</p>
          </article>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {blogPosts.map((post) => (
              <article key={post.id} className="flex flex-col overflow-hidden rounded-2xl border border-[#E6DEC8] bg-white">
                <img
                  src={post.image_url}
                  alt={pickLang(post as unknown as Record<string, unknown>, 'title', lang)}
                  className="h-48 w-full object-cover"
                />
                <div className="flex flex-1 flex-col p-5">
                  <div className="text-xs font-medium text-[#6D4C41]">
                    {post.category} · {post.published_date}
                  </div>
                  <h2
                    onClick={() => navigate(`/blog/${post.slug}`)}
                    className="mt-1.5 font-display text-lg font-bold text-[#3E2723] cursor-pointer hover:text-[#2E7D32]"
                  >
                    {pickLang(post as unknown as Record<string, unknown>, 'title', lang)}
                  </h2>
                  <p className="mt-2 line-clamp-3 text-sm text-[#5D4037]">
                    {pickLang(post as unknown as Record<string, unknown>, 'excerpt', lang)}
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate(`/blog/${post.slug}`)}
                    className="mt-auto pt-4 text-left text-xs font-semibold text-[#2E7D32] hover:underline cursor-pointer"
                  >
                    {lang === 'mr' ? 'पूर्ण लेख वाचा →' : lang === 'hi' ? 'पूरा लेख पढ़ें →' : 'Read Full Report →'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const MandiDistrictPage: React.FC<{ districtSlug: string }> = ({ districtSlug }) => {
  const { lang, rates, seoMeta, navigate, business } = useApp();
  const pretty = districtSlug.charAt(0).toUpperCase() + districtSlug.slice(1).toLowerCase();

  useSEO({
    lang,
    pageKey: 'rates',
    seoMetaList: seoMeta,
    customTitle: `${pretty} Turmeric Wholesale & Today’s Mandi Rate | ${business.name}`,
    customDescription: `Direct chemical-free turmeric wholesale dispatch & daily APMC rates for ${pretty}, Maharashtra from ${business.name}.`,
    business,
  });

  return (
    <div className="bg-white py-10">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-8">
        <PageTopBar crumbs={[{ label: 'Mandi Hubs', path: '/rates' }, { label: `${pretty} Mandi` }]} />
        <div className="rounded-2xl border border-[#E6DEC8] bg-[#FDFBF7] p-8 space-y-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#2E7D32]">Regional Wholesale Supply Hub</div>
          <h1 className="font-display text-3xl font-bold text-[#3E2723]">
            {lang === 'mr'
              ? `${pretty} जिल्हा हळद घाऊक पुरवठा व आजचा मंडी भाव`
              : lang === 'hi'
              ? `${pretty} जिला हल्दी थोक सप्लाई व आज का मंडी भाव`
              : `${pretty} Turmeric Wholesale Distributor & Live Mandi Rates`}
          </h1>
          <p className="text-sm text-[#5D4037] max-w-3xl leading-relaxed">
            Mauli Agro (Vasmat, Hingoli) provides same-day dispatch and farm-gate procurement across {pretty} and surrounding talukas with weighbridge accuracy, APMC cess receipts, and HPLC curcumin certification.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <button type="button" onClick={() => navigate('/rates')} className="rounded-lg bg-[#F4C430] px-5 py-2.5 text-sm font-semibold text-[#3E2723] cursor-pointer">
              Check Live Rates ({rates.length} Varieties)
            </button>
            <button type="button" onClick={() => navigate('/contact')} className="rounded-lg border border-[#3E2723] px-5 py-2.5 text-sm font-semibold text-[#3E2723] cursor-pointer">
              Contact Babarao Kadam
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
