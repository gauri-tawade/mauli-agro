import React, { useEffect, useState } from 'react';
import { ArrowLeft, Home } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { Preloader } from './components/Preloader.tsx';
import { Header } from './components/Header.tsx';
import { LiveRateTicker } from './components/LiveRateTicker.tsx';
import { Footer } from './components/Footer.tsx';
import { StickyContactBar } from './components/StickyContactBar.tsx';
import { OfflineIndicator } from './components/PWAInstallButton.tsx';
import { PageTopBar } from './components/PageTopBar.tsx';
import { CompareProducts } from './components/CompareProducts.tsx';
import { GlobalSearchModal } from './components/GlobalSearchModal.tsx';
import { QRScannerModal } from './components/QRScannerModal.tsx';
import { useSEO } from './hooks/useSEO.ts';
import { HomePage } from './pages/HomePage.tsx';
import { ProductsPage } from './pages/ProductsPage.tsx';
import { RatesPage } from './pages/RatesPage.tsx';
import {
  AboutPage,
  BlogPage,
  GalleryPage,
  MandiDistrictPage,
  QualityPage,
} from './pages/AboutQualityGalleryBlogPages.tsx';
import { ContactPage } from './pages/ContactPage.tsx';
import { SearchPage } from './pages/SearchPage.tsx';
import { CreditsHandoverPage } from './pages/CreditsHandoverPage.tsx';
import { CustomerPortalPage } from './pages/CustomerPortalPage.tsx';
import { AdminPortalPage } from './pages/AdminPortalPage.tsx';

const NotFoundPage: React.FC = () => {
  const { lang, goBack, navigate, business, seoMeta } = useApp();
  useSEO({
    lang,
    pageKey: 'notfound',
    seoMetaList: seoMeta,
    customTitle: '404 — Page Not Found',
    customDescription: 'The requested page could not be found.',
    business,
  });

  return (
    <div className="bg-[#FDFBF7] py-12 min-h-[70vh]">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <PageTopBar crumbs={[{ label: '404' }]} />
        <div className="rounded-2xl border border-[#E6DEC8] bg-white p-8 sm:p-12 text-center space-y-5">
          <div className="font-mono-num text-5xl font-bold text-[#EAA221]">404</div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#3E2723]">
            {lang === 'mr'
              ? 'पृष्ठ सापडले नाही'
              : lang === 'hi'
              ? 'पृष्ठ नहीं मिला'
              : 'Page Not Found'}
          </h1>
          <p className="mx-auto max-w-md text-sm text-[#6D4C41]">
            {lang === 'mr'
              ? 'तुम्ही शोधत असलेले पृष्ठ हलवले गेले असावे किंवा उपलब्ध नाही.'
              : lang === 'hi'
              ? 'आप जिस पृष्ठ को खोज रहे हैं वह हटाया गया हो सकता है या उपलब्ध नहीं है।'
              : 'The page you are looking for may have been moved or is unavailable.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={goBack}
              className="inline-flex items-center gap-2 rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-5 py-2.5 text-sm font-semibold text-[#3E2723] hover:bg-[#EFE7D6] cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{lang === 'mr' ? 'मागे जा' : lang === 'hi' ? 'वापस जाएं' : 'Go Back'}</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#F4C430] px-5 py-2.5 text-sm font-semibold text-[#3E2723] hover:bg-[#EAA221] cursor-pointer"
            >
              <Home className="h-4 w-4" />
              <span>{lang === 'mr' ? 'मुख्यपृष्ठावर जा' : lang === 'hi' ? 'होम पेज पर जाएं' : 'Go Home'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const AppShell: React.FC = () => {
  const { route } = useApp();
  const [searchOpen, setSearchOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const renderPage = () => {
    if (route === '/' || route === '') return <HomePage />;
    if (route === '/products' || route.startsWith('/products/')) return <ProductsPage />;
    if (route === '/rates') return <RatesPage />;
    if (route === '/about') return <AboutPage />;
    if (route === '/quality') return <QualityPage />;
    if (route === '/gallery') return <GalleryPage />;
    if (route === '/blog' || route.startsWith('/blog/')) return <BlogPage />;
    if (route.startsWith('/mandi/')) {
      const dist = route.replace('/mandi/', '').split('/')[0] || 'hingoli';
      return <MandiDistrictPage districtSlug={dist} />;
    }
    if (route === '/contact') return <ContactPage />;
    if (route === '/search') return <SearchPage />;
    if (route === '/credits' || route === '/handover') return <CreditsHandoverPage />;
    if (route === '/dashboard') return <CustomerPortalPage />;
    if (route === '/admin') return <AdminPortalPage />;
    return <NotFoundPage />;
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#3E2723]">
      <Preloader />
      <Header onOpenSearch={() => setSearchOpen(true)} onOpenScanner={() => setScannerOpen(true)} />
      <LiveRateTicker />
      <main className="flex-1">{renderPage()}</main>
      <Footer />
      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
      <QRScannerModal open={scannerOpen} onClose={() => setScannerOpen(false)} />
      <CompareProducts />
      <StickyContactBar onOpenScanner={() => setScannerOpen(true)} />
      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
