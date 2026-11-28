import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Clock,
  Compass,
  HelpCircle,
  Mic,
  MicOff,
  Package,
  Search,
  TrendingUp,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { formatUnitShort, pickLang, type Lang } from '../types.ts';

export interface GlobalSearchModalProps {
  open?: boolean;
  onClose?: () => void;
}

type SearchCategory = 'all' | 'products' | 'blog' | 'pages' | 'faqs';
type VoiceLocale = 'mr-IN' | 'hi-IN' | 'en-IN';

interface IndexedEntry {
  id: string;
  kind: 'products' | 'blog' | 'pages' | 'faqs';
  title: string;
  subtitle: string;
  meta: string;
  path: string;
  imageUrl?: string;
  searchTitles: string[];
  searchKeywords: string[];
  baseBoost: number;
  // Pre-tokenized & transliterated index fields for O(1) keystroke prep
  normPrimaryTitle: string;
  normTitleText: string;
  normKeywordText: string;
  titleWords: string[];
  allWords: string[];
  titlePhonetics: Set<string>;
  allPhonetics: Set<string>;
}

interface ScoredResult extends IndexedEntry {
  score: number;
  matchedViaFuzzy: boolean;
  matchedViaTranslit: boolean;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence?: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex?: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

const RECENT_SEARCH_KEY = 'mauli_recent_searches';

const VOICE_OPTIONS: Array<{ locale: VoiceLocale; label: string; shortLabel: string }> = [
  { locale: 'mr-IN', label: 'मराठी', shortLabel: 'MR' },
  { locale: 'hi-IN', label: 'हिंदी', shortLabel: 'HI' },
  { locale: 'en-IN', label: 'English', shortLabel: 'EN' },
];

const KIND_PRIORITY: Record<IndexedEntry['kind'], number> = {
  products: 0,
  blog: 1,
  pages: 2,
  faqs: 3,
};

const TRANSLITERATION_SYNONYMS: string[][] = [
  ['halad', 'haldi', 'turmeric', 'curcuma', 'haridra', 'हळद', 'हल्दी'],
  ['bhav', 'bajarbhav', 'rate', 'rates', 'price', 'daam', 'mandi', 'apmc', 'भाव', 'दर', 'बाजारभाव', 'मंडी'],
  ['powder', 'pithi', 'pith', 'pisai', 'पावडर', 'पाउडर', 'पिठी', 'पीठ'],
  ['waigaon', 'waygaon', 'waigon', 'vaigaon', 'वायगाव', 'वायगांव'],
  ['rajapuri', 'rajpuri', 'राजापुरी'],
  ['salem', 'selam', 'erode', 'सेलम'],
  ['alleppey', 'aleppy', 'alappuzha', 'अलेप्पी'],
  ['lakadong', 'lakdong', 'लाकाडोंग', 'लकाडोंग'],
  ['black', 'kali', 'काळी', 'काली'],
  ['organic', 'jaivik', 'sendriya', 'सेंद्रिय', 'जैविक'],
  ['raw', 'kacchi', 'ole', 'ओली', 'कच्ची'],
  ['polished', 'polish', 'kandi', 'finger', 'fingers', 'पॉलिश', 'कांडी', 'फिंगर'],
  ['gatha', 'gattha', 'bulb', 'mother', 'rhizome', 'kanda', 'गठ्ठा', 'कंद', 'मातृकंद'],
  ['shetkari', 'shetakari', 'kisan', 'farmer', 'farmers', 'शेतकरी', 'किसान'],
  ['vyapari', 'trader', 'wholesale', 'bulk', 'ghauk', 'व्यापारी', 'घाऊक', 'थोक'],
  ['lab', 'hplc', 'curcumin', 'karkumin', 'quality', 'fssai', 'certificate', 'pramanpatra', 'लॅब', 'कर्क्युमिन', 'करक्यूमिन', 'दर्जा', 'गुणवत्ता', 'प्रमाणपत्र'],
  ['hingoli', 'vasmat', 'basmat', 'malvata', 'nanded', 'हिंगोली', 'वसमत', 'मळवटा', 'नांदेड'],
  ['godam', 'warehouse', 'storage', 'sathvanuk', 'गोदाम', 'साठवणूक', 'भंडारण'],
  ['lagvad', 'cultivation', 'farming', 'harvest', 'boil', 'ukalne', 'लागवड', 'शेती', 'काढणी', 'उकळणे'],
  ['contact', 'phone', 'whatsapp', 'address', 'patta', 'sampark', 'संपर्क', 'पत्ता'],
  ['blog', 'news', 'guide', 'report', 'batmya', 'samachar', 'ब्लॉग', 'बातम्या', 'समाचार'],
];

const INFO_PAGES = [
  {
    path: '/',
    title_mr: 'माऊली अ‍ॅग्रो — मुख्यपृष्ठ',
    title_hi: 'माउली एग्रो — होम पेज',
    title_en: 'Mauli Agro — Home Overview',
    desc_mr: 'वसमत, हिंगोली येथून थेट शेतकरी-ते-खरेदीदार रसायनमुक्त हळद पुरवठा.',
    desc_hi: 'वसमत, हिंगोली से सीधा किसान-से-खरीदार रसायन-मुक्त हल्दी सप्लाई।',
    desc_en: 'Direct farm-to-buyer chemical-free wholesale turmeric from Vasmat, Hingoli.',
    keywords: 'home mauli agro babarao kadam turmeric hingoli vasmat overview',
    section_label: 'Main',
  },
  {
    path: '/rates',
    title_mr: 'आजचे लाईव्ह हळद मंडी भाव आणि बल्क कॅल्क्युलेटर',
    title_hi: 'आज के लाइव हल्दी मंडी भाव और बल्क कैलकुलेटर',
    title_en: "Today's Live Turmeric Rates & Bulk Quote Calculator",
    desc_mr: '३० दिवसांचा भाव ट्रेंड, क्विंटल दर, रेट अलर्ट आणि PDF कोटेशन.',
    desc_hi: '30 दिन का भाव ट्रेंड, क्विंटल दर, रेट अलर्ट और PDF कोटेशन।',
    desc_en: '30-day price history charts, live mandi rates, rate alerts, and instant PDF quotes.',
    keywords: 'rates bhav mandi price today quintal calculator quote quotation pdf alert halad haldi',
    section_label: 'Live Market',
  },
  {
    path: '/products',
    title_mr: 'सर्व हळद प्रकार व तुलना (Compare Varieties)',
    title_hi: 'सभी हल्दी किस्में एवं तुलना (Compare Varieties)',
    title_en: 'Turmeric Varieties Catalog & Side-by-Side Comparison',
    desc_mr: 'वायगाव, राजापुरी, सेलम, अलेप्पी, लाकाडोंग व पावडर प्रकार पहा आणि तुलना करा.',
    desc_hi: 'वायगांव, राजापुरी, सेलम, अलेप्पी, लाकाडोंग और पाउडर ग्रेड देखें व तुलना करें।',
    desc_en: 'Browse and compare Waigaon, Rajapuri, Salem, Alleppey, Lakadong & Powder grades.',
    keywords: 'products catalog varieties compare fingers powder waigaon salem rajapuri lakadong alleppey',
    section_label: 'Catalog',
  },
  {
    path: '/quality',
    title_mr: 'गुणवत्ता प्रमाणपत्रे, FSSAI, APMC व HPLC लॅब रिपोर्ट',
    title_hi: 'गुणवत्ता प्रमाणन, FSSAI, APMC एवं HPLC लैब रिपोर्ट',
    title_en: 'Quality Assurance, FSSAI, APMC Licence & Lab Report',
    desc_mr: 'कर्क्युमिन %, ओलावा, लेड-क्रोमेट मुक्त तपासणी व अधिकृत परवाने.',
    desc_hi: 'कर्क्यूमिन %, नमी, लेड-क्रोमेट मुक्त जांच व आधिकारिक लाइसेंस।',
    desc_en: 'Certificate of Analysis, HPLC curcumin testing, moisture limits, FSSAI & GST details.',
    keywords: 'quality lab report hplc curcumin fssai apmc gst certificate purity test',
    section_label: 'Compliance',
  },
  {
    path: '/about',
    title_mr: 'माऊली अ‍ॅग्रो विषयी — बाबाराव कदम व १,२००+ शेतकरी',
    title_hi: 'माउली एग्रो के बारे में — बाबाराव कदम एवं किसान नेटवर्क',
    title_en: 'About Mauli Agro — Babarao Kadam & Partner Farmers',
    desc_mr: 'मळवटा, ता. वसमत येथील प्रोसेसिंग युनिट, गोदाम व २२ राज्यांत पुरवठा.',
    desc_hi: 'मलवटा, ता. वसमत स्थित प्रोसेसिंग यूनिट, गोदाम व 22 राज्यों में सप्लाई।',
    desc_en: 'Our Vasmat APMC sourcing story, processing unit, and pan-India truck dispatch.',
    keywords: 'about story babarao kadam farmers heritage warehouse vasmat marathwada',
    section_label: 'Company',
  },
  {
    path: '/gallery',
    title_mr: 'शेत, प्रक्रिया, पॉलिशिंग व गोदाम गॅलरी',
    title_hi: 'फार्म, प्रोसेसिंग, पॉलिशिंग एवं गोदाम गैलरी',
    title_en: 'Farm Harvest, Processing & Warehouse Gallery',
    desc_mr: 'हळद काढणी, उकळणे, सोलर ड्रायिंग, पॉलिशिंग आणि ट्रक लोडिंग छायाचित्रे.',
    desc_hi: 'हल्दी कटाई, उबालना, सोलर ड्राइंग, पॉलिशिंग और ट्रक लोडिंग तस्वीरें।',
    desc_en: 'Photos of turmeric harvesting, boiling, drying, polishing, grading & loading.',
    keywords: 'gallery photos warehouse farm harvest boiling drying polishing packaging truck',
    section_label: 'Facility',
  },
  {
    path: '/blog',
    title_mr: 'हळद बाजार विश्लेषण व शेती मार्गदर्शन (Blog)',
    title_hi: 'हल्दी मंडी समाचार एवं कृषि गाइड (Blog)',
    title_en: 'Mandi Market Reports & Turmeric Cultivation Blog',
    desc_mr: 'हिंगोली व सांगली मंडी आवक, कर्क्युमिन निर्यात मागणी आणि साठवणूक माहिती.',
    desc_hi: 'हिंगोली व सांगली मंडी आवक, कर्क्यूमिन निर्यात मांग और भंडारण गाइड।',
    desc_en: 'APMC arrivals, export demand analysis, and chemical-free turmeric storage tips.',
    keywords: 'blog news articles market report harvest cultivation farming guide apmc',
    section_label: 'Journal',
  },
  {
    path: '/contact',
    title_mr: 'संपर्क, गोदाम पत्ता व घाऊक चौकशी फॉर्म',
    title_hi: 'संपर्क, गोदाम पता एवं थोक पूछताछ फॉर्म',
    title_en: 'Contact Babarao Kadam, Yard Address & Bulk Inquiry',
    desc_mr: 'गट क्र. ४४, नांदेड रोड, मळवटा, ता. वसमत, जि. हिंगोली · थेट कॉल व WhatsApp.',
    desc_hi: 'गट क्र. 44, नांदेड रोड, मलवटा, ता. वसमत, जि. हिंगोली · कॉल व WhatsApp।',
    desc_en: 'Gat No. 44, Nanded Road, Malvata, Vasmat — direct phone, WhatsApp & bulk inquiry form.',
    keywords: 'contact address phone whatsapp inquiry form malvata nanded road vasmat hingoli',
    section_label: 'Support',
  },
  {
    path: '/dashboard',
    title_mr: 'ग्राहक पोर्टल — OTP लॉगिन, ऑर्डर व दर अलर्ट',
    title_hi: 'ग्राहक पोर्टल — OTP लॉगिन, ऑर्डर व रेट अलर्ट',
    title_en: 'Buyer & Farmer Portal — OTP Login, Saved Quotes & Rate Alerts',
    desc_mr: 'मोबाईल OTP द्वारे लॉगिन करून दर अलर्ट, कोटेशन व ऑर्डर स्थिती पहा.',
    desc_hi: 'मोबाइल OTP लॉगिन से रेट अलर्ट, कोटेशन व ऑर्डर स्टेटस देखें।',
    desc_en: 'Passwordless mobile OTP login for rate alerts, saved varieties, quotations & orders.',
    keywords: 'login otp dashboard customer buyer portal saved quotes orders alerts',
    section_label: 'Portal',
  },
  {
    path: '/mandi/hingoli',
    title_mr: 'हिंगोली जिल्हा हळद घाऊक मंडी हब',
    title_hi: 'हिंगोली जिला हल्दी थोक मंडी हब',
    title_en: 'Hingoli District Turmeric Wholesale & APMC Hub',
    desc_mr: 'हिंगोली बेल्टमधील थेट फार्म-गेट खरेदी व आजचे मंडी दर.',
    desc_hi: 'हिंगोली बेल्ट से सीधी फार्म-गेट खरीद व आज के मंडी भाव।',
    desc_en: 'Direct farm-gate procurement and live wholesale turmeric rates for Hingoli.',
    keywords: 'hingoli mandi apmc district regional supply wholesale',
    section_label: 'Mandi Hub',
  },
];

function readRecentSearches(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCH_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string').slice(0, 6) : [];
  } catch {
    return [];
  }
}

function recordRecentSearch(q: string) {
  const clean = q.trim();
  if (clean.length < 2) return;
  try {
    const prev = readRecentSearches().filter((x) => x.toLowerCase() !== clean.toLowerCase());
    window.localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify([clean, ...prev].slice(0, 6)));
  } catch {
    // ignore storage limits
  }
}

const DEV_CONSONANTS: Record<string, string> = {
  क: 'k',
  ख: 'kh',
  ग: 'g',
  घ: 'gh',
  ङ: 'n',
  च: 'ch',
  छ: 'chh',
  ज: 'j',
  झ: 'jh',
  ञ: 'ny',
  ट: 't',
  ठ: 'th',
  ड: 'd',
  ढ: 'dh',
  ण: 'n',
  त: 't',
  थ: 'th',
  द: 'd',
  ध: 'dh',
  न: 'n',
  प: 'p',
  फ: 'ph',
  ब: 'b',
  भ: 'bh',
  म: 'm',
  य: 'y',
  र: 'r',
  ऱ: 'r',
  ल: 'l',
  ळ: 'l',
  व: 'v',
  श: 'sh',
  ष: 'sh',
  स: 's',
  ह: 'h',
  ड़: 'r',
  ढ़: 'rh',
  फ़: 'f',
  ज़: 'z',
};

const DEV_INDEP_VOWELS: Record<string, string> = {
  अ: 'a',
  आ: 'aa',
  इ: 'i',
  ई: 'ee',
  उ: 'u',
  ऊ: 'oo',
  ऋ: 'ri',
  ए: 'e',
  ऐ: 'ai',
  ओ: 'o',
  औ: 'au',
  ॲ: 'a',
  ऑ: 'o',
};

const DEV_MATRAS: Record<string, string> = {
  'ा': 'a',
  'ि': 'i',
  'ी': 'i',
  'ु': 'u',
  'ू': 'u',
  'ृ': 'ri',
  'े': 'e',
  'ै': 'ai',
  'ो': 'o',
  'ौ': 'au',
  'ॅ': 'e',
  'ॉ': 'o',
};

const DEV_DIGITS: Record<string, string> = {
  '०': '0',
  '१': '1',
  '२': '2',
  '३': '3',
  '४': '4',
  '५': '5',
  '६': '6',
  '७': '7',
  '८': '8',
  '९': '9',
};

// Fast character-level Devanagari -> Roman transliterator (handles conjuncts, halant, matras, and Marathi/Hindi schwa behavior)
function devanagariToLatin(input: string): string {
  if (!/[\u0900-\u097F]/.test(input)) return '';
  let out = '';
  const chars = Array.from(input);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (DEV_DIGITS[ch]) {
      out += DEV_DIGITS[ch];
      continue;
    }
    if (DEV_INDEP_VOWELS[ch]) {
      out += DEV_INDEP_VOWELS[ch];
      continue;
    }
    // Common Marathi/Hindi conjuncts: क्ष -> ksh, ज्ञ -> dny
    if (ch === 'क' && chars[i + 1] === '्' && chars[i + 2] === 'ष') {
      const after = chars[i + 3];
      if (after === '्') {
        out += 'ksh';
        i += 3;
      } else if (after && DEV_MATRAS[after]) {
        out += `ksh${DEV_MATRAS[after]}`;
        i += 3;
      } else {
        out += after && /[\u0915-\u0939]/.test(after) ? 'ksha' : 'ksh';
        i += 2;
      }
      continue;
    }
    if (ch === 'ज' && chars[i + 1] === '्' && chars[i + 2] === 'ञ') {
      const after = chars[i + 3];
      if (after === '्') {
        out += 'dny';
        i += 3;
      } else if (after && DEV_MATRAS[after]) {
        out += `dny${DEV_MATRAS[after]}`;
        i += 3;
      } else {
        out += after && /[\u0915-\u0939]/.test(after) ? 'dnya' : 'dny';
        i += 2;
      }
      continue;
    }
    if (DEV_CONSONANTS[ch]) {
      out += DEV_CONSONANTS[ch];
      const next = chars[i + 1];
      if (next === '्') {
        i += 1; // Halant suppresses inherent vowel
      } else if (next && DEV_MATRAS[next]) {
        out += DEV_MATRAS[next];
        i += 1;
      } else if (next && (DEV_CONSONANTS[next] || next === 'ं' || next === 'ँ')) {
        // Word-internal inherent 'a'
        out += 'a';
      }
      continue;
    }
    if (ch === 'ं' || ch === 'ँ') {
      out += 'n';
      continue;
    }
    if (ch === 'ः') {
      out += 'h';
      continue;
    }
    if (ch === '़') continue; // Nukta handled or ignored
    out += ch;
  }
  return out;
}

// Phonetic canonicalizer bridging Indian-English & Devanagari Romanization differences (e.g. halad/हळद -> hld, waygaon/वायगाव -> vygv)
function toPhoneticKey(word: string): string {
  const latin = /[\u0900-\u097F]/.test(word) ? devanagariToLatin(word) : word;
  let k = latin
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/gaon$/g, 'gav')
    .replace(/ph/g, 'f')
    .replace(/sh/g, 's')
    .replace(/kh/g, 'k')
    .replace(/gh/g, 'g')
    .replace(/bh/g, 'b')
    .replace(/dh/g, 'd')
    .replace(/th/g, 't')
    .replace(/chh/g, 'c')
    .replace(/ch/g, 'c')
    .replace(/dny|gya/g, 'j')
    .replace(/w/g, 'v')
    .replace(/ee|ea/g, 'i')
    .replace(/oo|ou/g, 'u')
    .replace(/aa/g, 'a')
    .replace(/q|c(?=[aouk])/g, 'k')
    .replace(/(.)\1+/g, '$1');
  if (k.length > 3) {
    // Strip internal short 'a' vowels after initial character so "halada" / "halad" / "hald" and "shetakari" / "shetkari" converge
    k = k[0] + k.slice(1).replace(/a/g, '');
  }
  return k;
}

function normalizeToken(str: string): string {
  return str.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}

const SYNONYM_LOOKUP: Map<string, string[]> = (() => {
  const map = new Map<string, string[]>();
  for (const group of TRANSLITERATION_SYNONYMS) {
    for (const term of group) {
      const existing = map.get(term) || [];
      map.set(term, Array.from(new Set([...existing, ...group])));
    }
  }
  return map;
})();

function expandTokenVariants(token: string): { variants: string[]; usedTranslit: boolean } {
  const out = new Set<string>([token]);
  let usedTranslit = false;

  const directGroup = SYNONYM_LOOKUP.get(token);
  if (directGroup) {
    directGroup.forEach((w) => out.add(w));
    usedTranslit = true;
  } else if (token.length >= 3) {
    for (const group of TRANSLITERATION_SYNONYMS) {
      if (group.some((w) => w.startsWith(token))) {
        group.forEach((w) => out.add(w));
        usedTranslit = true;
      }
    }
  }

  // If Devanagari input, also add Romanized version
  if (/[\u0900-\u097F]/.test(token)) {
    const rom = normalizeToken(devanagariToLatin(token));
    if (rom) {
      out.add(rom);
      usedTranslit = true;
      const romGroup = SYNONYM_LOOKUP.get(rom);
      if (romGroup) romGroup.forEach((w) => out.add(w));
    }
  }

  return { variants: Array.from(out), usedTranslit };
}

function buildIndexedEntry(
  raw: Omit<
    IndexedEntry,
    'normPrimaryTitle' | 'normTitleText' | 'normKeywordText' | 'titleWords' | 'allWords' | 'titlePhonetics' | 'allPhonetics'
  >
): IndexedEntry {
  const rawTitlesJoined = raw.searchTitles.filter(Boolean).join(' ');
  const rawKeywordsJoined = raw.searchKeywords.filter(Boolean).join(' ');
  const translitTitles = devanagariToLatin(rawTitlesJoined);
  const translitKeywords = devanagariToLatin(rawKeywordsJoined);

  const normPrimaryTitle = normalizeToken(raw.title);
  const normTitleText = normalizeToken(`${rawTitlesJoined} ${translitTitles}`);
  const normKeywordText = normalizeToken(`${rawKeywordsJoined} ${translitKeywords}`);

  const titleWords = Array.from(new Set(normTitleText.split(' ').filter((w) => w.length >= 2)));
  const kwWords = normKeywordText.split(' ').filter((w) => w.length >= 2);
  const allWords = Array.from(new Set([...titleWords, ...kwWords]));

  const titlePhonetics = new Set<string>();
  for (const tw of titleWords) {
    const pk = toPhoneticKey(tw);
    if (pk.length >= 2) titlePhonetics.add(pk);
  }
  const allPhonetics = new Set<string>(titlePhonetics);
  for (const aw of allWords) {
    const pk = toPhoneticKey(aw);
    if (pk.length >= 2) allPhonetics.add(pk);
  }

  return {
    ...raw,
    normPrimaryTitle,
    normTitleText,
    normKeywordText,
    titleWords,
    allWords,
    titlePhonetics,
    allPhonetics,
  };
}

// Allocation-light Damerau-Levenshtein distance using flat typed rows
const DL_PREV2 = new Int32Array(64);
const DL_PREV = new Int32Array(64);
const DL_CURR = new Int32Array(64);

function damerauLevenshtein(a: string, b: string): number {
  const la = a.length;
  const lb = b.length;
  if (la === 0) return lb;
  if (lb === 0) return la;
  if (la >= 63 || lb >= 63) return Math.abs(la - lb) + 10;

  for (let j = 0; j <= lb; j++) DL_PREV[j] = j;

  for (let i = 1; i <= la; i++) {
    DL_CURR[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= lb; j++) {
      const cb = b.charCodeAt(j - 1);
      const cost = ca === cb ? 0 : 1;
      let val = DL_PREV[j] + 1;
      const ins = DL_CURR[j - 1] + 1;
      if (ins < val) val = ins;
      const sub = DL_PREV[j - 1] + cost;
      if (sub < val) val = sub;
      if (i > 1 && j > 1 && ca === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === cb) {
        const trans = DL_PREV2[j - 2] + 1;
        if (trans < val) val = trans;
      }
      DL_CURR[j] = val;
    }
    for (let j = 0; j <= lb; j++) {
      DL_PREV2[j] = DL_PREV[j];
      DL_PREV[j] = DL_CURR[j];
    }
  }
  return DL_PREV[lb];
}

function isOrderedSubsequence(needle: string, haystack: string): boolean {
  if (needle.length < 3 || needle.length > haystack.length) return false;
  let ni = 0;
  for (let hi = 0; hi < haystack.length && ni < needle.length; hi++) {
    if (haystack[hi] === needle[ni]) ni++;
  }
  return ni === needle.length;
}

function scoreIndexedEntry(
  entry: IndexedEntry,
  qNorm: string,
  queryTokens: string[],
  tokenExpansions: Array<{ qt: string; phonetic: string; variants: string[]; usedTranslit: boolean }>
): { score: number; fuzzy: boolean; translit: boolean } {
  if (!qNorm) return { score: entry.baseBoost, fuzzy: false, translit: false };

  let score = 0;
  let fuzzy = false;
  let translit = false;

  // 1. Full-phrase match (highest priority)
  if (entry.normTitleText.includes(qNorm)) {
    score += 130;
    if (entry.normPrimaryTitle.startsWith(qNorm)) score += 50;
  } else if (entry.normKeywordText.includes(qNorm)) {
    score += 80;
  }

  let matchedTokens = 0;

  for (const exp of tokenExpansions) {
    const { qt, phonetic, variants, usedTranslit } = exp;
    let tokenBest = 0;
    let tokenFuzzy = false;
    let tokenTranslit = false;

    // 2. Direct & transliterated-synonym prefix/exact/substring matching over pre-tokenized words
    for (let vi = 0; vi < variants.length; vi++) {
      const v = variants[vi];
      const isSyn = v !== qt;
      for (let ti = 0; ti < entry.titleWords.length; ti++) {
        const tw = entry.titleWords[ti];
        if (tw === v) {
          const pts = isSyn ? 72 : 95;
          if (pts > tokenBest) {
            tokenBest = pts;
            if (isSyn && usedTranslit) tokenTranslit = true;
          }
        } else if (tw.startsWith(v)) {
          const pts = isSyn ? 56 : 76;
          if (pts > tokenBest) {
            tokenBest = pts;
            if (isSyn && usedTranslit) tokenTranslit = true;
          }
        } else if (v.length >= 3 && tw.includes(v)) {
          const pts = isSyn ? 40 : 56;
          if (pts > tokenBest) {
            tokenBest = pts;
            if (isSyn && usedTranslit) tokenTranslit = true;
          }
        }
      }
      if (tokenBest < 72) {
        for (let wi = 0; wi < entry.allWords.length; wi++) {
          const w = entry.allWords[wi];
          if (w === v) {
            const pts = isSyn ? 52 : 68;
            if (pts > tokenBest) {
              tokenBest = pts;
              if (isSyn && usedTranslit) tokenTranslit = true;
            }
          } else if (w.startsWith(v)) {
            const pts = isSyn ? 40 : 52;
            if (pts > tokenBest) {
              tokenBest = pts;
              if (isSyn && usedTranslit) tokenTranslit = true;
            }
          } else if (v.length >= 3 && w.includes(v)) {
            const pts = isSyn ? 28 : 40;
            if (pts > tokenBest) {
              tokenBest = pts;
              if (isSyn && usedTranslit) tokenTranslit = true;
            }
          }
        }
      }
    }

    // 3. Phonetic key matching (catches arbitrary Devanagari <-> Roman spelling like 'halad' <-> 'हळद', 'shetkari' <-> 'शेतकरी', 'karkumin' <-> 'करक्यूमिन')
    if (tokenBest < 60 && phonetic.length >= 3) {
      if (entry.titlePhonetics.has(phonetic)) {
        tokenBest = Math.max(tokenBest, 70);
        tokenTranslit = true;
      } else if (entry.allPhonetics.has(phonetic)) {
        tokenBest = Math.max(tokenBest, 50);
        tokenTranslit = true;
      } else {
        for (const tp of entry.titlePhonetics) {
          if (tp.startsWith(phonetic) || (phonetic.length >= 4 && tp.includes(phonetic))) {
            tokenBest = Math.max(tokenBest, 54);
            tokenTranslit = true;
            break;
          }
        }
      }
    }

    // 4. Typo-tolerant bounded Damerau-Levenshtein + subsequence fallback
    if (tokenBest === 0 && qt.length >= 3) {
      const maxDist = qt.length >= 6 ? 2 : 1;
      for (let wi = 0; wi < entry.allWords.length; wi++) {
        const w = entry.allWords[wi];
        if (Math.abs(w.length - qt.length) <= maxDist) {
          const dist = damerauLevenshtein(qt, w);
          if (dist <= maxDist) {
            const isTitleWord = entry.titleWords.includes(w);
            const pts = (isTitleWord ? 48 : 30) - dist * 10;
            if (pts > tokenBest) {
              tokenBest = pts;
              tokenFuzzy = true;
            }
          }
        }
      }
      if (tokenBest === 0) {
        for (let ti = 0; ti < entry.titleWords.length; ti++) {
          if (isOrderedSubsequence(qt, entry.titleWords[ti])) {
            tokenBest = Math.max(tokenBest, 24);
            tokenFuzzy = true;
          }
        }
      }
    }

    if (tokenBest > 0) {
      matchedTokens++;
      score += tokenBest;
      if (tokenFuzzy) fuzzy = true;
      if (tokenTranslit) translit = true;
    }
  }

  if (queryTokens.length > 1 && matchedTokens === 0) return { score: 0, fuzzy: false, translit: false };
  if (matchedTokens === queryTokens.length) score += 28;
  if (score > 0) score += entry.baseBoost;

  return { score, fuzzy, translit };
}

function defaultVoiceLocale(lang: Lang): VoiceLocale {
  if (lang === 'mr') return 'mr-IN';
  if (lang === 'hi') return 'hi-IN';
  return 'en-IN';
}

function voiceLocaleDisplayName(loc: VoiceLocale): string {
  if (loc === 'mr-IN') return 'मराठी (mr-IN)';
  if (loc === 'hi-IN') return 'हिंदी (hi-IN)';
  return 'English (en-IN)';
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({ open: controlledOpen, onClose: controlledOnClose }) => {
  const { lang, navigate, products, rates, blogPosts, faqs, registerModalBackHandler } = useApp();
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;
  const onClose = useCallback(() => {
    if (controlledOnClose) controlledOnClose();
    if (!isControlled) setInternalOpen(false);
  }, [controlledOnClose, isControlled]);

  useEffect(() => {
    if (isControlled) return;
    const onShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setInternalOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [isControlled]);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<SearchCategory>('all');
  const [activeIdx, setActiveIdx] = useState(0);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  // Web Speech API state (Marathi / Hindi / English)
  const [voiceLocale, setVoiceLocale] = useState<VoiceLocale>(() => defaultVoiceLocale(lang));
  const [listening, setListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceNote, setVoiceNote] = useState('');
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const interimRef = useRef('');
  const listeningRef = useRef(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const activeItemRef = useRef<HTMLButtonElement | null>(null);

  const speechSupported = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const win = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
    return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
  }, []);

  useEffect(() => {
    setVoiceLocale(defaultVoiceLocale(lang));
  }, [lang]);

  const stopVoiceSearch = useCallback(() => {
    if (interimRef.current) {
      const pending = interimRef.current;
      interimRef.current = '';
      setQuery(pending);
      recordRecentSearch(pending);
      setRecentSearches(readRecentSearches());
    }
    if (recognitionRef.current) {
      const activeRecog = recognitionRef.current;
      recognitionRef.current = null;
      try {
        activeRecog.stop();
      } catch {
        // ignore stop errors
      }
    }
    listeningRef.current = false;
    setListening(false);
    setInterimTranscript('');
  }, []);

  useEffect(() => {
    if (!open) {
      stopVoiceSearch();
      return;
    }
    setActiveIdx(0);
    setRecentSearches(readRecentSearches());
    setVoiceNote('');
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    const unregister = registerModalBackHandler(onClose);
    return () => {
      window.clearTimeout(timer);
      unregister();
      stopVoiceSearch();
    };
  }, [open, onClose, registerModalBackHandler, stopVoiceSearch]);

  // Build pre-tokenized & transliterated search index once per catalog/language change
  const searchIndex = useMemo<IndexedEntry[]>(() => {
    const entries: IndexedEntry[] = [];

    for (const p of products) {
      if (!p.is_visible) continue;
      if (p.status === 'draft') continue;
      if (p.scheduled_publish_at && new Date(p.scheduled_publish_at).getTime() > Date.now()) continue;
      const rateRow = rates.find((r) => r.product_id === p.id);
      const title = pickLang(p as unknown as Record<string, unknown>, 'title', lang);
      const grade = pickLang(p as unknown as Record<string, unknown>, 'grade', lang);
      entries.push(
        buildIndexedEntry({
          id: `prod-${p.id}`,
          kind: 'products',
          title,
          subtitle: `${p.variety} · ${grade} · ${p.curcumin_pct} Curcumin`,
          meta: rateRow ? `₹${rateRow.rate_inr.toLocaleString('en-IN')}${formatUnitShort(rateRow.unit)}` : p.stock_status,
          path: `/products/${p.slug}`,
          imageUrl: p.image_url,
          searchTitles: [p.title_mr, p.title_hi, p.title_en, p.variety, p.product_code || ''],
          searchKeywords: [
            p.category,
            p.origin,
            p.curcumin_pct,
            p.grade_mr,
            p.grade_hi,
            p.grade_en,
            p.packaging_mr,
            p.packaging_hi,
            p.packaging_en,
            p.short_desc_mr || '',
            p.short_desc_hi || '',
            p.short_desc_en || '',
            p.desc_mr,
            p.desc_hi,
            p.desc_en,
            p.seo_keywords_mr || '',
            p.seo_keywords_hi || '',
            p.seo_keywords_en || '',
            p.slug,
          ],
          baseBoost: p.is_featured ? 48 : 40,
        })
      );
    }

    for (const b of blogPosts) {
      const title = pickLang(b as unknown as Record<string, unknown>, 'title', lang);
      const excerpt = pickLang(b as unknown as Record<string, unknown>, 'excerpt', lang);
      entries.push(
        buildIndexedEntry({
          id: `blog-${b.id}`,
          kind: 'blog',
          title,
          subtitle: excerpt,
          meta: `${b.category} · ${b.read_minutes} min`,
          path: `/blog/${b.slug}`,
          imageUrl: b.image_url,
          searchTitles: [b.title_mr, b.title_hi, b.title_en, b.seo_title_mr, b.seo_title_hi, b.seo_title_en],
          searchKeywords: [
            b.category,
            b.excerpt_mr,
            b.excerpt_hi,
            b.excerpt_en,
            (b.body_mr || '').slice(0, 280),
            (b.body_hi || '').slice(0, 280),
            (b.body_en || '').slice(0, 280),
            b.slug,
          ],
          baseBoost: 24,
        })
      );
    }

    for (const pg of INFO_PAGES) {
      const title = lang === 'mr' ? pg.title_mr : lang === 'hi' ? pg.title_hi : pg.title_en;
      const desc = lang === 'mr' ? pg.desc_mr : lang === 'hi' ? pg.desc_hi : pg.desc_en;
      entries.push(
        buildIndexedEntry({
          id: `page-${pg.path}`,
          kind: 'pages',
          title,
          subtitle: desc,
          meta: pg.section_label,
          path: pg.path,
          searchTitles: [pg.title_mr, pg.title_hi, pg.title_en],
          searchKeywords: [pg.keywords, pg.desc_mr, pg.desc_hi, pg.desc_en, pg.path, pg.section_label],
          baseBoost: 14,
        })
      );
    }

    for (const f of faqs) {
      const question = pickLang(f as unknown as Record<string, unknown>, 'question', lang);
      const answer = pickLang(f as unknown as Record<string, unknown>, 'answer', lang);
      entries.push(
        buildIndexedEntry({
          id: `faq-${f.id}`,
          kind: 'faqs',
          title: question,
          subtitle: answer,
          meta: 'FAQ',
          path: `/search?q=${encodeURIComponent(question.slice(0, 32))}`,
          searchTitles: [f.question_mr, f.question_hi, f.question_en],
          searchKeywords: [f.answer_mr, f.answer_hi, f.answer_en, f.category],
          baseBoost: 4,
        })
      );
    }

    return entries;
  }, [products, rates, blogPosts, faqs, lang]);

  const effectiveQuery = listening && interimTranscript ? interimTranscript : query;

  // Single-pass scoring across all entries, prioritized by relevance score + kind priority (Products > Blog > Pages > FAQs)
  const allScoredMatches = useMemo<ScoredResult[]>(() => {
    const qNorm = normalizeToken(effectiveQuery);
    if (!qNorm) {
      return searchIndex
        .map((item) => ({ ...item, score: item.baseBoost, matchedViaFuzzy: false, matchedViaTranslit: false }))
        .sort((a, b) => KIND_PRIORITY[a.kind] - KIND_PRIORITY[b.kind] || b.score - a.score);
    }

    const queryTokens = qNorm.split(' ').filter(Boolean);
    const tokenExpansions = queryTokens.map((qt) => {
      const { variants, usedTranslit } = expandTokenVariants(qt);
      return { qt, phonetic: toPhoneticKey(qt), variants, usedTranslit };
    });

    const matches: ScoredResult[] = [];
    for (let i = 0; i < searchIndex.length; i++) {
      const item = searchIndex[i];
      const { score, fuzzy, translit } = scoreIndexedEntry(item, qNorm, queryTokens, tokenExpansions);
      if (score > 0) {
        matches.push({ ...item, score, matchedViaFuzzy: fuzzy, matchedViaTranslit: translit });
      }
    }

    matches.sort((a, b) => b.score - a.score || KIND_PRIORITY[a.kind] - KIND_PRIORITY[b.kind]);
    return matches;
  }, [searchIndex, effectiveQuery]);

  const scoredResults = useMemo<ScoredResult[]>(() => {
    if (category === 'all') return allScoredMatches;
    return allScoredMatches.filter((item) => item.kind === category);
  }, [allScoredMatches, category]);

  const categoryCounts = useMemo(() => {
    let productsCount = 0;
    let blogCount = 0;
    let pagesCount = 0;
    let faqsCount = 0;
    for (let i = 0; i < allScoredMatches.length; i++) {
      const k = allScoredMatches[i].kind;
      if (k === 'products') productsCount++;
      else if (k === 'blog') blogCount++;
      else if (k === 'pages') pagesCount++;
      else faqsCount++;
    }
    return {
      all: allScoredMatches.length,
      products: productsCount,
      blog: blogCount,
      pages: pagesCount,
      faqs: faqsCount,
    };
  }, [allScoredMatches]);

  const visibleResults = useMemo(() => scoredResults.slice(0, 24), [scoredResults]);
  const safeActiveIdx = visibleResults.length > 0 ? Math.min(activeIdx, visibleResults.length - 1) : -1;
  const activeOptionId = safeActiveIdx >= 0 ? `search-opt-${visibleResults[safeActiveIdx].id}` : undefined;

  useEffect(() => {
    setActiveIdx(0);
  }, [effectiveQuery, category]);

  useEffect(() => {
    activeItemRef.current?.scrollIntoView({ block: 'nearest' });
  }, [safeActiveIdx]);

  const goToSearchPage = useCallback(
    (term?: string) => {
      const clean = (term ?? effectiveQuery).trim();
      if (clean.length >= 2) {
        recordRecentSearch(clean);
      }
      navigate(clean ? `/search?q=${encodeURIComponent(clean)}` : '/search');
      onClose();
    },
    [effectiveQuery, navigate, onClose]
  );

  const handleSelect = useCallback(
    (item: ScoredResult) => {
      const clean = effectiveQuery.trim();
      if (clean.length >= 2) recordRecentSearch(clean);
      stopVoiceSearch();
      navigate(item.path);
      onClose();
    },
    [effectiveQuery, navigate, onClose, stopVoiceSearch]
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      const len = visibleResults.length;

      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (len > 0) {
          setActiveIdx((prev) => (prev + 1) % len);
        }
        return;
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (len > 0) {
          setActiveIdx((prev) => (prev - 1 + len) % len);
        }
        return;
      }

      if (e.key === 'Home' && len > 0 && document.activeElement !== inputRef.current) {
        e.preventDefault();
        setActiveIdx(0);
        return;
      }

      if (e.key === 'End' && len > 0 && document.activeElement !== inputRef.current) {
        e.preventDefault();
        setActiveIdx(len - 1);
        return;
      }

      if (e.key === 'Enter') {
        const targetEl = e.target as HTMLElement | null;
        const isNonResultButton =
          targetEl?.tagName === 'BUTTON' && !targetEl.closest('#global-search-listbox');
        if (isNonResultButton) {
          return;
        }
        e.preventDefault();
        const selected = safeActiveIdx >= 0 ? visibleResults[safeActiveIdx] : undefined;
        if (effectiveQuery.trim() && (e.ctrlKey || e.metaKey || !selected)) {
          goToSearchPage();
        } else if (selected) {
          handleSelect(selected);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, visibleResults, safeActiveIdx, effectiveQuery, goToSearchPage, handleSelect]);

  const startVoiceSearch = useCallback(
    (overrideLocale?: VoiceLocale) => {
      const targetLocale = overrideLocale || voiceLocale;
      if (listeningRef.current) {
        stopVoiceSearch();
        return;
      }

      setVoiceNote('');
      setInterimTranscript('');
      interimRef.current = '';

      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionInstance;
        webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
      };
      const SR = win.SpeechRecognition || win.webkitSpeechRecognition;

      if (!SR) {
        setVoiceNote(
          lang === 'mr'
            ? 'या ब्राउझरमध्ये व्हॉइस शोध उपलब्ध नाही. कृपया Chrome किंवा Edge वापरा.'
            : lang === 'hi'
            ? 'इस ब्राउज़र में वॉइस सर्च समर्थित नहीं है। कृपया Chrome या Edge का उपयोग करें।'
            : 'Voice search is not supported in this browser. Please use Chrome, Edge, or Android Chrome.'
        );
        return;
      }

      try {
        const recog = new SR();
        recog.lang = targetLocale;
        recog.continuous = false;
        recog.interimResults = true;
        recog.maxAlternatives = 1;
        recognitionRef.current = recog;

        recog.onstart = () => {
          listeningRef.current = true;
          setListening(true);
        };

        recog.onresult = (ev) => {
          const interimParts: string[] = [];
          const finalParts: string[] = [];
          for (let i = 0; i < ev.results.length; i++) {
            const res = ev.results[i];
            const text = (res?.[0]?.transcript || '').trim();
            if (!text) continue;
            if (res.isFinal) {
              finalParts.push(text);
            } else {
              interimParts.push(text);
            }
          }
          const interim = interimParts.join(' ').trim();
          const finalText = finalParts.join(' ').trim();
          if (finalText) {
            interimRef.current = '';
            setQuery(finalText);
            setInterimTranscript('');
            recordRecentSearch(finalText);
            setRecentSearches(readRecentSearches());
            inputRef.current?.focus();
          } else if (interim) {
            interimRef.current = interim;
            setInterimTranscript(interim);
          }
        };

        recog.onerror = (ev) => {
          interimRef.current = '';
          listeningRef.current = false;
          setListening(false);
          setInterimTranscript('');
          recognitionRef.current = null;
          if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
            setVoiceNote(
              lang === 'mr'
                ? 'मायक्रोफोन परवानगी नाकारली आहे. कृपया ब्राउझर सेटिंगमधून परवानगी द्या.'
                : lang === 'hi'
                ? 'माइक्रोफ़ोन की अनुमति अस्वीकृत है। कृपया ब्राउज़र से अनुमति दें।'
                : 'Microphone access was blocked. Please allow microphone permission in your browser.'
            );
          } else if (ev.error === 'no-speech') {
            setVoiceNote(
              lang === 'mr'
                ? 'आवाज ऐकू आला नाही. कृपया पुन्हा माईक दाबून बोला.'
                : lang === 'hi'
                ? 'कोई आवाज़ नहीं सुनाई दी। कृपया माइक दबाकर फिर से बोलें।'
                : 'No speech detected. Tap the microphone and speak clearly.'
            );
          } else if (ev.error !== 'aborted') {
            setVoiceNote(
              lang === 'mr'
                ? 'व्हॉइस ओळखण्यात अडचण आली. कृपया पुन्हा प्रयत्न करा.'
                : lang === 'hi'
                ? 'आवाज़ पहचानने में समस्या आई। कृपया पुनः प्रयास करें।'
                : 'Could not recognize speech. Please try again.'
            );
          }
        };

        recog.onend = () => {
          if (interimRef.current) {
            const pending = interimRef.current;
            interimRef.current = '';
            setQuery(pending);
            recordRecentSearch(pending);
            setRecentSearches(readRecentSearches());
            inputRef.current?.focus();
          }
          listeningRef.current = false;
          setListening(false);
          setInterimTranscript('');
          recognitionRef.current = null;
        };

        listeningRef.current = true;
        setListening(true);
        recog.start();
      } catch {
        listeningRef.current = false;
        setListening(false);
        recognitionRef.current = null;
      }
    },
    [lang, stopVoiceSearch, voiceLocale]
  );

  if (!open) return null;

  const labels = {
    placeholder:
      lang === 'mr'
        ? 'हळदीचे प्रकार, आजचे भाव (उदा. halad), ब्लॉग किंवा पृष्ठ शोधा...'
        : lang === 'hi'
        ? 'हल्दी किस्में, भाव (जैसे haldi), ब्लॉग या पेज खोजें...'
        : 'Search products, blog titles, pages, or speak in Marathi / Hindi / English...',
    all: lang === 'mr' ? 'सर्व' : lang === 'hi' ? 'सभी' : 'All',
    products: lang === 'mr' ? 'उत्पादने' : lang === 'hi' ? 'उत्पाद' : 'Products',
    blog: lang === 'mr' ? 'ब्लॉग' : lang === 'hi' ? 'ब्लॉग' : 'Blog',
    pages: lang === 'mr' ? 'पृष्ठे' : lang === 'hi' ? 'पेज' : 'Pages',
    faqs: 'FAQs',
    clear: lang === 'mr' ? 'साफ करा' : lang === 'hi' ? 'हटाएं' : 'Clear',
    resultsWord: lang === 'mr' ? 'परिणाम' : lang === 'hi' ? 'परिणाम' : 'results',
    viewAll: lang === 'mr' ? 'सर्व परिणाम व फिल्टर पहा' : lang === 'hi' ? 'सभी परिणाम व फ़िल्टर देखें' : 'View All Results & Filters',
    kbdHint:
      lang === 'mr'
        ? '↑↓ निवडा · Enter उघडा · Esc बंद करा'
        : lang === 'hi'
        ? '↑↓ चुनें · Enter खोलें · Esc बंद करें'
        : '↑↓ Navigate · Enter Open · Esc Close',
    voiceLanguageLabel:
      lang === 'mr' ? 'बोलण्याची भाषा:' : lang === 'hi' ? 'आवाज़ की भाषा:' : 'Voice input:',
    empty:
      lang === 'mr'
        ? 'जुळणारे परिणाम सापडले नाहीत. सर्व शोध पृष्ठ उघडून पहा.'
        : lang === 'hi'
        ? 'कोई मिलता-जुलता परिणाम नहीं मिला।'
        : 'No quick matches — press Enter to open the full search page.',
  };

  const popularQueries =
    lang === 'mr'
      ? ['आजचे हळद भाव', 'पॉलिश हळद', 'हळद पावडर', 'वायगाव', 'लॅब रिपोर्ट']
      : lang === 'hi'
      ? ['आज का हल्दी भाव', 'पॉलिश हल्दी', 'हल्दी पाउडर', 'वायगांव', 'लैब रिपोर्ट']
      : ["Today's turmeric rate", 'Polished turmeric', 'Turmeric powder', 'Waigaon', 'Lab Report'];

  const fuzzyDetected =
    Boolean(effectiveQuery.trim()) && visibleResults.some((r) => r.matchedViaFuzzy || r.matchedViaTranslit);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 backdrop-blur-[2px] sm:p-4 sm:pt-14"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Global Command Search Modal"
    >
      <div
        className="flex h-full sm:h-auto sm:max-h-[84vh] w-full sm:max-w-2xl flex-col overflow-hidden sm:rounded-2xl border border-[#E6DEC8] bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Command Palette Search Input Header */}
        <div className="flex items-center gap-2.5 border-b border-[#EFE7D6] px-4 py-3.5 shrink-0">
          <Search className="h-5 w-5 shrink-0 text-[#EAA221]" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={open}
            aria-autocomplete="list"
            aria-controls="global-search-listbox"
            aria-activedescendant={activeOptionId}
            value={listening && interimTranscript ? interimTranscript : query}
            onChange={(e) => {
              if (listening) stopVoiceSearch();
              setQuery(e.target.value);
            }}
            placeholder={labels.placeholder}
            className="flex-1 bg-transparent text-sm sm:text-base text-[#3E2723] placeholder:text-[#8D7B68] focus:outline-none min-w-0"
          />
          {(query || interimTranscript) && (
            <button
              type="button"
              onClick={() => {
                interimRef.current = '';
                if (listeningRef.current) stopVoiceSearch();
                setQuery('');
                setInterimTranscript('');
              }}
              className="rounded-md px-2 py-1 text-xs font-medium text-[#6D4C41] hover:bg-[#FDFBF7] cursor-pointer shrink-0 whitespace-nowrap"
            >
              {labels.clear}
            </button>
          )}
          <button
            type="button"
            onClick={() => startVoiceSearch()}
            aria-pressed={listening}
            aria-label={listening ? 'Stop Voice Search' : `Voice Search (${voiceLocaleDisplayName(voiceLocale)})`}
            title={
              listening
                ? 'Stop listening'
                : `${labels.voiceLanguageLabel} ${voiceLocaleDisplayName(voiceLocale)}`
            }
            className={`relative inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
              listening
                ? 'border-[#C62828] bg-[#C62828] text-white ring-4 ring-[#C62828]/20'
                : 'border-[#E6DEC8] bg-[#FDFBF7] text-[#3E2723] hover:border-[#EAA221]'
            }`}
          >
            {listening && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -inset-1 rounded-xl border border-[#C62828]/45 animate-pulse"
              />
            )}
            {listening ? (
              <span className="relative inline-flex items-center justify-center">
                <Mic className="h-4 w-4 animate-pulse text-white" />
                <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-80" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
                </span>
              </span>
            ) : (
              <Mic className="h-4 w-4 text-[#2E7D32]" />
            )}
            <span className="hidden sm:inline">
              {listening
                ? lang === 'mr'
                  ? 'थांबवा'
                  : lang === 'hi'
                  ? 'रोकें'
                  : 'Stop'
                : VOICE_OPTIONS.find((v) => v.locale === voiceLocale)?.label}
            </span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Search"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E6DEC8] text-[#5D4037] hover:bg-[#FDFBF7] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Dedicated Trilingual Voice Recognition Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE7D6] bg-[#FDFBF7] px-4 py-2 text-xs shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6D4C41] mr-1">
              {speechSupported ? <Mic className="h-3 w-3 text-[#2E7D32]" /> : <MicOff className="h-3 w-3 text-[#8D7B68]" />}
              <span>{labels.voiceLanguageLabel}</span>
            </span>
            {VOICE_OPTIONS.map((opt) => {
              const active = voiceLocale === opt.locale;
              return (
                <button
                  key={opt.locale}
                  type="button"
                  onClick={() => {
                    setVoiceLocale(opt.locale);
                    if (listeningRef.current) {
                      stopVoiceSearch();
                      window.setTimeout(() => startVoiceSearch(opt.locale), 80);
                    }
                  }}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#2E7D32] text-white'
                      : 'border border-[#E6DEC8] bg-white text-[#5D4037] hover:text-[#3E2723]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {listening ? (
            <span aria-live="polite" className="inline-flex items-center gap-2 font-medium text-[#C62828]">
              <span aria-hidden="true" className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#C62828] opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#C62828]" />
              </span>
              <span>
                {lang === 'mr'
                  ? `ऐकत आहे (${voiceLocaleDisplayName(voiceLocale)})... बोला`
                  : lang === 'hi'
                  ? `सुन रहे हैं (${voiceLocaleDisplayName(voiceLocale)})... बोलें`
                  : `Listening (${voiceLocaleDisplayName(voiceLocale)})… Speak now`}
              </span>
            </span>
          ) : (
            <span className="hidden sm:inline text-[11px] text-[#8D7B68]">
              {lang === 'mr'
                ? 'उदा. "वायगाव हळद", "आजचे भाव"'
                : lang === 'hi'
                ? 'उदा. "वायगांव हल्दी", "आज का भाव"'
                : 'Try saying "Waigaon turmeric" or "halad"'}
            </span>
          )}
        </div>

        {voiceNote && (
          <div className="bg-[#FDFBF7] px-4 py-2 text-xs font-medium text-[#C62828] border-b border-[#EFE7D6] shrink-0">
            {voiceNote}
          </div>
        )}

        {/* Filter Tabs + Count */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE7D6] bg-white px-4 py-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: labels.all, count: categoryCounts.all },
                { id: 'products', label: labels.products, count: categoryCounts.products },
                { id: 'blog', label: labels.blog, count: categoryCounts.blog },
                { id: 'pages', label: labels.pages, count: categoryCounts.pages },
                { id: 'faqs', label: labels.faqs, count: categoryCounts.faqs },
              ] as const
            ).map((tabItem) => (
              <button
                key={tabItem.id}
                type="button"
                onClick={() => setCategory(tabItem.id)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  category === tabItem.id
                    ? 'bg-[#3E2723] text-white'
                    : 'bg-[#FDFBF7] border border-[#E6DEC8] text-[#5D4037] hover:text-[#3E2723]'
                }`}
              >
                {tabItem.label}{' '}
                <span className={`font-mono-num text-[11px] ${category === tabItem.id ? 'text-[#F4C430]' : 'text-[#8D7B68]'}`}>
                  ({tabItem.count})
                </span>
              </button>
            ))}
          </div>
          <span className="font-mono-num text-[11px] text-[#6D4C41]">
            {scoredResults.length} {labels.resultsWord}
          </span>
        </div>

        {/* Popular & Recent Searches when blank */}
        {!effectiveQuery.trim() && (
          <div className="space-y-2 border-b border-[#F5EFE2] px-4 py-2.5 text-xs shrink-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6D4C41] mr-1">
                <TrendingUp className="h-3 w-3 text-[#2E7D32]" />
                <span>{lang === 'mr' ? 'लोकप्रिय:' : lang === 'hi' ? 'लोकप्रिय:' : 'Popular:'}</span>
              </span>
              {popularQueries.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => setQuery(term)}
                  className="rounded-md border border-[#E6DEC8] bg-[#FDFBF7] px-2.5 py-1 text-[11px] font-medium text-[#3E2723] hover:bg-[#EFE7D6] cursor-pointer"
                >
                  {term}
                </button>
              ))}
            </div>
            {recentSearches.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6D4C41] mr-1">
                  <Clock className="h-3 w-3" />
                  <span>{lang === 'mr' ? 'अलीकडील:' : lang === 'hi' ? 'हाल ही में:' : 'Recent:'}</span>
                </span>
                {recentSearches.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setQuery(term)}
                    className="rounded-md border border-[#D7CCB8] bg-white px-2.5 py-1 text-[11px] text-[#5D4037] hover:border-[#EAA221] cursor-pointer"
                  >
                    {term}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {fuzzyDetected && (
          <div className="border-b border-[#F5EFE2] bg-[#FDFBF7] px-4 py-1.5 text-[11px] text-[#5D4037] shrink-0">
            {lang === 'mr'
              ? 'स्पेलिंग व उच्चारानुसार जुळणारे परिणाम दाखवत आहोत.'
              : lang === 'hi'
              ? 'मिलते-जुलते उच्चारण और वर्तनी के आधार पर परिणाम दिखाए जा रहे हैं।'
              : 'Showing instant fuzzy & transliteration matches.'}
          </div>
        )}

        {/* Command Palette Results List */}
        <div
          id="global-search-listbox"
          role="listbox"
          aria-label="Search Results"
          className="flex-1 overflow-y-auto divide-y divide-[#F5EFE2]"
        >
          {visibleResults.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-[#6D4C41] space-y-3">
              <div>{labels.empty}</div>
              <button
                type="button"
                onClick={() => goToSearchPage()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4C430] px-4 py-2 text-xs font-semibold text-[#3E2723] cursor-pointer"
              >
                <span>{labels.viewAll}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            visibleResults.map((item, idx) => {
              const isSelected = idx === safeActiveIdx;
              const KindIcon =
                item.kind === 'products'
                  ? Package
                  : item.kind === 'blog'
                  ? BookOpen
                  : item.kind === 'faqs'
                  ? HelpCircle
                  : Compass;
              const kindLabel =
                item.kind === 'products'
                  ? labels.products
                  : item.kind === 'blog'
                  ? labels.blog
                  : item.kind === 'faqs'
                  ? labels.faqs
                  : labels.pages;

              return (
                <button
                  key={item.id}
                  id={`search-opt-${item.id}`}
                  role="option"
                  aria-selected={isSelected}
                  ref={isSelected ? activeItemRef : null}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => handleSelect(item)}
                  className={`flex w-full items-center gap-3.5 border-l-4 px-4 py-3 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-l-[#EAA221] bg-[#FAF3E0]'
                      : 'border-l-transparent bg-white hover:bg-[#FDFBF7]'
                  }`}
                >
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="h-12 w-14 shrink-0 rounded-lg border border-[#E6DEC8] object-cover bg-[#FAF6EE]"
                    />
                  ) : (
                    <div className="flex h-12 w-14 shrink-0 items-center justify-center rounded-lg border border-[#E6DEC8] bg-[#FDFBF7] text-[#2E7D32]">
                      <KindIcon className="h-5 w-5" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold text-sm text-[#3E2723]">{item.title}</span>
                      <span className="shrink-0 font-mono-num text-xs font-semibold text-[#2E7D32]">{item.meta}</span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#6D4C41]">
                      <span className="shrink-0 font-medium text-[#8D7B68]">{kindLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{item.subtitle}</span>
                    </div>
                  </div>

                  <ArrowRight className={`h-4 w-4 shrink-0 ${isSelected ? 'text-[#3E2723]' : 'text-[#B8A99A]'}`} />
                </button>
              );
            })
          )}
        </div>

        {/* Bottom Command Palette Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-[#EFE7D6] bg-[#FDFBF7] px-4 py-2.5 text-[11px] text-[#6D4C41] shrink-0">
          <span className="hidden sm:inline">{labels.kbdHint}</span>
          <button
            type="button"
            onClick={() => goToSearchPage()}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-[#3E2723] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2A1A17] cursor-pointer whitespace-nowrap"
          >
            <span>{labels.viewAll}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
