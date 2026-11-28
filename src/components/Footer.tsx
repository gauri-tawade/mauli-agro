import React from 'react';
import { MapPin, Phone, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';

export const Footer: React.FC = () => {
  const { lang, t, navigate, business } = useApp();

  const brandName =
    lang === 'mr'
      ? business.business_name_mr || t('brand.name', business.name)
      : lang === 'hi'
      ? business.business_name_hi || t('brand.name', business.name)
      : business.business_name_en || t('brand.name', business.name);

  const addr =
    lang === 'mr'
      ? business.address_mr || t('brand.address', business.address)
      : lang === 'hi'
      ? business.address_hi || t('brand.address', business.address)
      : business.address_en || t('brand.address', business.address);

  const defaultLinks = [
    { path: '/products', label: t('nav.products', 'Products') },
    { path: '/rates', label: t('nav.rates', "Today's Rates") },
    { path: '/quality', label: t('nav.quality', 'Quality & Lab') },
    { path: '/gallery', label: t('nav.gallery', 'Gallery') },
    { path: '/blog', label: t('nav.blog', 'Blog & Mandi Guides') },
    { path: '/about', label: t('nav.about', 'About Us') },
  ];

  const footerLinks =
    business.footer_links && business.footer_links.length
      ? business.footer_links.map((l) => ({
          path: l.path,
          label: (lang === 'mr' ? l.label_mr : lang === 'hi' ? l.label_hi : l.label_en) || l.label_en || l.path,
        }))
      : defaultLinks;

  return (
    <footer className="border-t border-[#EFE7D6] bg-[#FDFBF7] text-[#3E2723]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="space-y-3 md:col-span-2">
            <div className="flex items-center gap-2.5">
              <img
                src={business.logo_url || '/assets/aistudio/17_87aab12c.png'}
                alt={brandName}
                className="h-9 w-9 object-contain rounded"
              />
              <span className="font-display text-xl font-bold">{brandName}</span>
            </div>
            <p className="max-w-md text-sm text-[#6D4C41] leading-relaxed">{t('footer.tagline')}</p>
            <div className="space-y-1.5 pt-2 text-xs text-[#5D4037]">
              <div className="flex items-start gap-2">
                <MapPin className="h-4 w-4 shrink-0 text-[#2E7D32] mt-0.5" />
                <span>{addr}</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 shrink-0 text-[#2E7D32]" />
                <span className="font-mono-num">{business.phones.join(' · ')}</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#2E7D32]" />
                <span className="font-mono-num">
                  FSSAI {business.fssai} · GST {business.gst} · {business.apmc}
                </span>
              </div>
              {(business.social_facebook || business.social_instagram || business.social_youtube) && (
                <div className="flex items-center gap-3 pt-1 font-medium text-[#2E7D32]">
                  {business.social_facebook && (
                    <a href={business.social_facebook} target="_blank" rel="noopener noreferrer" className="hover:underline">
                      Facebook
                    </a>
                  )}
                  {business.social_instagram && (
                    <a href={business.social_instagram} target="_blank" rel="noopener noreferrer" className="hover:underline">
                      Instagram
                    </a>
                  )}
                  {business.social_youtube && (
                    <a href={business.social_youtube} target="_blank" rel="noopener noreferrer" className="hover:underline">
                      YouTube
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6D4C41]">Explore</h3>
            <ul className="mt-3 space-y-2 text-sm">
              {footerLinks.map((l) => (
                <li key={l.path}>
                  <button
                    type="button"
                    onClick={() => navigate(l.path)}
                    className="text-[#5D4037] hover:text-[#3E2723] hover:underline cursor-pointer"
                  >
                    {l.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6D4C41]">Portals &amp; Mandi Hubs</h3>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <button type="button" onClick={() => navigate('/dashboard')} className="text-[#5D4037] hover:text-[#3E2723] hover:underline cursor-pointer">
                  {t('nav.dashboard', 'Customer Dashboard')}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/admin')} className="text-[#5D4037] hover:text-[#3E2723] hover:underline cursor-pointer">
                  Admin &amp; CRM Portal
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/mandi/hingoli')} className="text-[#5D4037] hover:text-[#3E2723] hover:underline cursor-pointer">
                  Hingoli &amp; Vasmat Mandi
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/mandi/nanded')} className="text-[#5D4037] hover:text-[#3E2723] hover:underline cursor-pointer">
                  Nanded &amp; Marathwada Supply
                </button>
              </li>
              <li className="pt-2">
                <PWAInstallButton />
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-[#E6DEC8] pt-6 text-xs text-[#6D4C41]">
          <div className="space-y-1 text-center sm:text-left">
            <p>{t('footer.copyright')}</p>
            {business.developer_credit_enabled !== false && (
              <p className="text-[11px] text-[#6D4C41]">
                {(() => {
                  const creditText =
                    lang === 'mr'
                      ? business.developer_credit_mr || 'वेबसाइट निर्मिती: गौरी तावडे'
                      : lang === 'hi'
                      ? business.developer_credit_hi || 'वेबसाइट निर्माण: गौरी तावडे'
                      : business.developer_credit_en || 'Website built by Gauri Tawade';
                  const devUrl = business.developer_url && /^https?:\/\//i.test(business.developer_url) ? business.developer_url : '';
                  return devUrl ? (
                    <a href={devUrl} target="_blank" rel="noopener noreferrer" className="hover:text-[#3E2723] hover:underline">
                      {creditText}
                    </a>
                  ) : (
                    <span>{creditText}</span>
                  );
                })()}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={() => navigate('/credits')} className="hover:underline cursor-pointer">
              {lang === 'mr' ? 'निर्माता व हस्तांतरण' : lang === 'hi' ? 'क्रेडिट व हैंडओवर' : 'Credits & Handover'}
            </button>
            <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="hover:underline">
              XML Sitemap
            </a>
            <a href="/robots.txt" target="_blank" rel="noopener noreferrer" className="hover:underline">
              Robots.txt
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
};
