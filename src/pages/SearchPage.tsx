import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  Check,
  Compass,
  FileText,
  HelpCircle,
  MessageCircle,
  Mic,
  MicOff,
  PhoneCall,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { useSEO } from '../hooks/useSEO.ts';
import { PageTopBar } from '../components/PageTopBar.tsx';
import { formatUnitShort, rateToPerKg, type SearchResponse } from '../types.ts';

const RECENT_SEARCH_KEY = 'mauli_recent_searches';

function readRecentSearches(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCH_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string').slice(0, 6) : [];
  } catch {
    return [];
  }
}

function saveRecentSearch(q: string) {
  const clean = q.trim();
  if (clean.length < 2) return;
  try {
    const cur = readRecentSearches().filter((x) => x.toLowerCase() !== clean.toLowerCase());
    window.localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify([clean, ...cur].slice(0, 6)));
  } catch {
    // ignore storage errors
  }
}

export const SearchPage: React.FC = () => {
  const { lang, routeQuery, navigate, products, seoMeta, business, compareIds, addAndOpenCompare } = useApp();

  const initialQ = useMemo(() => new URLSearchParams(routeQuery).get('q') || '', [routeQuery]);
  const [inputVal, setInputVal] = useState(initialQ);
  const [activeQuery, setActiveQuery] = useState(initialQ);

  // Filters & sorting
  const [category, setCategory] = useState('All');
  const [variety, setVariety] = useState('All');
  const [grade, setGrade] = useState('All');
  const [stock, setStock] = useState('All');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState<'relevance' | 'price_asc' | 'price_desc' | 'newest'>('relevance');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Voice Search
  const [voiceLocale, setVoiceLocale] = useState<'mr-IN' | 'hi-IN' | 'en-IN'>(() =>
    lang === 'mr' ? 'mr-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN'
  );
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState('');
  const [recentSearches, setRecentSearches] = useState<string[]>(() => readRecentSearches());

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<SearchResponse | null>(null);

  useEffect(() => {
    setVoiceLocale(lang === 'mr' ? 'mr-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN');
  }, [lang]);

  useEffect(() => {
    setInputVal(initialQ);
    setActiveQuery(initialQ);
    if (initialQ.trim().length >= 2) {
      saveRecentSearch(initialQ);
      setRecentSearches(readRecentSearches());
    }
  }, [initialQ]);

  const pageTitle = activeQuery
    ? `${activeQuery} — ${lang === 'mr' ? 'शोध परिणाम' : lang === 'hi' ? 'खोज परिणाम' : 'Search Results'} | ${business.name}`
    : `${lang === 'mr' ? 'हळद व बाजारभाव शोध' : lang === 'hi' ? 'हल्दी व मंडी भाव खोज' : 'Search Turmeric & Rates'} | ${business.name}`;

  useSEO({
    lang,
    pageKey: 'search',
    seoMetaList: seoMeta,
    customTitle: pageTitle,
    customDescription: `Search wholesale turmeric grades, live Vasmat mandi rates, blog reports, and quality certifications at ${business.name}.`,
    business,
  });

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams();
    params.set('q', activeQuery);
    params.set('lang', lang);
    params.set('sort', sort);
    if (category !== 'All') params.set('category', category);
    if (variety !== 'All') params.set('variety', variety);
    if (grade !== 'All') params.set('grade', grade);
    if (stock !== 'All') params.set('stock', stock);
    if (minPrice) params.set('minPrice', minPrice);
    if (maxPrice) params.set('maxPrice', maxPrice);

    fetch(`/api/search?${params.toString()}`)
      .then((r) => r.json())
      .then((res: SearchResponse) => {
        if (!cancelled) {
          setData(res);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeQuery, lang, category, variety, grade, stock, minPrice, maxPrice, sort]);

  const categories = useMemo(() => {
    const s = new Set<string>(['All']);
    products.forEach((p) => {
      if (p.category) s.add(p.category);
    });
    return Array.from(s);
  }, [products]);

  const varieties = useMemo(() => {
    const s = new Set<string>(['All']);
    products.forEach((p) => {
      if (p.variety) s.add(p.variety);
    });
    return Array.from(s);
  }, [products]);

  const popularSearches = useMemo(
    () =>
      lang === 'mr'
        ? ['आजचे हळद भाव', 'पॉलिश हळद', 'हळद पावडर', 'वायगाव', 'राजापुरी', 'लकाडोंग']
        : lang === 'hi'
        ? ['आज का हल्दी भाव', 'पॉलिश हल्दी', 'हल्दी पाउडर', 'वायगांव', 'राजापुरी', 'लाकाडोंग']
        : ["Today's turmeric rate", 'Polished turmeric', 'Turmeric powder', 'Waigaon', 'Rajapuri', 'Lakadong'],
    [lang]
  );

  const runSearch = (term: string) => {
    const clean = term.trim();
    setInputVal(clean);
    setActiveQuery(clean);
    if (clean.length >= 2) {
      saveRecentSearch(clean);
      setRecentSearches(readRecentSearches());
    }
    navigate(clean ? `/search?q=${encodeURIComponent(clean)}` : '/search', true);
  };

  const startVoiceSearch = () => {
    setVoiceNote('');
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      setVoiceNote(
        lang === 'mr'
          ? 'या ब्राउझरमध्ये व्हॉइस शोध उपलब्ध नाही.'
          : lang === 'hi'
          ? 'इस ब्राउज़र में वॉइस सर्च समर्थित नहीं है।'
          : 'Voice search is not supported in this browser.'
      );
      return;
    }
    try {
      const recog = new SR();
      recog.lang = voiceLocale;
      recog.interimResults = false;
      recog.maxAlternatives = 1;
      setListening(true);
      recog.onresult = (ev) => {
        const spoken = ev.results?.[0]?.[0]?.transcript || '';
        if (spoken) runSearch(spoken);
      };
      recog.onerror = () => {
        setListening(false);
        setVoiceNote(
          lang === 'mr'
            ? 'आवाज ऐकू आला नाही. कृपया पुन्हा प्रयत्न करा.'
            : lang === 'hi'
            ? 'आवाज़ स्पष्ट नहीं मिली, कृपया पुनः प्रयास करें।'
            : 'Could not hear speech clearly. Please try again.'
        );
      };
      recog.onend = () => setListening(false);
      recog.start();
    } catch {
      setListening(false);
    }
  };

  const resetFilters = () => {
    setCategory('All');
    setVariety('All');
    setGrade('All');
    setStock('All');
    setMinPrice('');
    setMaxPrice('');
    setSort('relevance');
  };

  const hasActiveFilters =
    category !== 'All' || variety !== 'All' || grade !== 'All' || stock !== 'All' || Boolean(minPrice) || Boolean(maxPrice);

  const labels = {
    crumb: lang === 'mr' ? 'शोध' : lang === 'hi' ? 'खोज' : 'Search',
    heading:
      lang === 'mr'
        ? 'हळद, बाजारभाव आणि माहिती शोधा'
        : lang === 'hi'
        ? 'हल्दी, मंडी भाव और जानकारी खोजें'
        : 'Search Turmeric Varieties, Live Rates & Guides',
    placeholder:
      lang === 'mr'
        ? 'हळद प्रकार, वाण, भाव किंवा प्रश्न लिहा (उदा. halad, वायगाव, पावडर)...'
        : lang === 'hi'
        ? 'हल्दी किस्म, भाव या सवाल लिखें (जैसे haldi, सेलम, पाउडर)...'
        : 'Search by variety, curcumin, Hindi/Marathi terms (e.g. halad, waigaon, powder)...',
    searchBtn: lang === 'mr' ? 'शोधा' : lang === 'hi' ? 'खोजें' : 'Search',
    filters: lang === 'mr' ? 'फिल्टर' : lang === 'hi' ? 'फ़िल्टर' : 'Filters',
    getQuote: lang === 'mr' ? 'दर पत्रक (Quote)' : lang === 'hi' ? 'कोटेशन लें' : 'Get Quote',
    whatsapp: lang === 'mr' ? 'WhatsApp चौकशी' : lang === 'hi' ? 'WhatsApp पूछताछ' : 'WhatsApp Inquiry',
  };

  return (
    <div className="bg-[#FDFBF7] py-10 min-h-[78vh]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
        <PageTopBar crumbs={[{ label: labels.crumb }]} />

        {/* Search Hero Card */}
        <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5 sm:p-7 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-[#2E7D32]">
                {lang === 'mr'
                  ? 'मराठी · हिंदी · English क्रॉस-लँग्वेज शोध'
                  : lang === 'hi'
                  ? 'मराठी · हिंदी · English क्रॉस-लैंग्वेज खोज'
                  : 'Trilingual Transliteration & Fuzzy Search'}
              </div>
              <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#3E2723]">{labels.heading}</h1>
            </div>
            {data && (
              <div className="font-mono-num text-xs text-[#6D4C41]">
                {data.totalResults} {lang === 'mr' ? 'परिणाम' : lang === 'hi' ? 'परिणाम' : 'results'} · {data.tookMs} ms
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runSearch(inputVal);
            }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <div className="relative flex-1 flex items-center rounded-xl border border-[#D7CCB8] bg-[#FDFBF7] focus-within:border-[#EAA221] focus-within:bg-white">
              <Search className="ml-3.5 h-5 w-5 shrink-0 text-[#EAA221]" />
              <input
                type="text"
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value)}
                placeholder={labels.placeholder}
                className="w-full bg-transparent px-3 py-3 text-sm sm:text-base text-[#3E2723] placeholder:text-[#8D7B68] focus:outline-none"
              />
              {inputVal && (
                <button
                  type="button"
                  onClick={() => runSearch('')}
                  aria-label="Clear search"
                  className="p-2 text-[#6D4C41] hover:text-[#3E2723] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              <div className="hidden sm:flex items-center gap-1 mr-1">
                {(
                  [
                    { loc: 'mr-IN', label: 'मराठी' },
                    { loc: 'hi-IN', label: 'हिंदी' },
                    { loc: 'en-IN', label: 'EN' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.loc}
                    type="button"
                    onClick={() => setVoiceLocale(opt.loc)}
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                      voiceLocale === opt.loc
                        ? 'bg-[#2E7D32] text-white'
                        : 'border border-[#E6DEC8] bg-white text-[#5D4037]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={startVoiceSearch}
                aria-label="Voice Search"
                title={lang === 'mr' ? 'बोलून शोधा' : lang === 'hi' ? 'बोलकर खोजें' : 'Search by Voice'}
                className={`mr-2 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                  listening
                    ? 'border-[#C62828] bg-[#C62828] text-white'
                    : 'border-[#E6DEC8] bg-white text-[#5D4037] hover:border-[#EAA221] hover:text-[#3E2723]'
                }`}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F4C430] px-6 py-3 text-sm font-semibold text-[#3E2723] hover:bg-[#EAA221] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Search className="h-4 w-4" />
              <span>{labels.searchBtn}</span>
            </button>
          </form>

          {voiceNote && <div className="text-xs font-medium text-[#C62828]">{voiceNote}</div>}

          {data?.correctedHint && activeQuery && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5D4037]">
              <span>
                {lang === 'mr' ? 'तुम्हाला हे म्हणायचे होते का:' : lang === 'hi' ? 'क्या आपका आशय यह था:' : 'Showing matches including:'}
              </span>
              <button
                type="button"
                onClick={() => runSearch(data.correctedHint!)}
                className="font-semibold text-[#2E7D32] underline cursor-pointer"
              >
                {data.correctedHint}
              </button>
            </div>
          )}

          {/* Popular & Recent Searches */}
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
            <span className="font-semibold text-[#6D4C41]">
              {lang === 'mr' ? 'लोकप्रिय शोध:' : lang === 'hi' ? 'लोकप्रिय खोज:' : 'Popular:'}
            </span>
            {popularSearches.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => runSearch(term)}
                className="rounded-lg border border-[#E6DEC8] bg-[#FDFBF7] px-2.5 py-1 text-xs font-medium text-[#3E2723] hover:bg-[#EFE7D6] whitespace-nowrap cursor-pointer"
              >
                {term}
              </button>
            ))}
            {recentSearches.length > 0 && (
              <>
                <span className="ml-2 font-semibold text-[#6D4C41]">
                  {lang === 'mr' ? 'अलीकडील:' : lang === 'hi' ? 'हाल ही में:' : 'Recent:'}
                </span>
                {recentSearches.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => runSearch(term)}
                    className="rounded-lg border border-[#D7CCB8] bg-white px-2.5 py-1 text-xs text-[#5D4037] hover:border-[#EAA221] whitespace-nowrap cursor-pointer"
                  >
                    {term}
                  </button>
                ))}
              </>
            )}
          </div>
        </div>

        {/* Filter Bar & Sort */}
        <div className="rounded-2xl border border-[#E6DEC8] bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              className="lg:hidden inline-flex items-center gap-2 rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-3.5 py-2 text-xs font-semibold text-[#3E2723] cursor-pointer"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>{labels.filters}</span>
            </button>

            <div className="hidden lg:flex flex-wrap items-center gap-2.5 text-xs">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                aria-label="Filter by product type"
                className="rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-3 py-2 text-xs font-medium text-[#3E2723]"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c === 'All' ? (lang === 'mr' ? 'सर्व प्रकार' : lang === 'hi' ? 'सभी श्रेणियां' : 'All Types') : c}
                  </option>
                ))}
              </select>

              <select
                value={variety}
                onChange={(e) => setVariety(e.target.value)}
                aria-label="Filter by variety"
                className="rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-3 py-2 text-xs font-medium text-[#3E2723]"
              >
                {varieties.map((v) => (
                  <option key={v} value={v}>
                    {v === 'All' ? (lang === 'mr' ? 'सर्व वाण' : lang === 'hi' ? 'सभी किस्में' : 'All Varieties') : v}
                  </option>
                ))}
              </select>

              <select
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                aria-label="Filter by grade"
                className="rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-3 py-2 text-xs font-medium text-[#3E2723]"
              >
                <option value="All">{lang === 'mr' ? 'सर्व ग्रेड' : lang === 'hi' ? 'सभी ग्रेड' : 'All Grades'}</option>
                <option value="Polished">Polished</option>
                <option value="Export">Export / GI</option>
                <option value="Raw">Raw / Unpolished</option>
                <option value="Organic">Organic</option>
              </select>

              <select
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                aria-label="Filter by stock availability"
                className="rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-3 py-2 text-xs font-medium text-[#3E2723]"
              >
                <option value="All">{lang === 'mr' ? 'सर्व स्टॉक स्थिती' : lang === 'hi' ? 'सभी स्टॉक स्थिति' : 'All Stock'}</option>
                <option value="In Stock">In Stock</option>
                <option value="Limited Stock">Limited Stock</option>
                <option value="Seasonal Pre-Order">Seasonal Pre-Order</option>
              </select>

              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  placeholder="Min ₹/qtl"
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  className="w-24 rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-2.5 py-2 font-mono-num text-xs"
                />
                <span className="text-[#8D7B68]">–</span>
                <input
                  type="number"
                  placeholder="Max ₹/qtl"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  className="w-24 rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-2.5 py-2 font-mono-num text-xs"
                />
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-lg border border-[#E6DEC8] px-3 py-2 text-xs font-semibold text-[#C62828] hover:bg-[#FDFBF7] cursor-pointer"
                >
                  {lang === 'mr' ? 'फिल्टर काढा' : lang === 'hi' ? 'फ़िल्टर हटाएं' : 'Reset'}
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-[#6D4C41]">
                {lang === 'mr' ? 'क्रम:' : lang === 'hi' ? 'क्रम:' : 'Sort:'}
              </span>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as typeof sort)}
                className="rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-3 py-2 text-xs font-semibold text-[#3E2723]"
              >
                <option value="relevance">{lang === 'mr' ? 'सुसंगतता' : lang === 'hi' ? 'प्रासंगिकता' : 'Relevance'}</option>
                <option value="price_asc">{lang === 'mr' ? 'दर: कमी ते जास्त' : lang === 'hi' ? 'भाव: कम से अधिक' : 'Price: Low to High'}</option>
                <option value="price_desc">{lang === 'mr' ? 'दर: जास्त ते कमी' : lang === 'hi' ? 'भाव: अधिक से कम' : 'Price: High to Low'}</option>
                <option value="newest">{lang === 'mr' ? 'नवीनतम' : lang === 'hi' ? 'नवीनतम' : 'Newest'}</option>
              </select>
            </div>
          </div>

          {mobileFiltersOpen && (
            <div className="lg:hidden grid grid-cols-2 gap-2.5 border-t border-[#EFE7D6] pt-3 text-xs">
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-2.5 py-2">
                {categories.map((c) => (
                  <option key={c} value={c}>{c === 'All' ? 'All Types' : c}</option>
                ))}
              </select>
              <select value={variety} onChange={(e) => setVariety(e.target.value)} className="rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-2.5 py-2">
                {varieties.map((v) => (
                  <option key={v} value={v}>{v === 'All' ? 'All Varieties' : v}</option>
                ))}
              </select>
              <select value={grade} onChange={(e) => setGrade(e.target.value)} className="rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-2.5 py-2">
                <option value="All">All Grades</option>
                <option value="Polished">Polished</option>
                <option value="Export">Export / GI</option>
                <option value="Raw">Raw / Unpolished</option>
              </select>
              <select value={stock} onChange={(e) => setStock(e.target.value)} className="rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-2.5 py-2">
                <option value="All">All Stock</option>
                <option value="In Stock">In Stock</option>
                <option value="Limited Stock">Limited Stock</option>
              </select>
              <input type="number" placeholder="Min ₹/qtl" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} className="rounded-lg border border-[#D7CCB8] px-2.5 py-2 font-mono-num" />
              <input type="number" placeholder="Max ₹/qtl" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} className="rounded-lg border border-[#D7CCB8] px-2.5 py-2 font-mono-num" />
              {hasActiveFilters && (
                <button type="button" onClick={resetFilters} className="col-span-2 rounded-lg border border-[#E6DEC8] py-2 font-semibold text-[#C62828]">
                  Reset All Filters
                </button>
              )}
            </div>
          )}
        </div>

        {/* Loading State */}
        {loading && (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-72 rounded-2xl border border-[#E6DEC8] bg-white animate-pulse p-5" />
            ))}
          </div>
        )}

        {/* Zero Results Helpful State */}
        {!loading && data && data.totalResults === 0 && (
          <div className="rounded-2xl border border-[#E6DEC8] bg-white p-8 sm:p-12 text-center space-y-5">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#E6DEC8] bg-[#FDFBF7] text-[#EAA221]">
              <Search className="h-6 w-6" />
            </div>
            <div className="space-y-2">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#3E2723]">
                {lang === 'mr'
                  ? `"${activeQuery}" साठी थेट परिणाम सापडले नाहीत`
                  : lang === 'hi'
                  ? `"${activeQuery}" के लिए कोई सीधा परिणाम नहीं मिला`
                  : `No exact matches found for "${activeQuery}"`}
              </h2>
              <p className="mx-auto max-w-lg text-sm text-[#6D4C41]">
                {lang === 'mr'
                  ? 'कृपया वेगळा शब्द वापरून पहा (उदा. वायगाव, सेलम, राजापुरी, कर्क्युमिन) किंवा थेट बाबाराव कदम यांच्याशी संपर्क साधा.'
                  : lang === 'hi'
                  ? 'कृपया दूसरा शब्द आज़माएं (जैसे वायगांव, सेलम, राजापुरी) या सीधे बाबाराव कदम से संपर्क करें।'
                  : 'Try broader keywords like Waigaon, Salem, Lakadong, or Powder — or reach out directly to Babarao Kadam for custom turmeric lots.'}
              </p>
            </div>

            <div className="flex flex-wrap justify-center gap-2">
              {popularSearches.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => {
                    resetFilters();
                    runSearch(term);
                  }}
                  className="rounded-lg border border-[#E6DEC8] bg-[#FDFBF7] px-3.5 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#EFE7D6] cursor-pointer"
                >
                  {term}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap justify-center gap-3 pt-2">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-lg border border-[#D7CCB8] bg-white px-5 py-2.5 text-sm font-semibold text-[#3E2723] cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('/contact')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#2E7D32] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#236327] cursor-pointer"
              >
                <PhoneCall className="h-4 w-4" />
                <span>{lang === 'mr' ? 'थेट संपर्क साधा' : lang === 'hi' ? 'संपर्क करें' : 'Contact Mauli Agro'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Matched Turmeric Products & Live Rates */}
        {!loading && data && data.products.length > 0 && (
          <section className="space-y-4">
            <h2 className="font-display text-xl font-bold text-[#3E2723]">
              {lang === 'mr'
                ? `हळद उत्पादने व भाव (${data.products.length})`
                : lang === 'hi'
                ? `हल्दी उत्पाद एवं लाइव भाव (${data.products.length})`
                : `Turmeric Varieties & Live Rates (${data.products.length})`}
            </h2>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {data.products.map((p) => {
                const unitShort = formatUnitShort(p.unit);
                const perKg = rateToPerKg(p.rate_inr, p.unit);
                const waText = encodeURIComponent(
                  `Hello ${business.owner} Ji (${business.name}), I searched for "${p.title}" and want a wholesale quote (Current rate ₹${p.rate_inr}${unitShort}).`
                );
                return (
                  <article
                    key={p.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-[#E6DEC8] bg-white hover:shadow-md transition-shadow"
                  >
                    <div className="aspect-[4/3] bg-[#FAF6EE] overflow-hidden">
                      <img
                        src={p.image_url}
                        alt={p.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onClick={() => navigate(p.path)}
                        className="h-full w-full object-cover cursor-pointer hover:scale-105 transition-transform duration-500"
                      />
                    </div>
                    <div className="flex flex-1 flex-col p-5 space-y-2.5">
                      <div className="text-xs font-medium text-[#6D4C41]">
                        {p.variety} · {p.grade} · {p.curcumin_pct} Curcumin · {p.stock_status}
                      </div>
                      <h3
                        onClick={() => navigate(p.path)}
                        className="font-display text-lg font-bold text-[#3E2723] cursor-pointer hover:text-[#2E7D32]"
                      >
                        {p.title}
                      </h3>
                      <p className="line-clamp-2 text-xs leading-relaxed text-[#5D4037]">{p.desc}</p>

                      <div className="pt-2 border-t border-[#F5EFE2] flex items-baseline justify-between">
                        <div>
                          <div className="font-mono-num text-xl font-bold text-[#3E2723]">
                            ₹{p.rate_inr.toLocaleString('en-IN')} <span className="text-xs font-normal text-[#6D4C41]">{unitShort}</span>
                          </div>
                          <div className="font-mono-num text-[11px] text-[#2E7D32]">
                            ₹{perKg.toFixed(2)}/kg · MOQ {p.min_order_kg} kg
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate(p.path)}
                          className="text-xs font-semibold text-[#3E2723] hover:text-[#2E7D32] cursor-pointer whitespace-nowrap"
                        >
                          Inspect →
                        </button>
                      </div>

                      <div className="mt-auto grid grid-cols-3 gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => addAndOpenCompare(p.id)}
                          className={`inline-flex items-center justify-center gap-1 rounded-lg px-2.5 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                            compareIds.includes(p.id)
                              ? 'bg-[#2E7D32] text-white'
                              : 'border border-[#D7CCB8] bg-[#FDFBF7] text-[#3E2723] hover:bg-[#EFE7D6]'
                          }`}
                        >
                          {compareIds.includes(p.id) ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowLeftRight className="h-3.5 w-3.5" />
                          )}
                          <span>{lang === 'mr' ? 'तुलना' : lang === 'hi' ? 'तुलना' : 'Compare'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate('/rates')}
                          className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#F4C430] px-2.5 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#EAA221] whitespace-nowrap cursor-pointer"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>{labels.getQuote}</span>
                        </button>
                        <a
                          href={`https://wa.me/${business.whatsapp}?text=${waText}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#2E7D32] px-2.5 py-2 text-xs font-semibold text-white hover:bg-[#236327] whitespace-nowrap"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>WhatsApp</span>
                        </a>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Matched Blog Articles */}
        {!loading && data && data.blogs.length > 0 && (
          <section className="space-y-4">
            <h2 className="font-display text-xl font-bold text-[#3E2723]">
              {lang === 'mr' ? `ब्लॉग व मंडी बातम्या (${data.blogs.length})` : lang === 'hi' ? `ब्लॉग एवं मंडी समाचार (${data.blogs.length})` : `Market Reports & Blog (${data.blogs.length})`}
            </h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {data.blogs.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => navigate(b.path)}
                  className="flex items-center gap-4 rounded-2xl border border-[#E6DEC8] bg-white p-4 text-left hover:border-[#EAA221] transition-colors cursor-pointer"
                >
                  <img
                    src={b.image_url}
                    alt={b.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-20 w-24 shrink-0 rounded-xl object-cover border border-[#E6DEC8]"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-[11px] font-medium text-[#6D4C41]">
                      {b.category} · {b.published_date} · {b.read_minutes} min
                    </div>
                    <div className="font-display text-base font-bold text-[#3E2723] truncate">{b.title}</div>
                    <div className="line-clamp-2 text-xs text-[#5D4037]">{b.excerpt}</div>
                  </div>
                  <BookOpen className="h-4 w-4 shrink-0 text-[#2E7D32]" />
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Matched FAQs & Information Pages */}
        {!loading && data && (data.faqs.length > 0 || data.pages.length > 0) && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {data.faqs.length > 0 && (
              <section className="rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-3">
                <div className="flex items-center gap-2 font-display text-lg font-bold text-[#3E2723]">
                  <HelpCircle className="h-5 w-5 text-[#EAA221]" />
                  <span>{lang === 'mr' ? 'नेहमी विचारले जाणारे प्रश्न (FAQs)' : lang === 'hi' ? 'अक्सर पूछे जाने वाले सवाल (FAQs)' : 'Related FAQs'}</span>
                </div>
                <div className="divide-y divide-[#F5EFE2]">
                  {data.faqs.map((f) => (
                    <div key={f.id} className="py-3 space-y-1">
                      <div className="text-xs font-bold text-[#3E2723]">{f.question}</div>
                      <p className="text-xs text-[#5D4037] leading-relaxed">{f.answer}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {data.pages.length > 0 && (
              <section className="rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-3">
                <div className="flex items-center gap-2 font-display text-lg font-bold text-[#3E2723]">
                  <Compass className="h-5 w-5 text-[#2E7D32]" />
                  <span>{lang === 'mr' ? 'वेबसाईट पृष्ठे' : lang === 'hi' ? 'वेबसाइट पेज' : 'Website Pages'}</span>
                </div>
                <div className="divide-y divide-[#F5EFE2]">
                  {data.pages.map((pg) => (
                    <button
                      key={pg.id}
                      type="button"
                      onClick={() => navigate(pg.path)}
                      className="flex w-full items-center justify-between gap-3 py-3 text-left hover:bg-[#FDFBF7] px-2 rounded-lg cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#3E2723] truncate">{pg.title}</div>
                        <div className="text-xs text-[#6D4C41] truncate">{pg.description}</div>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-[#6D4C41]" />
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
