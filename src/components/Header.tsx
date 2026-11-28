import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Clock, Compass, Menu, Mic, MicOff, QrCode, Search, TrendingUp, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { formatUnitShort, type Lang, type NavLinkItem, type SearchResponse } from '../types.ts';

interface HeaderProps {
  onOpenSearch?: () => void;
  onOpenScanner?: () => void;
}

const RECENT_SEARCH_KEY = 'mauli_recent_searches';

function readRecentSearches(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCH_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string').slice(0, 5) : [];
  } catch {
    return [];
  }
}

export const Header: React.FC<HeaderProps> = ({ onOpenSearch, onOpenScanner }) => {
  const { lang, setLang, route, navigate, t, user, business, previewSettings, setPreviewSettings, setReturnUrl } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  // Desktop inline header search + auto-suggest + voice
  const [headerQuery, setHeaderQuery] = useState('');
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestData, setSuggestData] = useState<SearchResponse | null>(null);
  const [suggestBusy, setSuggestBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => readRecentSearches());
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  const brandName =
    lang === 'mr'
      ? business.business_name_mr || t('brand.name', business.name)
      : lang === 'hi'
      ? business.business_name_hi || t('brand.name', business.name)
      : business.business_name_en || t('brand.name', business.name);

  const defaultNav: NavLinkItem[] = [
    { path: '/products', key: 'nav.products', fallback: 'Products', visible: true },
    { path: '/rates', key: 'nav.rates', fallback: "Today's Rates", visible: true },
    { path: '/quality', key: 'nav.quality', fallback: 'Quality', visible: true },
    { path: '/about', key: 'nav.about', fallback: 'About', visible: true },
    { path: '/contact', key: 'nav.contact', fallback: 'Contact', visible: true },
  ];

  const navItems = (business.header_nav && business.header_nav.length ? business.header_nav : defaultNav)
    .filter((item) => item.visible !== false)
    .map((item) => ({
      path: item.path,
      label:
        (lang === 'mr' ? item.label_mr : lang === 'hi' ? item.label_hi : item.label_en) ||
        (item.key ? t(item.key, item.fallback || '') : item.fallback || item.path),
    }));

  const langOptions: Array<{ code: Lang; label: string }> = [
    { code: 'mr', label: business.lang_label_mr || 'मराठी' },
    { code: 'hi', label: business.lang_label_hi || 'हिंदी' },
    { code: 'en', label: business.lang_label_en || 'English' },
  ];

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSuggestOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    const trimmed = headerQuery.trim();
    if (trimmed.length < 2) {
      setSuggestData(null);
      setSuggestBusy(false);
      return;
    }
    let cancelled = false;
    setSuggestBusy(true);
    const timer = window.setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(trimmed)}&lang=${lang}&suggest=1`)
        .then((r) => r.json())
        .then((d: SearchResponse) => {
          if (!cancelled) {
            setSuggestData(d);
            setSuggestBusy(false);
          }
        })
        .catch(() => {
          if (!cancelled) setSuggestBusy(false);
        });
    }, 140);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [headerQuery, lang]);

  const handleNav = (p: string) => {
    setMobileOpen(false);
    setSuggestOpen(false);
    navigate(p);
  };

  const handleAuthNav = () => {
    if (!user && route !== '/dashboard' && route !== '/admin') {
      setReturnUrl(route);
    }
    handleNav(user?.role === 'admin' || user?.role === 'staff' ? '/admin' : '/dashboard');
  };

  const submitHeaderSearch = (term?: string) => {
    const q = (term ?? headerQuery).trim();
    setSuggestOpen(false);
    setMobileOpen(false);
    if (!q) {
      navigate('/search');
      return;
    }
    setHeaderQuery(q);
    navigate(`/search?q=${encodeURIComponent(q)}`);
  };

  const startHeaderVoiceSearch = () => {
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
      onOpenSearch?.();
      return;
    }
    try {
      const recog = new SR();
      recog.lang = lang === 'mr' ? 'mr-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN';
      recog.interimResults = false;
      recog.maxAlternatives = 1;
      setListening(true);
      recog.onresult = (ev) => {
        const spoken = ev.results?.[0]?.[0]?.transcript?.trim() || '';
        if (spoken) {
          setHeaderQuery(spoken);
          setSuggestOpen(true);
        }
      };
      recog.onerror = () => setListening(false);
      recog.onend = () => setListening(false);
      recog.start();
    } catch {
      setListening(false);
    }
  };

  const popularTerms =
    lang === 'mr'
      ? ['आजचे हळद भाव', 'पॉलिश हळद', 'हळद पावडर']
      : lang === 'hi'
      ? ['आज का हल्दी भाव', 'पॉलिश हल्दी', 'हल्दी पाउडर']
      : ["Today's turmeric rate", 'Polished turmeric', 'Turmeric powder'];

  return (
    <>
      {previewSettings && (
        <div className="bg-[#3E2723] text-white px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Preview Mode Active:</strong> Viewing unpublished Global Settings across all pages before saving.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="rounded bg-[#F4C430] px-2.5 py-1 font-semibold text-[#3E2723] cursor-pointer"
            >
              Return to Admin Settings
            </button>
            <button
              type="button"
              onClick={() => setPreviewSettings(null)}
              className="rounded border border-white/40 px-2.5 py-1 text-white cursor-pointer"
            >
              Discard Preview
            </button>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-40 border-b border-[#EFE7D6] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleNav('/')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EAA221] rounded-md"
          >
            <img
              src={business.logo_url || '/assets/aistudio/17_87aab12c.png'}
              alt={`${brandName} Logo`}
              className="h-9 w-9 rounded-md object-contain"
            />
            <span className="font-display text-xl font-bold tracking-tight text-[#3E2723] whitespace-nowrap">
              {brandName}
            </span>
          </button>

          {/* Zone 2: Concise Single-line Navigation Links */}
          <nav className="hidden lg:flex items-center gap-5 xl:gap-6" aria-label="Main Navigation">
            {navItems.map((item) => {
              const active = route === item.path || (item.path !== '/' && route.startsWith(item.path));
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => handleNav(item.path)}
                  className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'text-[#2E7D32] font-semibold' : 'text-[#5D4037] hover:text-[#3E2723]'
                  }`}
                >
                  {item.label}
                  {active && <span className="absolute inset-x-0 -bottom-[21px] h-0.5 bg-[#EAA221]" />}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Inline Auto-Suggest Search + Command Trigger + Language Switcher + Login */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Desktop Inline Search Bar with 2+ Letter Live Auto-Suggest */}
            <div ref={searchBoxRef} className="relative hidden md:block">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submitHeaderSearch();
                }}
                className="flex h-9 w-52 xl:w-64 items-center rounded-lg border border-[#E6DEC8] bg-[#FDFBF7] px-2.5 focus-within:border-[#EAA221] focus-within:bg-white transition-colors"
              >
                <Search className="h-3.5 w-3.5 shrink-0 text-[#EAA221]" />
                <input
                  type="text"
                  value={headerQuery}
                  onFocus={() => {
                    setRecentSearches(readRecentSearches());
                    setSuggestOpen(true);
                  }}
                  onChange={(e) => {
                    setHeaderQuery(e.target.value);
                    setSuggestOpen(true);
                  }}
                  placeholder={
                    lang === 'mr'
                      ? 'हळद, भाव शोधा...'
                      : lang === 'hi'
                      ? 'हल्दी, भाव खोजें...'
                      : 'Search turmeric, rates...'
                  }
                  aria-label="Header Search"
                  className="w-full min-w-0 bg-transparent px-2 text-xs text-[#3E2723] placeholder:text-[#8D7B68] focus:outline-none"
                />
                {headerQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setHeaderQuery('');
                      setSuggestData(null);
                    }}
                    aria-label="Clear search"
                    className="p-0.5 text-[#8D7B68] hover:text-[#3E2723] cursor-pointer shrink-0"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={startHeaderVoiceSearch}
                  aria-label="Voice Search"
                  title={lang === 'mr' ? 'बोलून शोधा' : lang === 'hi' ? 'बोलकर खोजें' : 'Voice search'}
                  className={`p-1 rounded cursor-pointer shrink-0 ${
                    listening ? 'text-[#C62828]' : 'text-[#2E7D32] hover:text-[#3E2723]'
                  }`}
                >
                  {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                </button>
              </form>

              {suggestOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-[#E6DEC8] bg-white shadow-xl overflow-hidden z-50">
                  {headerQuery.trim().length < 2 ? (
                    <div className="p-3.5 space-y-2.5 text-xs">
                      <div>
                        <div className="flex items-center gap-1 font-semibold text-[#6D4C41] mb-1.5">
                          <TrendingUp className="h-3.5 w-3.5 text-[#2E7D32]" />
                          <span>{lang === 'mr' ? 'लोकप्रिय शोध' : lang === 'hi' ? 'लोकप्रिय खोज' : 'Popular Searches'}</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {popularTerms.map((term) => (
                            <button
                              key={term}
                              type="button"
                              onClick={() => submitHeaderSearch(term)}
                              className="rounded-md border border-[#E6DEC8] bg-[#FDFBF7] px-2 py-1 text-[11px] font-medium text-[#3E2723] hover:bg-[#EFE7D6] cursor-pointer"
                            >
                              {term}
                            </button>
                          ))}
                        </div>
                      </div>

                      {recentSearches.length > 0 && (
                        <div>
                          <div className="flex items-center gap-1 font-semibold text-[#6D4C41] mb-1.5">
                            <Clock className="h-3.5 w-3.5" />
                            <span>{lang === 'mr' ? 'अलीकडील' : lang === 'hi' ? 'हाल ही में' : 'Recent'}</span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {recentSearches.map((term) => (
                              <button
                                key={term}
                                type="button"
                                onClick={() => submitHeaderSearch(term)}
                                className="rounded-md border border-[#D7CCB8] bg-white px-2 py-1 text-[11px] text-[#5D4037] hover:border-[#EAA221] cursor-pointer"
                              >
                                {term}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : suggestBusy && !suggestData ? (
                    <div className="p-4 text-center text-xs text-[#6D4C41]">
                      {lang === 'mr' ? 'शोधत आहे...' : lang === 'hi' ? 'खोज रहे हैं...' : 'Searching...'}
                    </div>
                  ) : suggestData && suggestData.totalResults === 0 ? (
                    <div className="p-4 text-center text-xs text-[#6D4C41] space-y-2">
                      <div>
                        {lang === 'mr'
                          ? 'जुळणारे परिणाम नाहीत.'
                          : lang === 'hi'
                          ? 'कोई मिलता-जुलता परिणाम नहीं मिला।'
                          : 'No quick matches found.'}
                      </div>
                      <button
                        type="button"
                        onClick={() => submitHeaderSearch()}
                        className="inline-flex items-center gap-1 font-semibold text-[#2E7D32] hover:underline cursor-pointer"
                      >
                        <span>{lang === 'mr' ? 'सर्व शोध पृष्ठ उघडा' : lang === 'hi' ? 'पूर्ण खोज खोलें' : 'Open full search'}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    suggestData && (
                      <div className="max-h-96 overflow-y-auto divide-y divide-[#F5EFE2]">
                        {suggestData.products.slice(0, 5).map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => handleNav(p.path)}
                            className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-[#FDFBF7] cursor-pointer"
                          >
                            <img
                              src={p.image_url}
                              alt={p.title}
                              referrerPolicy="no-referrer"
                              className="h-10 w-10 rounded-lg object-cover border border-[#E6DEC8] shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold text-[#3E2723] truncate">{p.title}</div>
                              <div className="text-[11px] text-[#6D4C41] truncate">{p.variety} · {p.grade}</div>
                            </div>
                            <div className="text-right font-mono-num shrink-0">
                              <div className="text-xs font-bold text-[#2E7D32]">₹{p.rate_inr.toLocaleString('en-IN')}</div>
                              <div className="text-[10px] text-[#6D4C41]">{formatUnitShort(p.unit)}</div>
                            </div>
                          </button>
                        ))}

                        {suggestData.blogs.slice(0, 2).map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => handleNav(b.path)}
                            className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left hover:bg-[#FDFBF7] cursor-pointer text-xs"
                          >
                            <BookOpen className="h-4 w-4 shrink-0 text-[#EAA221]" />
                            <span className="truncate font-medium text-[#3E2723] flex-1">{b.title}</span>
                          </button>
                        ))}

                        {suggestData.pages.slice(0, 2).map((pg) => (
                          <button
                            key={pg.id}
                            type="button"
                            onClick={() => handleNav(pg.path)}
                            className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left hover:bg-[#FDFBF7] cursor-pointer text-xs"
                          >
                            <Compass className="h-4 w-4 shrink-0 text-[#2E7D32]" />
                            <span className="truncate font-medium text-[#3E2723] flex-1">{pg.title}</span>
                          </button>
                        ))}

                        <button
                          type="button"
                          onClick={() => submitHeaderSearch()}
                          className="flex w-full items-center justify-between bg-[#FDFBF7] px-3.5 py-2.5 text-xs font-semibold text-[#2E7D32] hover:bg-[#EFE7D6] cursor-pointer"
                        >
                          <span>
                            {lang === 'mr' ? 'सर्व परिणाम व फिल्टर पहा' : lang === 'hi' ? 'सभी परिणाम व फ़िल्टर देखें' : 'View all results'}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )
                  )}
                </div>
              )}
            </div>

            {/* Mobile Full-Screen Search Button + Desktop ⌘K Quick Modal Trigger */}
            <button
              type="button"
              onClick={() => onOpenSearch?.()}
              aria-label={lang === 'mr' ? 'शोध' : lang === 'hi' ? 'खोजें' : 'Open Quick Search'}
              title="Ctrl/Cmd + K"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E6DEC8] bg-[#FDFBF7] px-2.5 text-xs font-medium text-[#5D4037] hover:border-[#EAA221] hover:text-[#3E2723] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Search className="h-3.5 w-3.5 text-[#EAA221] md:hidden" />
              <kbd className="font-mono-num text-[10px] text-[#5D4037] hidden md:inline">⌘K</kbd>
            </button>

            {business.scanner_enabled !== false && onOpenScanner && (
              <button
                type="button"
                onClick={onOpenScanner}
                aria-label={lang === 'mr' ? 'QR स्कॅन करा' : lang === 'hi' ? 'QR स्कैन करें' : 'Scan QR'}
                className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2E7D32]/30 bg-[#FDFBF7] px-2.5 text-xs font-semibold text-[#2E7D32] hover:bg-[#EFE7D6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <QrCode className="h-3.5 w-3.5" />
                <span>{lang === 'mr' ? 'QR स्कॅन' : lang === 'hi' ? 'QR स्कैन' : 'Scan QR'}</span>
              </button>
            )}

            <div
              className="hidden sm:inline-flex items-center rounded-lg border border-[#E6DEC8] bg-[#FDFBF7] p-0.5"
              role="group"
              aria-label="Language switcher"
            >
              {langOptions.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setLang(opt.code)}
                  className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    lang === opt.code ? 'bg-[#3E2723] text-white' : 'text-[#5D4037] hover:text-[#3E2723]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleAuthNav}
              className="inline-flex items-center justify-center rounded-lg bg-[#F4C430] px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#3E2723] hover:bg-[#EAA221] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {user ? user.name.split(' ')[0] : t('nav.login', 'Login')}
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E6DEC8] text-[#3E2723] cursor-pointer"
              aria-label="Toggle Menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-[#EFE7D6] bg-white px-4 py-4 space-y-3">
            <div className="flex items-center gap-1 rounded-lg border border-[#E6DEC8] bg-[#FDFBF7] p-1 w-fit">
              {langOptions.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setLang(opt.code)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    lang === opt.code ? 'bg-[#3E2723] text-white' : 'text-[#5D4037]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              {[
                { path: '/', label: t('nav.home', 'Home') },
                ...navItems,
                { path: '/gallery', label: t('nav.gallery', 'Gallery') },
                { path: '/blog', label: t('nav.blog', 'Blog') },
                { path: '/admin', label: 'Admin / CRM' },
              ].map((item) => (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => handleNav(item.path)}
                  className={`rounded-lg px-3 py-2.5 text-left text-sm font-medium border ${
                    route === item.path
                      ? 'border-[#EAA221] bg-[#FDFBF7] text-[#3E2723] font-semibold'
                      : 'border-[#EFE7D6] text-[#5D4037]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            {business.scanner_enabled !== false && onOpenScanner && (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenScanner();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#2E7D32] py-2.5 text-xs font-semibold text-white cursor-pointer"
              >
                <QrCode className="h-4 w-4" />
                <span>{lang === 'mr' ? 'कॅमेरा QR स्कॅन करा' : lang === 'hi' ? 'कैमरा QR स्कैन करें' : 'Scan QR Code'}</span>
              </button>
            )}
          </div>
        )}
      </header>
    </>
  );
};
