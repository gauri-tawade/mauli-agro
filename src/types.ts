export type Lang = 'mr' | 'hi' | 'en';

export type RoutePath =
  | '/'
  | '/products'
  | '/rates'
  | '/about'
  | '/quality'
  | '/gallery'
  | '/blog'
  | '/contact'
  | '/search'
  | '/credits'
  | '/handover'
  | '/dashboard'
  | '/admin';

export interface ProductGalleryPhoto {
  url: string;
  title_mr?: string;
  title_hi?: string;
  title_en?: string;
  alt_mr?: string;
  alt_hi?: string;
  alt_en?: string;
}

export interface Product {
  id: number;
  slug: string;
  product_code?: string;
  category: string;
  variety: string;
  curcumin_pct: string;
  moisture_pct: string;
  origin: string;
  image_url: string;
  gallery_images_json?: string;
  video_url?: string;
  stock_status: 'In Stock' | 'Limited Stock' | 'Seasonal Pre-Order' | 'Out of Stock';
  status?: 'draft' | 'published';
  is_visible: number;
  is_featured?: number;
  scheduled_publish_at?: string | null;
  sort_order: number;
  title_mr: string;
  title_hi: string;
  title_en: string;
  short_desc_mr?: string;
  short_desc_hi?: string;
  short_desc_en?: string;
  desc_mr: string;
  desc_hi: string;
  desc_en: string;
  grade_mr: string;
  grade_hi: string;
  grade_en: string;
  packaging_mr: string;
  packaging_hi: string;
  packaging_en: string;
  seo_title_mr: string;
  seo_title_hi: string;
  seo_title_en: string;
  seo_desc_mr: string;
  seo_desc_hi: string;
  seo_desc_en: string;
  seo_keywords_mr?: string;
  seo_keywords_hi?: string;
  seo_keywords_en?: string;
}

export interface LiveRate {
  id: number;
  product_id: number;
  slug: string;
  variety: string;
  category: string;
  curcumin_pct: string;
  moisture_pct: string;
  image_url: string;
  stock_status: string;
  is_visible: number;
  title_mr: string;
  title_hi: string;
  title_en: string;
  grade_mr: string;
  grade_hi: string;
  grade_en: string;
  grade: string;
  unit: string;
  rate_inr: number;
  prev_rate_inr: number;
  min_order_kg: number;
  scheduled_rate_inr: number | null;
  scheduled_at: string | null;
  updated_at: string;
  updated_by: string;
}

export interface RatePoint {
  date: string;
  rate: number;
}

export interface SEOMeta {
  page_key: string;
  lang: Lang;
  title: string;
  description: string;
  keywords: string;
  h1: string;
}

export interface BlogPost {
  id: number;
  slug: string;
  category: string;
  image_url: string;
  published_date: string;
  read_minutes: number;
  title_mr: string;
  title_hi: string;
  title_en: string;
  excerpt_mr: string;
  excerpt_hi: string;
  excerpt_en: string;
  body_mr: string;
  body_hi: string;
  body_en: string;
  seo_title_mr: string;
  seo_title_hi: string;
  seo_title_en: string;
}

export interface GalleryItem {
  id: number;
  category: string;
  image_url: string;
  caption_mr: string;
  caption_hi: string;
  caption_en: string;
  sort_order: number;
  is_visible?: number;
}

export interface FAQItem {
  id: number;
  category: string;
  sort_order: number;
  question_mr: string;
  question_hi: string;
  question_en: string;
  answer_mr: string;
  answer_hi: string;
  answer_en: string;
}

export interface MediaUsageRef {
  type: string;
  id: string | number;
  label: string;
}

export interface MediaItem {
  id: number;
  filename: string;
  category: string;
  tags: string;
  url: string;
  thumb_url: string;
  medium_url: string;
  large_url: string;
  mime_type: string;
  file_size: number;
  width: number;
  height: number;
  watermarked: number;
  title_mr: string;
  title_hi: string;
  title_en: string;
  alt_mr: string;
  alt_hi: string;
  alt_en: string;
  uploaded_by: string;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  usedIn?: MediaUsageRef[];
}

export interface SearchProductHit {
  id: number;
  slug: string;
  product_code?: string;
  title: string;
  desc: string;
  grade: string;
  packaging: string;
  category: string;
  variety: string;
  curcumin_pct: string;
  moisture_pct: string;
  origin: string;
  image_url: string;
  stock_status: string;
  unit?: string;
  rate_inr: number;
  prev_rate_inr: number;
  min_order_kg: number;
  path: string;
  score: number;
}

export interface SearchResponse {
  query: string;
  lang: Lang;
  correctedHint: string | null;
  tookMs: number;
  totalResults: number;
  products: SearchProductHit[];
  blogs: Array<{
    id: number;
    slug: string;
    category: string;
    image_url: string;
    published_date: string;
    read_minutes: number;
    title: string;
    excerpt: string;
    path: string;
  }>;
  faqs: Array<{
    id: number;
    category: string;
    question: string;
    answer: string;
    path: string;
  }>;
  pages: Array<{
    id: string;
    path: string;
    title: string;
    description: string;
  }>;
}

export interface CRMSavedFilter {
  id: number;
  name: string;
  filter_json: string;
  created_by: string;
  created_at: string;
}

export interface SearchAnalytics {
  totalSearches: number;
  topQueries: Array<{ query: string; count: number; avg_results: number; last_searched: string }>;
  zeroResultQueries: Array<{ query: string; count: number; last_searched: string }>;
  trendingQueries?: Array<{ query: string; total_count: number; recent_7d_count: number; last_searched: string }>;
  recentQueries: Array<{ id: number; query: string; lang: string; result_count: number; created_at: string }>;
}

export interface MediaAuditEntry {
  id: number;
  actor_id: number | null;
  actor_name: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details: string;
  created_at: string;
}

export interface HeroBannerItem {
  url: string;
  title_mr?: string;
  title_hi?: string;
  title_en?: string;
}

export interface Testimonial {
  id: number;
  author_name: string;
  organization: string;
  district: string;
  role_mr: string;
  role_hi: string;
  role_en: string;
  quote_mr: string;
  quote_hi: string;
  quote_en: string;
  image_url?: string;
  rating: number;
}

export interface UserProfile {
  id: number;
  name: string;
  mobile: string | null;
  email: string | null;
  username: string | null;
  role: 'customer' | 'staff' | 'admin';
  business_type?: string;
  company_name?: string;
  gst_number?: string;
  district?: string;
  taluka?: string;
  pincode?: string;
  permissions: Record<string, boolean>;
}

export interface Quotation {
  id: number;
  quote_number: string;
  customer_name: string;
  customer_mobile: string;
  company_name: string;
  district: string;
  gst_number: string;
  product_id: number;
  product_name: string;
  grade: string;
  quantity_kg: number;
  unit_rate_per_kg: number;
  subtotal_inr: number;
  gst_inr: number;
  total_inr: number;
  lang: Lang;
  status: string;
  valid_until: string;
  created_at: string;
}

export interface CRMLead {
  id: number;
  name: string;
  mobile: string;
  email: string;
  business_type: string;
  company: string;
  district: string;
  source: string;
  stage: 'New' | 'Contacted' | 'Quotation Sent' | 'Negotiation' | 'Won' | 'Lost';
  product_interest: string;
  quantity_kg: number;
  estimated_value_inr: number;
  assigned_staff_id: number | null;
  assigned_staff_name?: string | null;
  tags: string;
  follow_up_date: string;
  notes: string;
  last_contact_at?: string;
  created_at: string;
  updated_at: string;
}

export interface CRMActivity {
  id: number;
  lead_id: number | null;
  actor_name: string;
  activity_type: string;
  summary: string;
  created_at: string;
}

export interface OrderRecord {
  id: number;
  order_number: string;
  product_id: number;
  product_name: string;
  quantity_kg: number;
  total_inr: number;
  status: string;
  tracking_note: string;
  created_at: string;
}

export interface RateAlert {
  id: number;
  product_id: number;
  target_rate_quintal: number;
  channel: 'whatsapp' | 'sms';
  is_triggered: number;
  current_rate?: number;
  title_mr?: string;
  title_hi?: string;
  title_en?: string;
  created_at: string;
}

export interface NavLinkItem {
  path: string;
  key?: string;
  fallback?: string;
  label_mr?: string;
  label_hi?: string;
  label_en?: string;
  visible?: boolean;
}

export interface TrustBadgeItem {
  id: string;
  icon: 'shield' | 'award' | 'truck' | 'flask';
  label_mr: string;
  label_hi: string;
  label_en: string;
}

export interface BusinessInfo {
  name: string;
  owner: string;
  phones: string[];
  whatsapp: string;
  email?: string;
  address: string;
  fssai: string;
  apmc: string;
  gst: string;
  business_name_mr?: string;
  business_name_hi?: string;
  business_name_en?: string;
  owner_name_mr?: string;
  owner_name_hi?: string;
  owner_name_en?: string;
  logo_url?: string;
  hero_image_url?: string;
  hero_banners?: HeroBannerItem[];
  hero_banners_json?: string;
  about_image_url?: string;
  phone1?: string;
  phone2?: string;
  address_mr?: string;
  address_hi?: string;
  address_en?: string;
  social_facebook?: string;
  social_instagram?: string;
  social_youtube?: string;
  accent_color?: string;
  secondary_color?: string;
  green_color?: string;
  text_color?: string;
  lang_label_mr?: string;
  lang_label_hi?: string;
  lang_label_en?: string;
  default_seo_title?: string;
  default_seo_desc?: string;
  header_nav?: NavLinkItem[];
  footer_links?: NavLinkItem[];
  trust_badges?: TrustBadgeItem[];
  version_number?: number;
  scanner_enabled?: boolean;
  mobile_otp_enabled?: boolean;
  developer_credit_enabled?: boolean;
  developer_credit_mr?: string;
  developer_credit_hi?: string;
  developer_credit_en?: string;
  developer_url?: string;
  updated_by?: string;
  updated_at?: string;
}

export type QRCodeType =
  | 'website'
  | 'product'
  | 'rates'
  | 'whatsapp'
  | 'call'
  | 'maps'
  | 'vcard'
  | 'review'
  | 'registration'
  | 'order'
  | 'customer';

export interface QRCodeItem {
  id: number;
  code: string;
  qr_type: QRCodeType;
  title_mr: string;
  title_hi: string;
  title_en: string;
  target_url: string;
  product_id: number | null;
  frame_text_mr: string;
  frame_text_hi: string;
  frame_text_en: string;
  fg_color: string;
  accent_color: string;
  include_logo: boolean;
  is_active: boolean;
  scan_count: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface QRScanAnalytics {
  days?: number;
  totalScans: number;
  sourceSummary?: {
    productQr: number;
    websiteQr: number;
  };
  mostScannedProduct?: {
    product_id: number;
    title_en: string;
    slug: string;
    count: number;
  } | null;
  dataPoints?: Array<{
    date: string;
    item: string;
    source: 'product' | 'website';
    scans: number;
  }>;
  scansPerProduct?: Array<{
    name: string;
    fullName: string;
    slug: string;
    productQr: number;
    websiteQr: number;
    total: number;
  }>;
  scansOverTime?: Array<{
    date: string;
    label: string;
    productQr: number;
    websiteQr: number;
    total: number;
  }>;
  byDevice: Array<{ device: string; count: number }>;
  byDistrict: Array<{ district: string; count: number }>;
  byLang: Array<{ lang: string; count: number }>;
  topProducts: Array<{ product_id: number; title_en: string; slug: string; count: number }>;
  recentScans: Array<{
    id: number;
    code: string;
    scanned_value: string;
    scan_source: string;
    device: string;
    district: string;
    lang: string;
    scanned_at: string;
  }>;
}

export interface CustomerScannedItem {
  id: number;
  product_id: number | null;
  slug: string | null;
  title_mr: string;
  title_hi: string;
  title_en: string;
  image_url: string;
  rate_inr: number | null;
  unit: string | null;
  scanned_url: string;
  label: string;
  scanned_at: string;
}

export interface SettingsVersion {
  id: number;
  version_number: number;
  change_note: string;
  published_by: string;
  created_at: string;
}

export interface URLRedirect {
  id?: number;
  from_path: string;
  to_path: string;
  hits?: number;
}

export function pickLang<T extends Record<string, unknown>>(row: T, prefix: string, lang: Lang): string {
  const val = row[`${prefix}_${lang}`] ?? row[`${prefix}_en`] ?? row[`${prefix}_mr`] ?? '';
  return String(val);
}

export function unitKgDivisor(unit?: string): number {
  const u = String(unit || 'Quintal').toLowerCase();
  if (u === 'kg') return 1;
  if (u === 'tonne' || u === 'ton' || u === 'mt') return 1000;
  return 100;
}

export function rateToQuintal(rateInr: number, unit?: string): number {
  const div = unitKgDivisor(unit);
  return (rateInr / div) * 100;
}

export function rateToPerKg(rateInr: number, unit?: string): number {
  return rateInr / unitKgDivisor(unit);
}

export function formatUnitShort(unit?: string): string {
  const u = String(unit || 'Quintal').toLowerCase();
  if (u === 'kg') return 'kg';
  if (u === 'tonne' || u === 'ton' || u === 'mt') return 'tonne';
  return 'qtl';
}

