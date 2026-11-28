import { asc, eq, sql } from 'drizzle-orm';
import {
  db,
  pool,
  ensureRateNotifyListener,
  registerRateNotifyCallback,
  notifyLiveRateChange,
} from '../src/db/index.ts';
import {
  blogPosts,
  customers,
  faqs,
  galleryItems,
  leads,
  mediaLibrary,
  orders,
  productImages,
  products,
  qrCodes,
  rates,
  rateHistory,
  siteSettings,
  testimonials,
  users,
  type LocalizedText,
} from '../src/db/schema.ts';

export { db, pool, ensureRateNotifyListener, registerRateNotifyCallback, notifyLiveRateChange };

export const SCHEMA_SQL_SUMMARY = `-- Cloud SQL PostgreSQL 16 + Drizzle ORM Schema
-- Extensions: pg_trgm, unaccent
-- Core Tables: users, roles, customers, products, product_images, rates, rate_history,
--   leads, crm_activities, quotations, media_library, site_settings, translations,
--   seo_meta, audit_log, orders, saved_products, rate_alerts, otp_sessions,
--   blog_posts, gallery_items, testimonials, faqs, settings_versions, url_redirects,
--   search_logs, crm_saved_filters
-- Indexes: idx_products_slug, idx_rate_history_date, idx_customers_mobile, idx_leads_status`;

export function sanitizeDbError(context: string, error: unknown): Error {
  console.error(`Database query failed [${context}]:`, error);
  return new Error('Database query failed. Please try again later.', { cause: error });
}

export function serializeProduct(
  p: typeof products.$inferSelect,
  rateRow?: typeof rates.$inferSelect | null
) {
  const title = p.title || { mr: '', hi: '', en: '' };
  const shortDesc = p.shortDesc || { mr: '', hi: '', en: '' };
  const desc = p.description || { mr: '', hi: '', en: '' };
  const grade = p.grade || { mr: '', hi: '', en: '' };
  const packaging = p.packaging || { mr: '', hi: '', en: '' };
  const seoTitle = p.seoTitle || { mr: '', hi: '', en: '' };
  const seoDesc = p.seoDesc || { mr: '', hi: '', en: '' };
  const seoKeywords = p.seoKeywords || { mr: '', hi: '', en: '' };
  const galleryArr = Array.isArray(p.galleryImages) ? p.galleryImages : [];

  return {
    id: p.id,
    slug: p.slug,
    product_code: p.productCode,
    category: p.category,
    variety: p.variety,
    curcumin_pct: p.curcuminPct,
    moisture_pct: p.moisturePct,
    origin: p.origin,
    image_url: p.imageUrl,
    gallery_images: galleryArr,
    gallery_images_json: JSON.stringify(galleryArr),
    video_url: p.videoUrl,
    stock_status: p.stockStatus,
    status: p.status,
    is_visible: p.isVisible,
    is_featured: p.isFeatured,
    scheduled_publish_at: p.scheduledPublishAt ? p.scheduledPublishAt.toISOString() : null,
    sort_order: p.sortOrder,
    // JSONB multilingual objects
    title,
    short_desc: shortDesc,
    description: desc,
    grade,
    packaging,
    seo_title: seoTitle,
    seo_desc: seoDesc,
    seo_keywords: seoKeywords,
    // Flat localized fields for UI compatibility
    title_mr: title.mr || '',
    title_hi: title.hi || '',
    title_en: title.en || '',
    short_desc_mr: shortDesc.mr || '',
    short_desc_hi: shortDesc.hi || '',
    short_desc_en: shortDesc.en || '',
    desc_mr: desc.mr || '',
    desc_hi: desc.hi || '',
    desc_en: desc.en || '',
    grade_mr: grade.mr || '',
    grade_hi: grade.hi || '',
    grade_en: grade.en || '',
    packaging_mr: packaging.mr || '',
    packaging_hi: packaging.hi || '',
    packaging_en: packaging.en || '',
    seo_title_mr: seoTitle.mr || '',
    seo_title_hi: seoTitle.hi || '',
    seo_title_en: seoTitle.en || '',
    seo_desc_mr: seoDesc.mr || '',
    seo_desc_hi: seoDesc.hi || '',
    seo_desc_en: seoDesc.en || '',
    seo_keywords_mr: seoKeywords.mr || '',
    seo_keywords_hi: seoKeywords.hi || '',
    seo_keywords_en: seoKeywords.en || '',
    created_at: p.createdAt.toISOString(),
    updated_at: p.updatedAt.toISOString(),
    ...(rateRow
      ? {
          rate_inr: rateRow.rateInr,
          prev_rate_inr: rateRow.prevRateInr,
          unit: rateRow.unit,
          min_order_kg: rateRow.minOrderKg,
        }
      : {}),
  };
}

export function serializeBlogPost(b: typeof blogPosts.$inferSelect) {
  return {
    id: b.id,
    slug: b.slug,
    category: b.category,
    image_url: b.imageUrl,
    published_date: b.publishedDate,
    read_minutes: b.readMinutes,
    title: b.title,
    excerpt: b.excerpt,
    body: b.body,
    seo_title: b.seoTitle,
    title_mr: b.title.mr || '',
    title_hi: b.title.hi || '',
    title_en: b.title.en || '',
    excerpt_mr: b.excerpt.mr || '',
    excerpt_hi: b.excerpt.hi || '',
    excerpt_en: b.excerpt.en || '',
    body_mr: b.body.mr || '',
    body_hi: b.body.hi || '',
    body_en: b.body.en || '',
    seo_title_mr: b.seoTitle?.mr || '',
    seo_title_hi: b.seoTitle?.hi || '',
    seo_title_en: b.seoTitle?.en || '',
  };
}

export function serializeGalleryItem(g: typeof galleryItems.$inferSelect) {
  return {
    id: g.id,
    category: g.category,
    image_url: g.imageUrl,
    caption: g.caption,
    caption_mr: g.caption.mr || '',
    caption_hi: g.caption.hi || '',
    caption_en: g.caption.en || '',
    sort_order: g.sortOrder,
    is_visible: g.isVisible,
  };
}

export function serializeTestimonial(t: typeof testimonials.$inferSelect) {
  return {
    id: t.id,
    author_name: t.authorName,
    organization: t.organization,
    district: t.district,
    role: t.role,
    quote: t.quote,
    role_mr: t.role.mr || '',
    role_hi: t.role.hi || '',
    role_en: t.role.en || '',
    quote_mr: t.quote.mr || '',
    quote_hi: t.quote.hi || '',
    quote_en: t.quote.en || '',
    image_url: t.imageUrl,
    rating: t.rating,
  };
}

export function serializeFaq(f: typeof faqs.$inferSelect) {
  return {
    id: f.id,
    category: f.category,
    sort_order: f.sortOrder,
    question: f.question,
    answer: f.answer,
    question_mr: f.question.mr || '',
    question_hi: f.question.hi || '',
    question_en: f.question.en || '',
    answer_mr: f.answer.mr || '',
    answer_hi: f.answer.hi || '',
    answer_en: f.answer.en || '',
    created_at: f.createdAt.toISOString(),
  };
}

export function serializeMediaItem(m: typeof mediaLibrary.$inferSelect) {
  return {
    id: m.id,
    filename: m.filename,
    category: m.category,
    tags: m.tags,
    url: m.url,
    thumb_url: m.thumbUrl,
    medium_url: m.mediumUrl,
    large_url: m.largeUrl,
    mime_type: m.mimeType,
    file_size: m.fileSize,
    width: m.width,
    height: m.height,
    watermarked: m.watermarked,
    title: m.title,
    alt: m.alt,
    title_mr: m.title.mr || '',
    title_hi: m.title.hi || '',
    title_en: m.title.en || '',
    alt_mr: m.alt.mr || '',
    alt_hi: m.alt.hi || '',
    alt_en: m.alt.en || '',
    uploaded_by: m.uploadedBy,
    deleted_at: m.deletedAt ? m.deletedAt.toISOString() : null,
    created_at: m.createdAt.toISOString(),
    updated_at: m.updatedAt.toISOString(),
  };
}

export function serializeLead(
  l: typeof leads.$inferSelect,
  assignedStaffName?: string | null,
  lastContactAt?: string | null
) {
  return {
    id: l.id,
    customer_id: l.customerId,
    user_id: l.userId,
    name: l.name,
    mobile: l.mobile,
    email: l.email,
    business_type: l.businessType,
    company: l.company,
    district: l.district,
    source: l.source,
    stage: l.status,
    status: l.status,
    product_interest: l.productInterest,
    quantity_kg: l.quantityKg,
    estimated_value_inr: l.estimatedValueInr,
    assigned_staff_id: l.assignedStaffId,
    assigned_staff_name: assignedStaffName ?? null,
    tags: l.tags,
    follow_up_date: l.followUpDate,
    notes: l.notes,
    last_contact_at: lastContactAt || l.updatedAt.toISOString(),
    created_at: l.createdAt.toISOString(),
    updated_at: l.updatedAt.toISOString(),
  };
}

export function serializeBusinessSettings(gs: typeof siteSettings.$inferSelect | undefined) {
  if (!gs) {
    return {
      name: 'Mauli Agro',
      owner: 'Babarao Kadam',
      phones: ['+91 9822558922', '+91 7447239908'],
      whatsapp: '919822558922',
      email: 'sales@mauliagro.in',
      address: 'Gat No. 44, Nanded Road, Malvata, Tq. Vasmat, Dist. Hingoli, Maharashtra 431512',
      fssai: '11524041000218',
      apmc: 'APMC-VSM-2019-448',
      gst: '27ABKPK8922H1Z4',
      header_nav: [],
      footer_links: [],
      trust_badges: [],
      hero_banners: [],
    };
  }
  const bn = gs.businessName || { mr: 'माऊली अ‍ॅग्रो', hi: 'माउली एग्रो', en: 'Mauli Agro' };
  const on = gs.ownerName || { mr: 'बाबाराव कदम', hi: 'बाबाराव कदम', en: 'Babarao Kadam' };
  const addr = gs.address || { mr: '', hi: '', en: '' };
  const ll = gs.langLabels || { mr: 'मराठी', hi: 'हिंदी', en: 'English' };

  return {
    id: gs.id,
    name: bn.en || 'Mauli Agro',
    owner: on.en || 'Babarao Kadam',
    phones: [gs.phone1, gs.phone2].filter(Boolean),
    whatsapp: gs.whatsapp,
    email: gs.email,
    address: addr.en || '',
    fssai: gs.fssai,
    apmc: gs.apmc,
    gst: gs.gst,
    business_name_mr: bn.mr,
    business_name_hi: bn.hi,
    business_name_en: bn.en,
    owner_name_mr: on.mr,
    owner_name_hi: on.hi,
    owner_name_en: on.en,
    logo_url: gs.logoUrl,
    hero_image_url: gs.heroImageUrl,
    hero_banners: Array.isArray(gs.heroBanners) ? gs.heroBanners : [],
    hero_banners_json: JSON.stringify(gs.heroBanners || []),
    about_image_url: gs.aboutImageUrl,
    phone1: gs.phone1,
    phone2: gs.phone2,
    address_mr: addr.mr,
    address_hi: addr.hi,
    address_en: addr.en,
    social_facebook: gs.socialFacebook,
    social_instagram: gs.socialInstagram,
    social_youtube: gs.socialYoutube,
    accent_color: gs.accentColor,
    secondary_color: gs.secondaryColor,
    green_color: gs.greenColor,
    text_color: gs.textColor,
    lang_label_mr: ll.mr,
    lang_label_hi: ll.hi,
    lang_label_en: ll.en,
    default_seo_title: gs.defaultSeoTitle,
    default_seo_desc: gs.defaultSeoDesc,
    header_nav: Array.isArray(gs.headerNav) ? gs.headerNav : [],
    footer_links: Array.isArray(gs.footerLinks) ? gs.footerLinks : [],
    trust_badges: Array.isArray(gs.trustBadges) ? gs.trustBadges : [],
    version_number: gs.versionNumber,
    scanner_enabled: gs.scannerEnabled !== false,
    developer_credit_enabled: gs.developerCreditEnabled !== false,
    developer_credit_mr: gs.developerCredit?.mr || 'वेबसाइट निर्मिती: गौरी तावडे',
    developer_credit_hi: gs.developerCredit?.hi || 'वेबसाइट निर्माण: गौरी तावडे',
    developer_credit_en: gs.developerCredit?.en || 'Website built by Gauri Tawade',
    developer_url: gs.developerUrl || 'https://www.linkedin.com',
    updated_by: gs.updatedBy,
    updated_at: gs.updatedAt.toISOString(),
  };
}

export function serializeQrCode(qr: typeof qrCodes.$inferSelect) {
  return {
    id: qr.id,
    code: qr.code,
    qr_type: qr.qrType,
    title_mr: qr.title?.mr || '',
    title_hi: qr.title?.hi || '',
    title_en: qr.title?.en || '',
    target_url: qr.targetUrl,
    product_id: qr.productId,
    frame_text_mr: qr.frameText?.mr || 'आजचा दर पाहण्यासाठी स्कॅन करा',
    frame_text_hi: qr.frameText?.hi || 'आज का भाव देखने के लिए स्कैन करें',
    frame_text_en: qr.frameText?.en || "Scan for Today's Rate",
    fg_color: qr.fgColor,
    accent_color: qr.accentColor,
    include_logo: qr.includeLogo,
    is_active: qr.isActive,
    scan_count: qr.scanCount,
    created_by: qr.createdBy,
    created_at: qr.createdAt.toISOString(),
    updated_at: qr.updatedAt.toISOString(),
  };
}

export async function syncProductImagesRelation(
  productId: number,
  coverUrl: string,
  gallery: Array<{ url: string; title_mr?: string; title_hi?: string; title_en?: string; alt_mr?: string; alt_hi?: string; alt_en?: string }>
) {
  try {
    await db.delete(productImages).where(eq(productImages.productId, productId));
    const entries: Array<typeof productImages.$inferInsert> = [];
    if (coverUrl) {
      entries.push({
        productId,
        url: coverUrl,
        isCover: true,
        sortOrder: 0,
        title: { mr: '', hi: '', en: '' },
        alt: { mr: '', hi: '', en: '' },
      });
    }
    gallery.forEach((g, idx) => {
      if (!g.url || g.url === coverUrl) return;
      entries.push({
        productId,
        url: g.url,
        isCover: false,
        sortOrder: idx + 1,
        title: { mr: g.title_mr || '', hi: g.title_hi || '', en: g.title_en || '' },
        alt: { mr: g.alt_mr || '', hi: g.alt_hi || '', en: g.alt_en || '' },
      });
    });
    if (entries.length > 0) {
      await db.insert(productImages).values(entries);
    }
  } catch (error) {
    console.warn('Non-blocking product_images sync error:', error);
  }
}

// ── POSTGRESQL jsonb_to_recordset() BULK OPERATIONS ─────────────────────────

export async function bulkUpdateRatesViaRecordSet(
  updates: Array<{ product_id: number; rate_inr: number }>,
  updatedBy: string
): Promise<number> {
  const valid = updates
    .map((u) => ({ product_id: Number(u.product_id), rate_inr: Number(u.rate_inr) }))
    .filter((u) => Number.isFinite(u.product_id) && u.product_id > 0 && Number.isFinite(u.rate_inr) && u.rate_inr > 0);

  if (!valid.length) return 0;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const payloadJson = JSON.stringify(valid);
    const today = new Date().toISOString().slice(0, 10);

    // Update live rates via jsonb_to_recordset
    const updRes = await client.query(
      `UPDATE rates r
       SET prev_rate_inr = r.rate_inr,
           rate_inr = d.rate_inr,
           updated_by = $2,
           updated_at = NOW()
       FROM jsonb_to_recordset($1::jsonb) AS d(product_id int, rate_inr double precision)
       WHERE r.product_id = d.product_id
       RETURNING r.product_id, r.rate_inr`,
      [payloadJson, updatedBy]
    );

    // Upsert/refresh today's rate_history snapshot via jsonb_to_recordset
    await client.query(
      `DELETE FROM rate_history rh
       USING jsonb_to_recordset($1::jsonb) AS d(product_id int, rate_inr double precision)
       WHERE rh.product_id = d.product_id AND rh.recorded_date = $2`,
      [payloadJson, today]
    );

    await client.query(
      `INSERT INTO rate_history (product_id, rate_inr, recorded_date, recorded_at)
       SELECT d.product_id, d.rate_inr, $2, NOW()
       FROM jsonb_to_recordset($1::jsonb) AS d(product_id int, rate_inr double precision)
       JOIN products p ON p.id = d.product_id`,
      [payloadJson, today]
    );

    // Trigger rate alerts that meet target
    await client.query(
      `UPDATE rate_alerts ra
       SET is_triggered = 1, triggered_at = NOW()
       FROM jsonb_to_recordset($1::jsonb) AS d(product_id int, rate_inr double precision)
       WHERE ra.product_id = d.product_id AND ra.is_triggered = 0 AND ra.target_rate_quintal >= d.rate_inr`,
      [payloadJson]
    );

    await client.query('COMMIT');
    return updRes.rowCount || 0;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw sanitizeDbError('bulkUpdateRatesViaRecordSet', error);
  } finally {
    client.release();
  }
}

export interface BulkOrderLineInput {
  order_number: string;
  customer_id: number | null;
  user_id: number;
  quotation_id: number | null;
  product_id: number;
  product_name: string;
  quantity_kg: number;
  total_inr: number;
  status: string;
  tracking_note: string;
  bulk_batch_id: string;
}

export async function bulkInsertOrdersViaRecordSet(items: BulkOrderLineInput[]) {
  if (!items.length) return [];
  try {
    const res = await pool.query(
      `INSERT INTO orders (
         order_number, customer_id, user_id, quotation_id, product_id, product_name,
         quantity_kg, total_inr, status, tracking_note, bulk_batch_id
       )
       SELECT
         d.order_number, d.customer_id, d.user_id, d.quotation_id, d.product_id, d.product_name,
         d.quantity_kg, d.total_inr, COALESCE(d.status, 'Confirmed'), COALESCE(d.tracking_note, ''), COALESCE(d.bulk_batch_id, '')
       FROM jsonb_to_recordset($1::jsonb) AS d(
         order_number text,
         customer_id int,
         user_id int,
         quotation_id int,
         product_id int,
         product_name text,
         quantity_kg int,
         total_inr double precision,
         status text,
         tracking_note text,
         bulk_batch_id text
       )
       RETURNING *`,
      [JSON.stringify(items)]
    );
    return res.rows;
  } catch (error) {
    throw sanitizeDbError('bulkInsertOrdersViaRecordSet', error);
  }
}

export interface CorporateMemberInput {
  uid: string;
  name: string;
  mobile: string;
  email: string;
  business_type: string;
  company_name: string;
  gst_number: string;
  district: string;
  taluka: string;
  pincode: string;
  corporate_code: string;
  branch_name: string;
}

export async function bulkCorporateRegisterViaRecordSet(members: CorporateMemberInput[]) {
  if (!members.length) return { users: [], customers: [] };
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const payload = JSON.stringify(members);

    const userRes = await client.query(
      `INSERT INTO users (
         uid, name, mobile, email, role, business_type, company_name, gst_number, district, taluka, pincode, permissions
       )
       SELECT
         d.uid, d.name, d.mobile, COALESCE(d.email, ''), 'customer', COALESCE(d.business_type, 'Corporate'),
         COALESCE(d.company_name, ''), COALESCE(d.gst_number, ''), COALESCE(d.district, 'Hingoli'),
         COALESCE(d.taluka, ''), COALESCE(d.pincode, ''),
         '{"crm":false,"rates":false,"cms":false,"products":false,"users":false}'::jsonb
       FROM jsonb_to_recordset($1::jsonb) AS d(
         uid text, name text, mobile text, email text, business_type text,
         company_name text, gst_number text, district text, taluka text, pincode text,
         corporate_code text, branch_name text
       )
       ON CONFLICT (mobile) DO UPDATE SET
         name = EXCLUDED.name,
         email = COALESCE(NULLIF(EXCLUDED.email, ''), users.email),
         company_name = EXCLUDED.company_name,
         gst_number = EXCLUDED.gst_number,
         district = EXCLUDED.district,
         taluka = EXCLUDED.taluka,
         pincode = EXCLUDED.pincode,
         updated_at = NOW()
       RETURNING id, uid, name, mobile, email, role, business_type, company_name, gst_number, district`,
      [payload]
    );

    const custRes = await client.query(
      `INSERT INTO customers (
         user_id, name, mobile, email, business_type, company_name, gst_number, district, taluka, pincode, corporate_code, branch_name
       )
       SELECT
         u.id, d.name, d.mobile, COALESCE(d.email, ''), COALESCE(d.business_type, 'Corporate'),
         COALESCE(d.company_name, ''), COALESCE(d.gst_number, ''), COALESCE(d.district, 'Hingoli'),
         COALESCE(d.taluka, ''), COALESCE(d.pincode, ''), COALESCE(d.corporate_code, ''), COALESCE(d.branch_name, '')
       FROM jsonb_to_recordset($1::jsonb) AS d(
         uid text, name text, mobile text, email text, business_type text,
         company_name text, gst_number text, district text, taluka text, pincode text,
         corporate_code text, branch_name text
       )
       JOIN users u ON u.mobile = d.mobile
       ON CONFLICT (mobile) DO UPDATE SET
         name = EXCLUDED.name,
         company_name = EXCLUDED.company_name,
         gst_number = EXCLUDED.gst_number,
         corporate_code = EXCLUDED.corporate_code,
         branch_name = EXCLUDED.branch_name,
         updated_at = NOW()
       RETURNING *`,
      [payload]
    );

    await client.query('COMMIT');
    return { users: userRes.rows, customers: custRes.rows };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw sanitizeDbError('bulkCorporateRegisterViaRecordSet', error);
  } finally {
    client.release();
  }
}
