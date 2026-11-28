import { asc, desc } from 'drizzle-orm';
import { db, pool, serializeProduct, serializeBlogPost, serializeFaq } from './db.ts';
import { blogPosts, faqs, products, rates, searchLogs } from '../src/db/schema.ts';

export type SearchLang = 'mr' | 'hi' | 'en';

const TRANSLITERATION_GROUPS: string[][] = [
  ['halad', 'haldi', 'turmeric', 'hald', 'tumeric', 'turmaric', 'हळद', 'हल्दी'],
  ['bhav', 'dar', 'rate', 'rates', 'price', 'mandi', 'bajar', 'भाव', 'दर', 'रेट', 'बाजार', 'मंडी'],
  ['waigaon', 'vaigaon', 'waigon', 'vaigon', 'वायगाव', 'वायगांव'],
  ['rajapuri', 'rajpuri', 'राजपूरी', 'राजापुरी'],
  ['salem', 'selam', 'erode', 'सेलम', 'इरोड'],
  ['alleppey', 'allepey', 'aleppy', 'aleppey', 'अलेप्पी'],
  ['lakadong', 'lakdong', 'lackadong', 'लकाडोंग', 'लाकाडोंग'],
  ['powder', 'powdar', 'pavadhar', 'churna', 'पावडर', 'पाउडर'],
  ['finger', 'fingers', 'kandya', 'kandi', 'halkund', 'कांड्या', 'फिंगर', 'हळकुंड'],
  ['gatha', 'gath', 'gathaa', 'mother', 'rhizome', 'गठा', 'गांठ'],
  ['raw', 'kachchi', 'kacchi', 'kacha', 'unpolished', 'कच्चा', 'कच्ची', 'बिनपॉलिश', 'अनपॉलिश'],
  ['polished', 'polish', 'double', 'single', 'glazed', 'पॉलिश', 'डबल', 'सिंगल'],
  ['organic', 'sendriya', 'jaivik', 'chemical', 'सेंद्रिय', 'ऑर्गेनिक', 'जैविक', 'रसायनमुक्त'],
  ['curcumin', 'karkumin', 'karkyumina', 'कर्क्युमिन', 'करक्यूमिन', 'कर्क्यूमिन'],
  ['hingoli', 'vasmat', 'basmat', 'malvata', 'nanded', 'हिंगोली', 'वसमत', 'मळवटा', 'नांदेड'],
  ['lab', 'report', 'fssai', 'apmc', 'gst', 'quality', 'लॅब', 'लैब', 'रिपोर्ट', 'प्रमाणपत्र', 'गुणवत्ता'],
  ['shetkari', 'kisan', 'farmer', 'farmers', 'शेतकरी', 'किसान'],
  ['vyapari', 'trader', 'wholesale', 'ghauk', 'thok', 'व्यापारी', 'घाऊक', 'थोक'],
  ['export', 'niryat', 'asta', 'निर्यात', 'एक्सपोर्ट'],
  ['quote', 'quotation', 'kotation', 'patrak', 'कोटेशन', 'भावपत्रक'],
  ['aaj', 'today', 'taja', 'live', 'आज', 'आजचे', 'ताजे', 'ताज़ा', 'लाईव्ह'],
];

const TOKEN_EXPANSION_MAP = new Map<string, string[]>();
for (const group of TRANSLITERATION_GROUPS) {
  for (const term of group) {
    TOKEN_EXPANSION_MAP.set(term.toLowerCase(), group);
  }
}
const KNOWN_VOCAB = Array.from(TOKEN_EXPANSION_MAP.keys());

function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  if (Math.abs(m - n) > 3) return 4;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + cost);
      }
      dp[i][j] = val;
    }
  }
  return dp[m][n];
}

export function expandQueryTokens(rawQuery: string): {
  tokens: string[];
  expandedGroups: string[][];
  correctedHint: string | null;
} {
  const clean = rawQuery
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .trim();
  const tokens = clean.split(/\s+/).filter((t) => t.length >= 1);
  const expandedGroups: string[][] = [];
  const correctedParts: string[] = [];
  let hadCorrection = false;

  for (const tok of tokens) {
    const direct = TOKEN_EXPANSION_MAP.get(tok);
    if (direct) {
      expandedGroups.push(direct);
      correctedParts.push(tok);
      continue;
    }

    const prefixHits = KNOWN_VOCAB.filter((v) => tok.length >= 3 && v.startsWith(tok));
    if (prefixHits.length > 0) {
      const merged = new Set<string>([tok]);
      for (const hit of prefixHits) {
        for (const syn of TOKEN_EXPANSION_MAP.get(hit) || [hit]) merged.add(syn);
      }
      expandedGroups.push(Array.from(merged));
      correctedParts.push(prefixHits[0]);
      continue;
    }

    let bestWord: string | null = null;
    let bestDist = tok.length >= 5 ? 2 : 1;
    if (tok.length >= 3) {
      for (const vocabWord of KNOWN_VOCAB) {
        if (Math.abs(vocabWord.length - tok.length) > bestDist) continue;
        const dist = damerauLevenshtein(tok, vocabWord);
        if (dist <= bestDist) {
          bestDist = dist;
          bestWord = vocabWord;
          if (dist === 1) break;
        }
      }
    }

    if (bestWord) {
      const grp = TOKEN_EXPANSION_MAP.get(bestWord) || [bestWord];
      expandedGroups.push([tok, ...grp]);
      correctedParts.push(bestWord);
      hadCorrection = true;
    } else {
      expandedGroups.push([tok]);
      correctedParts.push(tok);
    }
  }

  return {
    tokens,
    expandedGroups,
    correctedHint: hadCorrection ? correctedParts.join(' ') : null,
  };
}

function scoreTextMatch(haystackRaw: string, expandedGroups: string[][]): number {
  if (!expandedGroups.length) return 1;
  const haystack = haystackRaw.toLowerCase();
  const words = haystack.split(/[\s,./()|–-]+/).filter(Boolean);
  let totalScore = 0;
  let matchedGroups = 0;

  for (const grp of expandedGroups) {
    let groupBest = 0;
    for (let idx = 0; idx < grp.length; idx++) {
      const term = grp[idx].toLowerCase();
      if (haystack.includes(term)) {
        groupBest = Math.max(groupBest, idx === 0 ? 12 : 9);
      }
    }
    if (groupBest === 0) {
      const primary = grp[0].toLowerCase();
      if (primary.length >= 4) {
        const maxDist = primary.length >= 6 ? 2 : 1;
        for (const w of words) {
          if (Math.abs(w.length - primary.length) > maxDist) continue;
          const d = damerauLevenshtein(primary, w);
          if (d <= maxDist) {
            groupBest = Math.max(groupBest, d === 1 ? 6 : 4);
            break;
          }
        }
      }
    }
    if (groupBest > 0) {
      matchedGroups += 1;
      totalScore += groupBest;
    }
  }

  if (matchedGroups === 0) return 0;
  if (matchedGroups === expandedGroups.length) {
    totalScore += 10;
  }
  return totalScore;
}

const INFO_PAGES_INDEX = [
  {
    id: 'home',
    path: '/',
    title_mr: 'माऊली अ‍ॅग्रो — मुख्यपृष्ठ',
    title_hi: 'माउली एग्रो — होम पेज',
    title_en: 'Mauli Agro — Home Overview',
    desc_mr: 'वसमत, हिंगोली येथून थेट शेतकरी-ते-खरेदीदार रसायनमुक्त हळद पुरवठा.',
    desc_hi: 'वसमत, हिंगोली से सीधा किसान-से-खरीदार रसायन-मुक्त हल्दी सप्लाई।',
    desc_en: 'Direct farm-to-buyer chemical-free wholesale turmeric from Vasmat, Hingoli.',
    tags: 'home mauli agro babarao kadam turmeric halad haldi hingoli vasmat',
  },
  {
    id: 'rates',
    path: '/rates',
    title_mr: 'आजचे लाईव्ह हळद मंडी भाव आणि बल्क कॅल्क्युलेटर',
    title_hi: 'आज के लाइव हल्दी मंडी भाव और बल्क कैलकुलेटर',
    title_en: "Today's Live Turmeric Rates & Bulk Quote Calculator",
    desc_mr: '३० दिवसांचा भाव ट्रेंड, क्विंटल दर, रेट अलर्ट आणि PDF कोटेशन.',
    desc_hi: '30 दिन का भाव ट्रेंड, क्विंटल दर, रेट अलर्ट और PDF कोटेशन।',
    desc_en: '30-day price history charts, live mandi rates, rate alerts, and instant PDF quotes.',
    tags: 'today turmeric rate halad bhav haldi dar mandi price quintal calculator quotation pdf',
  },
  {
    id: 'products',
    path: '/products',
    title_mr: 'सर्व हळद प्रकार व तुलना (Compare Varieties)',
    title_hi: 'सभी हल्दी किस्में एवं तुलना (Compare Varieties)',
    title_en: 'Turmeric Varieties Catalog & Side-by-Side Comparison',
    desc_mr: 'वायगाव, राजापुरी, सेलम, अलेप्पी, लाकाडोंग व पावडर प्रकार पहा आणि तुलना करा.',
    desc_hi: 'वायगांव, राजापुरी, सेलम, अलेप्पी, लाकाडोंग और पाउडर ग्रेड देखें व तुलना करें।',
    desc_en: 'Browse and compare Waigaon, Rajapuri, Salem, Alleppey, Lakadong & Powder grades.',
    tags: 'products catalog polished turmeric powder raw waigaon salem rajapuri lakadong alleppey compare',
  },
  {
    id: 'quality',
    path: '/quality',
    title_mr: 'गुणवत्ता प्रमाणपत्रे, FSSAI, APMC व HPLC लॅब रिपोर्ट',
    title_hi: 'गुणवत्ता प्रमाणन, FSSAI, APMC एवं HPLC लैब रिपोर्ट',
    title_en: 'Quality Assurance, FSSAI, APMC Licence & Lab Report',
    desc_mr: 'कर्क्युमिन %, ओलावा, लेड-क्रोमेट मुक्त तपासणी व अधिकृत परवाने.',
    desc_hi: 'कर्क्यूमिन %, नमी, लेड-क्रोमेट मुक्त जांच व आधिकारिक लाइसेंस।',
    desc_en: 'Certificate of Analysis, HPLC curcumin testing, moisture limits, FSSAI & GST details.',
    tags: 'quality lab report hplc curcumin fssai apmc gst certificate purity chemical free',
  },
  {
    id: 'about',
    path: '/about',
    title_mr: 'माऊली अ‍ॅग्रो विषयी — बाबाराव कदम व १,२००+ शेतकरी',
    title_hi: 'माउली एग्रो के बारे में — बाबाराव कदम एवं किसान नेटवर्क',
    title_en: 'About Mauli Agro — Babarao Kadam & Partner Farmers',
    desc_mr: 'मळवटा, ता. वसमत येथील प्रोसेसिंग युनिट, गोदाम व २२ राज्यांत पुरवठा.',
    desc_hi: 'मलवटा, ता. वसमत स्थित प्रोसेसिंग यूनिट, गोदाम व 22 राज्यों में सप्लाई।',
    desc_en: 'Our Vasmat APMC sourcing story, processing unit, and pan-India truck dispatch.',
    tags: 'about babarao kadam farmers heritage warehouse vasmat marathwada',
  },
  {
    id: 'gallery',
    path: '/gallery',
    title_mr: 'शेत, प्रक्रिया, पॉलिशिंग व गोदाम गॅलरी',
    title_hi: 'फार्म, प्रोसेसिंग, पॉलिशिंग एवं गोदाम गैलरी',
    title_en: 'Farm Harvest, Processing & Warehouse Gallery',
    desc_mr: 'हळद काढणी, उकळणे, सोलर ड्रायिंग, पॉलिशिंग आणि ट्रक लोडिंग छायाचित्रे.',
    desc_hi: 'हल्दी कटाई, उबालना, सोलर ड्राइंग, पॉलिशिंग और ट्रक लोडिंग तस्वीरें।',
    desc_en: 'Photos of turmeric harvesting, boiling, drying, polishing, grading & loading.',
    tags: 'gallery photos warehouse farm harvest boiling drying polishing packing truck',
  },
  {
    id: 'blog',
    path: '/blog',
    title_mr: 'हळद बाजार विश्लेषण व शेती मार्गदर्शन (Blog)',
    title_hi: 'हल्दी मंडी समाचार एवं कृषि गाइड (Blog)',
    title_en: 'Mandi Market Reports & Turmeric Cultivation Blog',
    desc_mr: 'हिंगोली व सांगली मंडी आवक, कर्क्युमिन निर्यात मागणी आणि साठवणूक माहिती.',
    desc_hi: 'हिंगोली व सांगली मंडी आवक, कर्क्यूमिन निर्यात मांग और भंडारण गाइड।',
    desc_en: 'APMC arrivals, export demand analysis, and chemical-free turmeric storage tips.',
    tags: 'blog articles market news harvest cultivation apmc guide',
  },
  {
    id: 'contact',
    path: '/contact',
    title_mr: 'संपर्क, गोदाम पत्ता व घाऊक चौकशी फॉर्म',
    title_hi: 'संपर्क, गोदाम पता एवं थोक पूछताछ फॉर्म',
    title_en: 'Contact Babarao Kadam, Yard Address & Bulk Inquiry',
    desc_mr: 'गट क्र. ४४, नांदेड रोड, मळवटा, ता. वसमत, जि. हिंगोली · थेट कॉल व WhatsApp.',
    desc_hi: 'गट क्र. 44, नांदेड रोड, मलवटा, ता. वसमत, जि. हिंगोली · कॉल व WhatsApp।',
    desc_en: 'Gat No. 44, Nanded Road, Malvata, Vasmat — direct phone, WhatsApp & bulk inquiry form.',
    tags: 'contact address phone whatsapp inquiry malvata nanded road vasmat hingoli',
  },
  {
    id: 'dashboard',
    path: '/dashboard',
    title_mr: 'ग्राहक पोर्टल — OTP लॉगिन, ऑर्डर व दर अलर्ट',
    title_hi: 'ग्राहक पोर्टल — OTP लॉगिन, ऑर्डर व रेट अलर्ट',
    title_en: 'Buyer & Farmer Portal — OTP Login, Saved Quotes & Rate Alerts',
    desc_mr: 'मोबाईल OTP द्वारे लॉगिन करून दर अलर्ट, कोटेशन व ऑर्डर स्थिती पहा.',
    desc_hi: 'मोबाइल OTP लॉगिन से रेट अलर्ट, कोटेशन व ऑर्डर स्टेटस देखें।',
    desc_en: 'Passwordless mobile OTP login for rate alerts, saved varieties, quotations & orders.',
    tags: 'login otp dashboard customer portal rate alerts saved quotes',
  },
  {
    id: 'mandi-hingoli',
    path: '/mandi/hingoli',
    title_mr: 'हिंगोली जिल्हा हळद घाऊक मंडी हब',
    title_hi: 'हिंगोली जिला हल्दी थोक मंडी हब',
    title_en: 'Hingoli District Turmeric Wholesale & APMC Hub',
    desc_mr: 'हिंगोली बेल्टमधील थेट फार्म-गेट खरेदी व आजचे मंडी दर.',
    desc_hi: 'हिंगोली बेल्ट से सीधी फार्म-गेट खरीद व आज के मंडी भाव।',
    desc_en: 'Direct farm-gate procurement and live wholesale turmeric rates for Hingoli.',
    tags: 'hingoli mandi apmc district wholesale supply',
  },
  {
    id: 'mandi-vasmat',
    path: '/mandi/vasmat',
    title_mr: 'वसमत मंडी हळद घाऊक पुरवठा केंद्र',
    title_hi: 'वसमत मंडी हल्दी थोक सप्लाई केंद्र',
    title_en: 'Vasmat APMC Turmeric Processing & Dispatch Hub',
    desc_mr: 'वसमत यार्डवरून तात्काळ ट्रक लोडिंग व मंडी सेस पावत्यांसह पुरवठा.',
    desc_hi: 'वसमत यार्ड से तुरंत ट्रक लोडिंग व मंडी सेस रसीद के साथ सप्लाई।',
    desc_en: 'Same-day truck dispatch and verified APMC billing from Vasmat Mandi.',
    tags: 'vasmat mandi apmc malvata dispatch wholesale',
  },
];

// No-op hook retained for cache/index symmetry when Admin updates catalog/blogs/FAQs
export function rebuildSearchIndex() {
  invalidateSearchCache();
}

const searchRateWindow = new Map<string, number[]>();
export function checkSearchRateLimit(ip: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const maxReq = 60;
  const arr = (searchRateWindow.get(ip) || []).filter((ts) => now - ts < windowMs);
  if (arr.length >= maxReq) {
    searchRateWindow.set(ip, arr);
    return false;
  }
  arr.push(now);
  searchRateWindow.set(ip, arr);
  return true;
}

export interface SearchQueryOptions {
  q: string;
  lang: SearchLang;
  suggest?: boolean;
  category?: string;
  variety?: string;
  grade?: string;
  stock?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: 'relevance' | 'price_asc' | 'price_desc' | 'newest';
}

interface CachedSearchEntry {
  expiresAt: number;
  payload: {
    query: string;
    lang: SearchLang;
    correctedHint: string | null;
    totalResults: number;
    products: Array<Record<string, unknown>>;
    blogs: Array<Record<string, unknown>>;
    faqs: Array<Record<string, unknown>>;
    pages: Array<Record<string, unknown>>;
  };
}
const searchResultCache = new Map<string, CachedSearchEntry>();

export function invalidateSearchCache() {
  searchResultCache.clear();
}

async function queryPostgresTrgmScores(q: string): Promise<{
  productScores: Map<number, number>;
  blogScores: Map<number, number>;
  faqScores: Map<number, number>;
}> {
  const productScores = new Map<number, number>();
  const blogScores = new Map<number, number>();
  const faqScores = new Map<number, number>();
  if (!q || q.length < 2) return { productScores, blogScores, faqScores };

  try {
    const prodTrgm = await pool.query<{ id: number; sim: number }>(
      `SELECT p.id,
              GREATEST(
                word_similarity(unaccent(lower($1)), unaccent(lower(p.variety || ' ' || p.category || ' ' || p.product_code))),
                word_similarity(unaccent(lower($1)), unaccent(lower(COALESCE(p.title->>'en','') || ' ' || COALESCE(p.title->>'mr','') || ' ' || COALESCE(p.title->>'hi','')))),
                similarity(unaccent(lower($1)), unaccent(lower(COALESCE(p.description->>'en',''))))
              ) AS sim
       FROM products p
       WHERE p.is_visible = 1 AND p.status = 'published'
         AND (
           word_similarity(unaccent(lower($1)), unaccent(lower(p.variety || ' ' || p.category || ' ' || COALESCE(p.title->>'en','') || ' ' || COALESCE(p.title->>'mr','') || ' ' || COALESCE(p.title->>'hi','')))) >= 0.25
           OR unaccent(lower(COALESCE(p.title->>'en','') || ' ' || COALESCE(p.title->>'mr','') || ' ' || COALESCE(p.title->>'hi','') || ' ' || p.variety)) LIKE '%' || unaccent(lower($1)) || '%'
         )
       ORDER BY sim DESC
       LIMIT 30`,
      [q]
    );
    for (const r of prodTrgm.rows) {
      productScores.set(Number(r.id), Math.round(Number(r.sim || 0.3) * 18));
    }

    const blogTrgm = await pool.query<{ id: number; sim: number }>(
      `SELECT b.id,
              word_similarity(unaccent(lower($1)), unaccent(lower(COALESCE(b.title->>'en','') || ' ' || COALESCE(b.title->>'mr','') || ' ' || COALESCE(b.title->>'hi','') || ' ' || b.category))) AS sim
       FROM blog_posts b
       WHERE word_similarity(unaccent(lower($1)), unaccent(lower(COALESCE(b.title->>'en','') || ' ' || COALESCE(b.title->>'mr','') || ' ' || COALESCE(b.title->>'hi','') || ' ' || b.category))) >= 0.25
       ORDER BY sim DESC
       LIMIT 20`,
      [q]
    );
    for (const r of blogTrgm.rows) {
      blogScores.set(Number(r.id), Math.round(Number(r.sim || 0.3) * 14));
    }

    const faqTrgm = await pool.query<{ id: number; sim: number }>(
      `SELECT f.id,
              word_similarity(unaccent(lower($1)), unaccent(lower(COALESCE(f.question->>'en','') || ' ' || COALESCE(f.question->>'mr','') || ' ' || COALESCE(f.question->>'hi','')))) AS sim
       FROM faqs f
       WHERE word_similarity(unaccent(lower($1)), unaccent(lower(COALESCE(f.question->>'en','') || ' ' || COALESCE(f.question->>'mr','') || ' ' || COALESCE(f.question->>'hi','')))) >= 0.25
       ORDER BY sim DESC
       LIMIT 20`,
      [q]
    );
    for (const r of faqTrgm.rows) {
      faqScores.set(Number(r.id), Math.round(Number(r.sim || 0.3) * 12));
    }
  } catch (err) {
    console.warn('pg_trgm query fallback:', (err as Error).message);
  }

  return { productScores, blogScores, faqScores };
}

export async function runPublicSearch(opts: SearchQueryOptions) {
  const start = Date.now();
  const q = (opts.q || '').trim();
  const lang = opts.lang || 'mr';
  const cacheKey = JSON.stringify({
    q: q.toLowerCase(),
    lang,
    suggest: Boolean(opts.suggest),
    category: opts.category || '',
    variety: opts.variety || '',
    grade: opts.grade || '',
    stock: opts.stock || '',
    minPrice: opts.minPrice || 0,
    maxPrice: opts.maxPrice || 0,
    sort: opts.sort || 'relevance',
  });

  const cached = searchResultCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    if (!opts.suggest && q.length >= 2) {
      db.insert(searchLogs)
        .values({
          query: q.slice(0, 120),
          normalizedQuery: q.toLowerCase().slice(0, 120),
          lang,
          resultCount: cached.payload.totalResults,
        })
        .catch(() => {});
    }
    return {
      ...cached.payload,
      tookMs: Math.max(1, Date.now() - start),
      cacheHit: true,
    };
  }

  const { expandedGroups, correctedHint } = expandQueryTokens(q);

  const [trgmScores, rawProdRows, rawRateRows, rawBlogRows, rawFaqRows] = await Promise.all([
    queryPostgresTrgmScores(q),
    db.select().from(products).orderBy(asc(products.sortOrder), asc(products.id)),
    db.select().from(rates),
    db.select().from(blogPosts).orderBy(desc(blogPosts.publishedDate)),
    db.select().from(faqs).orderBy(asc(faqs.sortOrder), asc(faqs.id)),
  ]);

  const rateByPid = new Map<number, typeof rates.$inferSelect>();
  for (const r of rawRateRows) rateByPid.set(r.productId, r);

  const now = new Date();
  const visibleProds = rawProdRows.filter(
    (p) => p.isVisible === 1 && p.status === 'published' && (!p.scheduledPublishAt || p.scheduledPublishAt <= now)
  );

  const scoredProducts = visibleProds
    .map((row) => {
      const rateRow = rateByPid.get(row.id) || null;
      const p = serializeProduct(row, rateRow);
      const rate = Number(p.rate_inr || 16000);

      if (opts.category && opts.category !== 'All' && String(p.category) !== opts.category) return null;
      if (opts.variety && opts.variety !== 'All' && String(p.variety) !== opts.variety) return null;
      if (opts.stock && opts.stock !== 'All' && String(p.stock_status) !== opts.stock) return null;
      if (opts.grade && opts.grade !== 'All') {
        const gAll = `${p.grade_en} ${p.grade_mr} ${p.grade_hi} ${rateRow?.grade || ''}`.toLowerCase();
        if (!gAll.includes(opts.grade.toLowerCase())) return null;
      }
      if (typeof opts.minPrice === 'number' && !Number.isNaN(opts.minPrice) && opts.minPrice > 0 && rate < opts.minPrice) return null;
      if (typeof opts.maxPrice === 'number' && !Number.isNaN(opts.maxPrice) && opts.maxPrice > 0 && rate > opts.maxPrice) return null;

      const haystack = [
        p.title_mr,
        p.title_hi,
        p.title_en,
        p.product_code,
        p.variety,
        p.category,
        p.origin,
        p.curcumin_pct,
        p.grade_mr,
        p.grade_hi,
        p.grade_en,
        p.short_desc_mr,
        p.short_desc_hi,
        p.short_desc_en,
        p.desc_mr,
        p.desc_hi,
        p.desc_en,
        p.seo_keywords_mr,
        p.seo_keywords_hi,
        p.seo_keywords_en,
        p.packaging_en,
        'turmeric halad haldi',
      ].join(' ');

      let score = q ? scoreTextMatch(haystack, expandedGroups) : 10;
      const pgScore = trgmScores.productScores.get(p.id) || 0;
      score += pgScore;
      if (score <= 0) return null;

      const title = String((p as Record<string, unknown>)[`title_${lang}`] || p.title_en);
      const desc = String((p as Record<string, unknown>)[`short_desc_${lang}`] || (p as Record<string, unknown>)[`desc_${lang}`] || p.desc_en);
      const grade = String((p as Record<string, unknown>)[`grade_${lang}`] || p.grade_en);
      const packaging = String((p as Record<string, unknown>)[`packaging_${lang}`] || p.packaging_en);

      return {
        id: Number(p.id),
        slug: String(p.slug),
        product_code: String(p.product_code || ''),
        title,
        desc,
        grade,
        packaging,
        category: String(p.category),
        variety: String(p.variety),
        curcumin_pct: String(p.curcumin_pct),
        moisture_pct: String(p.moisture_pct),
        origin: String(p.origin),
        image_url: String(p.image_url),
        stock_status: String(p.stock_status),
        unit: String(p.unit || 'Quintal'),
        rate_inr: rate,
        prev_rate_inr: Number(p.prev_rate_inr || rate),
        min_order_kg: Number(p.min_order_kg || 100),
        created_at: String(p.created_at || ''),
        path: `/products/${p.slug}`,
        score,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const sortMode = opts.sort || 'relevance';
  scoredProducts.sort((a, b) => {
    if (sortMode === 'price_asc') return a.rate_inr - b.rate_inr;
    if (sortMode === 'price_desc') return b.rate_inr - a.rate_inr;
    if (sortMode === 'newest') return b.id - a.id;
    return b.score - a.score || a.id - b.id;
  });

  const scoredBlogs = rawBlogRows
    .map((row) => {
      const b = serializeBlogPost(row);
      const haystack = [
        b.title_mr,
        b.title_hi,
        b.title_en,
        b.excerpt_mr,
        b.excerpt_hi,
        b.excerpt_en,
        b.body_mr,
        b.body_hi,
        b.body_en,
        b.category,
      ].join(' ');
      let score = q ? scoreTextMatch(haystack, expandedGroups) : 5;
      score += trgmScores.blogScores.get(b.id) || 0;
      if (score <= 0) return null;
      return {
        id: b.id,
        slug: b.slug,
        category: b.category,
        image_url: b.image_url,
        published_date: b.published_date,
        read_minutes: b.read_minutes,
        title: String((b as Record<string, unknown>)[`title_${lang}`] || b.title_en),
        excerpt: String((b as Record<string, unknown>)[`excerpt_${lang}`] || b.excerpt_en),
        path: `/blog/${b.slug}`,
        score,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .sort((a, b) => b.score - a.score);

  const scoredFaqs = rawFaqRows
    .map((row) => {
      const f = serializeFaq(row);
      const haystack = [
        f.question_mr,
        f.question_hi,
        f.question_en,
        f.answer_mr,
        f.answer_hi,
        f.answer_en,
        f.category,
      ].join(' ');
      let score = q ? scoreTextMatch(haystack, expandedGroups) : 4;
      score += trgmScores.faqScores.get(f.id) || 0;
      if (score <= 0) return null;
      return {
        id: f.id,
        category: f.category,
        question: String((f as Record<string, unknown>)[`question_${lang}`] || f.question_en),
        answer: String((f as Record<string, unknown>)[`answer_${lang}`] || f.answer_en),
        path: '/#faq',
        score,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .sort((a, b) => b.score - a.score);

  const scoredPages = INFO_PAGES_INDEX.map((pg) => {
    const haystack = [pg.title_mr, pg.title_hi, pg.title_en, pg.desc_mr, pg.desc_hi, pg.desc_en, pg.tags, pg.path].join(' ');
    const score = q ? scoreTextMatch(haystack, expandedGroups) : 5;
    if (score <= 0) return null;
    return {
      id: pg.id,
      path: pg.path,
      title: lang === 'mr' ? pg.title_mr : lang === 'hi' ? pg.title_hi : pg.title_en,
      description: lang === 'mr' ? pg.desc_mr : lang === 'hi' ? pg.desc_hi : pg.desc_en,
      score,
    };
  })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .sort((a, b) => b.score - a.score);

  const totalResults = scoredProducts.length + scoredBlogs.length + scoredFaqs.length + scoredPages.length;

  if (!opts.suggest && q.length >= 2) {
    db.insert(searchLogs)
      .values({
        query: q.slice(0, 120),
        normalizedQuery: q.toLowerCase().slice(0, 120),
        lang,
        resultCount: totalResults,
      })
      .catch(() => {});
  }

  const payload = {
    query: q,
    lang,
    correctedHint: totalResults === 0 || correctedHint !== q.toLowerCase() ? correctedHint : null,
    totalResults,
    products: opts.suggest ? scoredProducts.slice(0, 5) : scoredProducts,
    blogs: opts.suggest ? scoredBlogs.slice(0, 3) : scoredBlogs,
    faqs: opts.suggest ? scoredFaqs.slice(0, 3) : scoredFaqs,
    pages: opts.suggest ? scoredPages.slice(0, 3) : scoredPages,
  };

  if (searchResultCache.size > 250) {
    searchResultCache.clear();
  }
  searchResultCache.set(cacheKey, {
    expiresAt: Date.now() + 60_000,
    payload,
  });

  return {
    ...payload,
    tookMs: Math.max(1, Date.now() - start),
    cacheHit: false,
  };
}
