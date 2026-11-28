import { useEffect } from 'react';
import type { BusinessInfo, Lang, Product, SEOMeta } from '../types.ts';

interface SEOOptions {
  lang: Lang;
  pageKey: string;
  seoMetaList: SEOMeta[];
  customTitle?: string;
  customDescription?: string;
  product?: Product | null;
  productRate?: number;
  business?: BusinessInfo;
}

export function useSEO({ lang, pageKey, seoMetaList, customTitle, customDescription, product, productRate, business }: SEOOptions) {
  useEffect(() => {
    document.documentElement.lang = lang;

    const match = seoMetaList.find((s) => s.page_key === pageKey && s.lang === lang);
    const title = customTitle || match?.title || business?.default_seo_title || 'Mauli Agro – Wholesale Turmeric Hingoli, Maharashtra';
    const description =
      customDescription ||
      match?.description ||
      business?.default_seo_desc ||
      'Farm-fresh, chemical-free wholesale turmeric supplier in Hingoli, Maharashtra. Check today’s live turmeric rates & bulk quotes.';

    document.title = title;

    const setMeta = (selector: string, attr: string, value: string) => {
      let el = document.querySelector(selector) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        if (selector.includes('name=')) {
          el.setAttribute('name', selector.match(/name="([^"]+)"/)?.[1] || '');
        } else if (selector.includes('property=')) {
          el.setAttribute('property', selector.match(/property="([^"]+)"/)?.[1] || '');
        }
        document.head.appendChild(el);
      }
      el.setAttribute(attr, value);
    };

    setMeta('meta[name="description"]', 'content', description);
    setMeta('meta[property="og:title"]', 'content', title);
    setMeta('meta[property="og:description"]', 'content', description);
    setMeta('meta[name="twitter:title"]', 'content', title);
    setMeta('meta[name="twitter:description"]', 'content', description);
    setMeta('meta[name="robots"]', 'content', pageKey === 'search' ? 'noindex, follow' : 'index, follow');
    if (match?.keywords) {
      setMeta('meta[name="keywords"]', 'content', match.keywords);
    }

    // Dynamic canonical & hreflang alternates
    const origin = window.location.origin;
    const cleanPath = window.location.pathname.replace(/^\/(mr|hi|en)(?=\/|$)/, '') || '';
    const canonicalUrl = origin + window.location.pathname;
    let canonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = canonicalUrl;

    const hreflangs: Array<[string, string]> = [
      ['mr', `${origin}/mr${cleanPath}`],
      ['hi', `${origin}/hi${cleanPath}`],
      ['en', `${origin}/en${cleanPath}`],
      ['x-default', `${origin}/mr${cleanPath}`],
    ];
    for (const [hl, href] of hreflangs) {
      let alt = document.querySelector(`link[rel="alternate"][hreflang="${hl}"]`) as HTMLLinkElement | null;
      if (!alt) {
        alt = document.createElement('link');
        alt.rel = 'alternate';
        alt.hreflang = hl;
        document.head.appendChild(alt);
      }
      alt.href = href;
    }

    // Keep base WholesaleStore + WebSite SearchAction JSON-LD synced with Global Settings
    if (business) {
      const storeEl = document.getElementById('mauli-schema-org');
      if (storeEl) {
        storeEl.textContent = JSON.stringify([
          {
            '@context': 'https://schema.org',
            '@type': 'WholesaleStore',
            name: business.business_name_en || business.name,
            alternateName: [business.business_name_mr, business.business_name_hi].filter(Boolean),
            description: business.default_seo_desc || 'Wholesale and distribution of farm-fresh, chemical-free turmeric.',
            logo: `${origin}${business.logo_url || '/assets/aistudio/17_87aab12c.png'}`,
            founder: { '@type': 'Person', name: business.owner_name_en || business.owner },
            telephone: business.phones,
            address: {
              '@type': 'PostalAddress',
              streetAddress: business.address_en || business.address,
              addressCountry: 'IN',
            },
            areaServed: 'India',
          },
          {
            '@context': 'https://schema.org',
            '@type': 'WebSite',
            name: business.business_name_en || business.name,
            url: origin,
            potentialAction: {
              '@type': 'SearchAction',
              target: {
                '@type': 'EntryPoint',
                urlTemplate: `${origin}/${lang}/search?q={search_term_string}`,
              },
              'query-input': 'required name=search_term_string',
            },
          },
        ]);
      }
    }

    // Product Offer & Breadcrumb JSON-LD
    const ldId = 'mauli-dynamic-jsonld';
    let script = document.getElementById(ldId) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = ldId;
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }

    const breadcrumbLd = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: business?.name || 'Mauli Agro', item: `${origin}/${lang}` },
        { '@type': 'ListItem', position: 2, name: pageKey, item: canonicalUrl },
      ],
    };

    if (product) {
      let galleryUrls: string[] = [];
      try {
        const parsed = JSON.parse(product.gallery_images_json || '[]');
        if (Array.isArray(parsed)) {
          galleryUrls = parsed
            .map((item) => (typeof item === 'string' ? item : item?.url))
            .filter((u): u is string => typeof u === 'string' && u.length > 0)
            .map((u) => `${origin}${u}`);
        }
      } catch {
        galleryUrls = [];
      }
      const imageList = Array.from(new Set([`${origin}${product.image_url}`, ...galleryUrls]));
      const prodLd = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: lang === 'mr' ? product.title_mr : lang === 'hi' ? product.title_hi : product.title_en,
        description: lang === 'mr' ? product.desc_mr : lang === 'hi' ? product.desc_hi : product.desc_en,
        sku: product.product_code || `MA-${product.id}`,
        category: product.category,
        image: imageList,
        brand: { '@type': 'Brand', name: business?.name || 'Mauli Agro' },
        offers: {
          '@type': 'Offer',
          url: canonicalUrl,
          priceCurrency: 'INR',
          price: productRate ? String(productRate) : '16000',
          availability: product.stock_status === 'Out of Stock' ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
        },
      };
      script.textContent = JSON.stringify([breadcrumbLd, prodLd]);
    } else {
      script.textContent = JSON.stringify(breadcrumbLd);
    }
  }, [lang, pageKey, seoMetaList, customTitle, customDescription, product, productRate, business]);
}
