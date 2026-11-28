import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export interface LocalizedText {
  mr: string;
  hi: string;
  en: string;
}

export interface ProductGalleryPhotoJson {
  url: string;
  title_mr?: string;
  title_hi?: string;
  title_en?: string;
  alt_mr?: string;
  alt_hi?: string;
  alt_en?: string;
}

export interface HeroBannerJson {
  url: string;
  title_mr?: string;
  title_hi?: string;
  title_en?: string;
}

// 1. Roles
export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(), // 'admin' | 'staff' | 'customer'
  description: text('description').notNull().default(''),
  permissions: jsonb('permissions').$type<Record<string, boolean>>().notNull().default({}),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 2. Users (linked to Firebase Auth UID)
export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(), // Firebase Auth UID or synthetic local identifier
    roleId: integer('role_id').references(() => roles.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    mobile: text('mobile').unique(),
    email: text('email').notNull().default(''),
    username: text('username').unique(),
    passwordHash: text('password_hash'),
    role: text('role').notNull().default('customer'), // 'customer' | 'staff' | 'admin'
    businessType: text('business_type').notNull().default('Trader'),
    companyName: text('company_name').notNull().default(''),
    gstNumber: text('gst_number').notNull().default(''),
    district: text('district').notNull().default(''),
    taluka: text('taluka').notNull().default(''),
    pincode: text('pincode').notNull().default(''),
    permissions: jsonb('permissions')
      .$type<Record<string, boolean>>()
      .notNull()
      .default({ crm: true, rates: false, cms: false, products: false, users: false }),
    isActive: integer('is_active').notNull().default(1),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_users_mobile').on(table.mobile), index('idx_users_role').on(table.role)]
);

// 3. Customers (B2B wholesale buyer/corporate profiles)
export const customers = pgTable(
  'customers',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    mobile: text('mobile').notNull().unique(),
    email: text('email').notNull().default(''),
    businessType: text('business_type').notNull().default('Trader'),
    companyName: text('company_name').notNull().default(''),
    gstNumber: text('gst_number').notNull().default(''),
    district: text('district').notNull().default('Hingoli'),
    taluka: text('taluka').notNull().default(''),
    pincode: text('pincode').notNull().default(''),
    corporateCode: text('corporate_code').notNull().default(''),
    branchName: text('branch_name').notNull().default(''),
    isVerified: integer('is_verified').notNull().default(1),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('idx_customers_mobile').on(table.mobile)]
);

// 4. Products (JSONB multilingual columns, image URL paths only)
export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    productCode: text('product_code').notNull().default(''),
    category: text('category').notNull(),
    variety: text('variety').notNull(),
    curcuminPct: text('curcumin_pct').notNull(),
    moisturePct: text('moisture_pct').notNull().default('8-10%'),
    origin: text('origin').notNull().default('Hingoli, Maharashtra'),
    imageUrl: text('image_url').notNull(),
    galleryImages: jsonb('gallery_images').$type<ProductGalleryPhotoJson[]>().notNull().default([]),
    videoUrl: text('video_url').notNull().default(''),
    stockStatus: text('stock_status').notNull().default('In Stock'),
    status: text('status').notNull().default('published'), // 'draft' | 'published'
    isVisible: integer('is_visible').notNull().default(1),
    isFeatured: integer('is_featured').notNull().default(0),
    scheduledPublishAt: timestamp('scheduled_publish_at'),
    sortOrder: integer('sort_order').notNull().default(0),
    title: jsonb('title').$type<LocalizedText>().notNull(),
    shortDesc: jsonb('short_desc').$type<LocalizedText>().notNull().default({ mr: '', hi: '', en: '' }),
    description: jsonb('description').$type<LocalizedText>().notNull(),
    grade: jsonb('grade').$type<LocalizedText>().notNull(),
    packaging: jsonb('packaging').$type<LocalizedText>().notNull(),
    seoTitle: jsonb('seo_title').$type<LocalizedText>().notNull().default({ mr: '', hi: '', en: '' }),
    seoDesc: jsonb('seo_desc').$type<LocalizedText>().notNull().default({ mr: '', hi: '', en: '' }),
    seoKeywords: jsonb('seo_keywords').$type<LocalizedText>().notNull().default({ mr: '', hi: '', en: '' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('idx_products_slug').on(table.slug), index('idx_products_status').on(table.status, table.isVisible)]
);

// 5. Media Library (CDN/cloud paths only, multilingual JSONB title & alt)
export const mediaLibrary = pgTable(
  'media_library',
  {
    id: serial('id').primaryKey(),
    filename: text('filename').notNull(),
    category: text('category').notNull().default('Premium Products'),
    tags: text('tags').notNull().default(''),
    url: text('url').notNull(),
    thumbUrl: text('thumb_url').notNull().default(''),
    mediumUrl: text('medium_url').notNull().default(''),
    largeUrl: text('large_url').notNull().default(''),
    mimeType: text('mime_type').notNull().default('image/webp'),
    fileSize: integer('file_size').notNull().default(0),
    width: integer('width').notNull().default(0),
    height: integer('height').notNull().default(0),
    watermarked: integer('watermarked').notNull().default(0),
    title: jsonb('title').$type<LocalizedText>().notNull().default({ mr: '', hi: '', en: '' }),
    alt: jsonb('alt').$type<LocalizedText>().notNull().default({ mr: '', hi: '', en: '' }),
    uploadedBy: text('uploaded_by').notNull().default('Admin'),
    deletedAt: timestamp('deleted_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_media_category_deleted').on(table.category, table.deletedAt)]
);

// 6. Product Images (normalized multi-image product gallery relation)
export const productImages = pgTable(
  'product_images',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    mediaId: integer('media_id').references(() => mediaLibrary.id, { onDelete: 'set null' }),
    url: text('url').notNull(),
    isCover: boolean('is_cover').notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    title: jsonb('title').$type<LocalizedText>().notNull().default({ mr: '', hi: '', en: '' }),
    alt: jsonb('alt').$type<LocalizedText>().notNull().default({ mr: '', hi: '', en: '' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_product_images_product').on(table.productId, table.sortOrder)]
);

// 7. Live Rates
export const rates = pgTable('rates', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .notNull()
    .unique()
    .references(() => products.id, { onDelete: 'cascade' }),
  grade: text('grade').notNull(),
  unit: text('unit').notNull().default('Quintal'),
  rateInr: doublePrecision('rate_inr').notNull(),
  prevRateInr: doublePrecision('prev_rate_inr').notNull(),
  minOrderKg: integer('min_order_kg').notNull().default(100),
  scheduledRateInr: doublePrecision('scheduled_rate_inr'),
  scheduledAt: timestamp('scheduled_at'),
  updatedBy: text('updated_by').notNull().default('System'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 8. Rate History (indexed on recorded_date)
export const rateHistory = pgTable(
  'rate_history',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    rateInr: doublePrecision('rate_inr').notNull(),
    recordedDate: text('recorded_date').notNull(), // YYYY-MM-DD
    recordedAt: timestamp('recorded_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_rate_history_date').on(table.recordedDate),
    index('idx_rate_history_product_date').on(table.productId, table.recordedDate),
  ]
);

// 9. Leads (CRM pipeline, indexed on status)
export const leads = pgTable(
  'leads',
  {
    id: serial('id').primaryKey(),
    customerId: integer('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    mobile: text('mobile').notNull(),
    email: text('email').notNull().default(''),
    businessType: text('business_type').notNull().default('Trader'),
    company: text('company').notNull().default(''),
    district: text('district').notNull().default('Hingoli'),
    source: text('source').notNull().default('website_form'),
    status: text('status').notNull().default('New'), // 'New' | 'Contacted' | 'Quotation Sent' | 'Negotiation' | 'Won' | 'Lost'
    productInterest: text('product_interest').notNull().default(''),
    quantityKg: integer('quantity_kg').notNull().default(500),
    estimatedValueInr: doublePrecision('estimated_value_inr').notNull().default(0),
    assignedStaffId: integer('assigned_staff_id').references(() => users.id, { onDelete: 'set null' }),
    tags: text('tags').notNull().default(''),
    followUpDate: text('follow_up_date').notNull().default(''),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_leads_status').on(table.status), index('idx_leads_mobile').on(table.mobile)]
);

// 10. CRM Activities
export const crmActivities = pgTable(
  'crm_activities',
  {
    id: serial('id').primaryKey(),
    leadId: integer('lead_id').references(() => leads.id, { onDelete: 'cascade' }),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    actorName: text('actor_name').notNull(),
    activityType: text('activity_type').notNull(),
    summary: text('summary').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_crm_activities_lead').on(table.leadId)]
);

// 11. Quotations
export const quotations = pgTable('quotations', {
  id: serial('id').primaryKey(),
  quoteNumber: text('quote_number').notNull().unique(),
  customerId: integer('customer_id').references(() => customers.id, { onDelete: 'set null' }),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  leadId: integer('lead_id').references(() => leads.id, { onDelete: 'set null' }),
  customerName: text('customer_name').notNull(),
  customerMobile: text('customer_mobile').notNull(),
  companyName: text('company_name').notNull().default(''),
  district: text('district').notNull().default(''),
  gstNumber: text('gst_number').notNull().default(''),
  productId: integer('product_id')
    .notNull()
    .references(() => products.id, { onDelete: 'cascade' }),
  productName: text('product_name').notNull(),
  grade: text('grade').notNull(),
  quantityKg: integer('quantity_kg').notNull(),
  unitRatePerKg: doublePrecision('unit_rate_per_kg').notNull(),
  subtotalInr: doublePrecision('subtotal_inr').notNull(),
  gstInr: doublePrecision('gst_inr').notNull(),
  totalInr: doublePrecision('total_inr').notNull(),
  lang: text('lang').notNull().default('mr'),
  status: text('status').notNull().default('Sent'),
  validUntil: text('valid_until').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 12. Site Settings (JSONB multilingual branding + layout)
export const siteSettings = pgTable('site_settings', {
  id: integer('id').primaryKey(), // singleton row id = 1
  businessName: jsonb('business_name')
    .$type<LocalizedText>()
    .notNull()
    .default({ mr: 'माऊली अ‍ॅग्रो', hi: 'माउली एग्रो', en: 'Mauli Agro' }),
  ownerName: jsonb('owner_name')
    .$type<LocalizedText>()
    .notNull()
    .default({ mr: 'बाबाराव कदम', hi: 'बाबाराव कदम', en: 'Babarao Kadam' }),
  logoUrl: text('logo_url').notNull().default('/assets/aistudio/17_87aab12c.png'),
  heroImageUrl: text('hero_image_url').notNull().default('/assets/aistudio/hero-turmeric.jpg_685cb79f.png'),
  heroBanners: jsonb('hero_banners').$type<HeroBannerJson[]>().notNull().default([]),
  aboutImageUrl: text('about_image_url').notNull().default('/assets/aistudio/about-image_b101e142.png'),
  phone1: text('phone1').notNull().default('+91 9822558922'),
  phone2: text('phone2').notNull().default('+91 7447239908'),
  whatsapp: text('whatsapp').notNull().default('919822558922'),
  email: text('email').notNull().default('sales@mauliagro.in'),
  address: jsonb('address')
    .$type<LocalizedText>()
    .notNull()
    .default({
      mr: 'गट क्र. ४४, नांदेड रोड, मळवटा, ता. वसमत, जि. हिंगोली, महाराष्ट्र ४३१५१२',
      hi: 'गट क्र. 44, नांदेड रोड, मलवटा, ता. वसमत, जि. हिंगोली, महाराष्ट्र 431512',
      en: 'Gat No. 44, Nanded Road, Malvata, Tq. Vasmat, Dist. Hingoli, Maharashtra 431512',
    }),
  fssai: text('fssai').notNull().default('11524041000218'),
  apmc: text('apmc').notNull().default('APMC-VSM-2019-448'),
  gst: text('gst').notNull().default('27ABKPK8922H1Z4'),
  socialFacebook: text('social_facebook').notNull().default(''),
  socialInstagram: text('social_instagram').notNull().default(''),
  socialYoutube: text('social_youtube').notNull().default(''),
  accentColor: text('accent_color').notNull().default('#F4C430'),
  secondaryColor: text('secondary_color').notNull().default('#EAA221'),
  greenColor: text('green_color').notNull().default('#2E7D32'),
  textColor: text('text_color').notNull().default('#3E2723'),
  langLabels: jsonb('lang_labels')
    .$type<LocalizedText>()
    .notNull()
    .default({ mr: 'मराठी', hi: 'हिंदी', en: 'English' }),
  defaultSeoTitle: text('default_seo_title').notNull().default('Mauli Agro – Wholesale Turmeric Hingoli, Maharashtra'),
  defaultSeoDesc: text('default_seo_desc')
    .notNull()
    .default('Farm-fresh, chemical-free wholesale turmeric supplier in Hingoli, Maharashtra.'),
  headerNav: jsonb('header_nav').$type<Array<Record<string, unknown>>>().notNull().default([]),
  footerLinks: jsonb('footer_links').$type<Array<Record<string, unknown>>>().notNull().default([]),
  trustBadges: jsonb('trust_badges').$type<Array<Record<string, unknown>>>().notNull().default([]),
  versionNumber: integer('version_number').notNull().default(1),
  scannerEnabled: boolean('scanner_enabled').notNull().default(true),
  developerCreditEnabled: boolean('developer_credit_enabled').notNull().default(true),
  developerCredit: jsonb('developer_credit')
    .$type<LocalizedText>()
    .notNull()
    .default({
      mr: 'वेबसाइट निर्मिती: गौरी तावडे',
      hi: 'वेबसाइट निर्माण: गौरी तावडे',
      en: 'Website built by Gauri Tawade',
    }),
  developerUrl: text('developer_url').notNull().default('https://www.linkedin.com'),
  updatedBy: text('updated_by').notNull().default('System'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 13. Translations (JSONB multilingual map per translation key)
export const translations = pgTable('translations', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  section: text('section').notNull().default('general'),
  values: jsonb('values').$type<LocalizedText>().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 14. SEO Meta (JSONB multilingual SEO tags per page)
export const seoMeta = pgTable('seo_meta', {
  id: serial('id').primaryKey(),
  pageKey: text('page_key').notNull().unique(),
  title: jsonb('title').$type<LocalizedText>().notNull(),
  description: jsonb('description').$type<LocalizedText>().notNull(),
  keywords: jsonb('keywords').$type<LocalizedText>().notNull().default({ mr: '', hi: '', en: '' }),
  h1: jsonb('h1').$type<LocalizedText>().notNull().default({ mr: '', hi: '', en: '' }),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 15. Audit Log
export const auditLog = pgTable(
  'audit_log',
  {
    id: serial('id').primaryKey(),
    actorId: integer('actor_id'),
    actorName: text('actor_name').notNull(),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull().default(''),
    details: text('details').notNull().default(''),
    ipAddress: text('ip_address').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_audit_entity').on(table.entityType, table.createdAt)]
);

// ── SUPPORTING PLATFORM TABLES ───────────────────────────────────────────────

export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  orderNumber: text('order_number').notNull().unique(),
  customerId: integer('customer_id').references(() => customers.id, { onDelete: 'set null' }),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  quotationId: integer('quotation_id').references(() => quotations.id, { onDelete: 'set null' }),
  productId: integer('product_id')
    .notNull()
    .references(() => products.id, { onDelete: 'cascade' }),
  productName: text('product_name').notNull(),
  quantityKg: integer('quantity_kg').notNull(),
  totalInr: doublePrecision('total_inr').notNull(),
  status: text('status').notNull().default('Confirmed'),
  trackingNote: text('tracking_note').notNull().default(''),
  bulkBatchId: text('bulk_batch_id').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const savedProducts = pgTable(
  'saved_products',
  {
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.productId] })]
);

export const rateAlerts = pgTable('rate_alerts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  mobile: text('mobile').notNull(),
  productId: integer('product_id')
    .notNull()
    .references(() => products.id, { onDelete: 'cascade' }),
  targetRateQuintal: doublePrecision('target_rate_quintal').notNull(),
  channel: text('channel').notNull().default('whatsapp'),
  isTriggered: integer('is_triggered').notNull().default(0),
  triggeredAt: timestamp('triggered_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const otpSessions = pgTable(
  'otp_sessions',
  {
    id: serial('id').primaryKey(),
    identifier: text('identifier').notNull(),
    purpose: text('purpose').notNull(),
    otpHash: text('otp_hash').notNull(),
    attempts: integer('attempts').notNull().default(0),
    expiresAt: integer('expires_at').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [index('idx_otp_identifier').on(table.identifier, table.purpose)]
);

export const blogPosts = pgTable('blog_posts', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  category: text('category').notNull(),
  imageUrl: text('image_url').notNull(),
  publishedDate: text('published_date').notNull(),
  readMinutes: integer('read_minutes').notNull().default(4),
  title: jsonb('title').$type<LocalizedText>().notNull(),
  excerpt: jsonb('excerpt').$type<LocalizedText>().notNull(),
  body: jsonb('body').$type<LocalizedText>().notNull(),
  seoTitle: jsonb('seo_title').$type<LocalizedText>().notNull().default({ mr: '', hi: '', en: '' }),
});

export const galleryItems = pgTable('gallery_items', {
  id: serial('id').primaryKey(),
  category: text('category').notNull(),
  imageUrl: text('image_url').notNull(),
  caption: jsonb('caption').$type<LocalizedText>().notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  isVisible: integer('is_visible').notNull().default(1),
});

export const testimonials = pgTable('testimonials', {
  id: serial('id').primaryKey(),
  authorName: text('author_name').notNull(),
  organization: text('organization').notNull(),
  district: text('district').notNull(),
  role: jsonb('role').$type<LocalizedText>().notNull(),
  quote: jsonb('quote').$type<LocalizedText>().notNull(),
  imageUrl: text('image_url').notNull().default(''),
  rating: integer('rating').notNull().default(5),
});

export const faqs = pgTable('faqs', {
  id: serial('id').primaryKey(),
  category: text('category').notNull().default('Wholesale & Quality'),
  sortOrder: integer('sort_order').notNull().default(0),
  question: jsonb('question').$type<LocalizedText>().notNull(),
  answer: jsonb('answer').$type<LocalizedText>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const settingsVersions = pgTable('settings_versions', {
  id: serial('id').primaryKey(),
  versionNumber: integer('version_number').notNull(),
  snapshot: jsonb('snapshot').$type<Record<string, unknown>>().notNull(),
  changeNote: text('change_note').notNull().default(''),
  publishedBy: text('published_by').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const urlRedirects = pgTable('url_redirects', {
  id: serial('id').primaryKey(),
  fromPath: text('from_path').notNull().unique(),
  toPath: text('to_path').notNull(),
  hits: integer('hits').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const searchLogs = pgTable(
  'search_logs',
  {
    id: serial('id').primaryKey(),
    query: text('query').notNull(),
    normalizedQuery: text('normalized_query').notNull(),
    lang: text('lang').notNull().default('mr'),
    resultCount: integer('result_count').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_search_logs_norm').on(table.normalizedQuery, table.createdAt)]
);

export const crmSavedFilters = pgTable('crm_saved_filters', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  filter: jsonb('filter').$type<Record<string, unknown>>().notNull(),
  createdBy: text('created_by').notNull().default('System'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 16. Dynamic QR Codes
export const qrCodes = pgTable(
  'qr_codes',
  {
    id: serial('id').primaryKey(),
    code: text('code').notNull().unique(),
    qrType: text('qr_type').notNull().default('website'), // website | product | rates | whatsapp | call | maps | vcard | review | registration | order | customer
    title: jsonb('title').$type<LocalizedText>().notNull(),
    targetUrl: text('target_url').notNull(),
    productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
    frameText: jsonb('frame_text')
      .$type<LocalizedText>()
      .notNull()
      .default({ mr: 'आजचा दर पाहण्यासाठी स्कॅन करा', hi: 'आज का भाव देखने के लिए स्कैन करें', en: 'Scan for Live Rate' }),
    fgColor: text('fg_color').notNull().default('#2E7D32'),
    accentColor: text('accent_color').notNull().default('#F4C430'),
    includeLogo: boolean('include_logo').notNull().default(true),
    isActive: boolean('is_active').notNull().default(true),
    scanCount: integer('scan_count').notNull().default(0),
    createdBy: text('created_by').notNull().default('System'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('idx_qr_codes_code').on(table.code), index('idx_qr_codes_type').on(table.qrType)]
);

// 17. QR Scan Analytics Events
export const qrScans = pgTable(
  'qr_scans',
  {
    id: serial('id').primaryKey(),
    qrCodeId: integer('qr_code_id').references(() => qrCodes.id, { onDelete: 'set null' }),
    code: text('code').notNull().default(''),
    productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    scannedValue: text('scanned_value').notNull().default(''),
    scanSource: text('scan_source').notNull().default('scanner'), // scanner | shortlink
    device: text('device').notNull().default('Desktop'), // Android | iOS | Desktop
    district: text('district').notNull().default('Hingoli'),
    lang: text('lang').notNull().default('mr'),
    scannedAt: timestamp('scanned_at').defaultNow().notNull(),
  },
  (table) => [index('idx_qr_scans_code').on(table.code, table.scannedAt), index('idx_qr_scans_product').on(table.productId)]
);

// 18. Customer Scanned Products History
export const customerScannedProducts = pgTable(
  'customer_scanned_products',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    productId: integer('product_id').references(() => products.id, { onDelete: 'cascade' }),
    qrCodeId: integer('qr_code_id').references(() => qrCodes.id, { onDelete: 'set null' }),
    scannedUrl: text('scanned_url').notNull().default(''),
    label: text('label').notNull().default(''),
    scannedAt: timestamp('scanned_at').defaultNow().notNull(),
  },
  (table) => [index('idx_customer_scanned_user').on(table.userId, table.scannedAt)]
);

// ── DRIZZLE RELATIONS ────────────────────────────────────────────────────────

export const rolesRelations = relations(roles, ({ many }) => ({
  users: many(users),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  roleDef: one(roles, { fields: [users.roleId], references: [roles.id] }),
  customer: one(customers, { fields: [users.id], references: [customers.userId] }),
  orders: many(orders),
  rateAlerts: many(rateAlerts),
  scannedProducts: many(customerScannedProducts),
}));

export const customersRelations = relations(customers, ({ one, many }) => ({
  user: one(users, { fields: [customers.userId], references: [users.id] }),
  leads: many(leads),
  quotations: many(quotations),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  rate: one(rates, { fields: [products.id], references: [rates.productId] }),
  images: many(productImages),
  rateHistory: many(rateHistory),
  qrCodes: many(qrCodes),
}));

export const productImagesRelations = relations(productImages, ({ one }) => ({
  product: one(products, { fields: [productImages.productId], references: [products.id] }),
  media: one(mediaLibrary, { fields: [productImages.mediaId], references: [mediaLibrary.id] }),
}));

export const ratesRelations = relations(rates, ({ one }) => ({
  product: one(products, { fields: [rates.productId], references: [products.id] }),
}));

export const leadsRelations = relations(leads, ({ one, many }) => ({
  customer: one(customers, { fields: [leads.customerId], references: [customers.id] }),
  assignedStaff: one(users, { fields: [leads.assignedStaffId], references: [users.id] }),
  activities: many(crmActivities),
}));

export const crmActivitiesRelations = relations(crmActivities, ({ one }) => ({
  lead: one(leads, { fields: [crmActivities.leadId], references: [leads.id] }),
}));

export const qrCodesRelations = relations(qrCodes, ({ one, many }) => ({
  product: one(products, { fields: [qrCodes.productId], references: [products.id] }),
  scans: many(qrScans),
}));

export const qrScansRelations = relations(qrScans, ({ one }) => ({
  qrCode: one(qrCodes, { fields: [qrScans.qrCodeId], references: [qrCodes.id] }),
  product: one(products, { fields: [qrScans.productId], references: [products.id] }),
  user: one(users, { fields: [qrScans.userId], references: [users.id] }),
}));

export const customerScannedProductsRelations = relations(customerScannedProducts, ({ one }) => ({
  user: one(users, { fields: [customerScannedProducts.userId], references: [users.id] }),
  product: one(products, { fields: [customerScannedProducts.productId], references: [products.id] }),
  qrCode: one(qrCodes, { fields: [customerScannedProducts.qrCodeId], references: [qrCodes.id] }),
}));
