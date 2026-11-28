import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { and, asc, desc, eq, gte, ilike, isNotNull, isNull, lte, or, sql } from 'drizzle-orm';
import { adminAuth } from '../src/lib/firebase-admin.ts';
import { getOrCreateUser } from '../src/db/users.ts';
import {
  bulkCorporateRegisterViaRecordSet,
  bulkInsertOrdersViaRecordSet,
  bulkUpdateRatesViaRecordSet,
  db,
  ensureRateNotifyListener,
  notifyLiveRateChange,
  pool,
  SCHEMA_SQL_SUMMARY,
  serializeBlogPost,
  serializeBusinessSettings,
  serializeFaq,
  serializeGalleryItem,
  serializeLead,
  serializeMediaItem,
  serializeProduct,
  serializeQrCode,
  serializeTestimonial,
  syncProductImagesRelation,
} from './db.ts';
import {
  auditLog,
  blogPosts,
  crmActivities,
  crmSavedFilters,
  customerScannedProducts,
  customers,
  faqs,
  galleryItems,
  leads,
  mediaLibrary,
  orders,
  products,
  qrCodes,
  qrScans,
  quotations,
  rateAlerts,
  rateHistory,
  rates,
  roles,
  savedProducts,
  searchLogs,
  seoMeta,
  settingsVersions,
  siteSettings,
  testimonials,
  translations,
  urlRedirects,
  users,
  type HeroBannerJson,
  type LocalizedText,
  type ProductGalleryPhotoJson,
} from '../src/db/schema.ts';
import {
  authenticateOptional,
  type AuthRequest,
  createOtpSession,
  hashPassword,
  logAudit,
  requireAuth,
  requireRole,
  signToken,
  verifyOtpSession,
  verifyPassword,
} from './auth.ts';
import {
  checkSearchRateLimit,
  invalidateSearchCache,
  rebuildSearchIndex,
  runPublicSearch,
  type SearchLang,
} from './searchEngine.ts';
import { ensureSeeded } from './seed.ts';

export type WsBroadcaster = (event: string, payload: unknown) => void;

const uploadDir = path.resolve(process.cwd(), 'public', 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

function getClientIp(req: express.Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string') return fwd.split(',')[0].trim();
  return req.socket.remoteAddress || '';
}

function unitToKgDivisor(unit: unknown): number {
  const u = String(unit || 'Quintal').toLowerCase();
  if (u === 'kg') return 1;
  if (u === 'tonne' || u === 'ton' || u === 'mt') return 1000;
  return 100;
}

export async function formatLiveRates(includeUnpublished = false) {
  const now = new Date();
  const [rateRows, prodRows, histRows] = await Promise.all([
    db.select().from(rates),
    db.select().from(products).orderBy(asc(products.sortOrder), asc(products.id)),
    db.select().from(rateHistory).orderBy(asc(rateHistory.recordedDate)),
  ]);

  const prodMap = new Map<number, typeof products.$inferSelect>();
  for (const p of prodRows) prodMap.set(p.id, p);

  const formattedRates: Array<Record<string, unknown>> = [];
  for (const r of rateRows) {
    const p = prodMap.get(r.productId);
    if (!p) continue;
    const isPub = p.isVisible === 1 && p.status === 'published' && (!p.scheduledPublishAt || p.scheduledPublishAt <= now);
    if (!includeUnpublished && !isPub) continue;

    formattedRates.push({
      id: r.id,
      product_id: r.productId,
      grade: r.grade,
      unit: r.unit,
      rate_inr: r.rateInr,
      prev_rate_inr: r.prevRateInr,
      min_order_kg: r.minOrderKg,
      scheduled_rate_inr: r.scheduledRateInr,
      scheduled_at: r.scheduledAt ? r.scheduledAt.toISOString() : null,
      updated_at: r.updatedAt.toISOString(),
      updated_by: r.updatedBy,
      slug: p.slug,
      product_code: p.productCode,
      variety: p.variety,
      category: p.category,
      curcumin_pct: p.curcuminPct,
      moisture_pct: p.moisturePct,
      image_url: p.imageUrl,
      stock_status: p.stockStatus,
      is_visible: p.isVisible,
      product_status: p.status,
      title_mr: p.title.mr,
      title_hi: p.title.hi,
      title_en: p.title.en,
      grade_mr: p.grade.mr,
      grade_hi: p.grade.hi,
      grade_en: p.grade.en,
    });
  }

  formattedRates.sort((a, b) => {
    const pa = prodMap.get(Number(a.product_id));
    const pb = prodMap.get(Number(b.product_id));
    return (pa?.sortOrder || 0) - (pb?.sortOrder || 0) || Number(a.product_id) - Number(b.product_id);
  });

  const historyByProduct: Record<number, Array<{ date: string; rate: number }>> = {};
  for (const h of histRows) {
    if (!historyByProduct[h.productId]) historyByProduct[h.productId] = [];
    historyByProduct[h.productId].push({ date: h.recordedDate, rate: h.rateInr });
  }

  return { rates: formattedRates, historyByProduct };
}

async function checkAndTriggerAlerts(productId: number, newRate: number): Promise<number> {
  const res = await db
    .update(rateAlerts)
    .set({ isTriggered: 1, triggeredAt: new Date() })
    .where(and(eq(rateAlerts.productId, productId), eq(rateAlerts.isTriggered, 0), gte(rateAlerts.targetRateQuintal, newRate)))
    .returning({ id: rateAlerts.id });
  return res.length;
}

const authRateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkAuthRateLimit(key: string, maxAttempts = 12, windowMs = 60_000): boolean {
  const now = Date.now();
  const bucket = authRateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    authRateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxAttempts) {
    return false;
  }
  bucket.count += 1;
  return true;
}

async function getMobileOtpFeatureFlag(): Promise<boolean> {
  const rows = await db
    .select({ values: translations.values })
    .from(translations)
    .where(eq(translations.key, 'feature.mobile_otp_enabled'))
    .limit(1);
  if (rows[0]?.values?.en !== undefined) {
    return rows[0].values.en === '1' || rows[0].values.en === 'true';
  }
  return process.env.ENABLE_MOBILE_OTP === 'true';
}

const asyncHandler =
  (fn: (req: AuthRequest, res: express.Response, next: express.NextFunction) => Promise<unknown>) =>
  (req: AuthRequest, res: express.Response, next: express.NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch((error) => {
      console.error(`API route error [${req.method} ${req.path}]:`, error);
      if (!res.headersSent) {
        res.status(500).json({ error: error?.message || 'Internal server error. Please try again later.' });
      }
    });
  };

export function createApiRouter(broadcast: WsBroadcaster) {
  const router = express.Router();

  // Ensure DB seed & PostgreSQL LISTEN/NOTIFY listener lazily on first request
  router.use(
    asyncHandler(async (_req, _res, next) => {
      await ensureSeeded();
      void ensureRateNotifyListener();
      next();
    })
  );

  router.use(authenticateOptional);

  let publicBootstrapCache: Record<string, unknown> | null = null;
  const invalidateBootstrapCache = () => {
    publicBootstrapCache = null;
  };

  // Process due scheduled rates & scheduled product publications lazily on request flow
  router.use(
    asyncHandler(async (_req, _res, next) => {
      const now = new Date();
      const dueRates = await db
        .select()
        .from(rates)
        .where(and(isNotNull(rates.scheduledRateInr), isNotNull(rates.scheduledAt), lte(rates.scheduledAt, now)));

      if (dueRates.length > 0) {
        const today = now.toISOString().slice(0, 10);
        for (const item of dueRates) {
          const targetRate = Number(item.scheduledRateInr);
          await db
            .update(rates)
            .set({
              prevRateInr: item.rateInr,
              rateInr: targetRate,
              scheduledRateInr: null,
              scheduledAt: null,
              updatedAt: now,
              updatedBy: 'Scheduled Publish',
            })
            .where(eq(rates.id, item.id));
          await db.insert(rateHistory).values({
            productId: item.productId,
            rateInr: targetRate,
            recordedDate: today,
          });
          await checkAndTriggerAlerts(item.productId, targetRate);
        }
        invalidateBootstrapCache();
        invalidateSearchCache();
        const snap = await formatLiveRates(false);
        broadcast('rates:bulk_updated', snap);
        void notifyLiveRateChange({ type: 'scheduled', count: dueRates.length });
      }

      const dueProducts = await db
        .select({ id: products.id })
        .from(products)
        .where(
          and(
            isNotNull(products.scheduledPublishAt),
            lte(products.scheduledPublishAt, now),
            or(eq(products.status, 'draft'), eq(products.isVisible, 0))
          )
        );

      if (dueProducts.length > 0) {
        await db
          .update(products)
          .set({ status: 'published', isVisible: 1, scheduledPublishAt: null, updatedAt: now })
          .where(and(isNotNull(products.scheduledPublishAt), lte(products.scheduledPublishAt, now)));
        invalidateBootstrapCache();
        rebuildSearchIndex();
        broadcast('product:updated', { scheduledPublished: dueProducts.map((p) => p.id) });
      }

      next();
    })
  );

  const canUploadMedia = (req: AuthRequest, res: express.Response, next: express.NextFunction) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (req.authUser.role === 'admin') {
      next();
      return;
    }
    if (req.authUser.role === 'staff' && req.authUser.permissions?.media_upload) {
      next();
      return;
    }
    res.status(403).json({ error: 'Media upload permission is disabled for this staff account.' });
  };

  function slugifySeoFilename(rawName: string, ext: string): string {
    const stem = path
      .basename(rawName || 'mauli-agro-turmeric', path.extname(rawName || ''))
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
    const cleanStem = stem || 'mauli-agro-turmeric';
    return `${cleanStem}-${Date.now().toString(36)}-${crypto.randomInt(100, 999)}.${ext}`;
  }

  function validateMediaDataUrl(dataUrl: string): { ok: true; mime: string; ext: string; buffer: Buffer } | { ok: false; error: string } {
    const match = /^data:([a-zA-Z0-9/+.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      return { ok: false, error: 'Invalid upload payload format.' };
    }
    const mime = match[1].toLowerCase();
    const allowedMimes: Record<string, string> = {
      'image/webp': 'webp',
      'image/jpeg': 'jpg',
      'image/jpg': 'jpg',
      'image/png': 'png',
      'image/heic': 'heic',
      'image/heif': 'heif',
      'video/mp4': 'mp4',
    };
    const ext = allowedMimes[mime];
    if (!ext) {
      return { ok: false, error: 'Unsupported format. Allowed: JPG, PNG, WebP, HEIC, or MP4.' };
    }

    const buf = Buffer.from(match[2], 'base64');
    if (buf.length === 0) {
      return { ok: false, error: 'Uploaded file is empty.' };
    }
    if (buf.length > 10 * 1024 * 1024) {
      return { ok: false, error: `File size (${(buf.length / (1024 * 1024)).toFixed(1)} MB) exceeds the 10 MB limit.` };
    }

    const headAscii = buf.subarray(0, 512).toString('utf8').toLowerCase();
    if (
      (buf[0] === 0x4d && buf[1] === 0x5a) ||
      (buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46) ||
      headAscii.includes('<script') ||
      headAscii.includes('<?php') ||
      headAscii.includes('<html')
    ) {
      return { ok: false, error: 'Security check blocked potentially unsafe file signature.' };
    }

    const isWebp = buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
    const isPng = buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    const isJpg = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    const isIsoBmff = buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp';

    if (ext === 'webp' && !isWebp) return { ok: false, error: 'Invalid WebP file signature.' };
    if (ext === 'png' && !isPng) return { ok: false, error: 'Invalid PNG file signature.' };
    if (ext === 'jpg' && !isJpg) return { ok: false, error: 'Invalid JPEG file signature.' };
    if ((ext === 'mp4' || ext === 'heic' || ext === 'heif') && !isIsoBmff) {
      return { ok: false, error: `Invalid ${ext.toUpperCase()} container signature.` };
    }

    return { ok: true, mime, ext, buffer: buf };
  }

  function writeConfinedUpload(filename: string, buffer: Buffer): string {
    const safeName = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '-');
    const resolvedPath = path.resolve(uploadDir, safeName);
    if (!resolvedPath.startsWith(uploadDir + path.sep)) {
      throw new Error('Path traversal attempt blocked.');
    }
    fs.writeFileSync(resolvedPath, buffer);
    return `/uploads/${safeName}`;
  }

  async function findMediaUsages(targetUrl: string): Promise<Array<{ type: string; id: string | number; label: string }>> {
    const usages: Array<{ type: string; id: string | number; label: string }> = [];
    if (!targetUrl) return usages;

    const [prodRows, gRows, blogRows, gsRows, testRows] = await Promise.all([
      db.select().from(products),
      db.select().from(galleryItems).where(eq(galleryItems.imageUrl, targetUrl)),
      db.select().from(blogPosts).where(eq(blogPosts.imageUrl, targetUrl)),
      db.select().from(siteSettings).where(eq(siteSettings.id, 1)).limit(1),
      db.select().from(testimonials).where(eq(testimonials.imageUrl, targetUrl)),
    ]);

    for (const p of prodRows) {
      if (p.imageUrl === targetUrl) {
        usages.push({ type: 'Product Main', id: p.id, label: p.title.en });
      }
      if (JSON.stringify(p.galleryImages || []).includes(targetUrl)) {
        usages.push({ type: 'Product Gallery', id: p.id, label: p.title.en });
      }
    }
    for (const g of gRows) {
      usages.push({ type: 'Gallery Page', id: g.id, label: g.caption.en || `Gallery #${g.id}` });
    }
    for (const b of blogRows) {
      usages.push({ type: 'Blog Post', id: b.id, label: b.title.en });
    }
    const gs = gsRows[0];
    if (gs) {
      if (gs.logoUrl === targetUrl) usages.push({ type: 'Brand Logo', id: 1, label: 'Global Site Logo' });
      if (gs.heroImageUrl === targetUrl) usages.push({ type: 'Home Hero', id: 1, label: 'Home Hero Banner' });
      if (JSON.stringify(gs.heroBanners || []).includes(targetUrl)) {
        usages.push({ type: 'Home Hero Slider', id: 1, label: 'Home Hero Slider Banner' });
      }
      if (gs.aboutImageUrl === targetUrl) usages.push({ type: 'About Story', id: 1, label: 'About Us Image' });
    }
    for (const t of testRows) {
      usages.push({ type: 'Testimonial', id: t.id, label: t.authorName });
    }
    return usages;
  }

  async function propagateReplacedMediaUrl(oldUrl: string, newUrl: string) {
    if (!oldUrl || !newUrl || oldUrl === newUrl) return;
    const now = new Date();
    await db.update(products).set({ imageUrl: newUrl, updatedAt: now }).where(eq(products.imageUrl, oldUrl));
    const allProds = await db.select().from(products);
    for (const p of allProds) {
      const arr = Array.isArray(p.galleryImages) ? p.galleryImages : [];
      if (JSON.stringify(arr).includes(oldUrl)) {
        const nextArr = arr.map((item) => (item.url === oldUrl ? { ...item, url: newUrl } : item));
        await db.update(products).set({ galleryImages: nextArr, updatedAt: now }).where(eq(products.id, p.id));
        await syncProductImagesRelation(p.id, p.imageUrl, nextArr);
      }
    }
    await db.update(galleryItems).set({ imageUrl: newUrl }).where(eq(galleryItems.imageUrl, oldUrl));
    await db.update(blogPosts).set({ imageUrl: newUrl }).where(eq(blogPosts.imageUrl, oldUrl));
    await db.update(testimonials).set({ imageUrl: newUrl }).where(eq(testimonials.imageUrl, oldUrl));
    await db.update(siteSettings).set({ logoUrl: newUrl }).where(and(eq(siteSettings.id, 1), eq(siteSettings.logoUrl, oldUrl)));
    await db.update(siteSettings).set({ heroImageUrl: newUrl }).where(and(eq(siteSettings.id, 1), eq(siteSettings.heroImageUrl, oldUrl)));
    await db.update(siteSettings).set({ aboutImageUrl: newUrl }).where(and(eq(siteSettings.id, 1), eq(siteSettings.aboutImageUrl, oldUrl)));

    const gsRows = await db.select().from(siteSettings).where(eq(siteSettings.id, 1)).limit(1);
    const gs = gsRows[0];
    if (gs && JSON.stringify(gs.heroBanners || []).includes(oldUrl)) {
      const nextBanners = (gs.heroBanners || []).map((b) => (b.url === oldUrl ? { ...b, url: newUrl } : b));
      await db.update(siteSettings).set({ heroBanners: nextBanners, updatedAt: now }).where(eq(siteSettings.id, 1));
    }
  }

  // ── PUBLIC BOOTSTRAP & DATA ──────────────────────────────────────────────
  router.get(
    '/bootstrap',
    asyncHandler(async (req, res) => {
      const isPrivileged = req.authUser && (req.authUser.role === 'admin' || req.authUser.role === 'staff');
      if (!isPrivileged && publicBootstrapCache) {
        res.setHeader('X-Cache', 'HIT');
        res.json(publicBootstrapCache);
        return;
      }

      const [transRows, seoRowsRaw, prodRows, liveRatesResult, blogRows, galleryRows, testRows, faqRows, redirectRows, gsRows] =
        await Promise.all([
          db.select().from(translations),
          db.select().from(seoMeta),
          db.select().from(products).orderBy(asc(products.sortOrder), asc(products.id)),
          formatLiveRates(Boolean(isPrivileged)),
          db.select().from(blogPosts).orderBy(desc(blogPosts.publishedDate)),
          isPrivileged
            ? db.select().from(galleryItems).orderBy(asc(galleryItems.sortOrder), asc(galleryItems.id))
            : db.select().from(galleryItems).where(eq(galleryItems.isVisible, 1)).orderBy(asc(galleryItems.sortOrder), asc(galleryItems.id)),
          db.select().from(testimonials).orderBy(asc(testimonials.id)),
          db.select().from(faqs).orderBy(asc(faqs.sortOrder), asc(faqs.id)),
          db.select({ from_path: urlRedirects.fromPath, to_path: urlRedirects.toPath }).from(urlRedirects),
          db.select().from(siteSettings).where(eq(siteSettings.id, 1)).limit(1),
        ]);

      const cms: Record<'mr' | 'hi' | 'en', Record<string, string>> = { mr: {}, hi: {}, en: {} };
      const cmsRows: Array<{ key: string; lang: 'mr' | 'hi' | 'en'; value: string; section: string }> = [];
      for (const r of transRows) {
        for (const l of ['mr', 'hi', 'en'] as const) {
          const val = r.values?.[l] || '';
          cms[l][r.key] = val;
          cmsRows.push({ key: r.key, lang: l, value: val, section: r.section });
        }
      }

      const seo: Array<{ page_key: string; lang: 'mr' | 'hi' | 'en'; title: string; description: string; keywords: string; h1: string }> = [];
      for (const s of seoRowsRaw) {
        for (const l of ['mr', 'hi', 'en'] as const) {
          seo.push({
            page_key: s.pageKey,
            lang: l,
            title: s.title?.[l] || '',
            description: s.description?.[l] || '',
            keywords: s.keywords?.[l] || '',
            h1: s.h1?.[l] || '',
          });
        }
      }

      const now = new Date();
      const visibleProducts = (isPrivileged
        ? prodRows
        : prodRows.filter((p) => p.isVisible === 1 && p.status === 'published' && (!p.scheduledPublishAt || p.scheduledPublishAt <= now))
      ).map((p) => serializeProduct(p));

      const mobileOtpFlagRow = transRows.find((r) => r.key === 'feature.mobile_otp_enabled');
      const mobileOtpEnabled = mobileOtpFlagRow
        ? mobileOtpFlagRow.values?.en === '1' || mobileOtpFlagRow.values?.en === 'true'
        : process.env.ENABLE_MOBILE_OTP === 'true';

      const payload = {
        cms,
        cmsRows,
        seo,
        products: visibleProducts,
        rates: liveRatesResult.rates,
        historyByProduct: liveRatesResult.historyByProduct,
        blog: blogRows.map(serializeBlogPost),
        gallery: galleryRows.map(serializeGalleryItem),
        testimonials: testRows.map(serializeTestimonial),
        faqs: faqRows.map(serializeFaq),
        redirects: redirectRows,
        business: {
          ...serializeBusinessSettings(gsRows[0]),
          mobile_otp_enabled: mobileOtpEnabled,
        },
      };

      if (!isPrivileged) {
        publicBootstrapCache = payload;
        res.setHeader('X-Cache', 'MISS');
      }
      res.json(payload);
    })
  );

  // Public Multilingual Transliteration + pg_trgm + unaccent Fuzzy Search
  router.get(
    '/search',
    asyncHandler(async (req, res) => {
      const ip = getClientIp(req) || 'unknown';
      if (!checkSearchRateLimit(ip)) {
        res.status(429).json({ error: 'Too many search requests. Please wait a moment.' });
        return;
      }
      const q = String(req.query.q || '').slice(0, 120);
      const rawLang = String(req.query.lang || 'mr');
      const lang: SearchLang = rawLang === 'hi' || rawLang === 'en' ? rawLang : 'mr';
      const suggest = req.query.suggest === '1' || req.query.suggest === 'true';
      const sortParam = String(req.query.sort || 'relevance');
      const sort = ['relevance', 'price_asc', 'price_desc', 'newest'].includes(sortParam)
        ? (sortParam as 'relevance' | 'price_asc' | 'price_desc' | 'newest')
        : 'relevance';

      const result = await runPublicSearch({
        q,
        lang,
        suggest,
        category: req.query.category ? String(req.query.category) : undefined,
        variety: req.query.variety ? String(req.query.variety) : undefined,
        grade: req.query.grade ? String(req.query.grade) : undefined,
        stock: req.query.stock ? String(req.query.stock) : undefined,
        minPrice: req.query.minPrice ? Number(req.query.minPrice) : undefined,
        maxPrice: req.query.maxPrice ? Number(req.query.maxPrice) : undefined,
        sort,
      });
      res.json(result);
    })
  );

  router.get(
    '/rates',
    asyncHandler(async (_req, res) => {
      res.json(await formatLiveRates(false));
    })
  );

  router.get(
    '/products/:slug',
    asyncHandler(async (req, res) => {
      const isPrivileged = req.authUser && (req.authUser.role === 'admin' || req.authUser.role === 'staff');
      const prodRows = await db.select().from(products).where(eq(products.slug, req.params.slug)).limit(1);
      const p = prodRows[0];
      const now = new Date();
      if (!p || (!isPrivileged && (p.isVisible !== 1 || p.status !== 'published' || (p.scheduledPublishAt && p.scheduledPublishAt > now)))) {
        res.status(404).json({ error: 'Product not found' });
        return;
      }
      const [rateRow, histRows] = await Promise.all([
        db.select().from(rates).where(eq(rates.productId, p.id)).limit(1),
        db
          .select({ date: rateHistory.recordedDate, rate: rateHistory.rateInr })
          .from(rateHistory)
          .where(eq(rateHistory.productId, p.id))
          .orderBy(asc(rateHistory.recordedDate)),
      ]);
      res.json({ product: serializeProduct(p), rate: rateRow[0] || null, history: histRows });
    })
  );

  // Public Inquiry -> CRM Lead capture
  router.post(
    '/inquiries',
    asyncHandler(async (req, res) => {
      const {
        name,
        mobile,
        email = '',
        business_type = 'Trader',
        company = '',
        district = 'Hingoli',
        product_interest = '',
        quantity_kg = 500,
        notes = '',
        source = 'website_form',
        qr_source = '',
      } = req.body || {};
      if (!name || typeof name !== 'string' || !mobile || typeof mobile !== 'string') {
        res.status(400).json({ error: 'Name and mobile number are required.' });
        return;
      }
      const cleanQr = String(qr_source || '').trim().slice(0, 120);
      const cleanSource = cleanQr.startsWith('QR')
        ? cleanQr
        : ['website_form', 'whatsapp', 'quotation', 'phone_call', 'QR Scan'].includes(source)
        ? source
        : 'website_form';
      const qty = Math.max(1, Number(quantity_kg) || 500);
      const firstRate = (await db.select({ rateInr: rates.rateInr }).from(rates).limit(1))[0];
      const estValue = Math.round((qty / 100) * (firstRate?.rateInr || 16000));

      const inserted = await db
        .insert(leads)
        .values({
          userId: req.authUser?.id ?? null,
          name: name.trim().slice(0, 120),
          mobile: mobile.trim().slice(0, 24),
          email: String(email).trim().slice(0, 120),
          businessType: String(business_type).trim().slice(0, 60),
          company: String(company).trim().slice(0, 120),
          district: String(district).trim().slice(0, 80),
          source: cleanSource,
          status: 'New',
          productInterest: String(product_interest).trim().slice(0, 150),
          quantityKg: qty,
          estimatedValueInr: estValue,
          notes: String(notes).trim().slice(0, 1000),
        })
        .returning({ id: leads.id });

      const leadId = inserted[0].id;
      await db.insert(crmActivities).values({
        leadId,
        userId: req.authUser?.id ?? null,
        actorName: name.trim(),
        activityType: cleanSource === 'whatsapp' ? 'whatsapp' : 'note',
        summary: `New inquiry received (${cleanSource}): ${product_interest || 'General Turmeric'} · ${qty} kg`,
      });
      res.status(201).json({ ok: true, leadId });
    })
  );

  // Public or Logged-In Quotation Generator
  router.post(
    '/quotations',
    asyncHandler(async (req, res) => {
      const { product_id, quantity_kg = 500, customer_name, customer_mobile, company_name = '', district = '', gst_number = '', lang = 'mr', qr_source = '' } =
        req.body || {};

      const pid = Number(product_id);
      const [prodRows, rateRows] = await Promise.all([
        db.select().from(products).where(eq(products.id, pid)).limit(1),
        db.select().from(rates).where(eq(rates.productId, pid)).limit(1),
      ]);
      const prod = prodRows[0];
      const rate = rateRows[0];
      if (!prod || !rate) {
        res.status(404).json({ error: 'Selected product or rate not found.' });
        return;
      }

      const finalName = String(customer_name || req.authUser?.name || '').trim();
      const finalMobile = String(customer_mobile || req.authUser?.mobile || '').trim();
      if (!finalName || !finalMobile) {
        res.status(400).json({ error: 'Customer name and mobile number are required for quotation.' });
        return;
      }

      const qty = Math.max(100, Number(quantity_kg) || 500);
      const discountPct = qty >= 5000 ? 0.025 : qty >= 2000 ? 0.015 : 0;
      const basePerKg = rate.rateInr / unitToKgDivisor(rate.unit);
      const unitRatePerKg = Math.round(basePerKg * (1 - discountPct) * 100) / 100;
      const subtotal = Math.round(unitRatePerKg * qty);
      const gst = Math.round(subtotal * 0.05);
      const total = subtotal + gst;
      const quoteNumber = `MA-QT-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;
      const validUntil = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
      const prodTitle = lang === 'hi' ? prod.title.hi : lang === 'en' ? prod.title.en : prod.title.mr;

      const leadRows = await db
        .insert(leads)
        .values({
          userId: req.authUser?.id ?? null,
          name: finalName,
          mobile: finalMobile,
          businessType: req.authUser?.business_type || 'Trader',
          company: String(company_name || req.authUser?.company_name || ''),
          district: String(district || req.authUser?.district || 'Hingoli'),
          source: String(qr_source || '').trim().startsWith('QR') ? String(qr_source).trim().slice(0, 120) : 'quotation',
          status: 'Quotation Sent',
          productInterest: prod.title.en,
          quantityKg: qty,
          estimatedValueInr: total,
          notes: `Generated ${quoteNumber} for ${qty} kg (${rate.grade})`,
        })
        .returning({ id: leads.id });
      const leadId = leadRows[0].id;

      const insertedQuotes = await db
        .insert(quotations)
        .values({
          quoteNumber,
          userId: req.authUser?.id ?? null,
          leadId,
          customerName: finalName,
          customerMobile: finalMobile,
          companyName: String(company_name || req.authUser?.company_name || ''),
          district: String(district || req.authUser?.district || ''),
          gstNumber: String(gst_number || req.authUser?.gst_number || ''),
          productId: prod.id,
          productName: prodTitle,
          grade: rate.grade,
          quantityKg: qty,
          unitRatePerKg,
          subtotalInr: subtotal,
          gstInr: gst,
          totalInr: total,
          lang: ['mr', 'hi', 'en'].includes(lang) ? lang : 'mr',
          status: 'Sent',
          validUntil,
        })
        .returning();

      await db.insert(crmActivities).values({
        leadId,
        userId: req.authUser?.id ?? null,
        actorName: finalName,
        activityType: 'quote',
        summary: `Quotation ${quoteNumber} generated: ${qty} kg @ ₹${unitRatePerKg}/kg (Total ₹${total.toLocaleString('en-IN')})`,
      });

      const qRow = insertedQuotes[0];
      res.status(201).json({
        quotation: {
          id: qRow.id,
          quote_number: qRow.quoteNumber,
          customer_name: qRow.customerName,
          customer_mobile: qRow.customerMobile,
          company_name: qRow.companyName,
          district: qRow.district,
          gst_number: qRow.gstNumber,
          product_id: qRow.productId,
          product_name: qRow.productName,
          grade: qRow.grade,
          quantity_kg: qRow.quantityKg,
          unit_rate_per_kg: qRow.unitRatePerKg,
          subtotal_inr: qRow.subtotalInr,
          gst_inr: qRow.gstInr,
          total_inr: qRow.totalInr,
          lang: qRow.lang,
          status: qRow.status,
          valid_until: qRow.validUntil,
          created_at: qRow.createdAt.toISOString(),
        },
      });
    })
  );

  // ── AUTHENTICATION ROUTES (Firebase Google Auth + OTP + Admin 2FA + Corporate Bulk) ──
  router.get('/auth/me', (req: AuthRequest, res) => {
    res.json({ user: req.authUser || null });
  });

  // Firebase Auth ID Token Verification & PostgreSQL User Sync
  router.post(
    '/auth/firebase',
    asyncHandler(async (req, res) => {
      const idToken = String(req.body?.idToken || '').trim();
      if (!idToken) {
        res.status(400).json({ error: 'Firebase ID token is required.' });
        return;
      }
      try {
        const decoded = await adminAuth.verifyIdToken(idToken);
        const synced = await getOrCreateUser({
          uid: decoded.uid,
          email: decoded.email || '',
          name: decoded.name || decoded.email?.split('@')[0] || 'Mauli Buyer',
        });
        res.json({
          token: idToken,
          user: {
            id: synced.id,
            uid: synced.uid,
            name: synced.name,
            mobile: synced.mobile,
            email: synced.email || null,
            username: synced.username,
            role: synced.role,
            business_type: synced.businessType,
            company_name: synced.companyName,
            gst_number: synced.gstNumber,
            district: synced.district,
            taluka: synced.taluka,
            pincode: synced.pincode,
            permissions: synced.permissions || {},
          },
        });
      } catch (err) {
        console.error('Firebase token verification failed:', err);
        res.status(401).json({ error: 'Invalid or expired Google/Firebase authentication token.' });
      }
    })
  );

  // Corporate Bulk Registration via PostgreSQL jsonb_to_recordset()
  router.post(
    '/auth/corporate-register',
    asyncHandler(async (req, res) => {
      const rawAccounts = Array.isArray(req.body?.branches)
        ? req.body.branches
        : req.body?.primary
        ? [req.body.primary]
        : [];
      if (!rawAccounts.length) {
        res.status(400).json({ error: 'At least one corporate account or branch is required.' });
        return;
      }
      const corporateCode = String(req.body?.corporate_code || `CORP-${crypto.randomInt(1000, 9999)}`);
      const normalized = rawAccounts
        .map((acc: Record<string, unknown>) => {
          const mobile = String(acc.mobile || '').replace(/\D/g, '').slice(-10);
          const name = String(acc.name || '').trim();
          if (!name || mobile.length < 10) return null;
          return {
            uid: `corp:${mobile}`,
            name: name.slice(0, 120),
            mobile,
            email: String(acc.email || '').trim().toLowerCase(),
            business_type: String(acc.business_type || 'Corporate'),
            company_name: String(acc.company_name || req.body?.company_name || '').trim(),
            gst_number: String(acc.gst_number || req.body?.gst_number || '').trim().toUpperCase(),
            district: String(acc.district || 'Hingoli').trim(),
            taluka: String(acc.taluka || '').trim(),
            pincode: String(acc.pincode || '').trim(),
            corporate_code: corporateCode,
            branch_name: String(acc.branch_name || 'Head Office').trim(),
          };
        })
        .filter((x: unknown): x is NonNullable<typeof x> => Boolean(x));

      if (!normalized.length) {
        res.status(400).json({ error: 'Each branch requires a valid contact name and 10-digit mobile number.' });
        return;
      }

      const result = await bulkCorporateRegisterViaRecordSet(normalized);
      const primaryUser = result.users[0];
      const token = primaryUser
        ? signToken({ id: Number(primaryUser.id), role: 'customer', name: String(primaryUser.name) })
        : null;

      await logAudit(
        { id: primaryUser ? Number(primaryUser.id) : null, name: normalized[0].company_name || normalized[0].name, role: 'customer' },
        'CORPORATE_BULK_REGISTER',
        'customer',
        corporateCode,
        `Registered ${result.customers.length} corporate branch account(s) via jsonb_to_recordset`,
        getClientIp(req)
      );

      res.status(201).json({
        ok: true,
        corporate_code: corporateCode,
        registeredCount: result.customers.length,
        token,
        user: primaryUser ? { ...primaryUser, permissions: {} } : null,
        customers: result.customers,
      });
    })
  );

  router.get(
    '/auth/admin/status',
    asyncHandler(async (_req, res) => {
      const hasEnvOverride = Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.length >= 6);
      const adminRows = await db
        .select({ id: users.id, username: users.username, name: users.name })
        .from(users)
        .where(eq(users.role, 'admin'))
        .limit(1);
      const existingAdmin = adminRows[0];
      res.json({
        hasEnvOverride,
        isClaimed: hasEnvOverride || Boolean(existingAdmin),
        adminUsername: process.env.ADMIN_USERNAME || existingAdmin?.username || 'babarao',
      });
    })
  );

  router.post(
    '/auth/admin/claim',
    asyncHandler(async (req, res) => {
      if (process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.length >= 6) {
        res.status(403).json({ error: 'Admin password is managed by server environment configuration.' });
        return;
      }
      const existingAdmin = await db.select({ id: users.id }).from(users).where(eq(users.role, 'admin')).limit(1);
      if (existingAdmin.length > 0) {
        res.status(403).json({ error: 'Admin account has already been claimed.' });
        return;
      }
      const { username = 'babarao', password, name = 'Babarao Kadam', mobile = '9822558922' } = req.body || {};
      if (!password || typeof password !== 'string' || password.length < 8) {
        res.status(400).json({ error: 'Password must be at least 8 characters long.' });
        return;
      }
      const cleanUser = String(username).trim().toLowerCase();
      const passHash = hashPassword(password);
      const perms = { crm: true, rates: true, cms: true, products: true, users: true, media_upload: true };
      const adminRole = await db.select({ id: roles.id }).from(roles).where(eq(roles.name, 'admin')).limit(1);

      const inserted = await db
        .insert(users)
        .values({
          uid: `admin:${cleanUser}`,
          roleId: adminRole[0]?.id ?? null,
          name: String(name).trim(),
          mobile: String(mobile).trim(),
          username: cleanUser,
          passwordHash: passHash,
          role: 'admin',
          permissions: perms,
          district: 'Hingoli',
        })
        .returning();

      const uRow = inserted[0];
      const token = signToken({ id: uRow.id, role: 'admin', name: uRow.name });
      await logAudit({ id: uRow.id, name: uRow.name, role: 'admin' }, 'ADMIN_CLAIMED', 'user', uRow.id, 'First-run admin account initialized', getClientIp(req));
      res.status(201).json({
        token,
        user: {
          id: uRow.id,
          name: uRow.name,
          mobile: uRow.mobile,
          email: uRow.email || null,
          username: uRow.username,
          role: uRow.role,
          district: uRow.district,
          permissions: perms,
        },
      });
    })
  );

  // Buyer Free-Tier Email + Password Registration, Login & Forgot Password
  router.post(
    '/auth/customer/register',
    asyncHandler(async (req, res) => {
      const ip = getClientIp(req) || 'unknown';
      if (!checkAuthRateLimit(`cust_reg:${ip}`, 10, 60_000)) {
        res.status(429).json({ error: 'Too many registration attempts. Please try again in a minute.' });
        return;
      }

      const b = req.body || {};
      const email = String(b.email || '').trim().toLowerCase();
      const password = String(b.password || '');
      const name = String(b.name || '').trim();
      const rawMobile = String(b.mobile || '').replace(/\D/g, '').slice(-10);

      if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Valid full name and email address are required.' });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters long.' });
        return;
      }

      const existingEmail = await db
        .select({ id: users.id })
        .from(users)
        .where(sql`LOWER(${users.email}) = ${email}`)
        .limit(1);
      if (existingEmail.length > 0) {
        res.status(409).json({ error: 'An account with this email already exists. Please sign in or reset password.' });
        return;
      }

      if (rawMobile.length >= 10) {
        const existingMobile = await db.select({ id: users.id }).from(users).where(eq(users.mobile, rawMobile)).limit(1);
        if (existingMobile.length > 0) {
          res.status(409).json({ error: 'An account with this mobile number already exists.' });
          return;
        }
      }

      const custRole = await db.select({ id: roles.id }).from(roles).where(eq(roles.name, 'customer')).limit(1);
      const passHash = hashPassword(password);
      const businessType = String(b.business_type || 'Trader').trim().slice(0, 60);
      const companyName = String(b.company_name || b.company || '').trim().slice(0, 120);
      const gstNumber = String(b.gst_number || '').trim().toUpperCase().slice(0, 20);
      const district = String(b.district || 'Hingoli').trim().slice(0, 80);
      const taluka = String(b.taluka || 'Vasmat').trim().slice(0, 80);
      const pincode = String(b.pincode || '431512').trim().slice(0, 10);
      const leadSource = String(b.qr_source || '').trim().startsWith('QR')
        ? String(b.qr_source).trim().slice(0, 120)
        : 'website_form';

      const insertedUsers = await db
        .insert(users)
        .values({
          uid: `email:${crypto.randomUUID()}`,
          roleId: custRole[0]?.id ?? null,
          name: name.slice(0, 120),
          email,
          mobile: rawMobile.length >= 10 ? rawMobile : null,
          passwordHash: passHash,
          role: 'customer',
          businessType,
          companyName,
          gstNumber,
          district,
          taluka,
          pincode,
          permissions: { crm: false, rates: false, cms: false, products: false, users: false },
        })
        .returning();

      const newUser = insertedUsers[0];
      const custMobile = rawMobile.length >= 10 ? rawMobile : `email-${newUser.id}`;
      const insertedCust = await db
        .insert(customers)
        .values({
          userId: newUser.id,
          name: newUser.name,
          mobile: custMobile,
          email,
          businessType,
          companyName,
          gstNumber,
          district,
          taluka,
          pincode,
        })
        .onConflictDoNothing({ target: customers.mobile })
        .returning();

      await db.insert(leads).values({
        customerId: insertedCust[0]?.id ?? null,
        userId: newUser.id,
        name: newUser.name,
        mobile: rawMobile.length >= 10 ? rawMobile : email,
        email,
        businessType,
        company: companyName,
        district,
        source: leadSource,
        status: 'New',
        notes: leadSource.startsWith('QR') ? `Registered via email after scanning (${leadSource})` : 'Registered via free-tier Email Portal',
      });

      const token = signToken({ id: newUser.id, role: 'customer', name: newUser.name });
      res.status(201).json({
        token,
        user: {
          id: newUser.id,
          uid: newUser.uid,
          name: newUser.name,
          mobile: newUser.mobile,
          email: newUser.email,
          role: newUser.role,
          business_type: newUser.businessType,
          company_name: newUser.companyName,
          gst_number: newUser.gstNumber,
          district: newUser.district,
          taluka: newUser.taluka,
          pincode: newUser.pincode,
          permissions: newUser.permissions || {},
        },
      });
    })
  );

  router.post(
    '/auth/customer/login',
    asyncHandler(async (req, res) => {
      const ip = getClientIp(req) || 'unknown';
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');

      if (!checkAuthRateLimit(`cust_login:${ip}:${email}`, 12, 60_000)) {
        res.status(429).json({ error: 'Too many login attempts. Please wait a minute.' });
        return;
      }

      if (!email || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }

      const foundRows = await db
        .select()
        .from(users)
        .where(and(sql`LOWER(${users.email}) = ${email}`, eq(users.role, 'customer')))
        .limit(1);
      const userRow = foundRows[0];

      if (!userRow || userRow.isActive !== 1 || !verifyPassword(password, userRow.passwordHash)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const token = signToken({ id: userRow.id, role: 'customer', name: userRow.name });
      res.json({
        token,
        user: {
          id: userRow.id,
          uid: userRow.uid,
          name: userRow.name,
          mobile: userRow.mobile,
          email: userRow.email || null,
          role: userRow.role,
          business_type: userRow.businessType,
          company_name: userRow.companyName,
          gst_number: userRow.gstNumber,
          district: userRow.district,
          taluka: userRow.taluka,
          pincode: userRow.pincode,
          permissions: userRow.permissions || {},
        },
      });
    })
  );

  router.post(
    '/auth/customer/forgot-password',
    asyncHandler(async (req, res) => {
      const ip = getClientIp(req) || 'unknown';
      const email = String(req.body?.email || '').trim().toLowerCase();
      if (!checkAuthRateLimit(`cust_forgot:${ip}`, 8, 60_000)) {
        res.status(429).json({ error: 'Too many password reset requests. Please try again later.' });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }

      const userRow = (
        await db
          .select({ id: users.id, email: users.email })
          .from(users)
          .where(and(sql`LOWER(${users.email}) = ${email}`, eq(users.role, 'customer')))
          .limit(1)
      )[0];

      if (!userRow) {
        res.json({
          ok: true,
          message: 'If an account matches this email, a 6-digit password reset code has been sent.',
        });
        return;
      }

      const otpRes = await createOtpSession(email, 'password_reset');
      if (!otpRes.ok) {
        res.status(429).json({ error: otpRes.error });
        return;
      }

      res.json({
        ok: true,
        message: 'A 6-digit password reset code has been issued for your email.',
        demoResetCode: otpRes.demoOtp,
      });
    })
  );

  router.post(
    '/auth/customer/reset-password',
    asyncHandler(async (req, res) => {
      const ip = getClientIp(req) || 'unknown';
      if (!checkAuthRateLimit(`cust_reset:${ip}`, 10, 60_000)) {
        res.status(429).json({ error: 'Too many attempts. Please wait a minute.' });
        return;
      }

      const email = String(req.body?.email || '').trim().toLowerCase();
      const code = String(req.body?.code || '').trim();
      const newPassword = String(req.body?.newPassword || '');

      if (!email || code.length !== 6 || newPassword.length < 6) {
        res.status(400).json({ error: 'Valid email, 6-digit reset code, and password (6+ chars) are required.' });
        return;
      }

      const check = await verifyOtpSession(email, 'password_reset', code);
      if (!check.ok) {
        res.status(401).json({ error: check.error });
        return;
      }

      const passHash = hashPassword(newPassword);
      const updated = await db
        .update(users)
        .set({ passwordHash: passHash, updatedAt: new Date() })
        .where(and(sql`LOWER(${users.email}) = ${email}`, eq(users.role, 'customer')))
        .returning({ id: users.id, name: users.name });

      if (!updated.length) {
        res.status(404).json({ error: 'Customer account not found.' });
        return;
      }

      await logAudit({ id: updated[0].id, name: updated[0].name, role: 'customer' }, 'CUSTOMER_PASSWORD_RESET', 'user', updated[0].id, `Password reset for ${email}`, ip);
      res.json({ ok: true, message: 'Password updated successfully. You can now sign in.' });
    })
  );

  // Customer Mobile/WhatsApp OTP (Feature-flagged paid upgrade)
  router.post(
    '/auth/customer/request-otp',
    asyncHandler(async (req, res) => {
      if (!(await getMobileOtpFeatureFlag())) {
        res.status(403).json({
          error: 'Mobile SMS/WhatsApp OTP is a paid upgrade currently switched OFF. Use Email & Password or enable it in Admin Settings.',
        });
        return;
      }
      const mobile = String(req.body?.mobile || '').replace(/\D/g, '').slice(-10);
      if (mobile.length < 10) {
        res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
        return;
      }
      const otpRes = await createOtpSession(mobile, 'customer_login');
      if (!otpRes.ok) {
        res.status(429).json({ error: otpRes.error });
        return;
      }
      const existingRows = await db
        .select({
          id: users.id,
          name: users.name,
          business_type: users.businessType,
          company_name: users.companyName,
          district: users.district,
        })
        .from(users)
        .where(eq(users.mobile, mobile))
        .limit(1);

      res.json({
        ok: true,
        isRegistered: existingRows.length > 0,
        existingUser: existingRows[0] || null,
        demoOtp: otpRes.demoOtp,
      });
    })
  );

  router.post(
    '/auth/customer/verify-otp',
    asyncHandler(async (req, res) => {
      if (!(await getMobileOtpFeatureFlag())) {
        res.status(403).json({ error: 'Mobile SMS/WhatsApp OTP is currently disabled.' });
        return;
      }
      const mobile = String(req.body?.mobile || '').replace(/\D/g, '').slice(-10);
      const otp = String(req.body?.otp || '').trim();
      if (mobile.length < 10 || otp.length !== 6) {
        res.status(400).json({ error: 'Valid 10-digit mobile number and 6-digit OTP are required.' });
        return;
      }
      const check = await verifyOtpSession(mobile, 'customer_login', otp);
      if (!check.ok) {
        res.status(401).json({ error: check.error });
        return;
      }

      let userRows = await db.select().from(users).where(eq(users.mobile, mobile)).limit(1);
      let user = userRows[0];

      if (!user) {
        const {
          name = 'Valued Buyer',
          business_type = 'Trader',
          company_name = '',
          company = '',
          gst_number = '',
          district = 'Hingoli',
          taluka = 'Vasmat',
          pincode = '431512',
          qr_source = '',
        } = req.body || {};
        const finalCompany = String(company_name || company || '').trim().slice(0, 120);
        const leadSource = String(qr_source || '').trim().startsWith('QR') ? String(qr_source).trim().slice(0, 120) : 'website_form';

        const custRole = await db.select({ id: roles.id }).from(roles).where(eq(roles.name, 'customer')).limit(1);
        const insertedUsers = await db
          .insert(users)
          .values({
            uid: `otp:${mobile}`,
            roleId: custRole[0]?.id ?? null,
            name: String(name).trim().slice(0, 120),
            mobile,
            role: 'customer',
            businessType: String(business_type).trim().slice(0, 60),
            companyName: finalCompany,
            gstNumber: String(gst_number).trim().toUpperCase().slice(0, 20),
            district: String(district).trim().slice(0, 80),
            taluka: String(taluka).trim().slice(0, 80),
            pincode: String(pincode).trim().slice(0, 10),
            permissions: { crm: false, rates: false, cms: false, products: false, users: false },
          })
          .returning();

        user = insertedUsers[0];

        const insertedCustomers = await db
          .insert(customers)
          .values({
            userId: user.id,
            name: user.name,
            mobile,
            businessType: user.businessType,
            companyName: user.companyName,
            gstNumber: user.gstNumber,
            district: user.district,
            taluka: user.taluka,
            pincode: user.pincode,
          })
          .onConflictDoNothing({ target: customers.mobile })
          .returning();

        await db.insert(leads).values({
          customerId: insertedCustomers[0]?.id ?? null,
          userId: user.id,
          name: user.name,
          mobile,
          businessType: user.businessType,
          company: user.companyName,
          district: user.district,
          source: leadSource,
          status: 'New',
          notes: leadSource.startsWith('QR') ? `Registered after scanning (${leadSource})` : 'Customer registered via OTP portal',
        });
      }

      const token = signToken({
        id: user.id,
        role: (user.role as 'customer' | 'staff' | 'admin') || 'customer',
        name: user.name,
      });
      res.json({
        token,
        user: {
          id: user.id,
          uid: user.uid,
          name: user.name,
          mobile: user.mobile,
          email: user.email || null,
          role: user.role,
          business_type: user.businessType,
          company_name: user.companyName,
          gst_number: user.gstNumber,
          district: user.district,
          taluka: user.taluka,
          pincode: user.pincode,
          permissions: user.permissions || {},
        },
      });
    })
  );

  // Admin 2FA Step 1 & Staff Login
  router.post(
    '/auth/admin/step1',
    asyncHandler(async (req, res) => {
      const username = String(req.body?.username || '').trim().toLowerCase();
      const password = String(req.body?.password || '');

      if (!username || !password) {
        res.status(400).json({ error: 'Username and password are required.' });
        return;
      }

      const envPass = process.env.ADMIN_PASSWORD;
      const envUser = (process.env.ADMIN_USERNAME || 'babarao').toLowerCase();

      if (envPass && username === envUser && password === envPass) {
        let adminRows = await db.select().from(users).where(eq(users.role, 'admin')).limit(1);
        let adminRow = adminRows[0];
        if (!adminRow) {
          const adminRole = await db.select({ id: roles.id }).from(roles).where(eq(roles.name, 'admin')).limit(1);
          const inserted = await db
            .insert(users)
            .values({
              uid: `admin:${envUser}`,
              roleId: adminRole[0]?.id ?? null,
              name: 'Babarao Kadam',
              username: envUser,
              mobile: '9822558922',
              role: 'admin',
              permissions: { crm: true, rates: true, cms: true, products: true, users: true, media_upload: true },
            })
            .returning();
          adminRow = inserted[0];
        }
        const otpRes = await createOtpSession(`admin:${adminRow.username}`, 'admin_2fa');
        if (!otpRes.ok) {
          res.status(429).json({ error: otpRes.error });
          return;
        }
        res.json({ ok: true, requires2FA: true, username: adminRow.username, demoOtp: otpRes.demoOtp });
        return;
      }

      const userRows = await db
        .select()
        .from(users)
        .where(and(sql`LOWER(${users.username}) = ${username}`, or(eq(users.role, 'admin'), eq(users.role, 'staff'))))
        .limit(1);
      const userRow = userRows[0];

      if (!userRow || userRow.isActive !== 1 || !verifyPassword(password, userRow.passwordHash)) {
        res.status(401).json({ error: 'Invalid username or password.' });
        return;
      }

      if (userRow.role === 'staff') {
        const token = signToken({ id: userRow.id, role: 'staff', name: userRow.name });
        await logAudit({ id: userRow.id, name: userRow.name, role: 'staff' }, 'STAFF_LOGIN', 'user', userRow.id, 'Staff signed in', getClientIp(req));
        res.json({
          ok: true,
          requires2FA: false,
          token,
          user: {
            id: userRow.id,
            name: userRow.name,
            mobile: userRow.mobile,
            email: userRow.email || null,
            username: userRow.username,
            role: userRow.role,
            permissions: userRow.permissions || {},
          },
        });
        return;
      }

      const otpRes = await createOtpSession(`admin:${userRow.username}`, 'admin_2fa');
      if (!otpRes.ok) {
        res.status(429).json({ error: otpRes.error });
        return;
      }
      res.json({ ok: true, requires2FA: true, username: userRow.username, demoOtp: otpRes.demoOtp });
    })
  );

  router.post(
    '/auth/admin/step2',
    asyncHandler(async (req, res) => {
      const username = String(req.body?.username || '').trim().toLowerCase();
      const otp = String(req.body?.otp || '').trim();
      if (!username || otp.length !== 6) {
        res.status(400).json({ error: 'Username and 6-digit 2FA OTP are required.' });
        return;
      }
      const check = await verifyOtpSession(`admin:${username}`, 'admin_2fa', otp);
      if (!check.ok) {
        res.status(401).json({ error: check.error });
        return;
      }
      const userRows = await db
        .select()
        .from(users)
        .where(and(sql`LOWER(${users.username}) = ${username}`, eq(users.role, 'admin')))
        .limit(1);
      const userRow = userRows[0];
      if (!userRow) {
        res.status(401).json({ error: 'Admin account not found.' });
        return;
      }
      const token = signToken({ id: userRow.id, role: 'admin', name: userRow.name });
      await logAudit({ id: userRow.id, name: userRow.name, role: 'admin' }, 'ADMIN_2FA_LOGIN', 'user', userRow.id, 'Admin verified 2FA OTP', getClientIp(req));
      res.json({
        ok: true,
        token,
        user: {
          id: userRow.id,
          name: userRow.name,
          mobile: userRow.mobile,
          email: userRow.email || null,
          username: userRow.username,
          role: userRow.role,
          permissions: userRow.permissions || {},
        },
      });
    })
  );

  // ── CUSTOMER DASHBOARD & BULK ORDER ROUTES ───────────────────────────────
  router.get(
    '/customer/dashboard',
    requireAuth,
    asyncHandler(async (req, res) => {
      const uid = req.authUser!.id;
      const [savedRows, quoteRows, orderRows, alertRows, prodRows, rateRows] = await Promise.all([
        db.select().from(savedProducts).where(eq(savedProducts.userId, uid)),
        db.select().from(quotations).where(eq(quotations.userId, uid)).orderBy(desc(quotations.id)),
        db.select().from(orders).where(eq(orders.userId, uid)).orderBy(desc(orders.id)),
        db.select().from(rateAlerts).where(eq(rateAlerts.userId, uid)).orderBy(desc(rateAlerts.id)),
        db.select().from(products),
        db.select().from(rates),
      ]);

      const prodMap = new Map(prodRows.map((p) => [p.id, p]));
      const rateMap = new Map(rateRows.map((r) => [r.productId, r]));

      const saved = savedRows
        .map((sp) => {
          const p = prodMap.get(sp.productId);
          if (!p) return null;
          return serializeProduct(p, rateMap.get(p.id) || null);
        })
        .filter(Boolean);

      const formattedQuotes = quoteRows.map((q) => ({
        id: q.id,
        quote_number: q.quoteNumber,
        customer_name: q.customerName,
        customer_mobile: q.customerMobile,
        company_name: q.companyName,
        district: q.district,
        gst_number: q.gstNumber,
        product_id: q.productId,
        product_name: q.productName,
        grade: q.grade,
        quantity_kg: q.quantityKg,
        unit_rate_per_kg: q.unitRatePerKg,
        subtotal_inr: q.subtotalInr,
        gst_inr: q.gstInr,
        total_inr: q.totalInr,
        lang: q.lang,
        status: q.status,
        valid_until: q.validUntil,
        created_at: q.createdAt.toISOString(),
      }));

      const formattedOrders = orderRows.map((o) => ({
        id: o.id,
        order_number: o.orderNumber,
        product_id: o.productId,
        product_name: o.productName,
        quantity_kg: o.quantityKg,
        total_inr: o.totalInr,
        status: o.status,
        tracking_note: o.trackingNote,
        created_at: o.createdAt.toISOString(),
      }));

      const alerts = alertRows.map((a) => {
        const p = prodMap.get(a.productId);
        const r = rateMap.get(a.productId);
        return {
          id: a.id,
          product_id: a.productId,
          target_rate_quintal: a.targetRateQuintal,
          channel: a.channel,
          is_triggered: a.isTriggered,
          current_rate: r?.rateInr,
          title_mr: p?.title.mr,
          title_hi: p?.title.hi,
          title_en: p?.title.en,
          created_at: a.createdAt.toISOString(),
        };
      });

      res.json({ saved, quotations: formattedQuotes, orders: formattedOrders, alerts, profile: req.authUser });
    })
  );

  // Bulk Orders via PostgreSQL jsonb_to_recordset()
  router.post(
    '/orders/bulk',
    requireAuth,
    asyncHandler(async (req, res) => {
      const items = Array.isArray(req.body?.items) ? req.body.items : [];
      if (!items.length) {
        res.status(400).json({ error: 'Order items array is required.' });
        return;
      }

      const [prodRows, rateRows, custRows] = await Promise.all([
        db.select().from(products),
        db.select().from(rates),
        db.select({ id: customers.id }).from(customers).where(eq(customers.userId, req.authUser!.id)).limit(1),
      ]);
      const prodMap = new Map(prodRows.map((p) => [p.id, p]));
      const rateMap = new Map(rateRows.map((r) => [r.productId, r]));
      const customerId = custRows[0]?.id ?? null;
      const batchId = `BATCH-${Date.now().toString(36).toUpperCase()}`;

      const prepared = items
        .map((line: Record<string, unknown>, idx: number) => {
          const pid = Number(line.product_id);
          const qty = Math.max(100, Number(line.quantity_kg) || 500);
          const prod = prodMap.get(pid);
          const rate = rateMap.get(pid);
          if (!prod || !rate) return null;
          const perKg = rate.rateInr / unitToKgDivisor(rate.unit);
          const totalInr = Math.round(perKg * qty * 1.05);
          return {
            order_number: `MA-ORD-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}-${idx + 1}`,
            customer_id: customerId,
            user_id: req.authUser!.id,
            quotation_id: line.quotation_id ? Number(line.quotation_id) : null,
            product_id: pid,
            product_name: prod.title.en,
            quantity_kg: qty,
            total_inr: totalInr,
            status: 'Confirmed',
            tracking_note: String(line.tracking_note || `Queued for dispatch (${batchId})`),
            bulk_batch_id: batchId,
          };
        })
        .filter((x: unknown): x is NonNullable<typeof x> => Boolean(x));

      if (!prepared.length) {
        res.status(400).json({ error: 'No valid products found in bulk order payload.' });
        return;
      }

      const createdOrders = await bulkInsertOrdersViaRecordSet(prepared);
      await logAudit(
        req.authUser!,
        'ORDER_BULK_CREATE',
        'order',
        batchId,
        `Placed ${createdOrders.length} bulk order line(s) via jsonb_to_recordset`,
        getClientIp(req)
      );
      res.status(201).json({ ok: true, batchId, count: createdOrders.length, orders: createdOrders });
    })
  );

  router.post(
    '/customer/saved/:productId',
    requireAuth,
    asyncHandler(async (req, res) => {
      const uid = req.authUser!.id;
      const pid = Number(req.params.productId);
      const exists = await db
        .select()
        .from(savedProducts)
        .where(and(eq(savedProducts.userId, uid), eq(savedProducts.productId, pid)))
        .limit(1);
      if (exists.length > 0) {
        await db.delete(savedProducts).where(and(eq(savedProducts.userId, uid), eq(savedProducts.productId, pid)));
        res.json({ saved: false });
      } else {
        await db.insert(savedProducts).values({ userId: uid, productId: pid }).onConflictDoNothing();
        res.json({ saved: true });
      }
    })
  );

  router.post(
    '/customer/rate-alerts',
    requireAuth,
    asyncHandler(async (req, res) => {
      const uid = req.authUser!.id;
      const pid = Number(req.body?.product_id);
      const target = Number(req.body?.target_rate_quintal);
      const channel = req.body?.channel === 'sms' ? 'sms' : 'whatsapp';
      if (!pid || !target || target <= 0) {
        res.status(400).json({ error: 'Valid product and target rate are required.' });
        return;
      }
      const currentRows = await db.select({ rateInr: rates.rateInr }).from(rates).where(eq(rates.productId, pid)).limit(1);
      const alreadyTriggered = currentRows[0] && currentRows[0].rateInr <= target ? 1 : 0;
      const inserted = await db
        .insert(rateAlerts)
        .values({
          userId: uid,
          mobile: req.authUser!.mobile || '',
          productId: pid,
          targetRateQuintal: target,
          channel,
          isTriggered: alreadyTriggered,
        })
        .returning({ id: rateAlerts.id });
      res.status(201).json({ id: inserted[0].id, is_triggered: alreadyTriggered });
    })
  );

  router.delete(
    '/customer/rate-alerts/:id',
    requireAuth,
    asyncHandler(async (req, res) => {
      await db.delete(rateAlerts).where(and(eq(rateAlerts.id, Number(req.params.id)), eq(rateAlerts.userId, req.authUser!.id)));
      res.json({ ok: true });
    })
  );

  router.put(
    '/customer/profile',
    requireAuth,
    asyncHandler(async (req, res) => {
      const uid = req.authUser!.id;
      const { name, business_type, company_name, gst_number, district, taluka, pincode } = req.body || {};
      const existing = (await db.select().from(users).where(eq(users.id, uid)).limit(1))[0];
      if (existing) {
        await db
          .update(users)
          .set({
            name: name || existing.name,
            businessType: business_type ?? existing.businessType,
            companyName: company_name ?? existing.companyName,
            gstNumber: gst_number ?? existing.gstNumber,
            district: district ?? existing.district,
            taluka: taluka ?? existing.taluka,
            pincode: pincode ?? existing.pincode,
            updatedAt: new Date(),
          })
          .where(eq(users.id, uid));
      }
      res.json({ ok: true });
    })
  );

  // ── CRM ROUTES (ADMIN + STAFF) ───────────────────────────────────────────
  router.get(
    '/crm/leads',
    requireRole('admin', 'staff'),
    asyncHandler(async (_req, res) => {
      const [leadRows, actRows, staffRows] = await Promise.all([
        db.select().from(leads).orderBy(desc(leads.id)),
        db.select().from(crmActivities).orderBy(desc(crmActivities.id)).limit(200),
        db
          .select({ id: users.id, name: users.name, username: users.username })
          .from(users)
          .where(and(or(eq(users.role, 'admin'), eq(users.role, 'staff')), eq(users.isActive, 1))),
      ]);

      const staffMap = new Map(staffRows.map((s) => [s.id, s.name]));
      const lastActByLead = new Map<number, string>();
      for (const a of actRows) {
        if (a.leadId && !lastActByLead.has(a.leadId)) {
          lastActByLead.set(a.leadId, a.createdAt.toISOString());
        }
      }

      const serializedLeads = leadRows.map((l) =>
        serializeLead(l, l.assignedStaffId ? staffMap.get(l.assignedStaffId) || null : null, lastActByLead.get(l.id) || null)
      );
      const serializedActs = actRows.map((a) => ({
        id: a.id,
        lead_id: a.leadId,
        actor_name: a.actorName,
        activity_type: a.activityType,
        summary: a.summary,
        created_at: a.createdAt.toISOString(),
      }));

      res.json({ leads: serializedLeads, activities: serializedActs, staff: staffRows });
    })
  );

  router.post(
    '/crm/leads',
    requireRole('admin', 'staff'),
    asyncHandler(async (req, res) => {
      const {
        name,
        mobile,
        email = '',
        business_type = 'Trader',
        company = '',
        district = 'Hingoli',
        source = 'phone_call',
        product_interest = '',
        quantity_kg = 500,
        estimated_value_inr = 80000,
        tags = '',
        follow_up_date = '',
        notes = '',
      } = req.body || {};
      if (!name || !mobile) {
        res.status(400).json({ error: 'Name and mobile are required.' });
        return;
      }
      const cleanSrc = ['website_form', 'whatsapp', 'quotation', 'phone_call'].includes(source) ? source : 'phone_call';
      const inserted = await db
        .insert(leads)
        .values({
          name: String(name).trim(),
          mobile: String(mobile).trim(),
          email: String(email).trim(),
          businessType: String(business_type),
          company: String(company),
          district: String(district),
          source: cleanSrc,
          status: 'New',
          productInterest: String(product_interest),
          quantityKg: Number(quantity_kg) || 500,
          estimatedValueInr: Number(estimated_value_inr) || 0,
          assignedStaffId: req.authUser!.id,
          tags: String(tags),
          followUpDate: String(follow_up_date),
          notes: String(notes),
        })
        .returning({ id: leads.id });
      const lid = inserted[0].id;
      await db.insert(crmActivities).values({
        leadId: lid,
        userId: req.authUser!.id,
        actorName: req.authUser!.name,
        activityType: cleanSrc === 'phone_call' ? 'call' : 'note',
        summary: `Manual lead logged (${cleanSrc}): ${notes || product_interest}`,
      });
      await logAudit(req.authUser!, 'CRM_LEAD_CREATE', 'crm_lead', lid, `Added lead ${name}`, getClientIp(req));
      res.status(201).json({ id: lid });
    })
  );

  router.patch(
    '/crm/leads/:id',
    requireRole('admin', 'staff'),
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const existingRows = await db.select().from(leads).where(eq(leads.id, id)).limit(1);
      const existing = existingRows[0];
      if (!existing) {
        res.status(404).json({ error: 'Lead not found' });
        return;
      }
      const { stage, status, tags, follow_up_date, assigned_staff_id, notes } = req.body || {};
      const validStages = ['New', 'Contacted', 'Quotation Sent', 'Negotiation', 'Won', 'Lost'];
      const candidateStage = stage || status;
      const nextStage = candidateStage && validStages.includes(candidateStage) ? candidateStage : existing.status;

      await db
        .update(leads)
        .set({
          status: nextStage,
          tags: tags ?? existing.tags,
          followUpDate: follow_up_date ?? existing.followUpDate,
          assignedStaffId: assigned_staff_id !== undefined ? Number(assigned_staff_id) || null : existing.assignedStaffId,
          notes: notes ?? existing.notes,
          updatedAt: new Date(),
        })
        .where(eq(leads.id, id));

      if (candidateStage && candidateStage !== existing.status) {
        await db.insert(crmActivities).values({
          leadId: id,
          userId: req.authUser!.id,
          actorName: req.authUser!.name,
          activityType: 'status_change',
          summary: `Stage moved from ${existing.status} → ${nextStage}`,
        });
      }
      await logAudit(req.authUser!, 'CRM_LEAD_UPDATE', 'crm_lead', id, `Updated lead stage=${nextStage}`, getClientIp(req));
      res.json({ ok: true });
    })
  );

  router.post(
    '/crm/leads/:id/activities',
    requireRole('admin', 'staff'),
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const { activity_type = 'note', summary } = req.body || {};
      if (!summary) {
        res.status(400).json({ error: 'Activity summary is required.' });
        return;
      }
      const type = ['note', 'call', 'whatsapp', 'quote', 'status_change'].includes(activity_type) ? activity_type : 'note';
      await db.insert(crmActivities).values({
        leadId: id,
        userId: req.authUser!.id,
        actorName: req.authUser!.name,
        activityType: type,
        summary: String(summary).trim(),
      });
      await db.update(leads).set({ updatedAt: new Date() }).where(eq(leads.id, id));
      res.status(201).json({ ok: true });
    })
  );

  router.post(
    '/crm/broadcast',
    requireRole('admin', 'staff'),
    asyncHandler(async (req, res) => {
      const { segment = 'All', channel = 'whatsapp', message } = req.body || {};
      if (!message || String(message).trim().length < 5) {
        res.status(400).json({ error: 'Broadcast message cannot be empty.' });
        return;
      }
      const recipients =
        segment === 'All'
          ? await db.select({ id: leads.id }).from(leads)
          : await db
              .select({ id: leads.id })
              .from(leads)
              .where(or(ilike(leads.tags, `%${segment}%`), ilike(leads.district, `%${segment}%`), ilike(leads.businessType, `%${segment}%`)));

      await db.insert(crmActivities).values({
        leadId: null,
        userId: req.authUser!.id,
        actorName: req.authUser!.name,
        activityType: 'broadcast',
        summary: `[${String(channel).toUpperCase()} Broadcast to ${recipients.length} (${segment})]: ${String(message).slice(0, 220)}`,
      });
      await logAudit(req.authUser!, 'CRM_BROADCAST', 'crm_broadcast', segment, `Sent to ${recipients.length} contacts via ${channel}`, getClientIp(req));
      res.json({ ok: true, recipientCount: recipients.length });
    })
  );

  router.get(
    '/crm/reports',
    requireRole('admin', 'staff'),
    asyncHandler(async (_req, res) => {
      const [stageRows, distRows, topRows] = await Promise.all([
        pool.query(`SELECT status as stage, COUNT(*)::int as count, COALESCE(SUM(estimated_value_inr), 0) as value FROM leads GROUP BY status`),
        pool.query(`SELECT district, COUNT(*)::int as count, COALESCE(SUM(quantity_kg), 0)::int as total_kg, COALESCE(SUM(estimated_value_inr), 0) as value FROM leads GROUP BY district ORDER BY count DESC`),
        db
          .select({
            name: leads.name,
            company: leads.company,
            district: leads.district,
            quantity_kg: leads.quantityKg,
            estimated_value_inr: leads.estimatedValueInr,
            stage: leads.status,
          })
          .from(leads)
          .orderBy(desc(leads.estimatedValueInr))
          .limit(6),
      ]);
      const stageCounts = stageRows.rows as Array<{ stage: string; count: number; value: number }>;
      const totalLeads = stageCounts.reduce((acc, s) => acc + Number(s.count), 0);
      const wonLeads = Number(stageCounts.find((s) => s.stage === 'Won')?.count || 0);
      const conversionRate = totalLeads > 0 ? Math.round((wonLeads / totalLeads) * 1000) / 10 : 0;
      const totalVolumeKg = (distRows.rows as Array<{ total_kg: number }>).reduce((acc, d) => acc + Number(d.total_kg || 0), 0);
      res.json({
        stageCounts,
        byDistrict: distRows.rows,
        topBuyers: topRows,
        conversionRate,
        totalLeads,
        wonLeads,
        totalVolumeKg,
      });
    })
  );

  router.get(
    '/crm/orders-quotes',
    requireRole('admin', 'staff'),
    asyncHandler(async (_req, res) => {
      const [quoteRows, orderRows] = await Promise.all([
        db.select().from(quotations).orderBy(desc(quotations.id)),
        db.select().from(orders).orderBy(desc(orders.id)),
      ]);
      res.json({
        quotations: quoteRows.map((q) => ({
          id: q.id,
          quote_number: q.quoteNumber,
          customer_name: q.customerName,
          customer_mobile: q.customerMobile,
          company_name: q.companyName,
          district: q.district,
          gst_number: q.gstNumber,
          product_id: q.productId,
          product_name: q.productName,
          grade: q.grade,
          quantity_kg: q.quantityKg,
          unit_rate_per_kg: q.unitRatePerKg,
          subtotal_inr: q.subtotalInr,
          gst_inr: q.gstInr,
          total_inr: q.totalInr,
          lang: q.lang,
          status: q.status,
          valid_until: q.validUntil,
          created_at: q.createdAt.toISOString(),
        })),
        orders: orderRows.map((o) => ({
          id: o.id,
          order_number: o.orderNumber,
          product_id: o.productId,
          product_name: o.productName,
          quantity_kg: o.quantityKg,
          total_inr: o.totalInr,
          status: o.status,
          tracking_note: o.trackingNote,
          created_at: o.createdAt.toISOString(),
        })),
      });
    })
  );

  router.patch(
    '/crm/orders/:id',
    requireRole('admin', 'staff'),
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const { status, tracking_note } = req.body || {};
      const valid = ['Pending', 'Confirmed', 'Dispatched', 'Delivered'];
      if (status && !valid.includes(status)) {
        res.status(400).json({ error: 'Invalid order status' });
        return;
      }
      const cur = (await db.select().from(orders).where(eq(orders.id, id)).limit(1))[0];
      if (cur) {
        await db
          .update(orders)
          .set({
            status: status ?? cur.status,
            trackingNote: tracking_note ?? cur.trackingNote,
          })
          .where(eq(orders.id, id));
      }
      await logAudit(req.authUser!, 'ORDER_STATUS_UPDATE', 'order', id, `Status=${status || 'unchanged'}`, getClientIp(req));
      res.json({ ok: true });
    })
  );

  // ── ADMIN-ONLY MANAGEMENT ROUTES ─────────────────────────────────────────
  router.get(
    '/admin/overview',
    requireRole('admin'),
    asyncHandler(async (_req, res) => {
      const [todayLeadsRes, totalCustRes, pendingQuotesRes, totalOrdersRes, topProdsRes, auditRows] = await Promise.all([
        pool.query(`SELECT COUNT(*)::int as c FROM leads WHERE created_at::date = CURRENT_DATE`),
        db.select({ c: sql<number>`count(*)::int` }).from(users).where(eq(users.role, 'customer')),
        pool.query(`SELECT COUNT(*)::int as c FROM quotations WHERE status IN ('Requested', 'Sent')`),
        db.select({ c: sql<number>`count(*)::int` }).from(orders),
        pool.query(
          `SELECT p.id, p.title->>'en' as title_en, p.title->>'mr' as title_mr, p.variety, r.rate_inr, COUNT(q.id)::int as quote_count
           FROM products p
           LEFT JOIN rates r ON r.product_id = p.id
           LEFT JOIN quotations q ON q.product_id = p.id
           GROUP BY p.id, r.rate_inr ORDER BY quote_count DESC, p.sort_order ASC LIMIT 5`
        ),
        db.select().from(auditLog).orderBy(desc(auditLog.id)).limit(50),
      ]);

      res.json({
        todayLeads: todayLeadsRes.rows[0]?.c || 0,
        totalCustomers: totalCustRes[0]?.c || 0,
        pendingQuotes: pendingQuotesRes.rows[0]?.c || 0,
        totalOrders: totalOrdersRes[0]?.c || 0,
        topProducts: topProdsRes.rows,
        auditLogs: auditRows.map((a) => ({
          id: a.id,
          actor_name: a.actorName,
          actor_role: a.actorRole,
          action: a.action,
          entity_type: a.entityType,
          summary: a.details || a.entityId,
          created_at: a.createdAt.toISOString(),
        })),
        schemaSql: SCHEMA_SQL_SUMMARY,
      });
    })
  );

  // Single Rate Update (instant publish or scheduled) -> PostgreSQL NOTIFY live_rate_changes
  router.put(
    '/admin/rates/:productId',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const productId = Number(req.params.productId);
      const { rate_inr, grade, min_order_kg, scheduled_rate_inr, scheduled_at } = req.body || {};
      const existingRows = await db.select().from(rates).where(eq(rates.productId, productId)).limit(1);
      const existing = existingRows[0];
      if (!existing) {
        res.status(404).json({ error: 'Rate record not found' });
        return;
      }

      if (scheduled_rate_inr && scheduled_at) {
        await db
          .update(rates)
          .set({
            scheduledRateInr: Number(scheduled_rate_inr),
            scheduledAt: new Date(String(scheduled_at)),
          })
          .where(eq(rates.productId, productId));
        await logAudit(req.authUser!, 'RATE_SCHEDULED', 'live_rate', productId, `Scheduled ₹${scheduled_rate_inr} at ${scheduled_at}`, getClientIp(req));
        res.json({ ok: true, scheduled: true });
        return;
      }

      const newRate = Number(rate_inr);
      if (!newRate || newRate <= 0) {
        res.status(400).json({ error: 'Valid rate_inr is required.' });
        return;
      }
      const prevRate = existing.rateInr;
      await db
        .update(rates)
        .set({
          prevRateInr: prevRate,
          rateInr: newRate,
          grade: grade ?? existing.grade,
          minOrderKg: min_order_kg ? Number(min_order_kg) : existing.minOrderKg,
          scheduledRateInr: null,
          scheduledAt: null,
          updatedAt: new Date(),
          updatedBy: req.authUser!.name,
        })
        .where(eq(rates.productId, productId));

      const today = new Date().toISOString().slice(0, 10);
      const todayHist = await db
        .select({ id: rateHistory.id })
        .from(rateHistory)
        .where(and(eq(rateHistory.productId, productId), eq(rateHistory.recordedDate, today)))
        .limit(1);

      if (todayHist[0]) {
        await db
          .update(rateHistory)
          .set({ rateInr: newRate, recordedAt: new Date() })
          .where(eq(rateHistory.id, todayHist[0].id));
      } else {
        await db.insert(rateHistory).values({ productId, rateInr: newRate, recordedDate: today });
      }

      const triggeredAlerts = await checkAndTriggerAlerts(productId, newRate);
      await logAudit(req.authUser!, 'RATE_PUBLISH', 'live_rate', productId, `₹${prevRate} → ₹${newRate}/qtl (${triggeredAlerts} alerts triggered)`, getClientIp(req));
      invalidateBootstrapCache();
      rebuildSearchIndex();
      const snapshot = await formatLiveRates();
      broadcast('rate:updated', { productId, ...snapshot });
      void notifyLiveRateChange({ type: 'single', productId, rateInr: newRate });
      res.json({ ok: true, triggeredAlerts, ...snapshot });
    })
  );

  // Bulk Rate Update using PostgreSQL jsonb_to_recordset() + LISTEN/NOTIFY
  const handleBulkRatesUpdate = asyncHandler(async (req, res) => {
    const updates = Array.isArray(req.body?.updates) ? (req.body.updates as Array<{ product_id: number; rate_inr: number }>) : [];
    if (!updates.length) {
      res.status(400).json({ error: 'Updates array is required.' });
      return;
    }
    const updatedCount = await bulkUpdateRatesViaRecordSet(updates, req.authUser!.name);
    await logAudit(req.authUser!, 'RATE_BULK_PUBLISH', 'live_rate', 'bulk', `Updated ${updatedCount} rates via jsonb_to_recordset`, getClientIp(req));
    invalidateBootstrapCache();
    rebuildSearchIndex();
    const snapshot = await formatLiveRates();
    broadcast('rates:bulk_updated', snapshot);
    void notifyLiveRateChange({ type: 'bulk', count: updatedCount });
    res.json({ ok: true, updatedCount, ...snapshot });
  });
  router.put('/admin/rates-bulk', requireRole('admin'), handleBulkRatesUpdate);
  router.patch('/admin/rates/bulk', requireRole('admin'), handleBulkRatesUpdate);

  // Product Management
  router.get(
    '/admin/products',
    requireRole('admin'),
    asyncHandler(async (_req, res) => {
      const [prodRows, rateRows] = await Promise.all([
        db.select().from(products).orderBy(asc(products.sortOrder), desc(products.id)),
        db.select().from(rates),
      ]);
      const rateMap = new Map(rateRows.map((r) => [r.productId, r]));
      res.json({
        products: prodRows.map((p) => serializeProduct(p, rateMap.get(p.id) || null)),
      });
    })
  );

  router.post(
    '/admin/products',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const b = req.body || {};
      const status: 'draft' | 'published' = b.status === 'draft' ? 'draft' : 'published';
      const titleEn = String(b.title_en || b.title?.en || '').trim();
      const titleMr = String(b.title_mr || b.title?.mr || '').trim();
      const titleHi = String(b.title_hi || b.title?.hi || '').trim();
      const category = String(b.category || '').trim();
      const variety = String(b.variety || '').trim();
      const initRate = Number(b.rate_inr);
      const mainImageUrl = String(b.image_url || '').trim();

      if (status === 'published') {
        if (!titleEn || !titleMr) {
          res.status(400).json({ error: 'Cannot publish: both English and Marathi product titles are required.' });
          return;
        }
        if (!category) {
          res.status(400).json({ error: 'Cannot publish: product category is required.' });
          return;
        }
        if (!Number.isFinite(initRate) || initRate <= 0) {
          res.status(400).json({ error: 'Cannot publish: valid positive rate/price is required.' });
          return;
        }
        if (!mainImageUrl || !mainImageUrl.startsWith('/')) {
          res.status(400).json({ error: 'Cannot publish: at least 1 main product image is required.' });
          return;
        }
      } else if (!titleEn && !titleMr) {
        res.status(400).json({ error: 'Enter at least an English or Marathi title to save a draft.' });
        return;
      }

      const baseSlug =
        String(b.slug || titleEn || titleMr || 'turmeric-product')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 72) || `turmeric-${Date.now().toString(36)}`;
      let finalSlug = baseSlug;
      const slugCollision = await db.select({ id: products.id }).from(products).where(eq(products.slug, finalSlug)).limit(1);
      if (slugCollision.length > 0) {
        finalSlug = `${baseSlug}-${crypto.randomInt(100, 999)}`;
      }

      const varPrefix = (variety || category || 'TRM').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 3) || 'TRM';
      const productCode = String(b.product_code || '').trim() || `MA-${varPrefix}-${crypto.randomInt(100, 999)}`;

      const galleryInput = Array.isArray(b.gallery_images) ? b.gallery_images.slice(0, 8) : [];
      const normalizedGallery: ProductGalleryPhotoJson[] = galleryInput
        .filter((item: unknown) => {
          if (typeof item === 'string') return item.startsWith('/');
          return item && typeof item === 'object' && typeof (item as { url?: string }).url === 'string' && (item as { url: string }).url.startsWith('/');
        })
        .map((item: unknown) => {
          if (typeof item === 'string') return { url: item };
          const obj = item as Record<string, unknown>;
          return {
            url: String(obj.url),
            title_mr: String(obj.title_mr || ''),
            title_hi: String(obj.title_hi || ''),
            title_en: String(obj.title_en || ''),
            alt_mr: String(obj.alt_mr || ''),
            alt_hi: String(obj.alt_hi || ''),
            alt_en: String(obj.alt_en || ''),
          };
        });

      const isVisible = typeof b.is_visible === 'number' ? (b.is_visible ? 1 : 0) : b.is_visible === false ? 0 : 1;
      const isFeatured = b.is_featured ? 1 : 0;
      const scheduledPublishAt = b.scheduled_publish_at ? new Date(String(b.scheduled_publish_at)) : null;
      const validUnit = ['Quintal', 'Kg', 'Tonne'].includes(String(b.unit)) ? String(b.unit) : 'Quintal';
      const minOrderKg = Math.max(1, Number(b.min_order_kg) || 100);
      const validStock = ['In Stock', 'Limited Stock', 'Seasonal Pre-Order', 'Out of Stock'].includes(String(b.stock_status))
        ? String(b.stock_status)
        : 'In Stock';

      const finalTitle: LocalizedText = {
        mr: titleMr || titleEn,
        hi: titleHi || titleEn || titleMr,
        en: titleEn || titleMr,
      };
      const finalShortDesc: LocalizedText = {
        mr: String(b.short_desc_mr || ''),
        hi: String(b.short_desc_hi || ''),
        en: String(b.short_desc_en || ''),
      };
      const finalDesc: LocalizedText = {
        mr: String(b.desc_mr || finalShortDesc.mr || finalTitle.mr),
        hi: String(b.desc_hi || finalShortDesc.hi || finalTitle.hi),
        en: String(b.desc_en || finalShortDesc.en || finalTitle.en),
      };
      const finalGrade: LocalizedText = {
        mr: String(b.grade_mr || 'A1 पॉलिश'),
        hi: String(b.grade_hi || 'A1 पॉलिश'),
        en: String(b.grade_en || 'A1 Polished'),
      };
      const finalPackaging: LocalizedText = {
        mr: String(b.packaging_mr || '५० किलो बारदान'),
        hi: String(b.packaging_hi || '50 किलो बैग'),
        en: String(b.packaging_en || '50 kg PP / Jute Bag'),
      };
      const finalSeoTitle: LocalizedText = {
        mr: String(b.seo_title_mr || finalTitle.mr),
        hi: String(b.seo_title_hi || finalTitle.hi),
        en: String(b.seo_title_en || finalTitle.en),
      };
      const finalSeoDesc: LocalizedText = {
        mr: String(b.seo_desc_mr || finalShortDesc.mr || ''),
        hi: String(b.seo_desc_hi || finalShortDesc.hi || ''),
        en: String(b.seo_desc_en || finalShortDesc.en || ''),
      };
      const finalSeoKeywords: LocalizedText = {
        mr: String(b.seo_keywords_mr || ''),
        hi: String(b.seo_keywords_hi || ''),
        en: String(b.seo_keywords_en || ''),
      };

      const inserted = await db
        .insert(products)
        .values({
          slug: finalSlug,
          productCode,
          category: category || 'Polished Fingers',
          variety: variety || category || 'Waigaon',
          curcuminPct: String(b.curcumin_pct || '5.0%'),
          moisturePct: String(b.moisture_pct || '8.5%'),
          origin: String(b.origin || 'Hingoli, Maharashtra'),
          imageUrl: mainImageUrl || '/assets/aistudio/product-fingers_9fa6cfd9.png',
          galleryImages: normalizedGallery,
          videoUrl: String(b.video_url || ''),
          stockStatus: validStock,
          status,
          isVisible,
          isFeatured,
          scheduledPublishAt,
          sortOrder: Number(b.sort_order) || 0,
          title: finalTitle,
          shortDesc: finalShortDesc,
          description: finalDesc,
          grade: finalGrade,
          packaging: finalPackaging,
          seoTitle: finalSeoTitle,
          seoDesc: finalSeoDesc,
          seoKeywords: finalSeoKeywords,
        })
        .returning();

      const created = inserted[0];
      await syncProductImagesRelation(created.id, created.imageUrl, normalizedGallery);

      const rateVal = Number.isFinite(initRate) && initRate > 0 ? initRate : 0;
      await db.insert(rates).values({
        productId: created.id,
        grade: finalGrade.en,
        unit: validUnit,
        rateInr: rateVal,
        prevRateInr: rateVal,
        minOrderKg,
        updatedBy: req.authUser!.name,
      });

      if (rateVal > 0) {
        await db.insert(rateHistory).values({
          productId: created.id,
          rateInr: rateVal,
          recordedDate: new Date().toISOString().slice(0, 10),
        });
      }

      await db
        .insert(qrCodes)
        .values({
          code: created.slug,
          qrType: 'product',
          productId: created.id,
          title: created.title,
          targetUrl: `/products/${created.slug}`,
          frameText: { mr: 'आजचा दर व तपशील पहा', hi: 'आज का भाव व विवरण देखें', en: "Scan for Today's Rate" },
          fgColor: '#2E7D32',
          accentColor: '#F4C430',
          includeLogo: true,
          createdBy: req.authUser!.name,
        })
        .onConflictDoNothing({ target: qrCodes.code });

      const uploadedMedia = Array.isArray(b.uploaded_media_urls)
        ? (b.uploaded_media_urls as string[])
        : [mainImageUrl, ...normalizedGallery.map((g) => g.url)].filter(Boolean);
      await logAudit(
        req.authUser!,
        'PRODUCT_CREATE',
        'product',
        created.id,
        `Created [${status.toUpperCase()}${isFeatured ? '·FEATURED' : ''}] ${productCode} "${titleEn || titleMr}" (${uploadedMedia.length} image(s))`,
        getClientIp(req)
      );
      invalidateBootstrapCache();
      rebuildSearchIndex();
      broadcast('product:updated', { productId: created.id });
      if (status === 'published' && rateVal > 0) {
        const snap = await formatLiveRates(false);
        broadcast('rates:bulk_updated', snap);
        void notifyLiveRateChange({ type: 'product_created', productId: created.id, rateInr: rateVal });
      }
      res.status(201).json({ id: created.id, slug: finalSlug, product_code: productCode, status, product: serializeProduct(created) });
    })
  );

  router.patch(
    '/admin/products/:id/title',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const { title_mr, title_hi, title_en } = req.body || {};
      const existing = (await db.select().from(products).where(eq(products.id, id)).limit(1))[0];
      if (!existing) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      await db
        .update(products)
        .set({
          title: {
            mr: title_mr ?? existing.title.mr,
            hi: title_hi ?? existing.title.hi,
            en: title_en ?? existing.title.en,
          },
          updatedAt: new Date(),
        })
        .where(eq(products.id, id));
      await logAudit(req.authUser!, 'PRODUCT_TITLE_EDIT', 'product', id, 'Updated titles independently', getClientIp(req));
      invalidateBootstrapCache();
      rebuildSearchIndex();
      broadcast('product:updated', { productId: id });
      res.json({ ok: true });
    })
  );

  router.patch(
    '/admin/products/:id/image',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const { image_url, video_url } = req.body || {};
      if (image_url && !String(image_url).startsWith('/')) {
        res.status(400).json({ error: 'Image URL must be a valid local path.' });
        return;
      }
      const existing = (await db.select().from(products).where(eq(products.id, id)).limit(1))[0];
      if (!existing) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      await db
        .update(products)
        .set({
          imageUrl: image_url ?? existing.imageUrl,
          videoUrl: video_url ?? existing.videoUrl,
          updatedAt: new Date(),
        })
        .where(eq(products.id, id));
      await syncProductImagesRelation(id, image_url ?? existing.imageUrl, existing.galleryImages || []);
      await logAudit(req.authUser!, 'PRODUCT_MEDIA_EDIT', 'product', id, 'Updated media independently', getClientIp(req));
      invalidateBootstrapCache();
      rebuildSearchIndex();
      broadcast('product:updated', { productId: id });
      res.json({ ok: true });
    })
  );

  router.patch(
    '/admin/products/:id',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const b = req.body || {};
      const existing = (await db.select().from(products).where(eq(products.id, id)).limit(1))[0];
      if (!existing) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }

      const nextStatus = b.status === 'draft' || b.status === 'published' ? b.status : existing.status;
      if (nextStatus === 'published') {
        const checkTitleEn = String(b.title_en ?? existing.title.en ?? '').trim();
        const checkTitleMr = String(b.title_mr ?? existing.title.mr ?? '').trim();
        const checkCat = String(b.category ?? existing.category ?? '').trim();
        const checkImg = String(b.image_url ?? existing.imageUrl ?? '').trim();
        const curRate = (await db.select({ rateInr: rates.rateInr }).from(rates).where(eq(rates.productId, id)).limit(1))[0];
        const checkRate = b.rate_inr !== undefined ? Number(b.rate_inr) : Number(curRate?.rateInr || 0);
        if (!checkTitleEn || !checkTitleMr || !checkCat || !checkImg || !Number.isFinite(checkRate) || checkRate <= 0) {
          res.status(400).json({ error: 'To publish, product needs English & Marathi titles, category, positive price, and main image.' });
          return;
        }
      }

      await db
        .update(products)
        .set({
          productCode: b.product_code ?? existing.productCode,
          category: b.category ?? existing.category,
          variety: b.variety ?? existing.variety,
          curcuminPct: b.curcumin_pct ?? existing.curcuminPct,
          moisturePct: b.moisture_pct ?? existing.moisturePct,
          origin: b.origin ?? existing.origin,
          imageUrl: b.image_url && String(b.image_url).startsWith('/') ? String(b.image_url) : existing.imageUrl,
          videoUrl: b.video_url ?? existing.videoUrl,
          stockStatus: b.stock_status ?? existing.stockStatus,
          status: nextStatus,
          isVisible: typeof b.is_visible === 'number' ? b.is_visible : existing.isVisible,
          isFeatured: typeof b.is_featured === 'number' ? b.is_featured : existing.isFeatured,
          scheduledPublishAt:
            b.scheduled_publish_at !== undefined
              ? b.scheduled_publish_at
                ? new Date(String(b.scheduled_publish_at))
                : null
              : existing.scheduledPublishAt,
          title: {
            mr: b.title_mr ?? existing.title.mr,
            hi: b.title_hi ?? existing.title.hi,
            en: b.title_en ?? existing.title.en,
          },
          shortDesc: {
            mr: b.short_desc_mr ?? existing.shortDesc.mr,
            hi: b.short_desc_hi ?? existing.shortDesc.hi,
            en: b.short_desc_en ?? existing.shortDesc.en,
          },
          description: {
            mr: b.desc_mr ?? existing.description.mr,
            hi: b.desc_hi ?? existing.description.hi,
            en: b.desc_en ?? existing.description.en,
          },
          grade: {
            mr: b.grade_mr ?? existing.grade.mr,
            hi: b.grade_hi ?? existing.grade.hi,
            en: b.grade_en ?? existing.grade.en,
          },
          packaging: {
            mr: b.packaging_mr ?? existing.packaging.mr,
            hi: b.packaging_hi ?? existing.packaging.hi,
            en: b.packaging_en ?? existing.packaging.en,
          },
          seoTitle: {
            mr: b.seo_title_mr ?? existing.seoTitle.mr,
            hi: b.seo_title_hi ?? existing.seoTitle.hi,
            en: b.seo_title_en ?? existing.seoTitle.en,
          },
          seoDesc: {
            mr: b.seo_desc_mr ?? existing.seoDesc.mr,
            hi: b.seo_desc_hi ?? existing.seoDesc.hi,
            en: b.seo_desc_en ?? existing.seoDesc.en,
          },
          seoKeywords: {
            mr: b.seo_keywords_mr ?? existing.seoKeywords.mr,
            hi: b.seo_keywords_hi ?? existing.seoKeywords.hi,
            en: b.seo_keywords_en ?? existing.seoKeywords.en,
          },
          updatedAt: new Date(),
        })
        .where(eq(products.id, id));

      if (b.rate_inr !== undefined || b.unit !== undefined || b.min_order_kg !== undefined) {
        const curRate = (await db.select().from(rates).where(eq(rates.productId, id)).limit(1))[0];
        if (curRate) {
          await db
            .update(rates)
            .set({
              rateInr: b.rate_inr !== undefined ? Number(b.rate_inr) : curRate.rateInr,
              unit: ['Quintal', 'Kg', 'Tonne'].includes(String(b.unit)) ? String(b.unit) : curRate.unit,
              minOrderKg: b.min_order_kg !== undefined ? Number(b.min_order_kg) : curRate.minOrderKg,
              updatedAt: new Date(),
            })
            .where(eq(rates.productId, id));
        }
      }

      await logAudit(req.authUser!, 'PRODUCT_META_EDIT', 'product', id, `Updated product details/status (${nextStatus})`, getClientIp(req));
      invalidateBootstrapCache();
      rebuildSearchIndex();
      broadcast('product:updated', { productId: id });
      res.json({ ok: true });
    })
  );

  router.delete(
    '/admin/products/:id',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      await db.delete(products).where(eq(products.id, id));
      await logAudit(req.authUser!, 'PRODUCT_DELETE', 'product', id, 'Deleted product', getClientIp(req));
      invalidateBootstrapCache();
      rebuildSearchIndex();
      broadcast('product:updated', { productId: id });
      res.json({ ok: true });
    })
  );

  router.patch(
    '/admin/products/:id/gallery',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const { gallery_images, cover_url } = req.body || {};
      const list = Array.isArray(gallery_images) ? gallery_images : [];
      const safeCover = cover_url && String(cover_url).startsWith('/') ? String(cover_url) : undefined;
      const existing = (await db.select().from(products).where(eq(products.id, id)).limit(1))[0];
      if (!existing) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      const nextCover = safeCover || existing.imageUrl;
      await db
        .update(products)
        .set({ galleryImages: list, imageUrl: nextCover, updatedAt: new Date() })
        .where(eq(products.id, id));
      await syncProductImagesRelation(id, nextCover, list);
      await logAudit(req.authUser!, 'PRODUCT_GALLERY_EDIT', 'product', id, `Updated ${list.length} gallery photo(s)`, getClientIp(req));
      invalidateBootstrapCache();
      rebuildSearchIndex();
      broadcast('product:updated', { productId: id });
      res.json({ ok: true });
    })
  );

  // Legacy quick upload
  router.post(
    '/admin/upload',
    canUploadMedia,
    asyncHandler(async (req, res) => {
      const { dataUrl, filename = 'turmeric-photo.webp' } = req.body || {};
      if (!dataUrl || typeof dataUrl !== 'string') {
        res.status(400).json({ error: 'Image dataUrl is required.' });
        return;
      }
      const valid = validateMediaDataUrl(dataUrl);
      if (!valid.ok) {
        res.status(400).json({ error: valid.error });
        return;
      }
      const seoName = slugifySeoFilename(String(filename), valid.ext);
      const outUrl = writeConfinedUpload(seoName, valid.buffer);
      await db.insert(mediaLibrary).values({
        filename: seoName,
        category: 'Premium Products',
        tags: 'turmeric, upload',
        url: outUrl,
        thumbUrl: outUrl,
        mediumUrl: outUrl,
        largeUrl: outUrl,
        mimeType: valid.mime,
        fileSize: valid.buffer.length,
        title: { mr: '', hi: '', en: path.basename(filename) },
        uploadedBy: req.authUser!.name,
      });
      await logAudit(req.authUser!, 'MEDIA_UPLOAD', 'media_library', seoName, `Uploaded ${valid.buffer.length} bytes`, getClientIp(req));
      res.status(201).json({ url: outUrl });
    })
  );

  // ── SECTION 15: ADMIN MEDIA LIBRARY ──────────────────────────────────────
  router.get(
    '/admin/media',
    canUploadMedia,
    asyncHandler(async (req, res) => {
      const showTrash = req.query.trash === '1' || req.query.trash === 'true';
      const q = String(req.query.q || '').trim().toLowerCase();
      const cat = String(req.query.category || 'All');

      const [rows, trashCountRows] = await Promise.all([
        showTrash
          ? db.select().from(mediaLibrary).where(isNotNull(mediaLibrary.deletedAt)).orderBy(desc(mediaLibrary.deletedAt), desc(mediaLibrary.id))
          : db.select().from(mediaLibrary).where(isNull(mediaLibrary.deletedAt)).orderBy(desc(mediaLibrary.id)),
        db.select({ c: sql<number>`count(*)::int` }).from(mediaLibrary).where(isNotNull(mediaLibrary.deletedAt)),
      ]);

      const filtered = rows
        .map(serializeMediaItem)
        .filter((m) => {
          if (cat && cat !== 'All' && m.category !== cat) return false;
          if (!q) return true;
          const hay = `${m.filename} ${m.category} ${m.tags} ${m.title_mr} ${m.title_hi} ${m.title_en} ${m.alt_mr} ${m.alt_hi} ${m.alt_en}`.toLowerCase();
          return hay.includes(q);
        });

      const items = await Promise.all(
        filtered.map(async (m) => ({
          ...m,
          usedIn: await findMediaUsages(m.url),
        }))
      );

      res.json({ items, trashCount: trashCountRows[0]?.c || 0 });
    })
  );

  router.post(
    '/admin/media/upload',
    canUploadMedia,
    asyncHandler(async (req, res) => {
      const b = req.body || {};
      if (!b.dataUrl || typeof b.dataUrl !== 'string') {
        res.status(400).json({ error: 'Media dataUrl is required.' });
        return;
      }
      const valid = validateMediaDataUrl(b.dataUrl);
      if (!valid.ok) {
        res.status(400).json({ error: valid.error });
        return;
      }

      const seoInput = String(b.seoFilename || b.title_en || b.filename || 'mauli-agro-turmeric');
      const seoName = slugifySeoFilename(seoInput, valid.ext);
      const mainUrl = writeConfinedUpload(seoName, valid.buffer);

      let thumbUrl = mainUrl;
      let mediumUrl = mainUrl;
      let largeUrl = mainUrl;
      if (typeof b.thumbDataUrl === 'string' && b.thumbDataUrl.startsWith('data:image/')) {
        const vt = validateMediaDataUrl(b.thumbDataUrl);
        if (vt.ok) thumbUrl = writeConfinedUpload(`thumb-${seoName}`, vt.buffer);
      }
      if (typeof b.mediumDataUrl === 'string' && b.mediumDataUrl.startsWith('data:image/')) {
        const vm = validateMediaDataUrl(b.mediumDataUrl);
        if (vm.ok) mediumUrl = writeConfinedUpload(`med-${seoName}`, vm.buffer);
      }
      if (typeof b.largeDataUrl === 'string' && b.largeDataUrl.startsWith('data:image/')) {
        const vl = validateMediaDataUrl(b.largeDataUrl);
        if (vl.ok) largeUrl = writeConfinedUpload(`lg-${seoName}`, vl.buffer);
      }

      const inserted = await db
        .insert(mediaLibrary)
        .values({
          filename: seoName,
          category: String(b.category || 'Premium Products'),
          tags: String(b.tags || ''),
          url: mainUrl,
          thumbUrl,
          mediumUrl,
          largeUrl,
          mimeType: valid.mime,
          fileSize: valid.buffer.length,
          width: Number(b.width) || 0,
          height: Number(b.height) || 0,
          watermarked: b.watermarked ? 1 : 0,
          title: {
            mr: String(b.title_mr || b.title_en || ''),
            hi: String(b.title_hi || b.title_en || ''),
            en: String(b.title_en || seoName),
          },
          alt: {
            mr: String(b.alt_mr || b.title_mr || ''),
            hi: String(b.alt_hi || b.title_hi || ''),
            en: String(b.alt_en || b.title_en || ''),
          },
          uploadedBy: req.authUser!.name,
        })
        .returning();

      const created = inserted[0];
      await logAudit(req.authUser!, 'MEDIA_UPLOAD', 'media_library', created.id, `Uploaded ${seoName} (${Math.round(valid.buffer.length / 1024)} KB)`, getClientIp(req));
      res.status(201).json({ item: serializeMediaItem(created) });
    })
  );

  router.post(
    '/admin/media/:id/replace',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const existing = (await db.select().from(mediaLibrary).where(eq(mediaLibrary.id, id)).limit(1))[0];
      if (!existing) {
        res.status(404).json({ error: 'Media item not found.' });
        return;
      }
      const { dataUrl, thumbDataUrl, mediumDataUrl, largeDataUrl, width, height, watermarked } = req.body || {};
      if (!dataUrl || typeof dataUrl !== 'string') {
        res.status(400).json({ error: 'Replacement media dataUrl is required.' });
        return;
      }
      const valid = validateMediaDataUrl(dataUrl);
      if (!valid.ok) {
        res.status(400).json({ error: valid.error });
        return;
      }

      const oldUrl = existing.url;
      const newName = slugifySeoFilename(existing.filename || 'turmeric', valid.ext);
      const newUrl = writeConfinedUpload(newName, valid.buffer);
      let thumbUrl = newUrl;
      let mediumUrl = newUrl;
      let largeUrl = newUrl;
      if (typeof thumbDataUrl === 'string' && thumbDataUrl.startsWith('data:image/')) {
        const vt = validateMediaDataUrl(thumbDataUrl);
        if (vt.ok) thumbUrl = writeConfinedUpload(`thumb-${newName}`, vt.buffer);
      }
      if (typeof mediumDataUrl === 'string' && mediumDataUrl.startsWith('data:image/')) {
        const vm = validateMediaDataUrl(mediumDataUrl);
        if (vm.ok) mediumUrl = writeConfinedUpload(`med-${newName}`, vm.buffer);
      }
      if (typeof largeDataUrl === 'string' && largeDataUrl.startsWith('data:image/')) {
        const vl = validateMediaDataUrl(largeDataUrl);
        if (vl.ok) largeUrl = writeConfinedUpload(`lg-${newName}`, vl.buffer);
      }

      await db
        .update(mediaLibrary)
        .set({
          filename: newName,
          url: newUrl,
          thumbUrl,
          mediumUrl,
          largeUrl,
          mimeType: valid.mime,
          fileSize: valid.buffer.length,
          width: width ? Number(width) : existing.width,
          height: height ? Number(height) : existing.height,
          watermarked: watermarked ? 1 : 0,
          updatedAt: new Date(),
        })
        .where(eq(mediaLibrary.id, id));

      await propagateReplacedMediaUrl(oldUrl, newUrl);
      await logAudit(req.authUser!, 'MEDIA_REPLACE', 'media_library', id, `Replaced ${oldUrl} -> ${newUrl} globally`, getClientIp(req));
      invalidateBootstrapCache();
      rebuildSearchIndex();
      broadcast('cms:updated', { mediaReplaced: id });
      res.json({ ok: true, newUrl });
    })
  );

  router.get(
    '/admin/media/audit',
    canUploadMedia,
    asyncHandler(async (_req, res) => {
      const logs = await db
        .select()
        .from(auditLog)
        .where(eq(auditLog.entityType, 'media_library'))
        .orderBy(desc(auditLog.id))
        .limit(60);
      res.json({
        logs: logs.map((a) => ({
          id: a.id,
          actor_id: a.actorId,
          actor_name: a.actorName,
          actor_role: a.actorRole,
          action: a.action,
          entity_type: a.entityType,
          entity_id: a.entityId,
          details: a.details,
          created_at: a.createdAt.toISOString(),
        })),
      });
    })
  );

  router.patch(
    '/admin/media/:id',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const b = req.body || {};
      const existing = (await db.select().from(mediaLibrary).where(eq(mediaLibrary.id, id)).limit(1))[0];
      if (!existing) {
        res.status(404).json({ error: 'Media item not found.' });
        return;
      }

      let nextFilename: string | null = null;
      let nextUrl: string | null = null;
      const oldUrl = existing.url || '';

      if (typeof b.filename === 'string' && b.filename.trim() && b.filename.trim() !== existing.filename) {
        const currentExt = path.extname(existing.filename || '.webp').replace(/^\./, '').toLowerCase() || 'webp';
        const stem = path
          .basename(b.filename.trim(), path.extname(b.filename.trim()))
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 60);
        const cleanBase = stem || 'mauli-agro-turmeric';
        nextFilename = `${cleanBase}.${currentExt}`;

        if (oldUrl.startsWith('/uploads/')) {
          const oldDiskPath = path.resolve(uploadDir, path.basename(oldUrl));
          let candidateDiskName = nextFilename;
          if (fs.existsSync(path.resolve(uploadDir, candidateDiskName)) && path.basename(oldUrl) !== candidateDiskName) {
            candidateDiskName = `${cleanBase}-${crypto.randomInt(100, 999)}.${currentExt}`;
          }
          const newDiskPath = path.resolve(uploadDir, candidateDiskName);
          if (
            oldDiskPath.startsWith(uploadDir + path.sep) &&
            newDiskPath.startsWith(uploadDir + path.sep) &&
            fs.existsSync(oldDiskPath) &&
            oldDiskPath !== newDiskPath
          ) {
            fs.renameSync(oldDiskPath, newDiskPath);
            nextFilename = candidateDiskName;
            nextUrl = `/uploads/${candidateDiskName}`;
          }
        }
      }

      await db
        .update(mediaLibrary)
        .set({
          filename: nextFilename ?? existing.filename,
          url: nextUrl ?? existing.url,
          category: b.category ?? existing.category,
          tags: b.tags ?? existing.tags,
          title: {
            mr: b.title_mr ?? existing.title.mr,
            hi: b.title_hi ?? existing.title.hi,
            en: b.title_en ?? existing.title.en,
          },
          alt: {
            mr: b.alt_mr ?? existing.alt.mr,
            hi: b.alt_hi ?? existing.alt.hi,
            en: b.alt_en ?? existing.alt.en,
          },
          updatedAt: new Date(),
        })
        .where(eq(mediaLibrary.id, id));

      if (nextUrl) {
        await propagateReplacedMediaUrl(oldUrl, nextUrl);
      }

      await logAudit(
        req.authUser!,
        nextFilename ? 'MEDIA_RENAME' : 'MEDIA_META_EDIT',
        'media_library',
        id,
        nextFilename ? `Renamed to ${nextFilename}` : 'Updated SEO metadata/tags',
        getClientIp(req)
      );
      invalidateBootstrapCache();
      rebuildSearchIndex();
      res.json({ ok: true, filename: nextFilename || existing.filename, url: nextUrl || existing.url });
    })
  );

  router.post(
    '/admin/media/:id/assign',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const media = (await db.select().from(mediaLibrary).where(and(eq(mediaLibrary.id, id), isNull(mediaLibrary.deletedAt))).limit(1))[0];
      if (!media) {
        res.status(404).json({ error: 'Media item not found.' });
        return;
      }
      const { targetType, targetId } = req.body || {};
      const mediaUrl = media.url;
      const now = new Date();

      if (targetType === 'product_main' && targetId) {
        await db.update(products).set({ imageUrl: mediaUrl, updatedAt: now }).where(eq(products.id, Number(targetId)));
      } else if (targetType === 'product_gallery' && targetId) {
        const prod = (await db.select().from(products).where(eq(products.id, Number(targetId))).limit(1))[0];
        if (prod) {
          const arr = Array.isArray(prod.galleryImages) ? [...prod.galleryImages] : [];
          if (!arr.some((x) => x.url === mediaUrl)) {
            arr.push({
              url: mediaUrl,
              alt_mr: media.alt.mr || media.title.mr || '',
              alt_hi: media.alt.hi || media.title.hi || '',
              alt_en: media.alt.en || media.title.en || '',
            });
          }
          await db.update(products).set({ galleryImages: arr, updatedAt: now }).where(eq(products.id, Number(targetId)));
          await syncProductImagesRelation(prod.id, prod.imageUrl, arr);
        }
      } else if (targetType === 'hero') {
        await db.update(siteSettings).set({ heroImageUrl: mediaUrl, updatedAt: now }).where(eq(siteSettings.id, 1));
      } else if (targetType === 'hero_banner') {
        const gs = (await db.select().from(siteSettings).where(eq(siteSettings.id, 1)).limit(1))[0];
        const banners: HeroBannerJson[] = Array.isArray(gs?.heroBanners) ? [...gs.heroBanners] : [];
        if (banners.length === 0 && gs?.heroImageUrl) {
          banners.push({ url: gs.heroImageUrl, title_en: 'Mauli Agro Hingoli Turmeric' });
        }
        if (!banners.some((b) => b.url === mediaUrl)) {
          banners.push({ url: mediaUrl, title_mr: media.title.mr, title_hi: media.title.hi, title_en: media.title.en });
        }
        await db.update(siteSettings).set({ heroBanners: banners, updatedAt: now }).where(eq(siteSettings.id, 1));
      } else if (targetType === 'about') {
        await db.update(siteSettings).set({ aboutImageUrl: mediaUrl, updatedAt: now }).where(eq(siteSettings.id, 1));
      } else if (targetType === 'logo') {
        await db.update(siteSettings).set({ logoUrl: mediaUrl, updatedAt: now }).where(eq(siteSettings.id, 1));
      } else if (targetType === 'gallery') {
        await db.insert(galleryItems).values({
          category: media.category || 'Processing',
          imageUrl: mediaUrl,
          caption: {
            mr: media.title.mr || media.alt.mr || '',
            hi: media.title.hi || media.alt.hi || '',
            en: media.title.en || media.alt.en || '',
          },
          sortOrder: 50,
          isVisible: 1,
        });
      } else if (targetType === 'blog' && targetId) {
        await db.update(blogPosts).set({ imageUrl: mediaUrl }).where(eq(blogPosts.id, Number(targetId)));
      } else if (targetType === 'testimonial' && targetId) {
        await db.update(testimonials).set({ imageUrl: mediaUrl }).where(eq(testimonials.id, Number(targetId)));
      } else {
        res.status(400).json({ error: 'Invalid assign target.' });
        return;
      }

      await logAudit(req.authUser!, 'MEDIA_ASSIGN', 'media_library', id, `Assigned to ${targetType}${targetId ? ` #${targetId}` : ''}`, getClientIp(req));
      invalidateBootstrapCache();
      rebuildSearchIndex();
      broadcast('cms:updated', { mediaAssigned: true });
      res.json({ ok: true });
    })
  );

  router.delete(
    '/admin/media/:id',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const media = (await db.select().from(mediaLibrary).where(eq(mediaLibrary.id, id)).limit(1))[0];
      if (!media) {
        res.status(404).json({ error: 'Media item not found.' });
        return;
      }
      const permanent = req.query.permanent === '1' || req.query.permanent === 'true';
      const force = req.query.force === '1' || req.query.force === 'true';
      const usages = await findMediaUsages(media.url);

      if (!force && usages.length > 0 && !permanent) {
        res.status(409).json({
          error: `This photo is currently used in ${usages.length} active place(s). Confirm deletion to move it to Trash.`,
          usedIn: usages,
        });
        return;
      }

      if (permanent) {
        await db.delete(mediaLibrary).where(eq(mediaLibrary.id, id));
        for (const val of [media.url, media.thumbUrl, media.mediumUrl, media.largeUrl]) {
          if (val && val.startsWith('/uploads/')) {
            const fp = path.resolve(uploadDir, path.basename(val));
            if (fp.startsWith(uploadDir + path.sep) && fs.existsSync(fp)) {
              try {
                fs.unlinkSync(fp);
              } catch {
                // ignore
              }
            }
          }
        }
        await logAudit(req.authUser!, 'MEDIA_PURGE', 'media_library', id, `Permanently purged ${media.filename}`, getClientIp(req));
        res.json({ ok: true, permanent: true });
        return;
      }

      await db.update(mediaLibrary).set({ deletedAt: new Date(), updatedAt: new Date() }).where(eq(mediaLibrary.id, id));
      await logAudit(req.authUser!, 'MEDIA_TRASH', 'media_library', id, `Moved ${media.filename} to 30-day Trash`, getClientIp(req));
      res.json({ ok: true, trashed: true });
    })
  );

  router.post(
    '/admin/media/:id/restore',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      await db.update(mediaLibrary).set({ deletedAt: null, updatedAt: new Date() }).where(eq(mediaLibrary.id, id));
      await logAudit(req.authUser!, 'MEDIA_RESTORE', 'media_library', id, `Restored media #${id} from Trash`, getClientIp(req));
      res.json({ ok: true });
    })
  );

  // CMS Multilingual Editor (updates JSONB values in translations table)
  router.put(
    '/admin/cms',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const items = Array.isArray(req.body?.items)
        ? (req.body.items as Array<{ key: string; lang: 'mr' | 'hi' | 'en'; value: string; section?: string }>)
        : [];
      if (!items.length) {
        res.status(400).json({ error: 'CMS items array required.' });
        return;
      }

      for (const item of items) {
        if (!['mr', 'hi', 'en'].includes(item.lang)) continue;
        const existing = (await db.select().from(translations).where(eq(translations.key, item.key)).limit(1))[0];
        if (existing) {
          const nextVals = { ...existing.values, [item.lang]: String(item.value) };
          await db.update(translations).set({ values: nextVals, updatedAt: new Date() }).where(eq(translations.key, item.key));
        } else {
          const nextVals: LocalizedText = { mr: '', hi: '', en: '', [item.lang]: String(item.value) };
          await db.insert(translations).values({ key: item.key, section: item.section || 'general', values: nextVals });
        }
      }

      await logAudit(req.authUser!, 'CMS_UPDATE', 'cms_translations', items[0].key, `Updated ${items.length} translation key(s)`, getClientIp(req));
      invalidateBootstrapCache();
      broadcast('cms:updated', { count: items.length });
      res.json({ ok: true });
    })
  );

  // SEO Meta Editor (JSONB per page_key)
  router.put(
    '/admin/seo',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const { page_key, lang, title, description, keywords = '', h1 = '' } = req.body || {};
      if (!page_key || !['mr', 'hi', 'en'].includes(lang) || !title) {
        res.status(400).json({ error: 'page_key, lang, and title are required.' });
        return;
      }
      const l = lang as 'mr' | 'hi' | 'en';
      const existing = (await db.select().from(seoMeta).where(eq(seoMeta.pageKey, page_key)).limit(1))[0];
      if (existing) {
        await db
          .update(seoMeta)
          .set({
            title: { ...existing.title, [l]: String(title) },
            description: { ...existing.description, [l]: String(description || '') },
            keywords: { ...existing.keywords, [l]: String(keywords) },
            h1: { ...existing.h1, [l]: String(h1) },
            updatedAt: new Date(),
          })
          .where(eq(seoMeta.pageKey, page_key));
      } else {
        await db.insert(seoMeta).values({
          pageKey: page_key,
          title: { mr: '', hi: '', en: '', [l]: String(title) },
          description: { mr: '', hi: '', en: '', [l]: String(description || '') },
          keywords: { mr: '', hi: '', en: '', [l]: String(keywords) },
          h1: { mr: '', hi: '', en: '', [l]: String(h1) },
        });
      }
      await logAudit(req.authUser!, 'SEO_UPDATE', 'seo_meta', `${page_key}:${lang}`, title, getClientIp(req));
      invalidateBootstrapCache();
      broadcast('cms:updated', { seo: true });
      res.json({ ok: true });
    })
  );

  // Blog & Gallery Management
  router.post(
    '/admin/blog',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const b = req.body || {};
      if (!b.title_en || !b.title_mr) {
        res.status(400).json({ error: 'Titles in EN & MR required.' });
        return;
      }
      const slug = String(b.title_en).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50) + '-' + crypto.randomInt(10, 99);
      const inserted = await db
        .insert(blogPosts)
        .values({
          slug,
          category: b.category || 'APMC Market News',
          imageUrl: b.image_url || '/assets/aistudio/hero-farm_e588a84d.png',
          publishedDate: new Date().toISOString().slice(0, 10),
          readMinutes: 4,
          title: { mr: b.title_mr, hi: b.title_hi || b.title_mr, en: b.title_en },
          excerpt: { mr: b.excerpt_mr || b.title_mr, hi: b.excerpt_hi || b.title_hi || b.title_mr, en: b.excerpt_en || b.title_en },
          body: { mr: b.body_mr || b.excerpt_mr || '', hi: b.body_hi || b.excerpt_hi || '', en: b.body_en || b.excerpt_en || '' },
          seoTitle: { mr: b.title_mr, hi: b.title_hi || b.title_mr, en: b.title_en },
        })
        .returning({ id: blogPosts.id });

      await logAudit(req.authUser!, 'BLOG_CREATE', 'blog_post', inserted[0].id, b.title_en, getClientIp(req));
      invalidateBootstrapCache();
      rebuildSearchIndex();
      broadcast('cms:updated', { blog: true });
      res.status(201).json({ id: inserted[0].id });
    })
  );

  router.delete(
    '/admin/blog/:id',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      await db.delete(blogPosts).where(eq(blogPosts.id, Number(req.params.id)));
      await logAudit(req.authUser!, 'BLOG_DELETE', 'blog_post', req.params.id, 'Deleted blog post', getClientIp(req));
      invalidateBootstrapCache();
      rebuildSearchIndex();
      broadcast('cms:updated', { blog: true });
      res.json({ ok: true });
    })
  );

  router.post(
    '/admin/gallery',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const b = req.body || {};
      if (!b.image_url) {
        res.status(400).json({ error: 'image_url is required.' });
        return;
      }
      const inserted = await db
        .insert(galleryItems)
        .values({
          category: b.category || 'Processing',
          imageUrl: b.image_url,
          caption: { mr: b.caption_mr || '', hi: b.caption_hi || '', en: b.caption_en || '' },
          sortOrder: 99,
          isVisible: 1,
        })
        .returning({ id: galleryItems.id });
      await logAudit(req.authUser!, 'GALLERY_ADD', 'gallery_item', inserted[0].id, b.caption_en || '', getClientIp(req));
      invalidateBootstrapCache();
      broadcast('cms:updated', { gallery: true });
      res.status(201).json({ id: inserted[0].id });
    })
  );

  router.patch(
    '/admin/gallery/reorder',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const orderedIds = Array.isArray(req.body?.orderedIds) ? (req.body.orderedIds as number[]) : [];
      for (let idx = 0; idx < orderedIds.length; idx++) {
        await db.update(galleryItems).set({ sortOrder: idx + 1 }).where(eq(galleryItems.id, Number(orderedIds[idx])));
      }
      invalidateBootstrapCache();
      broadcast('cms:updated', { gallery: true });
      res.json({ ok: true });
    })
  );

  router.patch(
    '/admin/gallery/:id',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const { is_visible, sort_order, caption_mr, caption_hi, caption_en } = req.body || {};
      const existing = (await db.select().from(galleryItems).where(eq(galleryItems.id, id)).limit(1))[0];
      if (existing) {
        await db
          .update(galleryItems)
          .set({
            isVisible: typeof is_visible === 'number' ? is_visible : existing.isVisible,
            sortOrder: typeof sort_order === 'number' ? sort_order : existing.sortOrder,
            caption: {
              mr: caption_mr ?? existing.caption.mr,
              hi: caption_hi ?? existing.caption.hi,
              en: caption_en ?? existing.caption.en,
            },
          })
          .where(eq(galleryItems.id, id));
      }
      invalidateBootstrapCache();
      broadcast('cms:updated', { gallery: true });
      res.json({ ok: true });
    })
  );

  router.delete(
    '/admin/gallery/:id',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      await db.delete(galleryItems).where(eq(galleryItems.id, Number(req.params.id)));
      await logAudit(req.authUser!, 'GALLERY_DELETE', 'gallery_item', req.params.id, 'Deleted gallery item', getClientIp(req));
      invalidateBootstrapCache();
      broadcast('cms:updated', { gallery: true });
      res.json({ ok: true });
    })
  );

  // ── GLOBAL SETTINGS, VERSIONING & 301 REDIRECTS ──────────────────────────
  router.get(
    '/admin/settings',
    requireRole('admin'),
    asyncHandler(async (_req, res) => {
      const [gsRows, versions, redirects, mobileOtpEnabled] = await Promise.all([
        db.select().from(siteSettings).where(eq(siteSettings.id, 1)).limit(1),
        db.select().from(settingsVersions).orderBy(desc(settingsVersions.id)).limit(25),
        db.select().from(urlRedirects).orderBy(desc(urlRedirects.id)),
        getMobileOtpFeatureFlag(),
      ]);
      res.json({
        settings: {
          ...serializeBusinessSettings(gsRows[0]),
          mobile_otp_enabled: mobileOtpEnabled,
        },
        versions: versions.map((v) => ({
          id: v.id,
          version_number: v.versionNumber,
          change_note: v.changeNote,
          published_by: v.publishedBy,
          created_at: v.createdAt.toISOString(),
        })),
        redirects: redirects.map((r) => ({
          id: r.id,
          from_path: r.fromPath,
          to_path: r.toPath,
          hits: r.hits,
        })),
      });
    })
  );

  router.put(
    '/admin/settings',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const b = req.body || {};
      const cur = (await db.select().from(siteSettings).where(eq(siteSettings.id, 1)).limit(1))[0];
      if (!cur) {
        res.status(404).json({ error: 'Site settings not initialized.' });
        return;
      }
      const nextVersion = (cur.versionNumber || 0) + 1;
      const changeNote = String(b.change_note || 'Updated global site settings');

      const headerNav = Array.isArray(b.header_nav) ? b.header_nav : cur.headerNav;
      const footerLinks = Array.isArray(b.footer_links) ? b.footer_links : cur.footerLinks;
      const trustBadges = Array.isArray(b.trust_badges) ? b.trust_badges : cur.trustBadges;
      const heroBanners = Array.isArray(b.hero_banners) ? b.hero_banners : cur.heroBanners;

      const updatedRows = await db
        .update(siteSettings)
        .set({
          businessName: {
            mr: b.business_name_mr ?? cur.businessName.mr,
            hi: b.business_name_hi ?? cur.businessName.hi,
            en: b.business_name_en ?? cur.businessName.en,
          },
          ownerName: {
            mr: b.owner_name_mr ?? cur.ownerName.mr,
            hi: b.owner_name_hi ?? cur.ownerName.hi,
            en: b.owner_name_en ?? cur.ownerName.en,
          },
          logoUrl: b.logo_url ?? cur.logoUrl,
          heroImageUrl: b.hero_image_url ?? cur.heroImageUrl,
          heroBanners,
          aboutImageUrl: b.about_image_url ?? cur.aboutImageUrl,
          phone1: b.phone1 ?? cur.phone1,
          phone2: b.phone2 ?? cur.phone2,
          whatsapp: b.whatsapp ?? cur.whatsapp,
          email: b.email ?? cur.email,
          address: {
            mr: b.address_mr ?? cur.address.mr,
            hi: b.address_hi ?? cur.address.hi,
            en: b.address_en ?? cur.address.en,
          },
          fssai: b.fssai ?? cur.fssai,
          apmc: b.apmc ?? cur.apmc,
          gst: b.gst ?? cur.gst,
          socialFacebook: b.social_facebook ?? cur.socialFacebook,
          socialInstagram: b.social_instagram ?? cur.socialInstagram,
          socialYoutube: b.social_youtube ?? cur.socialYoutube,
          accentColor: b.accent_color ?? cur.accentColor,
          secondaryColor: b.secondary_color ?? cur.secondaryColor,
          greenColor: b.green_color ?? cur.greenColor,
          textColor: b.text_color ?? cur.textColor,
          langLabels: {
            mr: b.lang_label_mr ?? cur.langLabels.mr,
            hi: b.lang_label_hi ?? cur.langLabels.hi,
            en: b.lang_label_en ?? cur.langLabels.en,
          },
          defaultSeoTitle: b.default_seo_title ?? cur.defaultSeoTitle,
          defaultSeoDesc: b.default_seo_desc ?? cur.defaultSeoDesc,
          headerNav,
          footerLinks,
          trustBadges,
          scannerEnabled: typeof b.scanner_enabled === 'boolean' ? b.scanner_enabled : cur.scannerEnabled,
          developerCreditEnabled:
            typeof b.developer_credit_enabled === 'boolean' ? b.developer_credit_enabled : cur.developerCreditEnabled,
          developerCredit: {
            mr: b.developer_credit_mr ?? cur.developerCredit?.mr ?? 'वेबसाइट निर्मिती: गौरी तावडे',
            hi: b.developer_credit_hi ?? cur.developerCredit?.hi ?? 'वेबसाइट निर्माण: गौरी तावडे',
            en: b.developer_credit_en ?? cur.developerCredit?.en ?? 'Website built by Gauri Tawade',
          },
          developerUrl: b.developer_url ?? cur.developerUrl ?? 'https://www.linkedin.com',
          versionNumber: nextVersion,
          updatedBy: req.authUser!.name,
          updatedAt: new Date(),
        })
        .where(eq(siteSettings.id, 1))
        .returning();

      await db.insert(settingsVersions).values({
        versionNumber: nextVersion,
        snapshot: updatedRows[0] as unknown as Record<string, unknown>,
        changeNote,
        publishedBy: req.authUser!.name,
      });

      if (typeof b.mobile_otp_enabled === 'boolean') {
        const flagVal = b.mobile_otp_enabled ? '1' : '0';
        const existingFlag = await db
          .select({ id: translations.id })
          .from(translations)
          .where(eq(translations.key, 'feature.mobile_otp_enabled'))
          .limit(1);
        if (existingFlag.length > 0) {
          await db
            .update(translations)
            .set({ values: { mr: flagVal, hi: flagVal, en: flagVal }, section: 'feature_flags' })
            .where(eq(translations.id, existingFlag[0].id));
        } else {
          await db.insert(translations).values({
            key: 'feature.mobile_otp_enabled',
            section: 'feature_flags',
            values: { mr: flagVal, hi: flagVal, en: flagVal },
          });
        }
      }

      const mobileOtpEnabled = await getMobileOtpFeatureFlag();
      await logAudit(req.authUser!, 'GLOBAL_SETTINGS_PUBLISH', 'global_settings', nextVersion, changeNote, getClientIp(req));
      invalidateBootstrapCache();
      broadcast('cms:updated', { globalSettings: true, version: nextVersion });
      res.json({
        ok: true,
        version: nextVersion,
        settings: { ...serializeBusinessSettings(updatedRows[0]), mobile_otp_enabled: mobileOtpEnabled },
      });
    })
  );

  router.post(
    '/admin/settings/rollback/:versionId',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const ver = (await db.select().from(settingsVersions).where(eq(settingsVersions.id, Number(req.params.versionId))).limit(1))[0];
      if (!ver) {
        res.status(404).json({ error: 'Version snapshot not found.' });
        return;
      }
      const cur = (await db.select().from(siteSettings).where(eq(siteSettings.id, 1)).limit(1))[0];
      const nextVersion = (cur?.versionNumber || 0) + 1;
      const snap = ver.snapshot as Record<string, unknown>;

      const restoredRows = await db
        .update(siteSettings)
        .set({
          businessName: (snap.businessName as LocalizedText) || cur.businessName,
          ownerName: (snap.ownerName as LocalizedText) || cur.ownerName,
          logoUrl: String(snap.logoUrl || cur.logoUrl),
          heroImageUrl: String(snap.heroImageUrl || cur.heroImageUrl),
          heroBanners: (snap.heroBanners as HeroBannerJson[]) || cur.heroBanners,
          aboutImageUrl: String(snap.aboutImageUrl || cur.aboutImageUrl),
          phone1: String(snap.phone1 || cur.phone1),
          phone2: String(snap.phone2 || cur.phone2),
          whatsapp: String(snap.whatsapp || cur.whatsapp),
          email: String(snap.email || cur.email),
          address: (snap.address as LocalizedText) || cur.address,
          fssai: String(snap.fssai || cur.fssai),
          apmc: String(snap.apmc || cur.apmc),
          gst: String(snap.gst || cur.gst),
          socialFacebook: String(snap.socialFacebook || ''),
          socialInstagram: String(snap.socialInstagram || ''),
          socialYoutube: String(snap.socialYoutube || ''),
          accentColor: String(snap.accentColor || '#F4C430'),
          secondaryColor: String(snap.secondaryColor || '#EAA221'),
          greenColor: String(snap.greenColor || '#2E7D32'),
          textColor: String(snap.textColor || '#3E2723'),
          langLabels: (snap.langLabels as LocalizedText) || cur.langLabels,
          defaultSeoTitle: String(snap.defaultSeoTitle || ''),
          defaultSeoDesc: String(snap.defaultSeoDesc || ''),
          headerNav: (snap.headerNav as Array<Record<string, unknown>>) || [],
          footerLinks: (snap.footerLinks as Array<Record<string, unknown>>) || [],
          trustBadges: (snap.trustBadges as Array<Record<string, unknown>>) || [],
          versionNumber: nextVersion,
          updatedBy: req.authUser!.name,
          updatedAt: new Date(),
        })
        .where(eq(siteSettings.id, 1))
        .returning();

      await db.insert(settingsVersions).values({
        versionNumber: nextVersion,
        snapshot: restoredRows[0] as unknown as Record<string, unknown>,
        changeNote: `Rollback to v${ver.versionNumber}`,
        publishedBy: req.authUser!.name,
      });

      await logAudit(req.authUser!, 'GLOBAL_SETTINGS_ROLLBACK', 'global_settings', nextVersion, `Rolled back to v${ver.versionNumber}`, getClientIp(req));
      invalidateBootstrapCache();
      broadcast('cms:updated', { globalSettings: true, rollbackTo: ver.versionNumber });
      res.json({ ok: true, settings: serializeBusinessSettings(restoredRows[0]) });
    })
  );

  router.post(
    '/admin/redirects',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const from_path = String(req.body?.from_path || '').trim().toLowerCase();
      const to_path = String(req.body?.to_path || '').trim();
      if (!from_path.startsWith('/') || !to_path.startsWith('/')) {
        res.status(400).json({ error: 'Both paths must start with /' });
        return;
      }
      await db
        .insert(urlRedirects)
        .values({ fromPath: from_path, toPath: to_path })
        .onConflictDoUpdate({ target: urlRedirects.fromPath, set: { toPath: to_path } });
      await logAudit(req.authUser!, 'SEO_REDIRECT_ADD', 'url_redirect', from_path, `301 ${from_path} -> ${to_path}`, getClientIp(req));
      invalidateBootstrapCache();
      res.status(201).json({ ok: true });
    })
  );

  router.delete(
    '/admin/redirects/:id',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      await db.delete(urlRedirects).where(eq(urlRedirects.id, Number(req.params.id)));
      invalidateBootstrapCache();
      res.json({ ok: true });
    })
  );

  // User & Role Management
  router.get(
    '/admin/users',
    requireRole('admin'),
    asyncHandler(async (_req, res) => {
      const rows = await db.select().from(users).orderBy(desc(users.id));
      res.json({
        users: rows.map((u) => ({
          id: u.id,
          name: u.name,
          mobile: u.mobile,
          email: u.email,
          username: u.username,
          role: u.role,
          business_type: u.businessType,
          company_name: u.companyName,
          district: u.district,
          permissions_json: JSON.stringify(u.permissions || {}),
          is_active: u.isActive,
          created_at: u.createdAt.toISOString(),
        })),
      });
    })
  );

  router.post(
    '/admin/users',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const { name, username, password, mobile, role = 'staff', permissions } = req.body || {};
      if (!name || !username || !password || String(password).length < 6) {
        res.status(400).json({ error: 'Name, username, and password (min 6 chars) are required.' });
        return;
      }
      const cleanRole = role === 'admin' ? 'admin' : 'staff';
      const cleanUser = String(username).trim().toLowerCase();
      const perms =
        permissions ||
        (cleanRole === 'admin'
          ? { crm: true, rates: true, cms: true, products: true, users: true, media_upload: true }
          : { crm: true, rates: false, cms: false, products: false, users: false, media_upload: true });
      const roleRow = await db.select({ id: roles.id }).from(roles).where(eq(roles.name, cleanRole)).limit(1);

      try {
        const inserted = await db
          .insert(users)
          .values({
            uid: `${cleanRole}:${cleanUser}`,
            roleId: roleRow[0]?.id ?? null,
            name: String(name).trim(),
            username: cleanUser,
            mobile: mobile ? String(mobile).trim() : null,
            passwordHash: hashPassword(password),
            role: cleanRole,
            permissions: perms,
            district: 'Hingoli',
          })
          .returning({ id: users.id });
        await logAudit(req.authUser!, 'USER_CREATE', 'user', inserted[0].id, `Created ${cleanRole} user ${username}`, getClientIp(req));
        res.status(201).json({ id: inserted[0].id });
      } catch {
        res.status(409).json({ error: 'Username or mobile already exists.' });
      }
    })
  );

  router.patch(
    '/admin/users/:id',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const { is_active, permissions_json } = req.body || {};
      const existing = (await db.select().from(users).where(eq(users.id, id)).limit(1))[0];
      if (existing) {
        let nextPerms = existing.permissions;
        if (typeof permissions_json === 'string') {
          try {
            nextPerms = JSON.parse(permissions_json);
          } catch {
            // ignore
          }
        }
        await db
          .update(users)
          .set({
            isActive: typeof is_active === 'number' ? is_active : existing.isActive,
            permissions: nextPerms,
            updatedAt: new Date(),
          })
          .where(eq(users.id, id));
      }
      await logAudit(req.authUser!, 'USER_UPDATE', 'user', id, `Updated user active=${is_active}`, getClientIp(req));
      res.json({ ok: true });
    })
  );

  // CSV / Excel-compatible Export
  router.get(
    '/admin/export/:type',
    requireRole('admin', 'staff'),
    asyncHandler(async (req, res) => {
      const type = req.params.type;
      let rows: Array<Record<string, unknown>> = [];
      if (type === 'leads') {
        rows = (
          await pool.query(
            `SELECT id, name, mobile, email, business_type, company, district, source, status as stage, product_interest, quantity_kg, estimated_value_inr, tags, follow_up_date, created_at FROM leads ORDER BY id DESC`
          )
        ).rows;
      } else if (type === 'rates') {
        rows = (
          await pool.query(
            `SELECT p.variety, p.title->>'en' as title_en, r.grade, r.unit, r.rate_inr, r.prev_rate_inr, r.updated_at FROM rates r JOIN products p ON p.id = r.product_id`
          )
        ).rows;
      } else if (type === 'quotations') {
        rows = (
          await pool.query(
            `SELECT quote_number, customer_name, customer_mobile, company_name, district, product_name, quantity_kg, unit_rate_per_kg, total_inr, status, created_at FROM quotations ORDER BY id DESC`
          )
        ).rows;
      } else if (type === 'orders') {
        rows = (
          await pool.query(`SELECT order_number, product_name, quantity_kg, total_inr, status, tracking_note, created_at FROM orders ORDER BY id DESC`)
        ).rows;
      } else {
        res.status(400).json({ error: 'Unknown export type' });
        return;
      }

      const headers = rows.length ? Object.keys(rows[0]) : ['empty'];
      const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
      const csvLines = [headers.join(','), ...rows.map((r) => headers.map((h) => escapeCsv(r[h])).join(','))];
      const csv = '\uFEFF' + csvLines.join('\r\n');
      await logAudit(req.authUser!, 'EXPORT_CSV', type, type, `Exported ${rows.length} rows`, getClientIp(req));
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="mauli-agro-${type}-${new Date().toISOString().slice(0, 10)}.csv"`);
      res.send(csv);
    })
  );

  // ── SECTION 16B & 16D: ADMIN GLOBAL SEARCH & ANALYTICS ───────────────────
  async function executeAdminSearch(q: string, entityFilter: string, dateFrom: string, dateTo: string) {
    const results: Array<{
      entityType: string;
      id: string | number;
      title: string;
      subtitle: string;
      meta: string;
      createdAt: string;
    }> = [];

    const qLow = q.toLowerCase();
    const inDateRange = (dt: string) => {
      const d = (dt || '').slice(0, 10);
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo) return false;
      return true;
    };

    if (entityFilter === 'all' || entityFilter === 'products') {
      const [prods, rateRows] = await Promise.all([db.select().from(products), db.select().from(rates)]);
      const rMap = new Map(rateRows.map((r) => [r.productId, r]));
      for (const p of prods) {
        const created = p.createdAt.toISOString();
        if (!inDateRange(created)) continue;
        const hay = `${p.title.en} ${p.title.mr} ${p.title.hi} ${p.variety} ${p.category} ${p.productCode}`.toLowerCase();
        if (qLow && !hay.includes(qLow)) continue;
        const lr = rMap.get(p.id);
        const unitShort = lr?.unit === 'Kg' ? '/kg' : lr?.unit === 'Tonne' ? '/t' : '/qtl';
        results.push({
          entityType: 'Product',
          id: p.id,
          title: p.title.en,
          subtitle: `${p.variety} · ${p.category} · ${p.stockStatus}`,
          meta: `₹${Number(lr?.rateInr || 0).toLocaleString('en-IN')}${unitShort}`,
          createdAt: created,
        });
      }
    }

    if (entityFilter === 'all' || entityFilter === 'customers') {
      const custs = await db.select().from(users).where(eq(users.role, 'customer'));
      for (const c of custs) {
        const created = c.createdAt.toISOString();
        if (!inDateRange(created)) continue;
        const hay = `${c.name} ${c.mobile || ''} ${c.companyName} ${c.gstNumber} ${c.district}`.toLowerCase();
        if (qLow && !hay.includes(qLow)) continue;
        results.push({
          entityType: 'Customer',
          id: c.id,
          title: c.name,
          subtitle: `${c.companyName || c.businessType} · ${c.district} · +91 ${c.mobile || ''}`,
          meta: c.gstNumber ? `GST: ${c.gstNumber}` : 'No GST',
          createdAt: created,
        });
      }
    }

    if (entityFilter === 'all' || entityFilter === 'leads') {
      const leadRows = await db.select().from(leads);
      for (const l of leadRows) {
        const created = l.createdAt.toISOString();
        if (!inDateRange(created)) continue;
        const hay = `${l.name} ${l.mobile} ${l.company} ${l.district} ${l.tags} ${l.productInterest}`.toLowerCase();
        if (qLow && !hay.includes(qLow)) continue;
        results.push({
          entityType: 'CRM Lead',
          id: l.id,
          title: l.name,
          subtitle: `${l.company || l.district} · Stage: ${l.status} · +91 ${l.mobile}`,
          meta: `₹${Number(l.estimatedValueInr || 0).toLocaleString('en-IN')}`,
          createdAt: created,
        });
      }
    }

    if (entityFilter === 'all' || entityFilter === 'orders') {
      const orderRows = await db.select().from(orders);
      for (const o of orderRows) {
        const created = o.createdAt.toISOString();
        if (!inDateRange(created)) continue;
        const hay = `${o.orderNumber} ${o.productName} ${o.trackingNote} ${o.status}`.toLowerCase();
        if (qLow && !hay.includes(qLow)) continue;
        results.push({
          entityType: 'Order',
          id: o.id,
          title: `${o.orderNumber} · ${o.productName}`,
          subtitle: `${o.quantityKg} kg · ${o.status} · ${o.trackingNote}`,
          meta: `₹${Number(o.totalInr || 0).toLocaleString('en-IN')}`,
          createdAt: created,
        });
      }
    }

    if (entityFilter === 'all' || entityFilter === 'quotations') {
      const quoteRows = await db.select().from(quotations);
      for (const qt of quoteRows) {
        const created = qt.createdAt.toISOString();
        if (!inDateRange(created)) continue;
        const hay = `${qt.quoteNumber} ${qt.customerName} ${qt.customerMobile} ${qt.productName}`.toLowerCase();
        if (qLow && !hay.includes(qLow)) continue;
        results.push({
          entityType: 'Quotation',
          id: qt.id,
          title: `${qt.quoteNumber} · ${qt.customerName}`,
          subtitle: `${qt.productName} · +91 ${qt.customerMobile}`,
          meta: `₹${Number(qt.totalInr || 0).toLocaleString('en-IN')} (${qt.status})`,
          createdAt: created,
        });
      }
    }

    if (entityFilter === 'all' || entityFilter === 'media') {
      const mediaRows = await db.select().from(mediaLibrary).where(isNull(mediaLibrary.deletedAt));
      for (const m of mediaRows) {
        const created = m.createdAt.toISOString();
        if (!inDateRange(created)) continue;
        const hay = `${m.filename} ${m.category} ${m.tags} ${m.title.en} ${m.title.mr}`.toLowerCase();
        if (qLow && !hay.includes(qLow)) continue;
        results.push({
          entityType: 'Media Photo',
          id: m.id,
          title: m.title.en || m.filename,
          subtitle: `${m.category} · ${m.filename} · Tags: ${m.tags}`,
          meta: m.url,
          createdAt: created,
        });
      }
    }

    if (entityFilter === 'all' || entityFilter === 'cms') {
      const [transRows, bRows, seoRows] = await Promise.all([db.select().from(translations), db.select().from(blogPosts), db.select().from(seoMeta)]);
      for (const tRow of transRows) {
        const updated = tRow.updatedAt.toISOString();
        if (!inDateRange(updated)) continue;
        for (const l of ['mr', 'hi', 'en'] as const) {
          const val = tRow.values?.[l] || '';
          if (qLow && !`${tRow.key} ${val} ${tRow.section}`.toLowerCase().includes(qLow)) continue;
          results.push({
            entityType: 'CMS Text',
            id: `${tRow.key}:${l}`,
            title: `${tRow.key} [${l.toUpperCase()}]`,
            subtitle: val.slice(0, 120),
            meta: tRow.section,
            createdAt: updated,
          });
        }
      }
      for (const b of bRows) {
        if (!inDateRange(b.publishedDate)) continue;
        const hay = `${b.title.en} ${b.title.mr} ${b.title.hi} ${b.category} ${b.slug}`.toLowerCase();
        if (qLow && !hay.includes(qLow)) continue;
        results.push({
          entityType: 'Blog Post',
          id: b.id,
          title: b.title.en,
          subtitle: `${b.category} · ${b.excerpt.en.slice(0, 100)}`,
          meta: `/blog/${b.slug}`,
          createdAt: b.publishedDate,
        });
      }
      for (const sp of seoRows) {
        const updated = sp.updatedAt.toISOString();
        if (!inDateRange(updated)) continue;
        for (const l of ['mr', 'hi', 'en'] as const) {
          const title = sp.title?.[l] || '';
          const desc = sp.description?.[l] || '';
          const kw = sp.keywords?.[l] || '';
          if (qLow && !`${sp.pageKey} ${title} ${desc} ${kw}`.toLowerCase().includes(qLow)) continue;
          results.push({
            entityType: 'CMS Page SEO',
            id: `${sp.pageKey}:${l}`,
            title: `${sp.pageKey} [${l.toUpperCase()}] — ${title}`,
            subtitle: desc.slice(0, 120),
            meta: (kw || 'SEO Page').slice(0, 48),
            createdAt: updated,
          });
        }
      }
    }

    return results;
  }

  router.get(
    '/admin/search',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const q = String(req.query.q || '').trim();
      const entity = String(req.query.type || 'all');
      const from = String(req.query.from || '');
      const to = String(req.query.to || '');
      const results = await executeAdminSearch(q, entity, from, to);
      res.json({ total: results.length, results });
    })
  );

  router.get(
    '/admin/search/export',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const q = String(req.query.q || '').trim();
      const entity = String(req.query.type || 'all');
      const from = String(req.query.from || '');
      const to = String(req.query.to || '');
      const rows = await executeAdminSearch(q, entity, from, to);
      const headers = ['entityType', 'id', 'title', 'subtitle', 'meta', 'createdAt'];
      const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
      const csvLines = [headers.join(','), ...rows.map((r) => headers.map((h) => escapeCsv(r[h as keyof typeof r])).join(','))];
      const csv = '\uFEFF' + csvLines.join('\r\n');
      await logAudit(req.authUser!, 'ADMIN_SEARCH_EXPORT', 'search', entity, `Exported ${rows.length} search rows`, getClientIp(req));
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="mauli-agro-search-results.csv"`);
      res.send(csv);
    })
  );

  router.get(
    '/admin/search-analytics',
    requireRole('admin'),
    asyncHandler(async (_req, res) => {
      const [totalRes, topRes, zeroRes, trendRes, recentRes] = await Promise.all([
        pool.query(`SELECT COUNT(*)::int as c FROM search_logs`),
        pool.query(
          `SELECT normalized_query as query, COUNT(*)::int as count, ROUND(AVG(result_count)::numeric, 1) as avg_results, MAX(created_at) as last_searched
           FROM search_logs GROUP BY normalized_query ORDER BY count DESC, last_searched DESC LIMIT 12`
        ),
        pool.query(
          `SELECT normalized_query as query, COUNT(*)::int as count, MAX(created_at) as last_searched
           FROM search_logs WHERE result_count = 0 GROUP BY normalized_query ORDER BY count DESC, last_searched DESC LIMIT 12`
        ),
        pool.query(
          `SELECT normalized_query as query, COUNT(*)::int as total_count,
                  SUM(CASE WHEN created_at >= NOW() - INTERVAL '7 days' THEN 1 ELSE 0 END)::int as recent_7d_count,
                  MAX(created_at) as last_searched
           FROM search_logs GROUP BY normalized_query
           HAVING SUM(CASE WHEN created_at >= NOW() - INTERVAL '7 days' THEN 1 ELSE 0 END) > 0
           ORDER BY recent_7d_count DESC, last_searched DESC LIMIT 10`
        ),
        db.select().from(searchLogs).orderBy(desc(searchLogs.id)).limit(20),
      ]);

      res.json({
        totalSearches: totalRes.rows[0]?.c || 0,
        topQueries: topRes.rows,
        zeroResultQueries: zeroRes.rows,
        trendingQueries: trendRes.rows,
        recentQueries: recentRes.map((r) => ({
          id: r.id,
          query: r.query,
          lang: r.lang,
          result_count: r.resultCount,
          created_at: r.createdAt.toISOString(),
        })),
      });
    })
  );

  // ── SECTION 16C: CRM SAVED FILTERS ───────────────────────────────────────
  router.get(
    '/crm/saved-filters',
    requireRole('admin', 'staff'),
    asyncHandler(async (_req, res) => {
      const rows = await db.select().from(crmSavedFilters).orderBy(desc(crmSavedFilters.id));
      res.json({
        filters: rows.map((f) => ({
          id: f.id,
          name: f.name,
          filter_json: JSON.stringify(f.filter || {}),
          created_by: f.createdBy,
          created_at: f.createdAt.toISOString(),
        })),
      });
    })
  );

  router.post(
    '/crm/saved-filters',
    requireRole('admin', 'staff'),
    asyncHandler(async (req, res) => {
      const name = String(req.body?.name || '').trim();
      const filter = req.body?.filter;
      if (!name || !filter) {
        res.status(400).json({ error: 'Filter name and criteria are required.' });
        return;
      }
      await db
        .insert(crmSavedFilters)
        .values({ name: name.slice(0, 80), filter, createdBy: req.authUser!.name })
        .onConflictDoUpdate({ target: crmSavedFilters.name, set: { filter, createdBy: req.authUser!.name } });
      res.status(201).json({ ok: true });
    })
  );

  router.delete(
    '/crm/saved-filters/:id',
    requireRole('admin', 'staff'),
    asyncHandler(async (req, res) => {
      await db.delete(crmSavedFilters).where(eq(crmSavedFilters.id, Number(req.params.id)));
      res.json({ ok: true });
    })
  );

  // ── SECTION 19: DYNAMIC QR CODES, SCANNER ANALYTICS, LOOKUP & HANDOVER ──
  const ALLOWED_QR_HOSTS = new Set([
    'wa.me',
    'api.whatsapp.com',
    'maps.google.com',
    'www.google.com',
    'maps.app.goo.gl',
    'goo.gl',
    'g.page',
    'search.google.com',
  ]);

  function validateQrDestination(qrType: string, rawTarget: string, requestHost?: string): { ok: true; value: string } | { ok: false; error: string } {
    const val = String(rawTarget || '').trim();
    if (!val) return { ok: false, error: 'Destination URL or payload is required.' };
    if (qrType === 'vcard' && val.startsWith('BEGIN:VCARD')) {
      return { ok: true, value: val.slice(0, 4000) };
    }
    if (/^(javascript|data|vbscript|file):/i.test(val)) {
      return { ok: false, error: 'Blocked unsafe URI scheme.' };
    }
    if (val.startsWith('/') && !val.startsWith('//')) {
      return { ok: true, value: val.slice(0, 500) };
    }
    if (val.startsWith('tel:')) {
      const cleaned = val.replace(/\s+/g, '');
      if (!/^tel:\+?[0-9]{7,15}$/.test(cleaned)) {
        return { ok: false, error: 'Invalid telephone number format.' };
      }
      return { ok: true, value: cleaned };
    }
    try {
      const parsed = new URL(val);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return { ok: false, error: 'Only HTTPS/HTTP, tel:, or internal paths are allowed.' };
      }
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '0.0.0.0' ||
        host.startsWith('10.') ||
        host.startsWith('192.168.') ||
        host.startsWith('169.254.') ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host)
      ) {
        return { ok: false, error: 'Private or loopback hostnames are blocked.' };
      }
      const appHost = process.env.APP_URL ? new URL(process.env.APP_URL).hostname.toLowerCase() : '';
      const reqHostname = requestHost ? requestHost.split(':')[0].toLowerCase() : '';
      if (ALLOWED_QR_HOSTS.has(host) || (appHost && host === appHost) || (reqHostname && host === reqHostname)) {
        return { ok: true, value: parsed.toString() };
      }
      return { ok: false, error: `Unsafe external domain blocked: ${host}. Only Mauli Agro domain, WhatsApp, Google Maps, Google Review, and tel: links are permitted.` };
    } catch {
      return { ok: false, error: 'Invalid destination URL format.' };
    }
  }

  function detectDeviceFromUa(ua: string | undefined): string {
    const s = String(ua || '').toLowerCase();
    if (s.includes('android')) return 'Android';
    if (s.includes('iphone') || s.includes('ipad') || s.includes('ios')) return 'iOS';
    return 'Desktop';
  }

  // Public QR codes list (for Product "Share / Show QR" and dynamic code lookup)
  router.get(
    '/qr/public',
    asyncHandler(async (_req, res) => {
      const [rows, gsRows] = await Promise.all([
        db.select().from(qrCodes).where(eq(qrCodes.isActive, true)).orderBy(asc(qrCodes.id)),
        db.select({ scannerEnabled: siteSettings.scannerEnabled }).from(siteSettings).where(eq(siteSettings.id, 1)).limit(1),
      ]);
      res.json({
        scannerEnabled: gsRows[0]?.scannerEnabled !== false,
        items: rows.map(serializeQrCode),
      });
    })
  );

  // Record a scan from the in-browser QR Scanner and resolve destination + customer history
  router.post(
    '/qr/scan',
    asyncHandler(async (req, res) => {
      const { raw_value = '', lang = 'mr', district = 'Hingoli' } = req.body || {};
      const rawStr = String(raw_value || '').trim();
      if (!rawStr) {
        res.status(400).json({ error: 'Scanned QR value is empty.' });
        return;
      }

      const gs = (await db.select({ scannerEnabled: siteSettings.scannerEnabled }).from(siteSettings).where(eq(siteSettings.id, 1)).limit(1))[0];
      if (gs && gs.scannerEnabled === false) {
        res.status(403).json({ error: 'QR Scanner is currently disabled by Admin.' });
        return;
      }

      // Extract short code if scanned URL points to /q/:code or /r/:code
      let extractedCode = '';
      let internalPath = '';
      try {
        if (rawStr.startsWith('/q/') || rawStr.startsWith('/r/')) {
          extractedCode = rawStr.slice(3).split(/[?#]/)[0].trim();
        } else if (rawStr.startsWith('/')) {
          internalPath = rawStr;
        } else if (rawStr.startsWith('http://') || rawStr.startsWith('https://')) {
          const parsed = new URL(rawStr);
          if (parsed.pathname.startsWith('/q/') || parsed.pathname.startsWith('/r/')) {
            extractedCode = parsed.pathname.slice(3).split('/')[0].trim();
          } else if (parsed.hostname === req.hostname || (process.env.APP_URL && parsed.hostname === new URL(process.env.APP_URL).hostname)) {
            internalPath = parsed.pathname + parsed.search;
          }
        }
      } catch {
        // non-URL payload (tel:, VCARD, or SKU code)
      }

      let matchedQr = extractedCode
        ? (await db.select().from(qrCodes).where(eq(qrCodes.code, extractedCode)).limit(1))[0]
        : undefined;

      // Also match direct product slug / product code / order number
      let matchedProduct = matchedQr?.productId
        ? (await db.select().from(products).where(eq(products.id, matchedQr.productId)).limit(1))[0]
        : undefined;

      if (!matchedProduct && internalPath) {
        const slugMatch = /\/(?:mr|hi|en)?\/?products\/([a-z0-9-]+)/i.exec(internalPath);
        if (slugMatch?.[1]) {
          matchedProduct = (await db.select().from(products).where(eq(products.slug, slugMatch[1])).limit(1))[0];
        }
      }
      if (!matchedProduct && !rawStr.includes('://') && !rawStr.startsWith('BEGIN:VCARD') && !rawStr.startsWith('tel:')) {
        matchedProduct = (
          await db
            .select()
            .from(products)
            .where(or(eq(products.slug, rawStr), eq(products.productCode, rawStr.toUpperCase())))
            .limit(1)
        )[0];
        if (!matchedQr && matchedProduct) {
          matchedQr = (await db.select().from(qrCodes).where(eq(qrCodes.productId, matchedProduct.id)).limit(1))[0];
        }
      }

      const device = detectDeviceFromUa(req.headers['user-agent']);
      const cleanLang = ['mr', 'hi', 'en'].includes(lang) ? lang : 'mr';
      const cleanDistrict = String(req.authUser?.district || district || 'Hingoli').slice(0, 60);

      await db.insert(qrScans).values({
        qrCodeId: matchedQr?.id ?? null,
        code: matchedQr?.code || extractedCode || (matchedProduct?.slug ?? ''),
        productId: matchedProduct?.id ?? matchedQr?.productId ?? null,
        userId: req.authUser?.id ?? null,
        scannedValue: rawStr.slice(0, 500),
        scanSource: 'scanner',
        device,
        district: cleanDistrict,
        lang: cleanLang,
      });

      if (matchedQr) {
        await db
          .update(qrCodes)
          .set({ scanCount: sql`${qrCodes.scanCount} + 1` })
          .where(eq(qrCodes.id, matchedQr.id));
      }

      // Save to customer's "My scanned products" if logged in & resolves to a product
      if (req.authUser && matchedProduct) {
        const existingHist = await db
          .select({ id: customerScannedProducts.id })
          .from(customerScannedProducts)
          .where(and(eq(customerScannedProducts.userId, req.authUser.id), eq(customerScannedProducts.productId, matchedProduct.id)))
          .limit(1);
        if (existingHist.length > 0) {
          await db
            .update(customerScannedProducts)
            .set({ scannedAt: new Date(), qrCodeId: matchedQr?.id ?? null })
            .where(eq(customerScannedProducts.id, existingHist[0].id));
        } else {
          await db.insert(customerScannedProducts).values({
            userId: req.authUser.id,
            productId: matchedProduct.id,
            qrCodeId: matchedQr?.id ?? null,
            scannedUrl: `/products/${matchedProduct.slug}`,
            label: matchedProduct.title.en,
          });
        }
      }

      // Determine safe resolution
      const resolvedTarget = matchedQr ? matchedQr.targetUrl : internalPath || (matchedProduct ? `/products/${matchedProduct.slug}` : rawStr);
      const isInternal = resolvedTarget.startsWith('/') && !resolvedTarget.startsWith('//');
      const isSafeExternal =
        resolvedTarget.startsWith('tel:') ||
        resolvedTarget.startsWith('BEGIN:VCARD') ||
        resolvedTarget.startsWith('https://wa.me/') ||
        resolvedTarget.startsWith('https://maps.google.com') ||
        resolvedTarget.startsWith('https://www.google.com/maps') ||
        resolvedTarget.startsWith('https://search.google.com/local/writereview');

      res.json({
        ok: true,
        matchedQr: matchedQr ? serializeQrCode(matchedQr) : null,
        product: matchedProduct ? serializeProduct(matchedProduct) : null,
        resolvedTarget,
        actionType: resolvedTarget.startsWith('BEGIN:VCARD')
          ? 'vcard'
          : isInternal
          ? 'internal'
          : isSafeExternal
          ? 'trusted_external'
          : 'unknown_external',
        qrSourceLabel: matchedProduct ? `QR – ${matchedProduct.title.en}` : matchedQr ? `QR – ${matchedQr.title.en}` : 'QR Scan',
      });
    })
  );

  // Admin & Staff Warehouse/Delivery QR Lookup
  router.get(
    '/qr/lookup',
    requireRole('admin', 'staff'),
    asyncHandler(async (req, res) => {
      const qRaw = String(req.query.q || '').trim();
      if (!qRaw) {
        res.status(400).json({ error: 'Lookup value is required.' });
        return;
      }

      let code = qRaw;
      try {
        if (qRaw.startsWith('http://') || qRaw.startsWith('https://')) {
          const parsed = new URL(qRaw);
          code = parsed.pathname.split('/').filter(Boolean).pop() || qRaw;
        } else if (qRaw.startsWith('/')) {
          code = qRaw.split('/').filter(Boolean).pop() || qRaw;
        }
      } catch {
        // use raw
      }

      const [prodRows, orderRows, quoteRows, custRows] = await Promise.all([
        db
          .select()
          .from(products)
          .where(or(eq(products.slug, code), ilike(products.productCode, code), eq(products.id, Number(code) || -1)))
          .limit(3),
        db
          .select()
          .from(orders)
          .where(or(ilike(orders.orderNumber, `%${code}%`), eq(orders.id, Number(code) || -1)))
          .limit(3),
        db
          .select()
          .from(quotations)
          .where(or(ilike(quotations.quoteNumber, `%${code}%`), eq(quotations.id, Number(code) || -1)))
          .limit(3),
        db
          .select()
          .from(customers)
          .where(or(eq(customers.mobile, code.replace(/\D/g, '').slice(-10) || '__none__'), ilike(customers.corporateCode, code)))
          .limit(3),
      ]);

      res.json({
        query: code,
        products: prodRows.map((p) => serializeProduct(p)),
        orders: orderRows.map((o) => ({
          id: o.id,
          order_number: o.orderNumber,
          product_name: o.productName,
          quantity_kg: o.quantityKg,
          total_inr: o.totalInr,
          status: o.status,
          tracking_note: o.trackingNote,
          created_at: o.createdAt.toISOString(),
        })),
        quotations: quoteRows.map((qt) => ({
          id: qt.id,
          quote_number: qt.quoteNumber,
          customer_name: qt.customerName,
          customer_mobile: qt.customerMobile,
          product_name: qt.productName,
          quantity_kg: qt.quantityKg,
          total_inr: qt.totalInr,
          status: qt.status,
        })),
        customers: custRows.map((c) => ({
          id: c.id,
          name: c.name,
          mobile: c.mobile,
          company_name: c.companyName,
          district: c.district,
          gst_number: c.gstNumber,
          corporate_code: c.corporateCode,
        })),
      });
    })
  );

  // Customer "My scanned products" history
  router.get(
    '/customer/scanned-products',
    requireAuth,
    asyncHandler(async (req, res) => {
      const rows = await db
        .select()
        .from(customerScannedProducts)
        .where(eq(customerScannedProducts.userId, req.authUser!.id))
        .orderBy(desc(customerScannedProducts.scannedAt))
        .limit(30);

      const prodIds = [...new Set(rows.map((r) => r.productId).filter((id): id is number => Boolean(id)))];
      const [prodRows, rateRows] = prodIds.length
        ? await Promise.all([db.select().from(products), db.select().from(rates)])
        : [[], []];
      const prodMap = new Map(prodRows.map((p) => [p.id, p]));
      const rateMap = new Map(rateRows.map((r) => [r.productId, r]));

      res.json({
        items: rows.map((r) => {
          const p = r.productId ? prodMap.get(r.productId) : undefined;
          const rt = r.productId ? rateMap.get(r.productId) : undefined;
          return {
            id: r.id,
            product_id: r.productId,
            slug: p?.slug || null,
            title_mr: p?.title.mr || r.label,
            title_hi: p?.title.hi || r.label,
            title_en: p?.title.en || r.label,
            image_url: p?.imageUrl || '',
            rate_inr: rt?.rateInr ?? null,
            unit: rt?.unit ?? null,
            scanned_url: r.scannedUrl,
            label: r.label,
            scanned_at: r.scannedAt.toISOString(),
          };
        }),
      });
    })
  );

  // Admin QR Codes & Scan Analytics
  router.get(
    '/admin/qr',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const reqDays = Number(req.query.days);
      const days = reqDays === 7 || reqDays === 30 || reqDays === 90 ? reqDays : 7;

      const [qrRows, prodRows, totalRes, devRes, distRes, langRes, topProdRes, timeRes, prodScanRes, recentRes, gsRow] =
        await Promise.all([
          db.select().from(qrCodes).orderBy(asc(qrCodes.id)),
          db.select().from(products).orderBy(asc(products.sortOrder)),
          pool.query(`SELECT COUNT(*)::int as c FROM qr_scans WHERE scanned_at >= NOW() - ($1::int * INTERVAL '1 day')`, [days]),
          pool.query(
            `SELECT device, COUNT(*)::int as count FROM qr_scans
             WHERE scanned_at >= NOW() - ($1::int * INTERVAL '1 day')
             GROUP BY device ORDER BY count DESC`,
            [days]
          ),
          pool.query(
            `SELECT district, COUNT(*)::int as count FROM qr_scans
             WHERE scanned_at >= NOW() - ($1::int * INTERVAL '1 day')
             GROUP BY district ORDER BY count DESC LIMIT 10`,
            [days]
          ),
          pool.query(
            `SELECT lang, COUNT(*)::int as count FROM qr_scans
             WHERE scanned_at >= NOW() - ($1::int * INTERVAL '1 day')
             GROUP BY lang ORDER BY count DESC`,
            [days]
          ),
          pool.query(
            `SELECT s.product_id, p.title->>'en' as title_en, p.slug, COUNT(*)::int as count
             FROM qr_scans s
             JOIN products p ON p.id = s.product_id
             WHERE s.product_id IS NOT NULL AND s.scanned_at >= NOW() - ($1::int * INTERVAL '1 day')
             GROUP BY s.product_id, p.title->>'en', p.slug
             ORDER BY count DESC LIMIT 8`,
            [days]
          ),
          pool.query(
            `SELECT
               to_char(date_trunc('day', s.scanned_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') as day_key,
               COUNT(*) FILTER (WHERE s.product_id IS NOT NULL)::int as product_qr,
               COUNT(*) FILTER (WHERE s.product_id IS NULL)::int as website_qr,
               COUNT(*)::int as total
             FROM qr_scans s
             WHERE s.scanned_at >= NOW() - ($1::int * INTERVAL '1 day')
             GROUP BY day_key
             ORDER BY day_key ASC`,
            [days]
          ),
          pool.query(
            `SELECT
               s.product_id,
               COUNT(*) FILTER (WHERE s.scan_source = 'scanner' OR q.qr_type = 'product' OR s.product_id IS NOT NULL)::int as product_qr,
               COUNT(*) FILTER (WHERE s.scan_source = 'shortlink' AND q.qr_type IS DISTINCT FROM 'product')::int as shortlink_hits
             FROM qr_scans s
             LEFT JOIN qr_codes q ON q.id = s.qr_code_id
             WHERE s.product_id IS NOT NULL AND s.scanned_at >= NOW() - ($1::int * INTERVAL '1 day')
             GROUP BY s.product_id`,
            [days]
          ),
          db
            .select()
            .from(qrScans)
            .where(sql`${qrScans.scannedAt} >= NOW() - (${days}::int * INTERVAL '1 day')`)
            .orderBy(desc(qrScans.id))
            .limit(30),
          db.select({ scannerEnabled: siteSettings.scannerEnabled }).from(siteSettings).where(eq(siteSettings.id, 1)).limit(1),
        ]);

      const scanByProdMap = new Map<number, number>();
      for (const row of prodScanRes.rows as Array<{ product_id: number; product_qr: number }>) {
        scanByProdMap.set(Number(row.product_id), Number(row.product_qr || 0));
      }

      const qrByProdMap = new Map<number, number>();
      let generalWebsiteQrTotal = 0;
      let productQrCodeTotal = 0;
      for (const q of qrRows) {
        if (q.qrType === 'product' && q.productId) {
          qrByProdMap.set(q.productId, (qrByProdMap.get(q.productId) || 0) + (q.scanCount || 0));
          productQrCodeTotal += q.scanCount || 0;
        } else {
          generalWebsiteQrTotal += q.scanCount || 0;
        }
      }

      const prodQrLogTotal = Array.from(scanByProdMap.values()).reduce((s, n) => s + n, 0);
      const timeRows = timeRes.rows as Array<{ day_key: string; product_qr: number; website_qr: number; total: number }>;
      const websiteQrLogTotal = timeRows.reduce((s, r) => s + Number(r.website_qr || 0), 0);

      const scansPerProduct = prodRows.map((p) => {
        const prodScans = days === 7 ? Math.max(scanByProdMap.get(p.id) || 0, qrByProdMap.get(p.id) || 0) : scanByProdMap.get(p.id) || 0;
        const rawTitle = p.title?.en || p.slug;
        const shortName = rawTitle.length > 18 ? `${rawTitle.slice(0, 17)}…` : rawTitle;
        return {
          name: shortName,
          fullName: rawTitle,
          slug: p.slug,
          productQr: prodScans,
          websiteQr: 0,
          total: prodScans,
        };
      });

      const websiteBucketTotal = days === 7 ? Math.max(generalWebsiteQrTotal, websiteQrLogTotal) : websiteQrLogTotal;
      scansPerProduct.push({
        name: 'General Website QR',
        fullName: 'General Website QR (Home, Rates, WhatsApp, Maps, vCard)',
        slug: 'website-general',
        productQr: 0,
        websiteQr: websiteBucketTotal,
        total: websiteBucketTotal,
      });

      const scansOverTime = timeRows.map((r) => {
        const dt = new Date(`${r.day_key}T00:00:00Z`);
        const label = Number.isNaN(dt.getTime())
          ? r.day_key
          : dt.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', timeZone: 'UTC' });
        return {
          date: r.day_key,
          label,
          productQr: Number(r.product_qr || 0),
          websiteQr: Number(r.website_qr || 0),
          total: Number(r.total || 0),
        };
      });

      const dataPoints = scansOverTime.flatMap((t) => [
        { date: t.date, item: 'Product QRs', source: 'product' as const, scans: t.productQr },
        { date: t.date, item: 'General Website QRs', source: 'website' as const, scans: t.websiteQr },
      ]);

      const mostScannedProduct = (topProdRes.rows[0] as { product_id: number; title_en: string; slug: string; count: number } | undefined) || null;
      const productQrSummary = days === 7 ? Math.max(productQrCodeTotal, prodQrLogTotal) : prodQrLogTotal;
      const websiteQrSummary = websiteBucketTotal;

      res.json({
        scannerEnabled: gsRow[0]?.scannerEnabled !== false,
        qrCodes: qrRows.map(serializeQrCode),
        analytics: {
          days,
          totalScans: days === 7 ? Math.max(totalRes.rows[0]?.c || 0, productQrCodeTotal + generalWebsiteQrTotal) : totalRes.rows[0]?.c || 0,
          sourceSummary: {
            productQr: productQrSummary,
            websiteQr: websiteQrSummary,
          },
          mostScannedProduct,
          dataPoints,
          scansPerProduct,
          scansOverTime,
          byDevice: devRes.rows,
          byDistrict: distRes.rows,
          byLang: langRes.rows,
          topProducts: topProdRes.rows,
          recentScans: recentRes.map((s) => ({
            id: s.id,
            code: s.code,
            scanned_value: s.scannedValue,
            scan_source: s.scanSource,
            device: s.device,
            district: s.district,
            lang: s.lang,
            scanned_at: s.scannedAt.toISOString(),
          })),
        },
      });
    })
  );

  router.post(
    '/admin/qr',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const b = req.body || {};
      const qrType = String(b.qr_type || 'website').trim();
      const rawCode = String(b.code || `${qrType}-${crypto.randomInt(100, 999)}`)
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 64);

      if (!rawCode) {
        res.status(400).json({ error: 'Valid short code slug is required.' });
        return;
      }

      const check = validateQrDestination(qrType, String(b.target_url || ''), req.get('host'));
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }

      const existing = await db.select({ id: qrCodes.id }).from(qrCodes).where(eq(qrCodes.code, rawCode)).limit(1);
      if (existing.length > 0) {
        res.status(409).json({ error: `QR short code "${rawCode}" already exists.` });
        return;
      }

      const inserted = await db
        .insert(qrCodes)
        .values({
          code: rawCode,
          qrType,
          productId: b.product_id ? Number(b.product_id) : null,
          title: {
            mr: String(b.title_mr || b.title_en || rawCode),
            hi: String(b.title_hi || b.title_en || rawCode),
            en: String(b.title_en || rawCode),
          },
          targetUrl: check.value,
          frameText: {
            mr: String(b.frame_text_mr || 'आजचा दर पाहण्यासाठी स्कॅन करा'),
            hi: String(b.frame_text_hi || 'आज का भाव देखने के लिए स्कैन करें'),
            en: String(b.frame_text_en || "Scan for Today's Rate"),
          },
          fgColor: String(b.fg_color || '#2E7D32'),
          accentColor: String(b.accent_color || '#F4C430'),
          includeLogo: b.include_logo !== false,
          isActive: b.is_active !== false,
          createdBy: req.authUser!.name,
        })
        .returning();

      await logAudit(req.authUser!, 'QR_CREATE', 'qr_code', inserted[0].code, `Created dynamic QR /q/${inserted[0].code} -> ${check.value}`, getClientIp(req));
      res.status(201).json({ qr: serializeQrCode(inserted[0]) });
    })
  );

  router.put(
    '/admin/qr/:id',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const cur = (await db.select().from(qrCodes).where(eq(qrCodes.id, id)).limit(1))[0];
      if (!cur) {
        res.status(404).json({ error: 'QR code not found.' });
        return;
      }
      const b = req.body || {};
      const nextType = String(b.qr_type || cur.qrType);
      const nextTargetRaw = b.target_url !== undefined ? String(b.target_url) : cur.targetUrl;
      const check = validateQrDestination(nextType, nextTargetRaw, req.get('host'));
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }

      const updated = await db
        .update(qrCodes)
        .set({
          qrType: nextType,
          productId: b.product_id !== undefined ? (b.product_id ? Number(b.product_id) : null) : cur.productId,
          title: {
            mr: b.title_mr ?? cur.title.mr,
            hi: b.title_hi ?? cur.title.hi,
            en: b.title_en ?? cur.title.en,
          },
          targetUrl: check.value,
          frameText: {
            mr: b.frame_text_mr ?? cur.frameText.mr,
            hi: b.frame_text_hi ?? cur.frameText.hi,
            en: b.frame_text_en ?? cur.frameText.en,
          },
          fgColor: b.fg_color ?? cur.fgColor,
          accentColor: b.accent_color ?? cur.accentColor,
          includeLogo: typeof b.include_logo === 'boolean' ? b.include_logo : cur.includeLogo,
          isActive: typeof b.is_active === 'boolean' ? b.is_active : cur.isActive,
          updatedAt: new Date(),
        })
        .where(eq(qrCodes.id, id))
        .returning();

      await logAudit(req.authUser!, 'QR_UPDATE_DESTINATION', 'qr_code', cur.code, `Updated /q/${cur.code} destination -> ${check.value}`, getClientIp(req));
      res.json({ qr: serializeQrCode(updated[0]) });
    })
  );

  router.delete(
    '/admin/qr/:id',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const cur = (await db.select().from(qrCodes).where(eq(qrCodes.id, id)).limit(1))[0];
      if (!cur) {
        res.status(404).json({ error: 'QR code not found.' });
        return;
      }
      await db.delete(qrCodes).where(eq(qrCodes.id, id));
      await logAudit(req.authUser!, 'QR_DELETE', 'qr_code', cur.code, `Deleted dynamic QR /q/${cur.code}`, getClientIp(req));
      res.json({ ok: true });
    })
  );

  router.patch(
    '/admin/scanner-toggle',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const enabled = Boolean(req.body?.enabled);
      await db
        .update(siteSettings)
        .set({ scannerEnabled: enabled, updatedBy: req.authUser!.name, updatedAt: new Date() })
        .where(eq(siteSettings.id, 1));
      await logAudit(req.authUser!, 'SCANNER_TOGGLE', 'site_settings', '1', `Set global QR scanner ${enabled ? 'ON' : 'OFF'}`, getClientIp(req));
      invalidateBootstrapCache();
      broadcast('cms:updated', { scannerEnabled: enabled });
      res.json({ ok: true, scannerEnabled: enabled });
    })
  );

  // Admin Full Database Backup Export (Client Handover Deliverable)
  router.get(
    '/admin/backup/export',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const [prods, rateList, histList, transList, seoList, blogList, galList, testList, faqList, mediaList, qrList, custList, leadList, ordList, quoteList, gsList] =
        await Promise.all([
          db.select().from(products),
          db.select().from(rates),
          db.select().from(rateHistory),
          db.select().from(translations),
          db.select().from(seoMeta),
          db.select().from(blogPosts),
          db.select().from(galleryItems),
          db.select().from(testimonials),
          db.select().from(faqs),
          db.select().from(mediaLibrary),
          db.select().from(qrCodes),
          db.select().from(customers),
          db.select().from(leads),
          db.select().from(orders),
          db.select().from(quotations),
          db.select().from(siteSettings),
        ]);

      await logAudit(req.authUser!, 'HANDOVER_BACKUP_EXPORT', 'system', 'backup', 'Exported full Cloud SQL JSON handover backup', getClientIp(req));
      const payload = {
        exportedAt: new Date().toISOString(),
        brand: 'Mauli Agro',
        tables: {
          site_settings: gsList,
          products: prods,
          rates: rateList,
          rate_history: histList,
          translations: transList,
          seo_meta: seoList,
          blog_posts: blogList,
          gallery_items: galList,
          testimonials: testList,
          faqs: faqList,
          media_library: mediaList,
          qr_codes: qrList,
          customers: custList,
          leads: leadList,
          orders: ordList,
          quotations: quoteList,
        },
      };
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="mauli-agro-backup-${new Date().toISOString().slice(0, 10)}.json"`);
      res.send(JSON.stringify(payload, null, 2));
    })
  );

  // Operational Status Check (Handover Operations Status Panel)
  router.get(
    '/status',
    asyncHandler(async (_req, res) => {
      const [prodCnt, gsRow] = await Promise.all([
        db.select({ c: sql<number>`count(*)::int` }).from(products),
        db.select({ scannerEnabled: siteSettings.scannerEnabled }).from(siteSettings).where(eq(siteSettings.id, 1)).limit(1),
      ]);
      res.json({
        ok: true,
        uptimeSec: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
        services: {
          webApplication: 'Operational',
          dataStore: prodCnt[0]?.c >= 0 ? 'Operational' : 'Degraded',
          liveRateStream: 'Operational',
          qrScanner: gsRow[0]?.scannerEnabled !== false ? 'Enabled' : 'Disabled',
        },
      });
    })
  );

  return router;
}

export function registerSeoStaticRoutes(app: express.Express) {
  // Dynamic QR short-link resolver (/q/:code and /r/:code) — updates destination without reprinting
  const handleDynamicQrRedirect: express.RequestHandler = async (req, res) => {
    try {
      await ensureSeeded();
      const code = String(req.params.code || '').trim().toLowerCase();
      const qr = (await db.select().from(qrCodes).where(and(eq(qrCodes.code, code), eq(qrCodes.isActive, true))).limit(1))[0];
      if (!qr) {
        res.redirect(302, '/mr/products');
        return;
      }

      const rawCookie = String(req.headers.cookie || '');
      const cookieLang = /mauli_lang=(mr|hi|en)/.exec(rawCookie)?.[1];
      const qLang = typeof req.query.lang === 'string' && ['mr', 'hi', 'en'].includes(req.query.lang) ? req.query.lang : null;
      const lang = qLang || cookieLang || 'mr';

      const ua = String(req.headers['user-agent'] || '').toLowerCase();
      const device = ua.includes('android') ? 'Android' : ua.includes('iphone') || ua.includes('ipad') ? 'iOS' : 'Desktop';

      await Promise.all([
        db.insert(qrScans).values({
          qrCodeId: qr.id,
          code: qr.code,
          productId: qr.productId,
          scannedValue: `${req.path}`,
          scanSource: 'shortlink',
          device,
          district: 'Hingoli',
          lang,
        }),
        db.update(qrCodes).set({ scanCount: sql`${qrCodes.scanCount} + 1` }).where(eq(qrCodes.id, qr.id)),
      ]);

      const target = qr.targetUrl || '/';
      if (qr.qrType === 'vcard' && target.startsWith('BEGIN:VCARD')) {
        res.setHeader('Content-Type', 'text/vcard; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="mauli-agro-${qr.code}.vcf"`);
        res.send(target);
        return;
      }

      if (target.startsWith('/') && !target.startsWith('//')) {
        const clean = target === '/' ? '' : target;
        const sep = clean.includes('?') ? '&' : '?';
        res.redirect(302, `/${lang}${clean}${sep}qr=${encodeURIComponent(qr.code)}`);
        return;
      }

      if (
        target.startsWith('tel:') ||
        target.startsWith('https://wa.me/') ||
        target.startsWith('https://maps.google.com') ||
        target.startsWith('https://www.google.com/maps') ||
        target.startsWith('https://search.google.com/local/writereview')
      ) {
        res.redirect(302, target);
        return;
      }

      res.redirect(302, `/${lang}`);
    } catch (error) {
      console.error('Dynamic QR redirect error:', error);
      res.redirect(302, '/mr');
    }
  };
  app.get('/q/:code', handleDynamicQrRedirect);
  app.get('/r/:code', handleDynamicQrRedirect);

  app.get('/robots.txt', (req, res) => {
    const base = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${base}/sitemap.xml\n`);
  });

  app.get('/sitemap.xml', async (req, res) => {
    try {
      await ensureSeeded();
      const base = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
      const now = new Date();
      const prodRows = await db.select().from(products);
      const visibleProds = prodRows.filter(
        (p) => p.isVisible === 1 && p.status === 'published' && (!p.scheduledPublishAt || p.scheduledPublishAt <= now)
      );

      const langs = ['mr', 'hi', 'en'];
      const staticPaths = ['', '/products', '/rates', '/about', '/quality', '/gallery', '/blog', '/contact', '/credits', '/mandi/hingoli', '/mandi/vasmat', '/mandi/nanded'];

      const urls: string[] = [];
      for (const p of staticPaths) {
        for (const l of langs) {
          const loc = `${base}/${l}${p}`;
          const alternates = langs
            .map((alt) => `<xhtml:link rel="alternate" hreflang="${alt}" href="${base}/${alt}${p}" />`)
            .join('');
          urls.push(`<url><loc>${loc}</loc>${alternates}<changefreq>daily</changefreq><priority>${p === '' || p === '/rates' ? '1.0' : '0.8'}</priority></url>`);
        }
      }
      for (const prod of visibleProds) {
        for (const l of langs) {
          const loc = `${base}/${l}/products/${prod.slug}`;
          const alternates = langs
            .map((alt) => `<xhtml:link rel="alternate" hreflang="${alt}" href="${base}/${alt}/products/${prod.slug}" />`)
            .join('');
          urls.push(`<url><loc>${loc}</loc>${alternates}<changefreq>daily</changefreq><priority>0.9</priority></url>`);
        }
      }

      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>`;
      res.type('application/xml').send(xml);
    } catch (error) {
      console.error('Sitemap error:', error);
      res.status(500).type('text/plain').send('Sitemap temporarily unavailable');
    }
  });
}

export function register301Redirects(app: express.Express) {
  app.use(async (req, res, next) => {
    if (
      (req.method !== 'GET' && req.method !== 'HEAD') ||
      req.path.startsWith('/api') ||
      req.path.startsWith('/assets') ||
      req.path.startsWith('/uploads') ||
      req.path.startsWith('/q/') ||
      req.path.startsWith('/r/')
    ) {
      next();
      return;
    }
    try {
      const normalized = req.path.length > 1 ? req.path.replace(/\/+$/, '').toLowerCase() : '/';
      const hitRows = await db.select().from(urlRedirects).where(eq(urlRedirects.fromPath, normalized)).limit(1);
      const hit = hitRows[0];
      if (hit) {
        await db.update(urlRedirects).set({ hits: hit.hits + 1 }).where(eq(urlRedirects.id, hit.id));
        res.redirect(301, hit.toPath);
        return;
      }
    } catch {
      // ignore redirect lookup error so SPA still loads
    }
    next();
  });
}
