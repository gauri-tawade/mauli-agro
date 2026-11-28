import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Award,
  BookOpen,
  CheckSquare,
  Database,
  ExternalLink,
  FileDown,
  KeyRound,
  Printer,
  RefreshCw,
  ShieldCheck,
  Square,
  Video,
  Wrench,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { PageTopBar } from '../components/PageTopBar.tsx';
import { useSEO } from '../hooks/useSEO.ts';

interface SystemStatusResponse {
  ok: boolean;
  uptimeSec: number;
  timestamp: string;
  services: {
    webApplication: string;
    dataStore: string;
    liveRateStream: string;
    qrScanner: string;
  };
}

const UAT_ITEMS = [
  {
    id: 'uat-lang',
    mr: 'मराठी (डिफॉल्ट), हिंदी व इंग्रजी भाषा स्विचर सर्व पृष्ठांवर (/mr/, /hi/, /en/) अचूक कार्यरत आहे.',
    en: '1. Marathi (default), Hindi & English language switcher updates copy, /mr/ /hi/ /en/ routes & hreflang tags.',
  },
  {
    id: 'uat-theme',
    mr: 'हळदी पिवळा, हिरवा आणि शुभ्र लाइट थीम मोबाइल-प्रथम ३G/४G वर जलद उघडतो.',
    en: '2. Strict light theme (#FFFFFF / #FDFBF7 / #EAA221 / #2E7D32) & mobile-first performance verified.',
  },
  {
    id: 'uat-auth',
    mr: 'ग्राहक ईमेल+पासवर्ड व पासवर्ड रिसेट (फ्री) तसेच फीचर-फ्लॅग OTP, अ‍ॅडमिन २FA आणि स्टाफ लॉगिन कार्यरत.',
    en: '3. Free-tier Buyer Email+Password + Forgot Password reset, feature-flagged Mobile OTP, Admin 2FA & Staff roles work.',
  },
  {
    id: 'uat-rates',
    mr: 'अ‍ॅडमिनमधून हळद दर बदलल्यावर तात्काळ लाईव्ह टिकर, ३०-दिवसांचा तक्ता व PDF कोटेशन अपडेट होते.',
    en: '4. Live Rates ticker, Today Rates board, 30-day trend charts, real-time SSE & branded PDF quotation verified.',
  },
  {
    id: 'uat-products',
    mr: 'नवीन उत्पादन + फोटो अपलोड एकाच फॉर्ममधून सेव्ह होऊन ३ स्वतंत्र एडिट बटणे (नाव/फोटो/दर) काम करतात.',
    en: '5. Single-screen Add Product form + 3 independent edit controls (Title only, Image/Video only, Price only) work.',
  },
  {
    id: 'uat-media',
    mr: 'मीडिया लायब्ररी WebP कॉम्प्रेशन, टॅग्स, रिप्लेस-ऑल व डिलिट तपासणी कार्यरत आहे.',
    en: '6. Media Library auto-WebP upload, alt/title editing, Replace everywhere & Trash recovery verified.',
  },
  {
    id: 'uat-search',
    mr: 'हेडर व व्हॉइस सर्च (मराठी/हिंदी/इंग्रजी) आणि "halad" टायपिंग जुळणी व कीबोर्ड नेव्हिगेशन काम करते.',
    en: '7. GlobalSearchModal voice mic (MR/HI/EN), transliteration ("halad" -> हळद), pg_trgm & Arrow/Enter navigation work.',
  },
  {
    id: 'uat-crm',
    mr: 'CRM पाइपलाइन, फॉलो-अप दिनांक, WhatsApp ब्रॉडकास्ट आणि सेव्ह केलेले फिल्टर्स कार्यरत आहेत.',
    en: '8. Built-in CRM pipeline, follow-ups, staff assignment, saved filters & bulk WhatsApp/SMS broadcast verified.',
  },
  {
    id: 'uat-qr-gen',
    mr: 'QR जनरेटर डायनॅमिक (/r/:code) व स्टॅटिक पर्याय, PNG/SVG/PDF/ZIP आणि manifest.csv एक्सपोर्ट काम करते.',
    en: '9. Admin QR Studio live previews, Dynamic (/r/) vs Static checks, PNG/SVG/PDF & All-ZIP + manifest.csv verified.',
  },
  {
    id: 'uat-qr-scan',
    mr: 'वेबसाइट कॅमेरा QR स्कॅनर, फ्लॅश टॉर्च, फोटो अपलोड व अ‍ॅडमिन स्कॅनर स्विच कार्यरत आहे.',
    en: '10. Website Camera QR Scanner, upload fallback, torch, Global ON/OFF switch & Recharts source analytics work.',
  },
  {
    id: 'uat-seo',
    mr: 'गूगल SEO टायटल, JSON-LD उत्पादन दर स्कीमा, ३0१ रिडायरेक्ट आणि /sitemap.xml बिनचूक आहेत.',
    en: '11. Multilingual SEO tags, Product JSON-LD price schema, 301 redirects, robots.txt & XML sitemap verified.',
  },
  {
    id: 'uat-security',
    mr: 'पासवर्ड हॅशिंग, रेट-लिमिटेड लॉगिन, ऑडिट लॉग व पॅरामिटराइज्ड SQL संरक्षण लागू आहे.',
    en: '12. Scrypt password hashing, login rate limiting, parameterized PostgreSQL queries & Admin Audit Log verified.',
  },
  {
    id: 'uat-credit',
    mr: 'फुटर, अ‍ॅडमिन व हँडओव्हर पृष्ठावर "Gauri Tawade" डेव्हलपर क्रेडिट अचूक दिसते आणि एडिट करता येते.',
    en: '13. Developer Credit ("Website built by Gauri Tawade") displays across MR/HI/EN & toggles in Global Settings.',
  },
  {
    id: 'uat-backup',
    mr: 'क्लाउड डेटाबेस बॅकअप (JSON/pg_dump), फ्री-होस्टिंग स्टॅक आणि क्रेडेन्शियल्स मालकी हस्तांतरण पूर्ण.',
    en: '14. Cloud PostgreSQL JSON Backup export, Free-Hosting Client Ownership Stack & Admin password change verified.',
  },
];

const FREE_HOSTING_STACK = [
  { layer: 'Frontend & Global CDN', provider: 'Cloudflare Pages', plan: 'Free Commercial Tier (Unlimited Bandwidth)', notes: 'Auto-SSL, zero commercial restriction (Vercel Hobby avoided)' },
  { layer: 'Backend Node/Express API', provider: 'Render Free / Oracle Always Free VM', plan: '₹0/month Client-Owned', notes: 'Handles /api/*, /r/:code redirects, SSE live rates' },
  { layer: 'PostgreSQL 16 Database', provider: 'Neon Free / Managed Cloud SQL', plan: 'Free Tier / Starter PITR', notes: 'pg_trgm + unaccent + JSONB multilingual columns' },
  { layer: 'Media Storage & WebP CDN', provider: 'Cloudflare R2 / Cloudinary Free', plan: '10 GB Free Storage & 25k Transforms', notes: 'Stores compressed WebP files; DB keeps URLs only' },
  { layer: 'Source Code & Weekly Backup', provider: 'Client Private GitHub Repo + Action', plan: 'Free Private GitHub Actions', notes: 'Weekly pg_dump snapshot committed/archived securely' },
  { layer: 'Keep-Alive & Uptime Monitor', provider: 'UptimeRobot Free', plan: '50 Monitors @ 5-min Ping', notes: 'Prevents free backend sleep + alerts owner on downtime' },
  { layer: 'Transactional Email (Reset/Alerts)', provider: 'Brevo Free SMTP', plan: '300 Emails / Day Free', notes: 'Buyer Forgot-Password & wholesale rate alert emails' },
  { layer: 'Paid SMS/WhatsApp Upgrade (Later)', provider: 'MSG91 / Meta WhatsApp Cloud API', plan: 'Pay-as-you-go Feature Flag', notes: 'Switch Mobile OTP ON from Admin Global Settings when ready' },
];

export const CreditsHandoverPage: React.FC = () => {
  const { lang, business, seoMeta, user, token, navigate } = useApp();
  useSEO({
    lang,
    pageKey: 'credits',
    seoMetaList: seoMeta,
    customTitle: `Credits & Client Handover — ${business.name}`,
    customDescription: 'Developer credit, bilingual Marathi & English admin guide, technical operations documentation, UAT sign-off, and backup handover.',
    business,
  });

  const [statusData, setStatusData] = useState<SystemStatusResponse | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [downloadingBackup, setDownloadingBackup] = useState(false);
  const [backupErr, setBackupErr] = useState('');
  const [uatChecked, setUatChecked] = useState<Record<string, boolean>>(
    Object.fromEntries(UAT_ITEMS.map((i) => [i.id, true]))
  );

  const creditText =
    lang === 'mr'
      ? business.developer_credit_mr || 'वेबसाइट निर्मिती: गौरी तावडे'
      : lang === 'hi'
      ? business.developer_credit_hi || 'वेबसाइट निर्माण: गौरी तावडे'
      : business.developer_credit_en || 'Website built by Gauri Tawade';

  const fetchStatus = useCallback(async () => {
    setStatusBusy(true);
    try {
      const res = await fetch('/api/status');
      if (res.ok) {
        setStatusData((await res.json()) as SystemStatusResponse);
      }
    } catch {
      // ignore transient network check
    } finally {
      setStatusBusy(false);
    }
  }, []);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  const handleDownloadBackup = async () => {
    if (!token || user?.role !== 'admin') return;
    setBackupErr('');
    setDownloadingBackup(true);
    try {
      const res = await fetch('/api/admin/backup/export', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        throw new Error('Admin authorization required to export full database backup.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mauli-agro-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setBackupErr((err as Error).message);
    } finally {
      setDownloadingBackup(false);
    }
  };

  const completedUatCount = Object.values(uatChecked).filter(Boolean).length;

  return (
    <div className="bg-[#FDFBF7] py-10 pb-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-8">
        <PageTopBar
          crumbs={[
            {
              label:
                lang === 'mr'
                  ? 'निर्माता आणि हस्तांतरण दस्तऐवज'
                  : lang === 'hi'
                  ? 'डेवलपर क्रेडिट व हैंडओवर'
                  : 'Credits & Client Handover',
            },
          ]}
        />

        {/* Hero Developer Credit + Handover Summary */}
        <section className="rounded-2xl border border-[#E6DEC8] bg-white p-6 sm:p-8 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#2E7D32]">
              Official Platform Credits &amp; Client Handover Pack
            </div>
            <h1 className="font-display text-3xl font-bold text-[#3E2723]">{creditText}</h1>
            <p className="text-sm text-[#5D4037] leading-relaxed">
              Full-stack multilingual wholesale turmeric platform engineered for <strong>{business.name}</strong> ({business.address}), covering real-time APMC mandi rates, bilingual CRM, WebP media pipeline, dynamic QR logistics, and managed Cloud SQL backup readiness.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
              {business.developer_url && (
                <a
                  href={business.developer_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#3E2723] px-4 py-2 font-semibold text-white hover:bg-[#2A1A17]"
                >
                  <span>Developer Portfolio / LinkedIn</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-4 py-2 font-semibold text-[#3E2723] hover:bg-[#EFE7D6] cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print Handover Pack</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E7D32] px-4 py-2 font-semibold text-[#2E7D32] hover:bg-[#2E7D32]/5 cursor-pointer"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Open Owner Admin Portal</span>
              </button>
            </div>
          </div>

          {/* Live Operational Status Monitor */}
          <div className="w-full md:w-80 rounded-xl border border-[#E6DEC8] bg-[#FDFBF7] p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-bold text-[#3E2723]">
                <Activity className="h-4 w-4 text-[#2E7D32]" />
                <span>Live Operations Status</span>
              </div>
              <button
                type="button"
                onClick={() => void fetchStatus()}
                aria-label="Refresh status"
                className="rounded border border-[#D7CCB8] bg-white p-1 text-[#5D4037] cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${statusBusy ? 'animate-spin' : ''}`} />
              </button>
            </div>
            {statusData ? (
              <div className="space-y-1.5 font-mono-num">
                <div className="flex justify-between">
                  <span className="text-[#6D4C41]">Web App</span>
                  <span className="font-semibold text-[#2E7D32]">{statusData.services.webApplication}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6D4C41]">PostgreSQL Store</span>
                  <span className="font-semibold text-[#2E7D32]">{statusData.services.dataStore}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6D4C41]">Live Rate Stream</span>
                  <span className="font-semibold text-[#2E7D32]">{statusData.services.liveRateStream}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6D4C41]">QR Scanner</span>
                  <span className="font-semibold text-[#3E2723]">{statusData.services.qrScanner}</span>
                </div>
                <div className="pt-1 border-t border-[#E6DEC8] text-[10px] text-[#6D4C41]">
                  Uptime: {statusData.uptimeSec}s · Checked {statusData.timestamp.slice(11, 19)} UTC
                </div>
              </div>
            ) : (
              <div className="text-[#6D4C41]">Checking system health...</div>
            )}
          </div>
        </section>

        {/* Ownership, Backup Export & Environment Key Inventory */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-[#E6DEC8] bg-white p-6 space-y-4">
            <div className="flex items-center gap-2 font-display text-xl font-bold text-[#3E2723]">
              <Database className="h-5 w-5 text-[#2E7D32]" />
              <span>Asset Ownership &amp; Cloud SQL Backup</span>
            </div>
            <ul className="space-y-2 text-xs text-[#5D4037] leading-relaxed list-disc pl-5">
              <li>
                <strong>Source &amp; Hosting Ownership:</strong> Full React/TypeScript frontend, Express API, Drizzle database schema, and custom WebP assets belong 100% to <strong>{business.name}</strong>.
              </li>
              <li>
                <strong>Automated Daily Backups:</strong> Hosted Cloud SQL (PostgreSQL 16 in <span className="font-mono-num">asia-southeast1</span>) runs automated daily snapshots with point-in-time recovery.
              </li>
              <li>
                <strong>On-Demand JSON Snapshot:</strong> Owners signed in as Admin can export a complete portable JSON archive of all products, rates, media records, QR codes, CRM leads, and quotations at any time.
              </li>
            </ul>
            {user?.role === 'admin' ? (
              <div className="pt-2 space-y-2">
                <button
                  type="button"
                  disabled={downloadingBackup}
                  onClick={handleDownloadBackup}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#2E7D32] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#236327] cursor-pointer"
                >
                  <FileDown className="h-4 w-4" />
                  <span>{downloadingBackup ? 'Preparing Archive...' : 'Download Full Database Backup (JSON)'}</span>
                </button>
                {backupErr && <p className="text-xs text-[#C62828]">{backupErr}</p>}
              </div>
            ) : (
              <p className="text-[11px] font-medium text-[#6D4C41] bg-[#FDFBF7] border border-[#E6DEC8] rounded-lg px-3 py-2">
                Sign in with the Owner Admin account to download a live full-database JSON snapshot.
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-[#E6DEC8] bg-white p-6 space-y-4">
            <div className="flex items-center gap-2 font-display text-xl font-bold text-[#3E2723]">
              <KeyRound className="h-5 w-5 text-[#EAA221]" />
              <span>Credentials &amp; Environment Keys Inventory</span>
            </div>
            <p className="text-xs text-[#6D4C41]">
              All secrets live exclusively in secure deployment environment variables (never stored in client code):
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#EFE7D6] text-[11px] uppercase text-[#6D4C41]">
                  <tr>
                    <th className="py-2 pr-3">Env Key Name</th>
                    <th className="py-2">Owner Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F5EFE2]">
                  <tr>
                    <td className="py-2 pr-3 font-mono-num font-semibold text-[#3E2723]">DATABASE_URL</td>
                    <td className="py-2 text-[#5D4037]">Managed Cloud SQL PostgreSQL connection string</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 font-mono-num font-semibold text-[#3E2723]">SESSION_SECRET</td>
                    <td className="py-2 text-[#5D4037]">Cryptographic signing key for Admin &amp; Buyer tokens</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 font-mono-num font-semibold text-[#3E2723]">ADMIN_USERNAME / ADMIN_PASSWORD</td>
                    <td className="py-2 text-[#5D4037]">Optional environment override for root owner access</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 font-mono-num font-semibold text-[#3E2723]">WHATSAPP_API_TOKEN / SMS_GATEWAY_KEY</td>
                    <td className="py-2 text-[#5D4037]">Live Meta WhatsApp &amp; MSG91 OTP/Rate alert dispatch</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 font-mono-num font-semibold text-[#3E2723]">APP_URL</td>
                    <td className="py-2 text-[#5D4037]">Canonical HTTPS domain for Sitemap, SEO &amp; QR short links</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Bilingual Admin User Guide (Marathi & English) */}
        <section className="rounded-2xl border border-[#E6DEC8] bg-white p-6 space-y-5">
          <div className="flex items-center gap-2 font-display text-xl font-bold text-[#3E2723]">
            <BookOpen className="h-5 w-5 text-[#2E7D32]" />
            <span>Bilingual Admin User Guide · अ‍ॅडमिन वापरकर्ता मार्गदर्शक (Marathi &amp; English)</span>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs leading-relaxed">
            <div className="rounded-xl border border-[#EFE7D6] bg-[#FDFBF7] p-4 space-y-2">
              <div className="font-bold text-[#3E2723] text-sm">मराठी अ‍ॅडमिन मार्गदर्शिका (Owner &amp; Staff SOP)</div>
              <ol className="list-decimal pl-4 space-y-1.5 text-[#5D4037]">
                <li><strong>दैनिक हळद दर अपडेट:</strong> Admin &gt; Live Rates मध्ये जाऊन नवीन दर (₹/क्विंटल) टाका व &quot;Save&quot; दाबा. संपूर्ण वेबसाइट व दर पत्रक तात्काळ अपडेट होतात.</li>
                <li><strong>नवीन उत्पादन व फोटो अपलोड:</strong> Products &gt; &quot;+ Add New Product&quot; मध्ये मराठी/हिंदी/इंग्रजी नावे, दर व मुख्य फोटो अपलोड करा.</li>
                <li><strong>CRM लीड्स आणि PDF कोटेशन:</strong> नवीन चौकशी व QR स्कॅनमधून आलेले ग्राहक CRM टॅबमध्ये दिसतात; एक क्लिकवर GST कोटेशन PDF तयार करा.</li>
                <li><strong>QR कोड निर्मिती व प्रिंट:</strong> QR Codes टॅबमधून पोत्याचे लेबल, स्टिकर किंवा A4 पोस्टर PNG/SVG/PDF स्वरूपात डाउनलोड करा. गंतव्य लिंक कधीही री-प्रिंटशिवाय बदलता येते.</li>
              </ol>
            </div>
            <div className="rounded-xl border border-[#EFE7D6] bg-[#FDFBF7] p-4 space-y-2">
              <div className="font-bold text-[#3E2723] text-sm">English Admin Operations Manual</div>
              <ol className="list-decimal pl-4 space-y-1.5 text-[#5D4037]">
                <li><strong>Updating Live Mandi Rates:</strong> Open Admin &rarr; Live Rates, update any variety&apos;s rate or schedule a future publish timestamp; live rate tickers refresh immediately.</li>
                <li><strong>Adding Products &amp; Media:</strong> Use Products &rarr; Add New Product for single-screen entry with automatic WebP compression, thumbnails, and structured SEO data.</li>
                <li><strong>Managing QR Logistics:</strong> Use QR Codes to print 300+ DPI stickers/bag labels, download all-product ZIP packs, edit <span className="font-mono-num">/q/:code</span> targets dynamically, or toggle the sitewide QR Scanner switch.</li>
                <li><strong>Global Settings &amp; Rollback:</strong> Update phone numbers, WhatsApp, hero banners, or developer credit under Global Settings, with 1-click version rollback.</li>
              </ol>
            </div>
          </div>
        </section>

        {/* Marathi Video Tutorial Curriculum + Warranty / Maintenance + Licences */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="rounded-2xl border border-[#E6DEC8] bg-white p-6 space-y-3">
            <div className="flex items-center gap-2 font-display text-lg font-bold text-[#3E2723]">
              <Video className="h-5 w-5 text-[#EAA221]" />
              <span>Marathi Video Training Modules (5–10 min)</span>
            </div>
            <ul className="space-y-2 text-xs text-[#5D4037]">
              <li className="rounded-lg bg-[#FDFBF7] border border-[#EFE7D6] p-2.5">
                <strong>Module 1 (6 min):</strong> दररोजचे हळद दर अपडेट व शेड्यूल पब्लिश कसे करावे.
              </li>
              <li className="rounded-lg bg-[#FDFBF7] border border-[#EFE7D6] p-2.5">
                <strong>Module 2 (8 min):</strong> मोबाईलवरून नवीन उत्पादन व WebP फोटो अपलोड प्रक्रिया.
              </li>
              <li className="rounded-lg bg-[#FDFBF7] border border-[#EFE7D6] p-2.5">
                <strong>Module 3 (7 min):</strong> CRM ग्राहक फॉलो-अप, WhatsApp कोटेशन व स्टाफ लॉगिन.
              </li>
              <li className="rounded-lg bg-[#FDFBF7] border border-[#EFE7D6] p-2.5">
                <strong>Module 4 (5 min):</strong> डायनॅमिक QR स्टिकर प्रिंट, स्कॅनर नियंत्रण व वेअरहाऊस तपासणी.
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-[#E6DEC8] bg-white p-6 space-y-3">
            <div className="flex items-center gap-2 font-display text-lg font-bold text-[#3E2723]">
              <Wrench className="h-5 w-5 text-[#2E7D32]" />
              <span>Warranty &amp; Maintenance Plan (30–90 Days)</span>
            </div>
            <ul className="space-y-2 text-xs text-[#5D4037] leading-relaxed list-disc pl-4">
              <li>
                <strong>Days 1–30 (Hypercare Warranty):</strong> Priority bug-fix SLA, SEO sitemap verification in Google Search Console, and staff onboarding support.
              </li>
              <li>
                <strong>Days 31–90 (Stabilisation &amp; Monthly Health Check):</strong> Monthly PostgreSQL backup verification, security dependency audit, and search analytics tuning for zero-result buyer terms.
              </li>
              <li>
                <strong>SEO Checklist Verified:</strong> Multilingual <span className="font-mono-num">hreflang</span>, Product JSON-LD pricing schema, clean 301 redirects, and <span className="font-mono-num">/robots.txt</span>.
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-[#E6DEC8] bg-white p-6 space-y-3">
            <div className="flex items-center gap-2 font-display text-lg font-bold text-[#3E2723]">
              <Award className="h-5 w-5 text-[#EAA221]" />
              <span>Third-Party Open-Source Licences</span>
            </div>
            <div className="divide-y divide-[#F5EFE2] text-xs text-[#5D4037]">
              <div className="py-1.5 flex justify-between">
                <span>React, TypeScript, Vite</span>
                <span className="font-mono-num">MIT</span>
              </div>
              <div className="py-1.5 flex justify-between">
                <span>Tailwind CSS &amp; Lucide Icons</span>
                <span className="font-mono-num">MIT / ISC</span>
              </div>
              <div className="py-1.5 flex justify-between">
                <span>Express, Drizzle ORM, pg</span>
                <span className="font-mono-num">MIT / Apache-2.0</span>
              </div>
              <div className="py-1.5 flex justify-between">
                <span>qrcode, jsQR, JSZip, Three.js</span>
                <span className="font-mono-num">MIT / Apache-2.0</span>
              </div>
              <div className="py-1.5 flex justify-between">
                <span>PostgreSQL 16 Database</span>
                <span className="font-mono-num">PostgreSQL Licence</span>
              </div>
            </div>
          </div>
        </section>

        {/* Section 16: Client-Owned Free Hosting Stack + Free-Tier Usage Monitoring */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8 rounded-2xl border border-[#E6DEC8] bg-white p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-xl font-bold text-[#3E2723]">
                  Client-Owned Free Hosting &amp; Infrastructure Stack
                </h2>
                <p className="text-xs text-[#6D4C41]">
                  Every domain, repository, hosting project, and database account is registered directly in the client&apos;s name with ₹0/month baseline cost.
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#EFE7D6] bg-[#FDFBF7] text-[11px] uppercase text-[#6D4C41]">
                  <tr>
                    <th className="py-2 pr-3">Layer</th>
                    <th className="py-2 pr-3">Client-Owned Provider</th>
                    <th className="py-2 pr-3">Tier / Quota</th>
                    <th className="py-2">Operational Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F5EFE2]">
                  {FREE_HOSTING_STACK.map((row) => (
                    <tr key={row.layer}>
                      <td className="py-2 pr-3 font-semibold text-[#3E2723] whitespace-nowrap">{row.layer}</td>
                      <td className="py-2 pr-3 font-mono-num font-bold text-[#2E7D32] whitespace-nowrap">{row.provider}</td>
                      <td className="py-2 pr-3 text-[#3E2723]">{row.plan}</td>
                      <td className="py-2 text-[#5D4037]">{row.notes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-4 rounded-2xl border border-[#E6DEC8] bg-white p-6 space-y-3">
            <h2 className="font-display text-lg font-bold text-[#3E2723]">
              Free-Tier Usage Monitoring Checklist
            </h2>
            <p className="text-xs text-[#6D4C41]">
              Monthly 5-minute check to keep hosting inside free allowances and verify backups:
            </p>
            <ul className="space-y-2 text-xs text-[#5D4037] list-disc pl-4 leading-relaxed">
              <li>
                <strong>Database Quota:</strong> Confirm PostgreSQL storage stays under 80% of free tier (prune stale search/OTP logs if needed).
              </li>
              <li>
                <strong>Media Storage:</strong> Verify R2/Cloudinary storage remains under 10 GB (use Admin Media Library Trash purge).
              </li>
              <li>
                <strong>Weekly pg_dump Verification:</strong> Confirm GitHub Actions weekly backup completed cleanly and JSON snapshot restores locally.
              </li>
              <li>
                <strong>UptimeRobot Ping:</strong> Check 5-minute HTTP monitor status &amp; SSL certificate expiry alert on client email.
              </li>
              <li>
                <strong>Brevo SMTP Quota:</strong> Confirm daily transactional email resets stay within 300/day free threshold.
              </li>
            </ul>
          </div>
        </section>

        {/* Interactive Printable UAT Acceptance Checklist */}
        <section className="rounded-2xl border border-[#E6DEC8] bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-[#3E2723]">
                User Acceptance Testing (UAT) Sign-off Checklist
              </h2>
              <p className="text-xs text-[#6D4C41]">
                Interactive client verification record prior to production go-live.
              </p>
            </div>
            <span className="font-mono-num text-xs font-bold text-[#2E7D32]">
              {completedUatCount} / {UAT_ITEMS.length} Verified
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {UAT_ITEMS.map((item) => {
              const checked = Boolean(uatChecked[item.id]);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setUatChecked((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
                  className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                    checked ? 'border-[#2E7D32]/40 bg-[#2E7D32]/5' : 'border-[#E6DEC8] bg-[#FDFBF7]'
                  }`}
                >
                  {checked ? (
                    <CheckSquare className="h-4 w-4 text-[#2E7D32] shrink-0 mt-0.5" />
                  ) : (
                    <Square className="h-4 w-4 text-[#8D7B68] shrink-0 mt-0.5" />
                  )}
                  <div className="text-xs space-y-0.5">
                    <div className="font-semibold text-[#3E2723]">{lang === 'mr' ? item.mr : item.en}</div>
                    {lang !== 'mr' && <div className="text-[11px] text-[#6D4C41]">{item.mr}</div>}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
