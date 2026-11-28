import React, { useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Award,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  ShieldCheck,
  Sparkles,
  Star,
  TrendingDown,
  TrendingUp,
  Truck,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { useSEO } from '../hooks/useSEO.ts';
import { formatUnitShort, pickLang } from '../types.ts';
import { Turmeric3DViewer } from '../components/Turmeric3DViewer.tsx';
import { BulkCalculator } from '../components/BulkCalculator.tsx';

const PROCESSING_STAGES = [
  {
    step: '01',
    img: '/assets/aistudio/farm-field_27811230.png',
    mr: { title: 'रसायनमुक्त शेती', desc: 'हिंगोली व वसमतच्या काळ्या कसदार जमिनीत सेंद्रिय खतांवर आधारित लागवड.' },
    hi: { title: 'रसायन-मुक्त खेती', desc: 'हिंगोली व वसमत की उपजाऊ मिट्टी में जैविक खाद से शुद्ध फसल।' },
    en: { title: 'Zero-Chemical Cultivation', desc: 'Contract-grown across fertile Hingoli & Vasmat black-cotton soils without synthetic growth boosters.' },
  },
  {
    step: '02',
    img: '/assets/aistudio/farm-harvest_33791fd2.png',
    mr: { title: 'पक्व हळद काढणी', desc: '९ महिन्यांनी पूर्ण पक्व व उच्च कर्क्युमिनयुक्त कंदांची काळजीपूर्वक काढणी.' },
    hi: { title: 'परिपक्व फसल कटाई', desc: '9 माह बाद पूर्ण परिपक्व व उच्च करक्यूमिन कंदों की कटाई।' },
    en: { title: 'Peak Curcumin Harvest', desc: 'Harvested at full 9-month maturity when natural curcuminoid and volatile oil density peak.' },
  },
  {
    step: '03',
    img: '/assets/aistudio/processing_3e5f2e2d.png',
    mr: { title: 'वाफेवर उकळणे (स्टीम बॉयलिंग)', desc: 'पारंपारिक व नियंत्रित वाफ प्रक्रियेमुळे नैसर्गिक रंग व सुगंध अबाधित राहतो.' },
    hi: { title: 'भाप द्वारा उबालना', desc: 'नियंत्रित भाप प्रक्रिया से प्राकृतिक सुनहरा रंग और सुगंध सुरक्षित रहती है।' },
    en: { title: 'Controlled Steam Boiling', desc: 'Hygienic steam curing locks in deep golden-orange pigment and eliminates raw earthy odor.' },
  },
  {
    step: '04',
    img: '/assets/aistudio/gallery-drying_83083462.png',
    mr: { title: 'स्वच्छ सौर वाळवणी', desc: 'ताडपत्री व स्वच्छ प्लॅटफॉर्मवर ८.५% ते ९% ओलावा येईपर्यंत वाळवणी.' },
    hi: { title: 'स्वच्छ सौर सुखाई', desc: 'धूल-मुक्त प्लेटफॉर्म पर 8.5%–9% नमी तक प्राकृतिक सुखाई।' },
    en: { title: 'Hygienic Solar Drying', desc: 'Sun-dried on elevated food-grade mats down to crisp 8.5% moisture for mold-free storage.' },
  },
  {
    step: '05',
    img: '/assets/aistudio/processing-machine_a61e8fec.png',
    mr: { title: 'ड्रम पॉलिशिंग व कोल्ड दळण', desc: 'पावडर किंवा पॉलिश कांड्यांसाठी रसायनांशिवाय सिंगल/डबल पॉलिशिंग व थंड दळण.' },
    hi: { title: 'ड्रम पॉलिशिंग एवं कोल्ड ग्राइंडिंग', desc: 'रसायन-रहित पॉलिशिंग और कम तापमान पर पिसाई ताकि तेल सुरक्षित रहे।' },
    en: { title: 'Chemical-Free Polish & Milling', desc: 'Drum-polished without lead chromate or chalk powder; cold-milled to preserve essential oils.' },
  },
  {
    step: '06',
    img: '/assets/aistudio/packaging_55585f8c.png',
    mr: { title: 'लॅब तपासणी व पॅकिंग', desc: 'HPLC कर्क्युमिन अहवालासह २५/५० किलो बारदानात भारतभर ट्रक डिस्पॅच.' },
    hi: { title: 'लैब जांच एवं डिस्पैच', desc: 'HPLC लैब रिपोर्ट के साथ 25/50 किलो बैग में पूरे भारत में ट्रक सप्लाई।' },
    en: { title: 'HPLC Testing & Pan-India Dispatch', desc: 'Batch-tested for curcumin & moisture, packed in 25/50 kg bags and loaded at Malvata Godown.' },
  },
];

const FAQS = [
  {
    mr: {
      q: 'माऊली अ‍ॅग्रो कडून किमान घाऊक ऑर्डर (MOQ) किती आहे?',
      a: 'हळद कांड्या व पावडरसाठी किमान घाऊक ऑर्डर १०० किलो (१ क्विंटल) पासून सुरू होते. २ टन व ५ टन वरील ऑर्डर्सवर विशेष घाऊक सवलत व थेट ट्रक वाहतूक उपलब्ध आहे.',
    },
    hi: {
      q: 'माउली एग्रो से न्यूनतम थोक ऑर्डर (MOQ) कितना है?',
      a: 'हल्दी फिंगर और पाउडर के लिए न्यूनतम थोक ऑर्डर 100 किलो (1 क्विंटल) से शुरू होता है। 2 टन व 5+ टन ऑर्डर पर विशेष वॉल्यूम छूट मिलती है।',
    },
    en: {
      q: 'What is the minimum wholesale order quantity (MOQ)?',
      a: 'Minimum wholesale order starts at 100 kg (1 Quintal) across all varieties. Tiered bulk discounts apply automatically for orders above 2,000 kg (2 MT) and 5,000 kg (5 MT).',
    },
  },
  {
    mr: {
      q: 'तुमची हळद रसायनमुक्त व विना कलर पॉलिश आहे का?',
      a: 'होय, आमची हळद १००% नैसर्गिक व रसायनमुक्त आहे. आम्ही कोणताही कृत्रिम रंग (Lead Chromate) किंवा रासायनिक पॉलिश वापरत नाही. प्रत्येक बॅचसोबत HPLC लॅब रिपोर्ट दिला जातो.',
    },
    hi: {
      q: 'क्या आपकी हल्दी रसायन-मुक्त और बिना कृत्रिम रंग वाली है?',
      a: 'हाँ, माउली एग्रो की हल्दी 100% रसायन-मुक्त है। हम किसी भी कृत्रिम पॉलिश या लेड क्रोमेट का उपयोग नहीं करते और हर लॉट के साथ HPLC लैब रिपोर्ट देते हैं।',
    },
    en: {
      q: 'Is your turmeric 100% chemical-free and free from artificial polishing?',
      a: 'Yes. We strictly prohibit lead chromate, yellow dye, or chemical polishing. Every dispatch includes an independent HPLC curcumin and moisture test report.',
    },
  },
  {
    mr: {
      q: 'हिंगोली व वसमत गोदामातून वाहतूक कशी केली जाते?',
      a: 'गट क्र. ४४, नांदेड रोड, मळवटा (ता. वसमत) येथील मुख्य गोदामातून महाराष्ट्र, गुजरात, मध्य प्रदेश, दक्षिण भारत व निर्यात बंदरांपर्यंत थेट ट्रक लोडिंग केली जाते.',
    },
    hi: {
      q: 'हिंगोली और वसमत गोदाम से ट्रांसपोर्ट कैसे होता है?',
      a: 'मलवटा (ता. वसमत, जि. हिंगोली) स्थित हमारे मुख्य गोदाम से महाराष्ट्र, दिल्ली, गुजरात, दक्षिण भारत व पोर्ट तक सीधी ट्रक लोडिंग उपलब्ध है।',
    },
    en: {
      q: 'How do pan-India transport and APMC billing work?',
      a: 'Stock is dispatched directly from our Gat No. 44 Malvata, Vasmat warehouse with valid APMC mandi cess receipts, GST invoice (HSN 0910), and insured pan-India road transport.',
    },
  },
  {
    mr: {
      q: 'शेतकरी आपली हळद माऊली अ‍ॅग्रो ला विकू शकतात का?',
      a: 'होय! वसमत व हिंगोली परिसरातील शेतकरी थेट आमच्या गोदामावर किंवा मोबाईलद्वारे संपर्क साधून आजच्या पारदर्शक बाजारभावानुसार हळद विक्री करू शकतात.',
    },
    hi: {
      q: 'क्या किसान अपनी उपज सीधे माउली एग्रो को बेच सकते हैं?',
      a: 'जी हाँ, हिंगोली और वसमत क्षेत्र के किसान सीधे हमारे गोदाम पर या फोन से संपर्क कर पारदर्शी मंडी भाव पर अपनी हल्दी बेच सकते हैं।',
    },
    en: {
      q: 'Can farmers sell raw or boiled turmeric directly to Mauli Agro?',
      a: 'Yes. Growers across Hingoli, Vasmat, Nanded, and Parbhani can contact Babarao Kadam directly for transparent weighbridge weighing and immediate settlement.',
    },
  },
];

export const HomePage: React.FC = () => {
  const { lang, t, seoMeta, products, rates, testimonials, faqs, navigate, savedIds, toggleSavedProduct, compareIds, addAndOpenCompare, business } = useApp();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [heroSlide, setHeroSlide] = useState(0);

  useSEO({ lang, pageKey: 'home', seoMetaList: seoMeta, business });

  const heroBanners =
    business.hero_banners && business.hero_banners.length > 0
      ? business.hero_banners
      : [{ url: business.hero_image_url || '/assets/aistudio/hero-turmeric.jpg_685cb79f.png', title_en: '' }];
  const activeSlideIdx = heroSlide % heroBanners.length;
  const activeBanner = heroBanners[activeSlideIdx];

  const ownerName =
    lang === 'mr'
      ? business.owner_name_mr || business.owner
      : lang === 'hi'
      ? business.owner_name_hi || business.owner
      : business.owner_name_en || business.owner;
  const addrShort =
    lang === 'mr'
      ? business.address_mr || business.address
      : lang === 'hi'
      ? business.address_hi || business.address
      : business.address_en || business.address;
  const trustBadges = business.trust_badges && business.trust_badges.length ? business.trust_badges : [
    { id: 'fssai', icon: 'shield' as const, label_mr: t('trust.fssai'), label_hi: t('trust.fssai'), label_en: t('trust.fssai') },
    { id: 'apmc', icon: 'award' as const, label_mr: t('trust.apmc'), label_hi: t('trust.apmc'), label_en: t('trust.apmc') },
    { id: 'gst', icon: 'truck' as const, label_mr: t('trust.gst'), label_hi: t('trust.gst'), label_en: t('trust.gst') },
    { id: 'lab', icon: 'flask' as const, label_mr: t('trust.lab'), label_hi: t('trust.lab'), label_en: t('trust.lab') },
  ];

  const flaggedFeatured = products.filter((p) => Number(p.is_featured) === 1);
  const featuredProducts = flaggedFeatured.length > 0
    ? [...flaggedFeatured, ...products.filter((p) => Number(p.is_featured) !== 1).slice(0, Math.max(0, 6 - flaggedFeatured.length))]
    : products.slice(0, 6);
  const topRates = rates.slice(0, 5);

  return (
    <div className="bg-white">
      {/* ── HERO SECTION ─────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden border-b border-[#EFE7D6] bg-[#FDFBF7]">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-20">
          <div className="lg:col-span-7 space-y-6">
            <div className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2E7D32]">
              {t('hero.kicker', 'Vasmat · Hingoli · Farm-Direct Wholesale')}
            </div>

            <h1 className="font-display text-3xl font-bold leading-[1.15] tracking-tight text-[#3E2723] sm:text-5xl">
              {t('hero.title', 'Authentic, Chemical-Free Turmeric Direct From Hingoli Farms')}
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-[#5D4037] sm:text-lg">
              {t('hero.subtitle')}
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <button
                type="button"
                onClick={() => navigate('/rates')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#F4C430] px-6 py-3.5 text-sm font-semibold text-[#3E2723] shadow-sm hover:bg-[#EAA221] transition-colors cursor-pointer"
              >
                <span>{t('hero.cta_rates', "View Today's Rates")}</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => navigate('/contact')}
                className="inline-flex items-center gap-2 rounded-lg border border-[#3E2723] bg-white px-6 py-3.5 text-sm font-semibold text-[#3E2723] hover:bg-[#FDFBF7] transition-colors cursor-pointer"
              >
                <span>{t('hero.cta_quote', 'Request Bulk Quote')}</span>
              </button>
            </div>

            {/* Clean inline proof stats */}
            <div className="grid grid-cols-3 gap-4 border-t border-[#E6DEC8] pt-6 max-w-xl">
              <div>
                <div className="font-mono-num text-xl sm:text-2xl font-bold text-[#3E2723]">5.8% – 8%</div>
                <div className="text-xs text-[#6D4C41]">
                  {lang === 'mr' ? 'नैसर्गिक कर्क्युमिन' : lang === 'hi' ? 'प्राकृतिक करक्यूमिन' : 'Lab Curcumin Range'}
                </div>
              </div>
              <div>
                <div className="font-mono-num text-xl sm:text-2xl font-bold text-[#3E2723]">100%</div>
                <div className="text-xs text-[#6D4C41]">
                  {lang === 'mr' ? 'रसायनमुक्त प्रक्रिया' : lang === 'hi' ? 'रसायन-मुक्त प्रोसेसिंग' : 'Zero Dye / Chemical'}
                </div>
              </div>
              <div>
                <div className="font-mono-num text-xl sm:text-2xl font-bold text-[#2E7D32]">500+ MT</div>
                <div className="text-xs text-[#6D4C41]">
                  {lang === 'mr' ? 'मासिक पुरवठा क्षमता' : lang === 'hi' ? 'मासिक आपूर्ति क्षमता' : 'Monthly Capacity'}
                </div>
              </div>
            </div>
          </div>

          {/* Real Turmeric Hero Image / Slider */}
          <div className="lg:col-span-5">
            <div className="relative overflow-hidden rounded-2xl border border-[#E6DEC8] bg-white shadow-md">
              <div className="relative aspect-[4/3] w-full overflow-hidden">
                <img
                  src={activeBanner.url || '/assets/aistudio/hero-turmeric.jpg_685cb79f.png'}
                  alt={
                    (lang === 'mr'
                      ? activeBanner.title_mr
                      : lang === 'hi'
                      ? activeBanner.title_hi
                      : activeBanner.title_en) || 'Fresh Hingoli Turmeric Rhizomes and Pure Powder - Mauli Agro'
                  }
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-700 hover:scale-[1.03]"
                />
                {heroBanners.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setHeroSlide((prev) => (prev - 1 + heroBanners.length) % heroBanners.length)}
                      aria-label="Previous hero banner"
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-[#3E2723] shadow hover:bg-white cursor-pointer"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setHeroSlide((prev) => (prev + 1) % heroBanners.length)}
                      aria-label="Next hero banner"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-[#3E2723] shadow hover:bg-white cursor-pointer"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                    <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1">
                      {heroBanners.map((_, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setHeroSlide(idx)}
                          aria-label={`Slide ${idx + 1}`}
                          className={`h-2 rounded-full transition-all cursor-pointer ${
                            idx === activeSlideIdx ? 'w-5 bg-[#F4C430]' : 'w-2 bg-white/70'
                          }`}
                        />
                      ))}
                    </div>
                  </>
                )}
              </div>
              <div className="border-t border-[#EFE7D6] bg-white px-5 py-3.5 flex items-center justify-between text-xs gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-[#3E2723] truncate">
                    {ownerName} · {business.name}
                  </div>
                  <div className="text-[#6D4C41] truncate">{addrShort}</div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/quality')}
                  className="font-semibold text-[#2E7D32] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                >
                  {lang === 'mr' ? 'लॅब रिपोर्ट →' : lang === 'hi' ? 'लैब रिपोर्ट →' : 'Lab Report →'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 4-Column Trust Strip (from Global Settings) */}
        <div className="border-t border-[#E6DEC8] bg-white">
          <div className="mx-auto grid max-w-7xl grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#EFE7D6] px-4 sm:grid-cols-4 sm:px-6 lg:px-8">
            {trustBadges.map((tb) => {
              const Icon =
                tb.icon === 'award' ? Award : tb.icon === 'truck' ? Truck : tb.icon === 'flask' ? FlaskConical : ShieldCheck;
              const label = lang === 'mr' ? tb.label_mr : lang === 'hi' ? tb.label_hi : tb.label_en;
              return (
                <div key={tb.id} className="flex items-center gap-3 py-4 sm:px-4">
                  <Icon className="h-5 w-5 shrink-0 text-[#2E7D32]" />
                  <span className="text-xs font-semibold text-[#3E2723]">{label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── TODAY'S LIVE RATE SNAPSHOT ───────────────────────────────────── */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#EFE7D6] pb-5">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#2E7D32]">
              {lang === 'mr' ? 'वसमत व हिंगोली मंडी थेट दर' : lang === 'hi' ? 'वसमत एवं हिंगोली मंडी लाइव रेट' : 'Vasmat & Hingoli Live Mandi Board'}
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold text-[#3E2723] sm:text-3xl">
              {t('home.rates_heading', "Today's Live Wholesale Turmeric Rates")}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => navigate('/rates')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2E7D32] hover:underline cursor-pointer"
          >
            <span>{lang === 'mr' ? 'सर्व भाव व ३०-दिवसीय चार्ट पहा' : lang === 'hi' ? 'सभी भाव व 30-दिन का चार्ट देखें' : 'Full Rate Board & 30-Day Charts'}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-6 overflow-x-auto rounded-2xl border border-[#E6DEC8] bg-white">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-[#EFE7D6] bg-[#FDFBF7] text-xs font-semibold uppercase tracking-wider text-[#6D4C41]">
              <tr>
                <th className="px-5 py-3.5">{lang === 'mr' ? 'हळदीचा प्रकार' : lang === 'hi' ? 'हल्दी किस्म' : 'Turmeric Variety'}</th>
                <th className="px-4 py-3.5">{lang === 'mr' ? 'दर्जा (Grade)' : lang === 'hi' ? 'ग्रेड' : 'Grade'}</th>
                <th className="px-4 py-3.5">{lang === 'mr' ? 'कर्क्युमिन' : lang === 'hi' ? 'करक्यूमिन' : 'Curcumin'}</th>
                <th className="px-4 py-3.5 text-right">{lang === 'mr' ? 'आजचा भाव (₹/क्विंटल)' : lang === 'hi' ? 'आज का भाव (₹/क्विंटल)' : 'Today Rate (₹/Qtl)'}</th>
                <th className="px-4 py-3.5 text-right">{lang === 'mr' ? 'कालचा बदल' : lang === 'hi' ? 'कल से बदलाव' : '24h Change'}</th>
                <th className="px-5 py-3.5 text-right">{lang === 'mr' ? 'कृती' : lang === 'hi' ? 'कार्रवाई' : 'Action'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5EFE2]">
              {topRates.map((r) => {
                const diff = r.rate_inr - r.prev_rate_inr;
                const up = diff > 0;
                const down = diff < 0;
                return (
                  <tr key={r.product_id} className="hover:bg-[#FDFBF7] transition-colors">
                    <td className="px-5 py-3.5 font-semibold text-[#3E2723]">
                      <button
                        type="button"
                        onClick={() => navigate(`/products/${r.slug}`)}
                        className="hover:underline text-left cursor-pointer"
                      >
                        {pickLang(r as unknown as Record<string, unknown>, 'title', lang)}
                      </button>
                    </td>
                    <td className="px-4 py-3.5 text-[#5D4037]">
                      {pickLang(r as unknown as Record<string, unknown>, 'grade', lang)}
                    </td>
                    <td className="px-4 py-3.5 font-mono-num text-[#2E7D32] font-medium">{r.curcumin_pct}</td>
                    <td className="px-4 py-3.5 text-right font-mono-num text-base font-bold text-[#3E2723]">
                      ₹{r.rate_inr.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-num font-semibold">
                      {up ? (
                        <span className="inline-flex items-center gap-1 text-[#2E7D32]">
                          <TrendingUp className="h-3.5 w-3.5" /> +₹{diff}
                        </span>
                      ) : down ? (
                        <span className="inline-flex items-center gap-1 text-[#C62828]">
                          <TrendingDown className="h-3.5 w-3.5" /> -₹{Math.abs(diff)}
                        </span>
                      ) : (
                        <span className="text-[#6D4C41]">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => navigate('/rates')}
                        className="rounded-lg bg-[#FDFBF7] border border-[#E6DEC8] px-3 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#F4C430] transition-colors cursor-pointer"
                      >
                        {t('nav.get_quote', 'Get Quote')}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* ── FEATURED PRODUCTS GRID (Uniform clean cards, zero pill-clutter) ─ */}
      <section className="border-y border-[#EFE7D6] bg-[#FDFBF7] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-[#2E7D32]">
                {lang === 'mr' ? 'घाऊक हळद विभाग' : lang === 'hi' ? 'थोक हल्दी कैटलॉग' : 'Direct Wholesale Catalog'}
              </div>
              <h2 className="mt-1 font-display text-2xl font-bold text-[#3E2723] sm:text-3xl">
                {t('home.products_heading', 'Featured Wholesale Turmeric Varieties')}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/products')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#3E2723] hover:underline cursor-pointer"
            >
              <span>{lang === 'mr' ? 'सर्व उत्पादने पहा' : lang === 'hi' ? 'सभी उत्पाद देखें' : 'Browse All Varieties'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featuredProducts.map((prod) => {
              const rateObj = rates.find((r) => r.product_id === prod.id);
              const isSaved = savedIds.includes(prod.id);
              return (
                <article
                  key={prod.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-[#E6DEC8] bg-white transition-shadow hover:shadow-md"
                >
                  <div className="relative aspect-[4/3] overflow-hidden bg-[#FAF6EE]">
                    <img
                      src={prod.image_url}
                      alt={pickLang(prod as unknown as Record<string, unknown>, 'title', lang)}
                      loading="lazy"
                      onClick={() => navigate(`/products/${prod.slug}`)}
                      className="h-full w-full object-cover cursor-pointer transition-transform duration-500 group-hover:scale-105"
                    />
                    <button
                      type="button"
                      onClick={() => toggleSavedProduct(prod.id)}
                      aria-label="Save product"
                      className={`absolute top-3 right-3 inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E6DEC8] bg-white/95 shadow-sm transition-colors cursor-pointer ${
                        isSaved ? 'text-[#EAA221]' : 'text-[#5D4037] hover:text-[#3E2723]'
                      }`}
                    >
                      <Bookmark className="h-4 w-4" fill={isSaved ? '#EAA221' : 'none'} />
                    </button>
                  </div>

                  <div className="flex flex-1 flex-col p-5">
                    <div className="text-xs font-medium text-[#6D4C41]">
                      {prod.variety} · {prod.curcumin_pct} Curcumin · {prod.stock_status}
                    </div>
                    <h3
                      onClick={() => navigate(`/products/${prod.slug}`)}
                      className="mt-1.5 font-display text-lg font-bold text-[#3E2723] cursor-pointer hover:text-[#2E7D32]"
                    >
                      {pickLang(prod as unknown as Record<string, unknown>, 'title', lang)}
                    </h3>
                    <p className="mt-2 line-clamp-2 text-sm text-[#5D4037] leading-relaxed">
                      {pickLang(prod as unknown as Record<string, unknown>, 'short_desc', lang) ||
                        pickLang(prod as unknown as Record<string, unknown>, 'desc', lang)}
                    </p>

                    <div className="mt-auto pt-4 flex items-center justify-between gap-2 border-t border-[#F5EFE2]">
                      <div>
                        <div className="text-[11px] text-[#6D4C41]">
                          {lang === 'mr' ? 'आजचा घाऊक दर' : lang === 'hi' ? 'आज का थोक भाव' : 'Wholesale Rate'}
                        </div>
                        <div className="font-mono-num text-lg font-bold text-[#3E2723]">
                          ₹{(rateObj?.rate_inr || 16000).toLocaleString('en-IN')}{' '}
                          <span className="text-xs font-normal text-[#6D4C41]">/{formatUnitShort(rateObj?.unit)}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => addAndOpenCompare(prod.id)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                            compareIds.includes(prod.id)
                              ? 'bg-[#2E7D32] text-white'
                              : 'border border-[#D7CCB8] bg-[#FDFBF7] text-[#3E2723] hover:bg-[#EFE7D6]'
                          }`}
                        >
                          {compareIds.includes(prod.id) ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowLeftRight className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {compareIds.includes(prod.id)
                              ? lang === 'mr'
                                ? 'निवडलेले'
                                : lang === 'hi'
                                ? 'चयनित'
                                : 'Compared'
                              : lang === 'mr'
                              ? 'तुलना'
                              : lang === 'hi'
                              ? 'तुलना'
                              : 'Compare'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/products/${prod.slug}`)}
                          className="rounded-lg bg-[#3E2723] px-3 py-2 text-xs font-semibold text-white hover:bg-[#2A1A17] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          {lang === 'mr' ? 'तपशील' : lang === 'hi' ? 'विवरण' : 'Inspect'}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── INTERACTIVE 3D TURMERIC INSPECTOR ────────────────────────────── */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-4">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#2E7D32]">
              <Sparkles className="h-4 w-4 text-[#EAA221]" />
              <span>3D Quality Inspection</span>
            </div>
            <h2 className="font-display text-2xl font-bold text-[#3E2723] sm:text-3xl">
              {t('home.3d_heading', 'Interactive 3D Turmeric Rhizome & Powder Inspector')}
            </h2>
            <p className="text-sm leading-relaxed text-[#5D4037]">
              {lang === 'mr'
                ? 'हळदीच्या कांडीचे बाह्य आवरण, कापल्यानंतरचा गडद केशरी कर्क्युमिन गाभा आणि थंड दळलेली हळद पावडर ३D स्वरूपात फिरवून पहा.'
                : lang === 'hi'
                ? 'हल्दी की गांठ की बाहरी परत, अंदरूनी गहरे नारंगी करक्यूमिन कोर और कोल्ड-मिल्ड पाउडर को 3D में घुमाकर जांचें।'
                : 'Inspect the dense ring structure of sun-cured finger rhizomes, sliced orange curcumin core, and cold-milled golden powder in real-time 3D.'}
            </p>
            <ul className="space-y-2.5 pt-2 text-sm text-[#3E2723]">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#2E7D32]" />
                <span>
                  {lang === 'mr' ? 'गडद केशरी आतील गाभा (उच्च कर्क्युमिन)' : lang === 'hi' ? 'गहरा नारंगी कोर (उच्च करक्यूमिन प्रमाण)' : 'Dense orange interior confirming high curcuminoids'}
                </span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#2E7D32]" />
                <span>
                  {lang === 'mr' ? '८.५% ओलावा — दीर्घकाळ साठवणुकीस योग्य' : lang === 'hi' ? '8.5% नमी — लंबे भंडारण के लिए उपयुक्त' : '8.5% low moisture — zero mold risk in transit'}
                </span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#2E7D32]" />
                <span>
                  {lang === 'mr' ? 'कृत्रिम रंग किंवा लेड क्रोमेटशिवाय नैसर्गिक पॉलिश' : lang === 'hi' ? 'लेड क्रोमेट व कृत्रिम रंग से 100% मुक्त' : 'Mechanical drum polish with zero lead chromate'}
                </span>
              </li>
            </ul>
          </div>
          <div className="lg:col-span-7">
            <Turmeric3DViewer />
          </div>
        </div>
      </section>

      {/* ── 6-STAGE PROCESSING TIMELINE ──────────────────────────────────── */}
      <section className="border-y border-[#EFE7D6] bg-[#FDFBF7] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#2E7D32]">
              {lang === 'mr' ? 'दर्जा नियंत्रण प्रक्रिया' : lang === 'hi' ? 'गुणवत्ता नियंत्रण प्रक्रिया' : 'End-to-End Traceability'}
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold text-[#3E2723] sm:text-3xl">
              {t('home.timeline_heading', 'Farm to Dispatch: Our 6-Stage Pure Processing')}
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {PROCESSING_STAGES.map((stage) => {
              const info = stage[lang] || stage.en;
              return (
                <div key={stage.step} className="overflow-hidden rounded-2xl border border-[#E6DEC8] bg-white">
                  <img
                    src={stage.img}
                    alt={info.title}
                    loading="lazy"
                    className="h-44 w-full object-cover"
                  />
                  <div className="p-5">
                    <div className="font-mono-num text-xs font-bold text-[#EAA221]">STAGE {stage.step}</div>
                    <h3 className="mt-1 font-display text-lg font-bold text-[#3E2723]">{info.title}</h3>
                    <p className="mt-1.5 text-sm text-[#5D4037] leading-relaxed">{info.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── BULK CALCULATOR PREVIEW ──────────────────────────────────────── */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <BulkCalculator />
      </section>

      {/* ── TESTIMONIALS ─────────────────────────────────────────────────── */}
      <section className="border-y border-[#EFE7D6] bg-[#FDFBF7] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#2E7D32]">4.9 ★ Verified B2B Buyers</div>
            <h2 className="mt-1 font-display text-2xl font-bold text-[#3E2723] sm:text-3xl">
              {t('home.testimonials_heading', 'Trusted by Traders, Mills & Exporters')}
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {testimonials.map((item) => (
              <div key={item.id} className="flex flex-col justify-between rounded-2xl border border-[#E6DEC8] bg-white p-6">
                <div>
                  <div className="flex items-center gap-1 text-[#EAA221]">
                    {Array.from({ length: item.rating }).map((_, idx) => (
                      <Star key={idx} className="h-4 w-4 fill-[#F4C430]" />
                    ))}
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-[#3E2723]">
                    “{pickLang(item as unknown as Record<string, unknown>, 'quote', lang)}”
                  </p>
                </div>
                <div className="mt-5 border-t border-[#F5EFE2] pt-3.5 flex items-center gap-3">
                  {item.image_url && (
                    <img
                      src={item.image_url}
                      alt={item.author_name}
                      referrerPolicy="no-referrer"
                      className="h-10 w-10 rounded-full object-cover border border-[#E6DEC8] shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#3E2723] truncate">{item.author_name}</div>
                    <div className="text-xs text-[#6D4C41] truncate">
                      {item.organization} · {pickLang(item as unknown as Record<string, unknown>, 'role', lang)}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FAQ ACCORDION ────────────────────────────────────────────────── */}
      <section id="faq" className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
        <h2 className="text-center font-display text-2xl font-bold text-[#3E2723] sm:text-3xl">
          {t('home.faq_heading', 'Frequently Asked Wholesale Questions')}
        </h2>
        <div className="mt-8 divide-y divide-[#E6DEC8] rounded-2xl border border-[#E6DEC8] bg-white">
          {(faqs.length > 0
            ? faqs.map((f) => ({
                q: pickLang(f as unknown as Record<string, unknown>, 'question', lang),
                a: pickLang(f as unknown as Record<string, unknown>, 'answer', lang),
              }))
            : FAQS.map((f) => f[lang] || f.en)
          ).map((content, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={idx} className="p-5">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 text-left font-semibold text-[#3E2723] cursor-pointer"
                >
                  <span>{content.q}</span>
                  <ChevronDown className={`h-5 w-5 shrink-0 text-[#6D4C41] transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && <p className="mt-3 text-sm leading-relaxed text-[#5D4037]">{content.a}</p>}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
