import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { signOut } from 'firebase/auth';
import { auth } from '../lib/firebase.ts';
import type {
  BlogPost,
  BusinessInfo,
  FAQItem,
  GalleryItem,
  Lang,
  LiveRate,
  Product,
  RatePoint,
  SEOMeta,
  Testimonial,
  URLRedirect,
  UserProfile,
} from '../types.ts';

interface CMSRow {
  key: string;
  lang: Lang;
  value: string;
  section: string;
}

interface AppContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  route: string;
  routeQuery: string;
  historyStack: string[];
  canGoBack: boolean;
  navigate: (path: string, replace?: boolean) => void;
  goBack: () => void;
  returnUrl: string | null;
  setReturnUrl: (url: string | null) => void;
  activeQrSource: string | null;
  setActiveQrSource: (src: string | null) => void;
  registerModalBackHandler: (closeFn: () => void) => () => void;
  t: (key: string, fallback?: string) => string;
  loading: boolean;
  wsConnected: boolean;
  cmsRows: CMSRow[];
  seoMeta: SEOMeta[];
  products: Product[];
  rates: LiveRate[];
  historyByProduct: Record<number, RatePoint[]>;
  blogPosts: BlogPost[];
  galleryItems: GalleryItem[];
  testimonials: Testimonial[];
  faqs: FAQItem[];
  business: BusinessInfo;
  previewSettings: BusinessInfo | null;
  setPreviewSettings: (draft: BusinessInfo | null) => void;
  user: UserProfile | null;
  token: string | null;
  setAuthSession: (token: string | null, user: UserProfile | null) => void;
  logout: () => void;
  refreshBootstrap: () => Promise<void>;
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  savedIds: number[];
  toggleSavedProduct: (productId: number) => Promise<void>;
  compareIds: number[];
  compareModalOpen: boolean;
  compareNotice: string;
  addAndOpenCompare: (productId: number) => void;
  toggleCompareProduct: (productId: number) => void;
  removeFromCompare: (productId: number) => void;
  clearCompare: () => void;
  openCompareModal: () => void;
  closeCompareModal: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const LANG_STORAGE_KEY = 'mauli_agro_lang';

function stripLangPrefix(rawPath: string): { langFound: Lang | null; clean: string } {
  const path = rawPath || '/';
  const match = /^\/(mr|hi|en)(\/.*)?$/.exec(path);
  if (match) {
    const rest = match[2] || '/';
    return { langFound: match[1] as Lang, clean: rest === '' ? '/' : rest };
  }
  return { langFound: null, clean: path };
}

function detectInitialLangAndRoute(): { initialLang: Lang; cleanRoute: string } {
  const { langFound, clean } = stripLangPrefix(window.location.pathname || '/');
  if (langFound) {
    window.localStorage.setItem(LANG_STORAGE_KEY, langFound);
    document.cookie = `mauli_lang=${langFound}; path=/; max-age=31536000; SameSite=Lax`;
    return { initialLang: langFound, cleanRoute: clean };
  }

  let lang: Lang = 'mr';
  const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
  if (saved === 'mr' || saved === 'hi' || saved === 'en') {
    lang = saved;
  } else {
    const navLang = (navigator.language || '').toLowerCase();
    if (navLang.startsWith('hi')) lang = 'hi';
    else if (navLang.startsWith('en')) lang = 'en';
    else lang = 'mr';
  }
  return { initialLang: lang, cleanRoute: clean };
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const init = detectInitialLangAndRoute();
  const [lang, setLangState] = useState<Lang>(init.initialLang);
  const [route, setRoute] = useState<string>(init.cleanRoute);
  const [routeQuery, setRouteQuery] = useState<string>(window.location.search || '');
  const [historyStack, setHistoryStack] = useState<string[]>([init.cleanRoute + (window.location.search || '')]);
  const [returnUrl, setReturnUrl] = useState<string | null>(null);
  const [activeQrSource, setActiveQrSource] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [wsConnected, setWsConnected] = useState(false);

  const [cms, setCms] = useState<Record<Lang, Record<string, string>>>({ mr: {}, hi: {}, en: {} });
  const [cmsRows, setCmsRows] = useState<CMSRow[]>([]);
  const [seoMeta, setSeoMeta] = useState<SEOMeta[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [rates, setRates] = useState<LiveRate[]>([]);
  const [historyByProduct, setHistoryByProduct] = useState<Record<number, RatePoint[]>>({});
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>([]);
  const [galleryItems, setGalleryItems] = useState<GalleryItem[]>([]);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [faqs, setFaqs] = useState<FAQItem[]>([]);
  const [redirects, setRedirects] = useState<URLRedirect[]>([]);
  const [business, setBusiness] = useState<BusinessInfo>({
    name: 'Mauli Agro',
    owner: 'Babarao Kadam',
    phones: ['+91 9822558922', '+91 7447239908'],
    whatsapp: '919822558922',
    email: 'sales@mauliagro.in',
    address: 'Gat No. 44, Nanded Road, Malvata, Tq. Vasmat, Dist. Hingoli, Maharashtra 431512',
    fssai: '11524041000218',
    apmc: 'APMC-VSM-2019-448',
    gst: '27ABKPK8922H1Z4',
    logo_url: '/assets/aistudio/17_87aab12c.png',
    hero_image_url: '/assets/aistudio/hero-turmeric.jpg_685cb79f.png',
    about_image_url: '/assets/aistudio/about-image_b101e142.png',
  });
  const [previewSettings, setPreviewSettings] = useState<BusinessInfo | null>(null);

  const effectiveBusiness = previewSettings || business;

  // Apply dynamic theme colors from Global Settings
  useEffect(() => {
    const root = document.documentElement;
    if (effectiveBusiness.accent_color) root.style.setProperty('--color-turmeric', effectiveBusiness.accent_color);
    if (effectiveBusiness.secondary_color) root.style.setProperty('--color-turmeric-deep', effectiveBusiness.secondary_color);
    if (effectiveBusiness.green_color) root.style.setProperty('--color-leaf-green', effectiveBusiness.green_color);
    if (effectiveBusiness.text_color) root.style.setProperty('--color-brown-text', effectiveBusiness.text_color);
  }, [effectiveBusiness]);

  // Modal / Lightbox back-button stack so browser Back closes active overlay cleanly
  const modalBackStackRef = useRef<Array<() => void>>([]);
  const registerModalBackHandler = useCallback((closeFn: () => void) => {
    modalBackStackRef.current.push(closeFn);
    window.history.pushState({ modalOverlay: true }, '', window.location.pathname + window.location.search);
    return () => {
      const idx = modalBackStackRef.current.lastIndexOf(closeFn);
      if (idx !== -1) {
        modalBackStackRef.current.splice(idx, 1);
      }
    };
  }, []);

  // Session token kept strictly in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [savedIds, setSavedIds] = useState<number[]>([]);
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [compareNotice, setCompareNotice] = useState('');
  const tokenRef = useRef<string | null>(null);
  tokenRef.current = token;

  const apiFetch = useCallback(async <T = unknown>(url: string, options: RequestInit = {}): Promise<T> => {
    const headers = new Headers(options.headers || {});
    if (!headers.has('Content-Type') && options.body) {
      headers.set('Content-Type', 'application/json');
    }
    if (tokenRef.current) {
      headers.set('Authorization', `Bearer ${tokenRef.current}`);
    }
    const res = await fetch(url, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
    }
    return data as T;
  }, []);

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await apiFetch<{
        cms: Record<Lang, Record<string, string>>;
        cmsRows: CMSRow[];
        seo: SEOMeta[];
        products: Product[];
        rates: LiveRate[];
        historyByProduct: Record<number, RatePoint[]>;
        blog: BlogPost[];
        gallery: GalleryItem[];
        testimonials: Testimonial[];
        faqs?: FAQItem[];
        redirects?: URLRedirect[];
        business: BusinessInfo;
      }>('/api/bootstrap');
      setCms(data.cms);
      setCmsRows(data.cmsRows);
      setSeoMeta(data.seo);
      setProducts(data.products);
      setRates(data.rates);
      setHistoryByProduct(data.historyByProduct);
      setBlogPosts(data.blog);
      setGalleryItems(data.gallery);
      setTestimonials(data.testimonials);
      if (data.faqs) setFaqs(data.faqs);
      if (data.redirects) setRedirects(data.redirects);
      setBusiness(data.business);
    } catch (err) {
      console.error('Failed to load bootstrap data:', err);
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    refreshBootstrap();
  }, [refreshBootstrap]);

  useEffect(() => {
    if (!routeQuery) return;
    const params = new URLSearchParams(routeQuery);
    const qrParam = params.get('qr');
    if (qrParam) {
      const matched = products.find((p) => p.slug === qrParam || p.product_code === qrParam);
      setActiveQrSource(matched ? `QR – ${matched.title_en}` : qrParam === 'rates' ? "QR – Today's Rates" : 'QR Scan');
    }
  }, [routeQuery, products]);

  // Real-time WebSocket subscription for instant live rates & CMS/Global Settings updates
  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}/ws/rates`);

      ws.onopen = () => {
        if (!unmounted) setWsConnected(true);
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data) as { event: string; payload: { rates?: LiveRate[]; historyByProduct?: Record<number, RatePoint[]> } };
          if ((msg.event === 'rate:updated' || msg.event === 'rates:bulk_updated') && msg.payload?.rates) {
            setRates(msg.payload.rates);
            if (msg.payload.historyByProduct) {
              setHistoryByProduct(msg.payload.historyByProduct);
            }
          } else if (msg.event === 'cms:updated' || msg.event === 'product:updated') {
            refreshBootstrap();
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (!unmounted) {
          setWsConnected(false);
          reconnectTimer = window.setTimeout(connect, 3500);
        }
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();
    return () => {
      unmounted = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [refreshBootstrap]);

  // Resolve client-side redirect rules & preserve route history + query string
  const navigate = useCallback(
    (nextPath: string, replace = false) => {
      const qIdx = nextPath.indexOf('?');
      const rawPathOnly = qIdx >= 0 ? nextPath.slice(0, qIdx) : nextPath;
      const queryPart = qIdx >= 0 ? nextPath.slice(qIdx) : '';

      let normalized = rawPathOnly.startsWith('/') ? rawPathOnly : `/${rawPathOnly}`;
      const redir = redirects.find((r) => r.from_path.toLowerCase() === normalized.toLowerCase());
      if (redir) {
        normalized = redir.to_path;
      }

      const { langFound, clean } = stripLangPrefix(normalized);
      const targetLang = langFound || lang;
      if (langFound && langFound !== lang) {
        setLangState(langFound);
        window.localStorage.setItem(LANG_STORAGE_KEY, langFound);
        document.cookie = `mauli_lang=${langFound}; path=/; max-age=31536000; SameSite=Lax`;
      }

      const fullClean = clean + queryPart;
      setRoute(clean);
      setRouteQuery(queryPart);
      setHistoryStack((prev) => {
        if (replace) return [...prev.slice(0, -1), fullClean];
        if (prev[prev.length - 1] === fullClean) return prev;
        return [...prev, fullClean];
      });

      const urlPath = (clean === '/admin' || clean === '/dashboard' ? clean : `/${targetLang}${clean === '/' ? '' : clean}`) + queryPart;
      if (replace) {
        window.history.replaceState({ path: fullClean }, '', urlPath);
      } else {
        window.history.pushState({ path: fullClean }, '', urlPath);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [lang, redirects]
  );

  const goBack = useCallback(() => {
    if (modalBackStackRef.current.length > 0) {
      const fn = modalBackStackRef.current.pop();
      fn?.();
      return;
    }
    if (historyStack.length > 1) {
      const nextStack = historyStack.slice(0, -1);
      const targetFull = nextStack[nextStack.length - 1] || '/';
      const qIdx = targetFull.indexOf('?');
      const targetPath = qIdx >= 0 ? targetFull.slice(0, qIdx) : targetFull;
      const targetQuery = qIdx >= 0 ? targetFull.slice(qIdx) : '';
      setHistoryStack(nextStack);
      setRoute(targetPath);
      setRouteQuery(targetQuery);
      const urlPath = (targetPath === '/admin' || targetPath === '/dashboard' ? targetPath : `/${lang}${targetPath === '/' ? '' : targetPath}`) + targetQuery;
      window.history.replaceState({ path: targetFull }, '', urlPath);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      navigate('/', true);
    }
  }, [historyStack, lang, navigate]);

  const setLang = useCallback(
    (nextLang: Lang) => {
      setLangState(nextLang);
      window.localStorage.setItem(LANG_STORAGE_KEY, nextLang);
      document.cookie = `mauli_lang=${nextLang}; path=/; max-age=31536000; SameSite=Lax`;
      document.documentElement.lang = nextLang;
      // Preserve exact same page + query string when switching languages (e.g. /mr/search?q=halad -> /hi/search?q=halad)
      if (route !== '/admin' && route !== '/dashboard') {
        const urlPath = `/${nextLang}${route === '/' ? '' : route}${routeQuery}`;
        window.history.replaceState({ path: route + routeQuery }, '', urlPath);
      }
    },
    [route, routeQuery]
  );

  useEffect(() => {
    const onPopState = () => {
      // If a lightbox/modal registered a back handler, close that overlay instead of leaving the page
      if (modalBackStackRef.current.length > 0) {
        const fn = modalBackStackRef.current.pop();
        fn?.();
        return;
      }
      const detected = detectInitialLangAndRoute();
      const searchStr = window.location.search || '';
      const fullClean = detected.cleanRoute + searchStr;
      setLangState(detected.initialLang);
      setRoute(detected.cleanRoute);
      setRouteQuery(searchStr);
      setHistoryStack((prev) => (prev[prev.length - 1] === fullClean ? prev : [...prev, fullClean]));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const setAuthSession = useCallback(
    (newToken: string | null, newUser: UserProfile | null) => {
      tokenRef.current = newToken;
      setToken(newToken);
      setUser(newUser);
      if (newToken && newUser) {
        refreshBootstrap();
        if (newUser.role === 'customer') {
          apiFetch<{ saved: Array<{ id: number }> }>('/api/customer/dashboard')
            .then((d) => setSavedIds(d.saved.map((p) => p.id)))
            .catch(() => {});
        }
      } else {
        setSavedIds([]);
      }
    },
    [apiFetch, refreshBootstrap]
  );

  const logout = useCallback(() => {
    setAuthSession(null, null);
    void signOut(auth).catch(() => {});
  }, [setAuthSession]);

  const toggleSavedProduct = useCallback(
    async (productId: number) => {
      if (!tokenRef.current) {
        setReturnUrl(route);
        navigate('/dashboard');
        return;
      }
      const res = await apiFetch<{ saved: boolean }>(`/api/customer/saved/${productId}`, { method: 'POST' });
      setSavedIds((prev) => (res.saved ? [...new Set([...prev, productId])] : prev.filter((id) => id !== productId)));
    },
    [apiFetch, navigate, route]
  );

  const addAndOpenCompare = useCallback(
    (productId: number) => {
      setCompareNotice('');
      setCompareIds((prev) => {
        if (prev.includes(productId)) return prev;
        if (prev.length >= 4) {
          setCompareNotice(
            lang === 'mr'
              ? 'एका वेळी कमाल ४ प्रकारांची तुलना करता येते. कृपया एक प्रकार काढा.'
              : lang === 'hi'
              ? 'एक साथ अधिकतम 4 किस्मों की तुलना की जा सकती है। कृपया एक हटाएं।'
              : 'You can compare up to 4 turmeric grades at a time. Remove one to add another.'
          );
          return prev;
        }
        return [...prev, productId];
      });
      setCompareModalOpen(true);
    },
    [lang]
  );

  const toggleCompareProduct = useCallback(
    (productId: number) => {
      setCompareNotice('');
      setCompareIds((prev) => {
        if (prev.includes(productId)) {
          return prev.filter((id) => id !== productId);
        }
        if (prev.length >= 4) {
          setCompareNotice(
            lang === 'mr'
              ? 'एका वेळी कमाल ४ प्रकारांची तुलना करता येते.'
              : lang === 'hi'
              ? 'एक साथ अधिकतम 4 किस्मों की तुलना की जा सकती है।'
              : 'You can compare up to 4 turmeric grades at a time.'
          );
          return prev;
        }
        return [...prev, productId];
      });
    },
    [lang]
  );

  const removeFromCompare = useCallback((productId: number) => {
    setCompareNotice('');
    setCompareIds((prev) => prev.filter((id) => id !== productId));
  }, []);

  const clearCompare = useCallback(() => {
    setCompareNotice('');
    setCompareIds([]);
    setCompareModalOpen(false);
  }, []);

  const openCompareModal = useCallback(() => {
    setCompareModalOpen(true);
  }, []);

  const closeCompareModal = useCallback(() => {
    setCompareModalOpen(false);
  }, []);

  const t = useCallback(
    (key: string, fallback = '') => {
      return cms[lang]?.[key] || cms.en?.[key] || fallback || key;
    },
    [cms, lang]
  );

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        route,
        routeQuery,
        historyStack,
        canGoBack: historyStack.length > 1,
        navigate,
        goBack,
        returnUrl,
        setReturnUrl,
        activeQrSource,
        setActiveQrSource,
        registerModalBackHandler,
        t,
        loading,
        wsConnected,
        cmsRows,
        seoMeta,
        products,
        rates,
        historyByProduct,
        blogPosts,
        galleryItems,
        testimonials,
        faqs,
        business: effectiveBusiness,
        previewSettings,
        setPreviewSettings,
        user,
        token,
        setAuthSession,
        logout,
        refreshBootstrap,
        apiFetch,
        savedIds,
        toggleSavedProduct,
        compareIds,
        compareModalOpen,
        compareNotice,
        addAndOpenCompare,
        toggleCompareProduct,
        removeFromCompare,
        clearCompare,
        openCompareModal,
        closeCompareModal,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
