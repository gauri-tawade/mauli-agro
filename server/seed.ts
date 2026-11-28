import { eq, sql } from 'drizzle-orm';
import { db, sanitizeDbError, syncProductImagesRelation } from './db.ts';
import {
  blogPosts,
  crmActivities,
  crmSavedFilters,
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
  rateHistory,
  rates,
  roles,
  seoMeta,
  settingsVersions,
  siteSettings,
  testimonials,
  translations,
  urlRedirects,
  users,
} from '../src/db/schema.ts';

const CMS_ROWS = [
  { key: 'brand.name', section: 'header', mr: 'माऊली अ‍ॅग्रो', hi: 'माउली एग्रो', en: 'Mauli Agro' },
  { key: 'brand.owner', section: 'about', mr: 'बाबाराव कदम', hi: 'बाबाराव कदम', en: 'Babarao Kadam' },
  {
    key: 'brand.address',
    section: 'contact',
    mr: 'गट क्र. ४४, नांदेड रोड, मळवटा, ता. वसमत, जि. हिंगोली, महाराष्ट्र ४३१५१२',
    hi: 'गट क्र. 44, नांदेड रोड, मलवटा, ता. वसमत, जि. हिंगोली, महाराष्ट्र 431512',
    en: 'Gat No. 44, Nanded Road, Malvata, Tq. Vasmat, Dist. Hingoli, Maharashtra 431512',
  },
  { key: 'nav.home', section: 'header', mr: 'मुख्यपृष्ठ', hi: 'होम', en: 'Home' },
  { key: 'nav.products', section: 'header', mr: 'उत्पादने', hi: 'उत्पाद', en: 'Products' },
  { key: 'nav.rates', section: 'header', mr: 'आजचे भाव', hi: 'आज के भाव', en: "Today's Rates" },
  { key: 'nav.quality', section: 'header', mr: 'गुणवत्ता', hi: 'गुणवत्ता', en: 'Quality' },
  { key: 'nav.about', section: 'header', mr: 'आमच्याबद्दल', hi: 'हमारे बारे में', en: 'About' },
  { key: 'nav.gallery', section: 'header', mr: 'गॅलरी', hi: 'गैलरी', en: 'Gallery' },
  { key: 'nav.blog', section: 'header', mr: 'ब्लॉग', hi: 'ब्लॉग', en: 'Blog' },
  { key: 'nav.contact', section: 'header', mr: 'संपर्क', hi: 'संपर्क', en: 'Contact' },
  { key: 'nav.login', section: 'header', mr: 'ग्राहक लॉगिन', hi: 'ग्राहक लॉगिन', en: 'Customer Login' },
  { key: 'nav.dashboard', section: 'header', mr: 'माझे खाते', hi: 'मेरा डैशबोर्ड', en: 'Dashboard' },
  { key: 'nav.get_quote', section: 'header', mr: 'भाव पत्रक मिळवा', hi: 'कोटेशन प्राप्त करें', en: 'Get Quote' },

  { key: 'hero.kicker', section: 'hero', mr: 'वसमत · हिंगोली · थेट शेतकरी ते घाऊक बाजार', hi: 'वसमत · हिंगोली · सीधे किसान से थोक बाज़ार', en: 'Vasmat · Hingoli · Farm-Direct Wholesale' },
  { key: 'hero.title', section: 'hero', mr: 'हिंगोलीची अस्सल, रसायनमुक्त व उच्च कर्क्युमिन हळद', hi: 'हिंगोली की शुद्ध, रसायन-मुक्त और उच्च करक्यूमिन हल्दी', en: 'Authentic, Chemical-Free Turmeric Direct From Hingoli Farms' },
  {
    key: 'hero.subtitle',
    section: 'hero',
    mr: 'शेतकरी, व्यापारी, मसाला मिल्स आणि निर्यातदारांसाठी वायगाव, राजापुरी, सेलम, अलेप्पी व लकाडोंग हळदीचा विश्वासार्ह घाऊक पुरवठा. पारदर्शक दैनंदिन मंडी भाव व प्रयोगशाळा तपासणी अहवालासह.',
    hi: 'किसानों, व्यापारियों, मसाला मिलों और निर्यातकों के लिए वायगांव, राजापुरी, सेलम, अलेप्पी और लकाडोंग हल्दी की विश्वसनीय थोक आपूर्ति। लाइव मंडी भाव और लैब रिपोर्ट के साथ।',
    en: 'Trusted wholesale distribution of Raw, Polished & Ground Waigaon, Rajapuri, Salem, Alleppey & Lakadong turmeric for traders, spice mills, corporate buyers, and exporters.',
  },
  { key: 'hero.cta_rates', section: 'hero', mr: 'आजचे हळद भाव पहा', hi: 'आज के हल्दी भाव देखें', en: "View Today's Rates" },
  { key: 'hero.cta_quote', section: 'hero', mr: 'घाऊक कोटेशन मागवा', hi: 'थोक कोटेशन मांगें', en: 'Request Bulk Quote' },

  { key: 'trust.fssai', section: 'trust', mr: 'FSSAI प्रमाणित (11524041000218)', hi: 'FSSAI प्रमाणित (11524041000218)', en: 'FSSAI Certified (11524041000218)' },
  { key: 'trust.apmc', section: 'trust', mr: 'APMC वसमत परवानाधारक', hi: 'APMC वसमत लाइसेंस प्राप्त', en: 'APMC Vasmat Licensed Trader' },
  { key: 'trust.gst', section: 'trust', mr: 'GST नोंदणीकृत B2B पुरवठादार', hi: 'GST पंजीकृत B2B सप्लायर', en: 'GST Registered B2B Supplier' },
  { key: 'trust.lab', section: 'trust', mr: 'HPLC कर्क्युमिन लॅब रिपोर्ट', hi: 'HPLC करक्यूमिन लैब रिपोर्ट', en: 'HPLC Lab Curcumin Tested' },

  { key: 'home.rates_heading', section: 'home', mr: 'आजचे ताजे घाऊक हळद भाव', hi: 'आज के ताज़ा थोक हल्दी भाव', en: "Today's Live Wholesale Turmeric Rates" },
  { key: 'home.products_heading', section: 'home', mr: 'प्रमुख घाऊक हळद वाण व उत्पादने', hi: 'प्रमुख थोक हल्दी किस्में एवं उत्पाद', en: 'Featured Wholesale Turmeric Varieties' },
  { key: 'home.timeline_heading', section: 'home', mr: 'शेतापासून गोदामापर्यंत: ६-टप्प्यांची शुद्ध प्रक्रिया', hi: 'खेत से गोदाम तक: 6-चरण शुद्ध प्रक्रिया', en: 'Farm to Dispatch: Our 6-Stage Pure Processing' },
  { key: 'home.3d_heading', section: 'home', mr: '३D हळद गुणवत्ता व कंद तपासणी', hi: '3D हल्दी गुणवत्ता और राइज़ोम निरीक्षण', en: 'Interactive 3D Turmeric Rhizome & Powder Inspector' },
  { key: 'home.testimonials_heading', section: 'home', mr: 'शेतकरी व व्यापाऱ्यांचा विश्वास', hi: 'किसानों और व्यापारियों का भरोसा', en: 'Trusted by Traders, Mills & Exporters' },
  { key: 'home.faq_heading', section: 'home', mr: 'नेहमी विचारले जाणारे प्रश्न', hi: 'अक्सर पूछे जाने वाले प्रश्न', en: 'Frequently Asked Wholesale Questions' },

  { key: 'about.story_title', section: 'about', mr: 'माऊली अ‍ॅग्रो — हिंगोली जिल्ह्यातील विश्वासार्ह हळद केंद्र', hi: 'माउली एग्रो — हिंगोली जिले का विश्वसनीय हल्दी केंद्र', en: 'Mauli Agro — Hingoli’s Trusted Turmeric Hub' },
  {
    key: 'about.story_body',
    section: 'about',
    mr: 'बाबाराव कदम यांच्या नेतृत्वाखाली माऊली अ‍ॅग्रो ही वसमत-हिंगोली हळद पट्ट्यातील आघाडीची घाऊक व वितरण संस्था आहे. आम्ही थेट शेतकऱ्यांच्या शेतातून रसायनमुक्त हळद खरेदी करून वाफेवर उकळणे, सौर वाळवणी, ड्रम पॉलिशिंग आणि थंड दळण करून संपूर्ण भारतात व निर्यातदारांना पुरवठा करतो.',
    hi: 'बाबाराव कदम के नेतृत्व में माउली एग्रो वसमत-हिंगोली हल्दी क्षेत्र की अग्रणी थोक और वितरण संस्था है। हम सीधे किसानों के खेतों से रसायन-मुक्त हल्दी खरीदकर भाप उबाल, सौर सुखाने, पॉलिशिंग और कोल्ड ग्राइंडिंग द्वारा पूरे भारत व निर्यातकों को आपूर्ति करते हैं।',
    en: 'Led by Babarao Kadam at Gat No. 44, Nanded Road, Malvata (Vasmat, Hingoli), Mauli Agro bridges Marathwada’s finest turmeric cultivators with national spice mills, wholesalers, corporate buyers, and global exporters through transparent pricing and zero-chemical processing.',
  },

  { key: 'contact.heading', section: 'contact', mr: 'संपर्क आणि घाऊक चौकशी', hi: 'संपर्क और थोक पूछताछ', en: 'Contact & Wholesale Inquiry' },
  { key: 'contact.directions', section: 'contact', mr: 'गुगल मॅपवर दिशा पहा', hi: 'गूगल मैप पर दिशा देखें', en: 'Get Directions on Google Maps' },
  { key: 'footer.tagline', section: 'footer', mr: 'हिंगोली जिल्ह्यातील अस्सल, रसायनमुक्त हळद घाऊक पुरवठादार.', hi: 'हिंगोली जिले का शुद्ध, रसायन-मुक्त हल्दी थोक आपूर्तिकर्ता।', en: 'Farm-fresh, chemical-free wholesale turmeric from Hingoli, Maharashtra.' },
  { key: 'footer.copyright', section: 'footer', mr: '© २०२६ माऊली अ‍ॅग्रो (बाबाराव कदम). सर्व हक्क राखीव.', hi: '© 2026 माउली एग्रो (बाबाराव कदम). सर्वाधिकार सुरक्षित।', en: '© 2026 Mauli Agro (Babarao Kadam). All rights reserved.' },
];

const SEO_PAGES = [
  {
    pageKey: 'home',
    title: {
      mr: 'माऊली अ‍ॅग्रो | हिंगोली हळद घाऊक व्यापारी व आजचा हळद भाव',
      hi: 'माउली एग्रो | हल्दी थोक भाव महाराष्ट्र एवं विश्वसनीय सप्लायर',
      en: 'Mauli Agro | Wholesale Turmeric Maharashtra & Hingoli Distributor',
    },
    description: {
      mr: 'वसमत, हिंगोली येथील माऊली अ‍ॅग्रो कडून रसायनमुक्त वायगाव, राजापुरी, सेलम, अलेप्पी व लकाडोंग हळद घाऊक दरात. आजचा हळद भाव आणि थेट कोटेशन पहा.',
      hi: 'हिंगोली, महाराष्ट्र से रसायन-मुक्त वायगांव, राजापुरी, सेलम, अलेप्पी और लकाडोंग हल्दी के थोक सप्लायर। आज का हल्दी भाव और बल्क कोटेशन देखें।',
      en: 'Wholesale distributor of chemical-free Waigaon, Rajapuri, Salem, Alleppey & Lakadong turmeric in Hingoli, Maharashtra. Check turmeric rate today & bulk quotes.',
    },
    keywords: {
      mr: 'हळद घाऊक भाव, हिंगोली हळद व्यापारी, आजचा हळद भाव, वसमत हळद मंडी',
      hi: 'हल्दी थोक भाव, हल्दी सप्लायर महाराष्ट्र, आज का हल्दी भाव, हिंगोली हल्दी मंडी',
      en: 'wholesale turmeric Maharashtra, turmeric distributor Hingoli, chemical-free turmeric supplier, turmeric rate today',
    },
    h1: {
      mr: 'हिंगोलीची अस्सल, रसायनमुक्त व उच्च कर्क्युमिन हळद',
      hi: 'हिंगोली की शुद्ध, रसायन-मुक्त और उच्च करक्यूमिन हल्दी',
      en: 'Authentic, Chemical-Free Turmeric Direct From Hingoli Farms',
    },
  },
  {
    pageKey: 'rates',
    title: {
      mr: 'आजचा हळद भाव | वसमत व हिंगोली मंडी घाऊक दर - माऊली अ‍ॅग्रो',
      hi: 'आज का हल्दी भाव | हिंगोली एवं वसमत थोक मंडी दर - माउली एग्रो',
      en: 'Turmeric Rate Today | Hingoli & Vasmat Wholesale APMC Prices',
    },
    description: {
      mr: 'आजचे ताजे हळद भाव (रुपये/क्विंटल), ३० दिवसांचा दर चार्ट आणि घाऊक कॅल्क्युलेटर पहा.',
      hi: 'ताज़ा थोक हल्दी भाव (रुपये/क्विंटल), 30-दिन का मूल्य चार्ट और थोक कैलकुलेटर देखें।',
      en: 'Live wholesale turmeric rate today per quintal & kg with 30-day price trend charts, bulk order calculator & PDF quotation.',
    },
    keywords: {
      mr: 'आजचा हळद भाव, वसमत हळद बाजार भाव, हिंगोली हळद दर',
      hi: 'आज का हल्दी भाव, हल्दी थोक मंडी भाव, महाराष्ट्र हल्दी रेट',
      en: 'turmeric rate today, Hingoli turmeric price, Vasmat APMC halad rate',
    },
    h1: {
      mr: 'आजचे थेट हळद बाजार भाव',
      hi: 'आज के लाइव थोक हल्दी भाव',
      en: "Today's Live Wholesale Turmeric Rates",
    },
  },
];

const PRODUCTS_DATA = [
  {
    slug: 'waigaon-turmeric-fingers',
    productCode: 'MA-TRM-001',
    category: 'Polished Fingers',
    variety: 'Waigaon',
    curcuminPct: '5.8% – 6.2%',
    moisturePct: '8.5%',
    origin: 'Waigaon / Hingoli Belt, Maharashtra',
    imageUrl: '/assets/aistudio/product-fingers_9fa6cfd9.png',
    stockStatus: 'In Stock',
    isFeatured: 1,
    sortOrder: 1,
    title: {
      mr: 'वायगाव हळद कांड्या (GI दर्जा)',
      hi: 'वायगांव हल्दी फिंगर (प्रीमियम ग्रेड)',
      en: 'Waigaon Turmeric Fingers (High Curcumin)',
    },
    description: {
      mr: 'महाराष्ट्राची सुप्रसिद्ध उच्च कर्क्युमिनयुक्त वायगाव हळद. गडद केशरी रंग, तीव्र सुगंध आणि रसायनमुक्त वाफ प्रक्रियेद्वारे तयार केलेली.',
      hi: 'महाराष्ट्र की प्रसिद्ध उच्च करक्यूमिन वाली वायगांव हल्दी। गहरा सुनहरा-नारंगी रंग, तीखी सुगंध और रसायन-मुक्त प्रोसेसिंग।',
      en: 'Renowned Maharashtra single-origin Waigaon turmeric prized for its deep golden-orange core, 5.8%+ natural curcumin, and rich essential oils. Ideal for spice mills, ayurveda & export.',
    },
    grade: { mr: 'सुपर बोल्ड / सिंगल पॉलिश', hi: 'सुपर बोल्ड / सिंगल पॉलिश', en: 'Super Bold · Single Polished' },
    packaging: {
      mr: '२५ किलो / ५० किलो जूट व पीपी बारदान',
      hi: '25 किलो / 50 किलो जूट और पीपी बैग',
      en: '25 kg / 50 kg Jute & Food-Grade PP Bags',
    },
    seoTitle: {
      mr: 'वायगाव हळद घाऊक पुरवठा | माऊली अ‍ॅग्रो हिंगोली',
      hi: 'वायगांव हल्दी थोक सप्लायर | माउली एग्रो',
      en: 'Wholesale Waigaon Turmeric Fingers | High Curcumin - Mauli Agro',
    },
    seoDesc: {
      mr: 'उच्च कर्क्युमिन (६%+) वायगाव हळद कांड्या घाऊक दरात उपलब्ध.',
      hi: 'उच्च करक्यूमिन वायगांव हल्दी फिंगर थोक रेट में खरीदें।',
      en: 'Buy lab-tested 5.8%-6.2% curcumin Waigaon turmeric fingers in bulk from Mauli Agro, Hingoli.',
    },
    initialRate: 16800,
    prevRate: 16550,
  },
  {
    slug: 'rajapuri-turmeric-fingers',
    productCode: 'MA-TRM-002',
    category: 'Polished Fingers',
    variety: 'Rajapuri',
    curcuminPct: '3.8% – 4.5%',
    moisturePct: '9.0%',
    origin: 'Vasmat & Sangli Belt, Maharashtra',
    imageUrl: '/assets/aistudio/rajapuri-turmeric_1775adeb.png',
    stockStatus: 'In Stock',
    isFeatured: 1,
    sortOrder: 2,
    title: {
      mr: 'राजापुरी डबल पॉलिश हळद',
      hi: 'राजापुरी डबल पॉलिश हल्दी',
      en: 'Rajapuri Double-Polished Turmeric',
    },
    description: {
      mr: 'मोठा आकार, सुंदर पिवळा रंग आणि घरगुती तसेच व्यावसायिक मसाला उत्पादनासाठी सर्वाधिक मागणी असलेली महाराष्ट्राची राजापुरी हळद.',
      hi: 'बड़े आकार, आकर्षक पीले रंग और मसाला मिलों के लिए सर्वाधिक लोकप्रिय महाराष्ट्र की राजापुरी हल्दी।',
      en: 'Bold, uniform double-polished rhizomes from Maharashtra’s premier turmeric belt. Balanced aroma, vibrant natural yellow tone, and zero artificial lead-chromate polishing.',
    },
    grade: { mr: 'डबल पॉलिश · A1 बोल्ड', hi: 'डबल पॉलिश · A1 बोल्ड', en: 'Double Polished · A1 Bold' },
    packaging: {
      mr: '३० किलो / ५० किलो नवीन पीपी बारदान',
      hi: '30 किलो / 50 किलो नया पीपी बैग',
      en: '30 kg / 50 kg Heavy-Duty PP & Gunny Bags',
    },
    seoTitle: {
      mr: 'राजापुरी हळद घाऊक भाव व पुरवठा | माऊली अ‍ॅग्रो',
      hi: 'राजापुरी हल्दी थोक भाव | माउली एग्रो',
      en: 'Rajapuri Turmeric Wholesale Supplier Maharashtra | Mauli Agro',
    },
    seoDesc: {
      mr: 'राजापुरी डबल पॉलिश हळद थेट वसमत मंडी दरात.',
      hi: 'राजापुरी डबल पॉलिश हल्दी सीधे थोक मंडी भाव पर।',
      en: 'Direct Vasmat APMC supply of double-polished Rajapuri turmeric fingers for traders and spice grinders.',
    },
    initialRate: 15400,
    prevRate: 15250,
  },
  {
    slug: 'salem-erode-turmeric',
    productCode: 'MA-TRM-003',
    category: 'Polished Fingers',
    variety: 'Salem',
    curcuminPct: '4.2% – 4.8%',
    moisturePct: '8.8%',
    origin: 'Salem / Erode Sourced & Graded',
    imageUrl: '/assets/aistudio/salem-turmeric_d85d7181.png',
    stockStatus: 'In Stock',
    isFeatured: 1,
    sortOrder: 3,
    title: {
      mr: 'सेलम / इरोड पिवळी हळद कांड्या',
      hi: 'सेलम / इरोड गोल्डन हल्दी फिंगर',
      en: 'Salem / Erode Golden Finger Turmeric',
    },
    description: {
      mr: 'चमकदार पिवळ्या रंगासाठी प्रसिद्ध सेलम हळद. मोठ्या मसाला उद्योगांसाठी आणि पॅकेजिंग ब्रँड्ससाठी उत्तम दर्जा.',
      hi: 'चमकीले पीले रंग और बेहतरीन ग्राइंडिंग रिकवरी के लिए प्रसिद्ध सेलम हल्दी।',
      en: 'Sourced from trusted partner farms and machine-graded at our Vasmat facility for superior golden-yellow color yield and consistent powder granulation.',
    },
    grade: { mr: 'मशीन ग्रेडेड · ग्लेझ्ड', hi: 'मशीन ग्रेडेड · ग्लेज्ड', en: 'Machine Graded · Glazed' },
    packaging: {
      mr: '२५ किलो / ५० किलो एक्सपोर्ट बॅग्स',
      hi: '25 किलो / 50 किलो एक्सपोर्ट बैग्स',
      en: '25 kg / 50 kg Multi-Wall Export Sacks',
    },
    seoTitle: {
      mr: 'सेलम हळद घाऊक व्यापारी हिंगोली | माऊली अ‍ॅग्रो',
      hi: 'सेलम हल्दी थोक सप्लायर | माउली एग्रो',
      en: 'Salem & Erode Finger Turmeric Wholesale | Mauli Agro',
    },
    seoDesc: {
      mr: 'सेलम गोल्डन हळद घाऊक दरात संपूर्ण महाराष्ट्रात वितरण.',
      hi: 'सेलम गोल्डन हल्दी थोक दर पर पूरे भारत में डिलीवरी।',
      en: 'Bulk Salem turmeric fingers with consistent color and low moisture for commercial spice mills.',
    },
    initialRate: 15950,
    prevRate: 16100,
  },
  {
    slug: 'alleppey-finger-turmeric',
    productCode: 'MA-TRM-004',
    category: 'Export Grade',
    variety: 'Alleppey',
    curcuminPct: '5.5% – 6.5%',
    moisturePct: '8.2%',
    origin: 'Kerala Heritage Cultivars',
    imageUrl: '/assets/aistudio/AlleppeyFingerurmeric_c20ed941.png',
    stockStatus: 'In Stock',
    isFeatured: 1,
    sortOrder: 4,
    title: {
      mr: 'अलेप्पी फिंगर हळद (निर्यात विशेष)',
      hi: 'अलेप्पी फिंगर हल्दी (एक्सपोर्ट ग्रेड)',
      en: 'Alleppey Finger Turmeric (Export Grade)',
    },
    description: {
      mr: 'उच्च कर्क्युमिन व गडद केशरी गाभा असलेली अलेप्पी हळद. फार्मा, न्युट्रास्युटिकल आणि आंतरराष्ट्रीय निर्यातीसाठी सर्वोत्तम.',
      hi: 'उच्च करक्यूमिन और गहरे रंग वाली अलेप्पी हल्दी। एक्सपोर्ट और फार्मा उपयोग के लिए उत्तम।',
      en: 'Deep amber-orange interior with 5.5%+ curcuminoid content, sorted and moisture-controlled for international spice exporters and oleoresin extractors.',
    },
    grade: { mr: 'ASTA एक्सपोर्ट ग्रेड', hi: 'ASTA एक्सपोर्ट ग्रेड', en: 'ASTA Export Grade · Unpolished' },
    packaging: {
      mr: '२५ किलो / ५० किलो निर्यात-सज्ज बॅग्स',
      hi: '25 किलो / 50 किलो एक्सपोर्ट-रेडी बैग्स',
      en: '25 kg / 50 kg Export-Ready Moisture-Lock Bags',
    },
    seoTitle: {
      mr: 'अलेप्पी हळद निर्यात व घाऊक पुरवठा | माऊली अ‍ॅग्रो',
      hi: 'अलेप्पी फिंगर हल्दी एक्सपोर्ट सप्लायर',
      en: 'Alleppey Finger Turmeric Wholesale & Export | Mauli Agro',
    },
    seoDesc: {
      mr: 'ASTA निर्यात दर्जाची अलेप्पी हळद कंटेनर व टन लोडमध्ये उपलब्ध.',
      hi: 'एक्सपोर्ट ग्रेड अलेप्पी हल्दी बल्क सप्लाई के लिए संपर्क करें।',
      en: 'High-curcumin Alleppey finger turmeric for exporters and extractors from Mauli Agro.',
    },
    initialRate: 17600,
    prevRate: 17400,
  },
  {
    slug: 'lakadong-high-curcumin-turmeric',
    productCode: 'MA-TRM-005',
    category: 'Organic / High-Curcumin',
    variety: 'Lakadong',
    curcuminPct: '7.5% – 9.0%',
    moisturePct: '8.0%',
    origin: 'Meghalaya Certified Batches',
    imageUrl: '/assets/aistudio/lakadong-turmeric_6170eef1.png',
    stockStatus: 'Limited Stock',
    isFeatured: 1,
    sortOrder: 5,
    title: {
      mr: 'लकाडोंग सेंद्रिय हळद (७.५%+ कर्क्युमिन)',
      hi: 'लकाडोंग ऑर्गेनिक हल्दी (7.5%+ करक्यूमिन)',
      en: 'Lakadong Organic Turmeric (7.5%–9% Curcumin)',
    },
    description: {
      mr: 'जगातील सर्वोत्तम कर्क्युमिन प्रमाण असलेली मेघालयाची लकाडोंग हळद. आयुर्वेदिक औषधे आणि प्रीमियम रिटेल ब्रँड्ससाठी उपलब्ध.',
      hi: 'दुनिया में सर्वाधिक करक्यूमिन वाली मेघालय की लकाडोंग हल्दी। आयुर्वेदिक व प्रीमियम ब्रांड्स के लिए।',
      en: 'Ultra-potent Lakadong turmeric batches verified at 7.5%–9.0% curcumin content. Zero chemical fertilizers, ideal for nutraceuticals and specialty health brands.',
    },
    grade: { mr: 'ऑर्गेनिक लॅब व्हेरिफाईड', hi: 'ऑर्गेनिक लैब वेरिफाइड', en: 'Certified Organic · Lab Verified' },
    packaging: {
      mr: '१० किलो / २५ किलो क्राफ्ट व जूट पॅक',
      hi: '10 किलो / 25 किलो क्राफ्ट व जूट पैक',
      en: '10 kg / 25 kg Vacuum & Kraft Export Packs',
    },
    seoTitle: {
      mr: 'लकाडोंग उच्च कर्क्युमिन हळद घाऊक | माऊली अ‍ॅग्रो',
      hi: 'लकाडोंग हाई करक्यूमिन हल्दी थोक',
      en: 'Lakadong High Curcumin Turmeric Wholesale | Mauli Agro',
    },
    seoDesc: {
      mr: '७.५ ते ९% कर्क्युमिन प्रमाणित लकाडोंग हळद घाऊक दरात.',
      hi: '7.5% से 9% करक्यूमिन प्रमाणित लकाडोंग हल्दी थोक सप्लाई।',
      en: 'Wholesale Lakadong turmeric with 7.5%-9.0% lab-certified curcumin.',
    },
    initialRate: 24500,
    prevRate: 24200,
  },
  {
    slug: 'mauli-chemical-free-turmeric-powder',
    productCode: 'MA-TRM-006',
    category: 'Turmeric Powder',
    variety: 'Pure Ground Powder',
    curcuminPct: '4.5% – 5.5%',
    moisturePct: '7.5%',
    origin: 'Mauli Agro Cold-Mill, Vasmat',
    imageUrl: '/assets/aistudio/turmeric-powder_0628d6f6.png',
    stockStatus: 'In Stock',
    isFeatured: 1,
    sortOrder: 6,
    title: {
      mr: 'माऊली शुद्ध रसायनमुक्त हळद पावडर',
      hi: 'माउली शुद्ध रसायन-मुक्त हल्दी पाउडर',
      en: 'Mauli Pure Chemical-Free Turmeric Powder',
    },
    description: {
      mr: 'थंड दळण (Cold-Grinding) तंत्रज्ञानाने तयार केलेली ८० मेश शुद्ध हळद पावडर. सुगंध व नैसर्गिक तेल अबाधित. हॉटेल, रिटेल व कॉर्पोरेट पुरवठ्यासाठी.',
      hi: 'कोल्ड-ग्राइंडिंग तकनीक से तैयार 80-मेश शुद्ध हल्दी पाउडर। सुगंध और प्राकृतिक तेल सुरक्षित।',
      en: 'Cryo/cold-milled at our Vasmat processing unit to preserve volatile oils and natural 5% curcumin. Zero artificial dyes, 80-mesh ultra-fine sifting for FMCG & bulk catering.',
    },
    grade: { mr: '८० मेश · कोल्ड मिल्ड', hi: '80 मेश · कोल्ड मिल्ड', en: '80 Mesh · Cold-Milled Pure' },
    packaging: {
      mr: '१ किलो / ५ किलो / २५ किलो / ५० किलो',
      hi: '1 किलो / 5 किलो / 25 किलो / 50 किलो',
      en: '1 kg Retail Pouch · 25 kg / 50 kg Bulk Liner Bags',
    },
    seoTitle: {
      mr: 'शुद्ध रसायनमुक्त हळद पावडर घाऊक | माऊली अ‍ॅग्रो',
      hi: 'शुद्ध हल्दी पाउडर थोक सप्लायर | माउली एग्रो',
      en: 'Pure Chemical-Free Turmeric Powder Wholesale | Mauli Agro',
    },
    seoDesc: {
      mr: 'हिंगोलीच्या अस्सल हळदीपासून तयार कोल्ड-मिल्ड हळद पावडर घाऊक दरात.',
      hi: 'कोल्ड-मिल्ड शुद्ध हल्दी पाउडर थोक भाव में खरीदें।',
      en: 'Cold-milled pure turmeric powder in 1kg to 50kg wholesale packs.',
    },
    initialRate: 18200,
    prevRate: 17900,
  },
  {
    slug: 'raw-unpolished-mother-rhizome',
    productCode: 'MA-TRM-007',
    category: 'Raw Turmeric',
    variety: 'Raw Gatha / Mother Rhizome',
    curcuminPct: '4.5% – 5.4%',
    moisturePct: '9.5%',
    origin: 'Malvata & Vasmat Farms, Hingoli',
    imageUrl: '/assets/aistudio/raw-turmeric_97e63735.png',
    stockStatus: 'In Stock',
    isFeatured: 0,
    sortOrder: 7,
    title: {
      mr: 'कच्चा / बिनपॉलिश गठा हळद (शेतकरी थेट)',
      hi: 'कच्ची / अनपॉलिश गठा हल्दी (फार्म-फ्रेश)',
      en: 'Raw Unpolished Mother Rhizome (Gatha)',
    },
    description: {
      mr: 'कोणत्याही पॉलिशिंगशिवाय थेट उकळून वाळवलेली नैसर्गिक गठा हळद. मोठ्या दळण गिरण्या व बियाणे प्रकल्पांसाठी विशेष उपलब्ध.',
      hi: 'बिना पॉलिश की हुई प्राकृतिक उबली व सूखी गठा हल्दी। मसाला मिलों और एक्सट्रैक्शन प्लांट्स के लिए।',
      en: 'Sun-dried, unpolished mother rhizomes (Gatha) sourced directly from Malvata & Hingoli farmers. Maximum oil retention for commercial spice mills and oleoresin extraction.',
    },
    grade: { mr: 'अनपॉलिश · फार्म डायरेक्ट', hi: 'अनपॉलिश · फार्म डायरेक्ट', en: 'Unpolished · Farm Direct FAQ' },
    packaging: {
      mr: '५० किलो जूट बारदान',
      hi: '50 किलो जूट बोरी',
      en: '50 kg Breathable Jute Gunny Bags',
    },
    seoTitle: {
      mr: 'कच्ची गठा हळद घाऊक भाव | माऊली अ‍ॅग्रो वसमत',
      hi: 'कच्ची गठा हल्दी थोक भाव | माउली एग्रो',
      en: 'Raw Unpolished Turmeric Mother Rhizomes Wholesale | Mauli Agro',
    },
    seoDesc: {
      mr: 'वसमत व हिंगोलीची थेट शेतकऱ्यांकडून बिनपॉलिश गठा हळद.',
      hi: 'सीधे किसानों से अनपॉलिश गठा हल्दी थोक में उपलब्ध।',
      en: 'Buy raw unpolished turmeric mother rhizomes directly from Hingoli farmers via Mauli Agro.',
    },
    initialRate: 14600,
    prevRate: 14450,
  },
];

let seedPromise: Promise<void> | null = null;
let hasVerifiedSeed = false;

export async function ensureSeeded(): Promise<void> {
  if (hasVerifiedSeed) return;
  if (seedPromise) return seedPromise;

  seedPromise = runSeedInternal()
    .then(() => {
      hasVerifiedSeed = true;
    })
    .catch((err) => {
      seedPromise = null;
      throw err;
    });

  return seedPromise;
}

async function runSeedInternal(): Promise<void> {
  try {
    // 1. Roles
    const roleCount = (await db.select({ cnt: sql<number>`count(*)::int` }).from(roles))[0]?.cnt || 0;
    if (roleCount === 0) {
      await db
        .insert(roles)
        .values([
          {
            name: 'admin',
            description: 'Full owner & system administrator',
            permissions: { crm: true, rates: true, cms: true, products: true, users: true, media_upload: true },
          },
          {
            name: 'staff',
            description: 'Sales & CRM staff operator',
            permissions: { crm: true, rates: false, cms: false, products: false, users: false, media_upload: true },
          },
          {
            name: 'customer',
            description: 'Wholesale buyer / farmer portal user',
            permissions: { crm: false, rates: false, cms: false, products: false, users: false },
          },
        ])
        .onConflictDoNothing({ target: roles.name });
    }

    // 2. Multilingual Translations (JSONB)
    const transCount = (await db.select({ cnt: sql<number>`count(*)::int` }).from(translations))[0]?.cnt || 0;
    if (transCount === 0) {
      await db
        .insert(translations)
        .values(
          CMS_ROWS.map((r) => ({
            key: r.key,
            section: r.section,
            values: { mr: r.mr, hi: r.hi, en: r.en },
          }))
        )
        .onConflictDoNothing({ target: translations.key });
    }

    // 3. SEO Meta (JSONB)
    const seoCount = (await db.select({ cnt: sql<number>`count(*)::int` }).from(seoMeta))[0]?.cnt || 0;
    if (seoCount === 0) {
      await db
        .insert(seoMeta)
        .values(SEO_PAGES)
        .onConflictDoNothing({ target: seoMeta.pageKey });
    }

    // 4. Products + Rates + 30-day Rate History + Product Images
    const prodCount = (await db.select({ cnt: sql<number>`count(*)::int` }).from(products))[0]?.cnt || 0;
    if (prodCount === 0) {
      for (const p of PRODUCTS_DATA) {
        const insertedProd = await db
          .insert(products)
          .values({
            slug: p.slug,
            productCode: p.productCode,
            category: p.category,
            variety: p.variety,
            curcuminPct: p.curcuminPct,
            moisturePct: p.moisturePct,
            origin: p.origin,
            imageUrl: p.imageUrl,
            galleryImages: [],
            videoUrl: '',
            stockStatus: p.stockStatus,
            status: 'published',
            isVisible: 1,
            isFeatured: p.isFeatured,
            sortOrder: p.sortOrder,
            title: p.title,
            shortDesc: { mr: '', hi: '', en: '' },
            description: p.description,
            grade: p.grade,
            packaging: p.packaging,
            seoTitle: p.seoTitle,
            seoDesc: p.seoDesc,
            seoKeywords: { mr: '', hi: '', en: '' },
          })
          .returning();

        const prodRow = insertedProd[0];
        await syncProductImagesRelation(prodRow.id, p.imageUrl, []);

        await db.insert(rates).values({
          productId: prodRow.id,
          grade: p.grade.en,
          unit: 'Quintal',
          rateInr: p.initialRate,
          prevRateInr: p.prevRate,
          minOrderKg: 100,
          updatedBy: 'Babarao Kadam',
        });

        const historyRows: Array<typeof rateHistory.$inferInsert> = [];
        for (let dayOffset = 29; dayOffset >= 0; dayOffset--) {
          const d = new Date(Date.now() - dayOffset * 86400000);
          const isoDate = d.toISOString().slice(0, 10);
          let cursorRate = p.initialRate;
          if (dayOffset === 1) {
            cursorRate = p.prevRate;
          } else if (dayOffset > 1) {
            const wave = Math.round(Math.sin(dayOffset * 0.55 + prodRow.id) * 140 + (29 - dayOffset) * 14);
            cursorRate = Math.round((p.initialRate - 420 + wave) / 10) * 10;
          }
          historyRows.push({
            productId: prodRow.id,
            rateInr: cursorRate,
            recordedDate: isoDate,
          });
        }
        await db.insert(rateHistory).values(historyRows);
      }
    }

    // 5. Demo Customer + Quotation + Order
    const custUserCount =
      (await db.select({ cnt: sql<number>`count(*)::int` }).from(users).where(eq(users.role, 'customer')))[0]?.cnt || 0;
    if (custUserCount === 0) {
      const custRole = await db.select({ id: roles.id }).from(roles).where(eq(roles.name, 'customer')).limit(1);
      const insertedUser = await db
        .insert(users)
        .values({
          uid: 'otp:9823011223',
          roleId: custRole[0]?.id ?? null,
          name: 'Ramesh Deshmukh',
          mobile: '9823011223',
          email: 'ramesh@deshmukhspices.in',
          role: 'customer',
          businessType: 'Trader',
          companyName: 'Deshmukh Agro Trading Co.',
          gstNumber: '27AABCD1234E1Z5',
          district: 'Sangli',
          taluka: 'Miraj',
          pincode: '416410',
          permissions: { crm: false, rates: false, cms: false, products: false, users: false },
        })
        .returning();

      const uRow = insertedUser[0];
      const insertedCustomer = await db
        .insert(customers)
        .values({
          userId: uRow.id,
          name: 'Ramesh Deshmukh',
          mobile: '9823011223',
          email: 'ramesh@deshmukhspices.in',
          businessType: 'Trader',
          companyName: 'Deshmukh Agro Trading Co.',
          gstNumber: '27AABCD1234E1Z5',
          district: 'Sangli',
          taluka: 'Miraj',
          pincode: '416410',
        })
        .returning();

      const firstProd = (await db.select().from(products).orderBy(products.id).limit(1))[0];
      if (firstProd) {
        const validUntil = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
        await db.insert(quotations).values({
          quoteNumber: 'MA-QT-2026-104',
          customerId: insertedCustomer[0].id,
          userId: uRow.id,
          customerName: 'Ramesh Deshmukh',
          customerMobile: '9823011223',
          companyName: 'Deshmukh Agro Trading Co.',
          district: 'Sangli',
          gstNumber: '27AABCD1234E1Z5',
          productId: firstProd.id,
          productName: firstProd.title.en,
          grade: firstProd.grade.en,
          quantityKg: 2000,
          unitRatePerKg: 168,
          subtotalInr: 336000,
          gstInr: 16800,
          totalInr: 352800,
          lang: 'mr',
          status: 'Sent',
          validUntil,
        });

        await db.insert(orders).values({
          orderNumber: 'MA-ORD-2026-881',
          customerId: insertedCustomer[0].id,
          userId: uRow.id,
          productId: firstProd.id,
          productName: firstProd.title.en,
          quantityKg: 1500,
          totalInr: 264600,
          status: 'Dispatched',
          trackingNote: 'MH-38-T-4412 Tempo departing Vasmat Yard',
        });
      }
    }

    // 6. CRM Leads
    const leadsCount = (await db.select({ cnt: sql<number>`count(*)::int` }).from(leads))[0]?.cnt || 0;
    if (leadsCount === 0) {
      const leadSeed = [
        {
          name: 'Suresh Kulkarni',
          mobile: '9822104455',
          email: 'suresh@kulkarnimasale.com',
          businessType: 'Spice Mill',
          company: 'Kulkarni Spice Mills Pvt Ltd',
          district: 'Pune',
          source: 'quotation',
          status: 'Quotation Sent',
          productInterest: 'Waigaon Turmeric Fingers (High Curcumin)',
          quantityKg: 5000,
          estimatedValueInr: 840000,
          tags: 'Bulk >5 tonnes, Pune Mills',
          followUpDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
          notes: 'Requested 5 MT sample lot + lab curcumin certificate before confirming.',
        },
        {
          name: 'Anil Patwardhan',
          mobile: '9422178890',
          email: 'exports@deccanbotanicals.in',
          businessType: 'Exporter',
          company: 'Deccan Botanicals & Spices',
          district: 'Mumbai',
          source: 'whatsapp',
          status: 'Negotiation',
          productInterest: 'Alleppey Finger Turmeric (Export Grade)',
          quantityKg: 12000,
          estimatedValueInr: 2112000,
          tags: 'Exporter, Bulk >5 tonnes',
          followUpDate: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
          notes: 'Container stuffing for UAE buyer; needs moisture <= 8.5%.',
        },
        {
          name: 'Vilasrao Shinde',
          mobile: '9765401122',
          email: '',
          businessType: 'Trader',
          company: 'Shinde Kirana & Halad Depot',
          district: 'Hingoli',
          source: 'phone_call',
          status: 'New',
          productInterest: 'Rajapuri Double-Polished Turmeric',
          quantityKg: 1500,
          estimatedValueInr: 231000,
          tags: 'Hingoli traders',
          followUpDate: new Date().toISOString().slice(0, 10),
          notes: 'Called Babarao Kadam regarding weekly Vasmat APMC dispatch.',
        },
        {
          name: 'Meenakshi Agro Foods',
          mobile: '9850992211',
          email: 'procurement@meenakshiagro.in',
          businessType: 'Corporate',
          company: 'Meenakshi FMCG Foods',
          district: 'Nagpur',
          source: 'website_form',
          status: 'Won',
          productInterest: 'Mauli Pure Chemical-Free Turmeric Powder',
          quantityKg: 3000,
          estimatedValueInr: 546000,
          tags: 'Repeat Corporate',
          followUpDate: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
          notes: 'Monthly recurring contract finalized for 80-mesh cold-milled powder.',
        },
      ];

      for (const l of leadSeed) {
        const insertedLead = await db.insert(leads).values(l).returning();
        await db.insert(crmActivities).values({
          leadId: insertedLead[0].id,
          actorName: 'Babarao Kadam',
          activityType: 'note',
          summary: `Lead created via ${l.source}: ${l.notes}`,
        });
      }
    }

    // 7. Blog Posts
    const blogCount = (await db.select({ cnt: sql<number>`count(*)::int` }).from(blogPosts))[0]?.cnt || 0;
    if (blogCount === 0) {
      await db.insert(blogPosts).values([
        {
          slug: 'curcumin-percentage-guide-waigaon-vs-lakadong',
          category: 'Quality & Science',
          imageUrl: '/assets/aistudio/quality-check_86148619.png',
          publishedDate: '2026-11-12',
          readMinutes: 5,
          title: {
            mr: 'हळदीतील कर्क्युमिन (%) कसे ओळखावे? वायगाव, सेलम आणि लकाडोंग तुलना',
            hi: 'हल्दी में करक्यूमिन (%) की पहचान कैसे करें? वायगांव बनाम लकाडोंग',
            en: 'How to Verify Turmeric Curcumin %: Waigaon vs Salem vs Lakadong',
          },
          excerpt: {
            mr: 'घाऊक खरेदीपूर्वी लॅब टेस्ट रिपोर्ट, क्रोमेट-मुक्त पॉलिशिंग आणि ओलावा (%) तपासण्याची संपूर्ण पद्धत.',
            hi: 'थोक खरीद से पहले लैब टेस्ट रिपोर्ट, नमी (%) और शुद्धता जांचने का तरीका।',
            en: 'What bulk spice mills and exporters check in an HPLC report: curcuminoid percentage, moisture tolerance, and lead-chromate-free polishing.',
          },
          body: {
            mr: 'हळदीची खरी गुणवत्ता तिच्या कर्क्युमिन (Curcumin) प्रमाणावरून ठरते. हिंगोली-वसमत आणि वायगाव भागातील हळदीत नैसर्गिकरित्या ५% ते ६.२% कर्क्युमिन आढळते. माऊली अ‍ॅग्रोमध्ये प्रत्येक बॅचची HPLC तपासणी केली जाते जेणेकरून ओलावा १०% पेक्षा कमी आणि कृत्रिम रंग पूर्णपणे शून्य राहील.',
            hi: 'हल्दी की असली गुणवत्ता उसके करक्यूमिन प्रतिशत पर निर्भर करती है। वायगांव और हिंगोली क्षेत्र की हल्दी में 5% से 6.2% तक प्राकृतिक करक्यूमिन होता है, जबकि लकाडोंग में 7.5%+ पाया जाता है। माउली एग्रो हर बैच की लैब जांच रिपोर्ट प्रदान करता है।',
            en: 'True turmeric potency is determined by its curcuminoid percentage and volatile oil retention. While standard commercial grades hover around 2.5–3.5%, Hingoli & Waigaon varieties naturally deliver 5.5–6.2% curcumin, and Meghalaya Lakadong reaches 7.5–9.0%. At Mauli Agro, every lot undergoes moisture verification (<9.5%) and chemical-free steam curing so spice grinders achieve maximum color yield without artificial additives.',
          },
          seoTitle: {
            mr: 'हळदीतील कर्क्युमिन तपासणी मार्गदर्शक | माऊली अ‍ॅग्रो',
            hi: 'हल्दी करक्यूमिन प्रतिशत गाइड | माउली एग्रो',
            en: 'Turmeric Curcumin Percentage Buying Guide | Mauli Agro',
          },
        },
        {
          slug: 'vasmat-hingoli-apmc-turmeric-market-guide',
          category: 'APMC Market News',
          imageUrl: '/assets/aistudio/farm-harvest_33791fd2.png',
          publishedDate: '2026-11-18',
          readMinutes: 4,
          title: {
            mr: 'वसमत व हिंगोली हळद मंडी: थेट शेतकरी खरेदीचे फायदे',
            hi: 'वसमत और हिंगोली हल्दी मंडी: सीधे किसान खरीद के फायदे',
            en: 'Vasmat & Hingoli APMC Turmeric Belt: Why Marathwada Leads Bulk Supply',
          },
          excerpt: {
            mr: 'मराठवाड्यातील काळी कसदार जमीन आणि वसमत मंडीची आधुनिक वाळवणी व पॉलिशिंग व्यवस्था.',
            hi: 'मराठवाड़ा की उपजाऊ मिट्टी और वसमत मंडी की आधुनिक प्रोसेसिंग सुविधाएं।',
            en: 'How Vasmat and Hingoli became Maharashtra’s golden turmeric powerhouse for domestic traders and export container loading.',
          },
          body: {
            mr: 'हिंगोली जिल्ह्यातील वसमत तालुका हा महाराष्ट्रातील प्रमुख हळद उत्पादक पट्टा आहे. येथील काळ्या कसदार जमिनीत पिकलेली हळद चव, रंग आणि टिकाऊपणामध्ये सर्वोत्तम मानली जाते. माऊली अ‍ॅग्रो (मळवटा, वसमत) थेट शेतकऱ्यांकडून पारदर्शक काट्यावर खरेदी करून देशातील प्रमुख बाजारपेठांमध्ये पुरवठा करते.',
            hi: 'हिंगोली जिले का वसमत क्षेत्र महाराष्ट्र के सबसे बड़े हल्दी उत्पादक केंद्रों में से एक है। माउली एग्रो किसानों से पारदर्शी मंडी भाव पर खरीद कर देश भर में शुद्ध हल्दी पहुंचाता है।',
            en: 'Vasmat in Hingoli district sits at the heart of Marathwada’s black-cotton-soil turmeric belt. Blessed with hot dry summers ideal for solar curing, Vasmat turmeric exhibits dense rhizomes and superior shelf life. Mauli Agro aggregates directly from regional growers at Gat No. 44, Malvata, ensuring zero middleman markup for bulk buyers.',
          },
          seoTitle: {
            mr: 'वसमत हिंगोली हळद बाजारपेठ | माऊली अ‍ॅग्रो',
            hi: 'वसमत हिंगोली हल्दी मंडी समाचार | माउली एग्रो',
            en: 'Vasmat & Hingoli Turmeric APMC Market Guide | Mauli Agro',
          },
        },
        {
          slug: 'steam-boiling-solar-drying-cold-grinding-process',
          category: 'Processing',
          imageUrl: '/assets/aistudio/processing_3e5f2e2d.png',
          publishedDate: '2026-11-20',
          readMinutes: 4,
          title: {
            mr: 'वाफेवर उकळणे, सौर वाळवणी आणि कोल्ड-ग्राइंडिंग का महत्त्वाचे?',
            hi: 'स्टीम बॉयलिंग, सोलर ड्राइंग और कोल्ड-ग्राइंडिंग क्यों ज़रूरी है?',
            en: 'Why Steam Boiling & Cold-Grinding Preserve Aroma and Essential Oils',
          },
          excerpt: {
            mr: 'पारंपरिक पद्धतीपेक्षा आधुनिक स्टेनलेस-स्टील स्टीम कुकिंग आणि थंड दळण प्रक्रिया हळदीचा नैसर्गिक गुणधर्म कसा टिकवते.',
            hi: 'आधुनिक स्टीम प्रोसेसिंग और कम तापमान पिसाई से हल्दी के गुण कैसे सुरक्षित रहते हैं।',
            en: 'Inside Mauli Agro’s hygienic processing line: avoiding scorching heat to preserve turmerone aroma and vibrant curcumin.',
          },
          body: {
            mr: 'हळद उकळताना अतिउष्णता लागल्यास तिचा नैसर्गिक रंग काळपट होतो आणि सुगंधी तेल उडून जाते. माऊली अ‍ॅग्रोमध्ये नियंत्रित वाफ प्रक्रिया व स्वच्छ प्लॅटफॉर्मवर सौर वाळवणी करून नंतर कोल्ड-मिलमध्ये ८० मेश पावडर तयार केली जाते.',
            hi: 'हल्दी को अधिक तापमान पर उबालने या पीसने से उसके वाष्पशील तेल नष्ट हो जाते हैं। हमारी कोल्ड-मिलिंग तकनीक प्राकृतिक सुगंध और चमक बनाए रखती है।',
            en: 'Overheating during curing or high-RPM hammer milling scorches turmeric starches and evaporates turmerone oils. Our controlled steam curing, clean raised-bed solar drying, and cold-milling protocol maintain temperatures below 42°C so both whole fingers and 80-mesh powder retain peak aroma.',
          },
          seoTitle: {
            mr: 'हळद प्रक्रिया व कोल्ड ग्राइंडिंग | माऊली अ‍ॅग्रो',
            hi: 'हल्दी प्रोसेसिंग और कोल्ड ग्राइंडिंग | माउली एग्रो',
            en: 'Hygienic Turmeric Steam Curing & Cold Grinding | Mauli Agro',
          },
        },
      ]);
    }

    // 8. Gallery Items
    const galleryCount = (await db.select({ cnt: sql<number>`count(*)::int` }).from(galleryItems))[0]?.cnt || 0;
    if (galleryCount === 0) {
      await db.insert(galleryItems).values([
        { category: 'Farm', imageUrl: '/assets/aistudio/hero-farm_e588a84d.png', caption: { mr: 'वसमत व हिंगोली परिसरातील हिरवेगार हळदीचे मळे', hi: 'हिंगोली क्षेत्र के हरे-भरे हल्दी के खेत', en: 'Lush chemical-free turmeric fields in Hingoli belt' }, sortOrder: 1, isVisible: 1 },
        { category: 'Harvest', imageUrl: '/assets/aistudio/farm-harvest_33791fd2.png', caption: { mr: 'ताज्या हळद कंदांची काढणी व निवड', hi: 'ताज़ा हल्दी राइज़ोम की कटाई और छंटाई', en: 'Hand-harvesting mature turmeric rhizomes at peak maturity' }, sortOrder: 2, isVisible: 1 },
        { category: 'Drying', imageUrl: '/assets/aistudio/gallery-drying_83083462.png', caption: { mr: 'ताज्या कंदापासून सौर-वाळवलेल्या सुक्या हळदीपर्यंतचा प्रवास', hi: 'ताज़े कंद से धूप में सुखाई गई हल्दी तक का सफर', en: 'Natural solar curing from raw rhizome to crisp dried fingers' }, sortOrder: 3, isVisible: 1 },
        { category: 'Processing', imageUrl: '/assets/aistudio/processing_3e5f2e2d.png', caption: { mr: 'स्वच्छ धुलाई, वाफ प्रक्रिया व ऑटोमॅटिक दळण यंत्रणा', hi: 'स्वच्छ धुलाई, स्टीम प्रोसेसिंग और ग्राइंडिंग लाइन', en: 'Hygienic stainless-steel washing & grading line' }, sortOrder: 4, isVisible: 1 },
        { category: 'Grinding', imageUrl: '/assets/aistudio/processing-machine_a61e8fec.png', caption: { mr: 'कोल्ड-मिलिंग हळद पावडर युनिट', hi: 'कोल्ड-मिलिंग हल्दी पाउडर यूनिट', en: 'Low-temperature turmeric pulverizer preserving essential oils' }, sortOrder: 5, isVisible: 1 },
        { category: 'Quality Lab', imageUrl: '/assets/aistudio/quality-check_86148619.png', caption: { mr: 'प्रयोगशाळेत कर्क्युमिन व ओलावा तपासणी', hi: 'लैब में करक्यूमिन और नमी की गुणवत्ता जांच', en: 'In-house quality inspection for curcumin % & zero adulteration' }, sortOrder: 6, isVisible: 1 },
        { category: 'Packaging', imageUrl: '/assets/aistudio/packaging_55585f8c.png', caption: { mr: 'निर्यात व घाऊक पॅकेजिंग लाइन (२५/५० किलो)', hi: 'एक्सपोर्ट और थोक पैकेजिंग लाइन', en: 'Export-grade multi-layer pouch and bulk sack packaging' }, sortOrder: 7, isVisible: 1 },
        { category: 'Warehouse', imageUrl: '/assets/aistudio/warehouse_56eaf6c8.png', caption: { mr: 'मळवटा, वसमत येथील आधुनिक हळद गोदाम व डिस्पॅच केंद्र', hi: 'वसमत स्थित आधुनिक हल्दी गोदाम और डिस्पैच हब', en: 'Moisture-controlled bulk warehouse at Gat No. 44, Vasmat' }, sortOrder: 8, isVisible: 1 },
      ]);
    }

    // 9. Testimonials
    const testCount = (await db.select({ cnt: sql<number>`count(*)::int` }).from(testimonials))[0]?.cnt || 0;
    if (testCount === 0) {
      await db.insert(testimonials).values([
        {
          authorName: 'Prakash Deshpande',
          organization: 'Deshpande Spices Pvt. Ltd.',
          district: 'Pune',
          role: { mr: 'संचालक, मसाला उद्योग', hi: 'निदेशक, मसाला मिल', en: 'Director, Commercial Spice Mill' },
          quote: {
            mr: 'गेल्या ४ वर्षांपासून आम्ही माऊली अ‍ॅग्रो कडून वायगाव व राजापुरी हळद घेतो. लॅब रिपोर्टप्रमाणे कर्क्युमिन अचूक मिळते आणि माल वेळेवर पोहोचतो.',
            hi: 'पिछले 4 वर्षों से हम माउली एग्रो से वायगांव और राजापुरी हल्दी ले रहे हैं। हर लॉट की गुणवत्ता और समय पर डिलीवरी बेमिसाल है।',
            en: 'We switched our 12-tonne monthly procurement to Babarao Kadam’s Mauli Agro four years ago. Curcumin yield stays consistently above 5.6% with zero dye residue.',
          },
          rating: 5,
        },
        {
          authorName: 'Firoz Shaikh',
          organization: 'Deccan Horizon Exports',
          district: 'Navi Mumbai (APMC Vashi)',
          role: { mr: 'निर्यातदार व घाऊक व्यापारी', hi: 'निर्यातक एवं थोक व्यापारी', en: 'Spice Exporter & APMC Trader' },
          quote: {
            mr: 'गल्फ देशांतील निर्यातीसाठी आवश्यक असलेला कमी ओलावा आणि स्वच्छ ग्रेडिंग वसमत मध्ये माऊली अ‍ॅग्रोकडे सहज मिळते.',
            hi: 'निर्यात के लिए आवश्यक कम नमी और सटीक ग्रेडिंग हमें माउली एग्रो के गोदाम में हमेशा तैयार मिलती है।',
            en: 'Their moisture-controlled Alleppey and Waigaon lots pass destination port inspections on the first run. Live rate transparency saves hours of phone negotiation.',
          },
          rating: 5,
        },
        {
          authorName: 'Govind Jadhav',
          organization: 'Jadhav Krushi Kendra',
          district: 'Hingoli',
          role: { mr: 'हळद उत्पादक शेतकरी', hi: 'हल्दी उत्पादक किसान', en: 'Turmeric Grower Partner' },
          quote: {
            mr: 'बाबाराव कदम यांच्याकडे मालाचे अचूक वजन, पारदर्शक भाव आणि तात्काळ पेमेंट मिळते. शेतकऱ्यांचा खरा आधार.',
            hi: 'बाबाराव कदम जी के यहाँ सही तौल, पारदर्शी मंडी भाव और तुरंत भुगतान मिलता है।',
            en: 'Fair electronic weighbridge measurement and immediate bank settlement at Vasmat market rates—Mauli Agro treats farmers as long-term partners.',
          },
          rating: 5,
        },
      ]);
    }

    // 10. Site Settings (id = 1)
    const existingSettings = await db.select().from(siteSettings).where(eq(siteSettings.id, 1)).limit(1);
    if (existingSettings.length === 0) {
      const defaultNav = [
        { path: '/products', key: 'nav.products', fallback: 'Products', visible: true },
        { path: '/rates', key: 'nav.rates', fallback: "Today's Rates", visible: true },
        { path: '/quality', key: 'nav.quality', fallback: 'Quality', visible: true },
        { path: '/about', key: 'nav.about', fallback: 'About', visible: true },
        { path: '/contact', key: 'nav.contact', fallback: 'Contact', visible: true },
      ];
      const defaultFooter = [
        { path: '/products', label_mr: 'उत्पादने', label_hi: 'उत्पाद', label_en: 'Products' },
        { path: '/rates', label_mr: 'आजचे भाव', label_hi: 'आज के भाव', label_en: "Today's Rates" },
        { path: '/quality', label_mr: 'गुणवत्ता व लॅब', label_hi: 'गुणवत्ता व लैब', label_en: 'Quality & Lab' },
        { path: '/gallery', label_mr: 'गॅलरी', label_hi: 'गैलरी', label_en: 'Gallery' },
        { path: '/blog', label_mr: 'ब्लॉग व मंडी माहिती', label_hi: 'ब्लॉग व मंडी गाइड', label_en: 'Blog & Mandi Guides' },
        { path: '/about', label_mr: 'आमच्याबद्दल', label_hi: 'हमारे बारे में', label_en: 'About Us' },
      ];
      const defaultTrust = [
        { id: 'fssai', icon: 'shield', label_mr: 'FSSAI प्रमाणित (11524041000218)', label_hi: 'FSSAI प्रमाणित (11524041000218)', label_en: 'FSSAI Certified (11524041000218)' },
        { id: 'apmc', icon: 'award', label_mr: 'APMC वसमत परवानाधारक', label_hi: 'APMC वसमत लाइसेंस प्राप्त', label_en: 'APMC Vasmat Licensed Trader' },
        { id: 'gst', icon: 'truck', label_mr: 'GST नोंदणीकृत B2B पुरवठादार', label_hi: 'GST पंजीकृत B2B सप्लायर', label_en: 'GST Registered B2B Supplier' },
        { id: 'lab', icon: 'flask', label_mr: 'HPLC कर्क्युमिन लॅब रिपोर्ट', label_hi: 'HPLC करक्यूमिन लैब रिपोर्ट', label_en: 'HPLC Lab Curcumin Tested' },
      ];

      const insertedSettings = await db
        .insert(siteSettings)
        .values({
          id: 1,
          headerNav: defaultNav,
          footerLinks: defaultFooter,
          trustBadges: defaultTrust,
          versionNumber: 1,
          updatedBy: 'Initial Seed',
        })
        .returning();

      await db.insert(settingsVersions).values({
        versionNumber: 1,
        snapshot: insertedSettings[0] as unknown as Record<string, unknown>,
        changeNote: 'Initial factory branding & contacts',
        publishedBy: 'System',
      });
    }

    // 11. Redirects
    const redirCount = (await db.select({ cnt: sql<number>`count(*)::int` }).from(urlRedirects))[0]?.cnt || 0;
    if (redirCount === 0) {
      await db
        .insert(urlRedirects)
        .values([
          { fromPath: '/rate', toPath: '/mr/rates' },
          { fromPath: '/turmeric-rates', toPath: '/en/rates' },
          { fromPath: '/halad-bhav', toPath: '/mr/rates' },
          { fromPath: '/haldi-bhav', toPath: '/hi/rates' },
          { fromPath: '/product', toPath: '/mr/products' },
          { fromPath: '/products-list', toPath: '/mr/products' },
          { fromPath: '/about-us', toPath: '/mr/about' },
          { fromPath: '/contact-us', toPath: '/mr/contact' },
          { fromPath: '/lab-report', toPath: '/mr/quality' },
          { fromPath: '/login', toPath: '/dashboard' },
          { fromPath: '/admin/login', toPath: '/admin' },
        ])
        .onConflictDoNothing({ target: urlRedirects.fromPath });
    }

    // 12. Media Library
    const mediaCount = (await db.select({ cnt: sql<number>`count(*)::int` }).from(mediaLibrary))[0]?.cnt || 0;
    if (mediaCount === 0) {
      await db.insert(mediaLibrary).values([
        {
          filename: 'waigaon-turmeric-polished-fingers.webp',
          category: 'Premium Products',
          tags: 'waigaon, fingers, polished, high curcumin, hingoli',
          url: '/assets/aistudio/product-fingers_9fa6cfd9.png',
          thumbUrl: '/assets/aistudio/product-fingers_9fa6cfd9.png',
          mediumUrl: '/assets/aistudio/product-fingers_9fa6cfd9.png',
          largeUrl: '/assets/aistudio/product-fingers_9fa6cfd9.png',
          mimeType: 'image/png',
          width: 1200,
          height: 900,
          title: { mr: 'वायगाव पॉलिश हळद कांड्या', hi: 'वायगांव पॉलिश हल्दी फिंगर', en: 'Waigaon Polished Turmeric Fingers' },
          alt: { mr: 'माऊली अ‍ॅग्रोची उच्च कर्क्युमिन वायगाव हळद कांड्या - हिंगोली', hi: 'माउली एग्रो उच्च करक्यूमिन वायगांव हल्दी फिंगर - हिंगोली', en: 'High-curcumin Waigaon turmeric fingers wholesale batch from Hingoli' },
          uploadedBy: 'Babarao Kadam',
        },
        {
          filename: 'rajapuri-double-polished-turmeric.webp',
          category: 'Premium Products',
          tags: 'rajapuri, double polished, bold, wholesale',
          url: '/assets/aistudio/rajapuri-turmeric_1775adeb.png',
          thumbUrl: '/assets/aistudio/rajapuri-turmeric_1775adeb.png',
          mediumUrl: '/assets/aistudio/rajapuri-turmeric_1775adeb.png',
          largeUrl: '/assets/aistudio/rajapuri-turmeric_1775adeb.png',
          mimeType: 'image/png',
          width: 1200,
          height: 900,
          title: { mr: 'राजापुरी डबल पॉलिश हळद', hi: 'राजापुरी डबल पॉलिश हल्दी', en: 'Rajapuri Double-Polished Turmeric' },
          alt: { mr: 'वसमत मंडी राजापुरी डबल पॉलिश हळद कांड्या', hi: 'वसमत मंडी राजापुरी डबल पॉलिश हल्दी फिंगर', en: 'Double polished bold Rajapuri turmeric fingers at Mauli Agro' },
          uploadedBy: 'Babarao Kadam',
        },
        {
          filename: 'salem-golden-turmeric-fingers.webp',
          category: 'Premium Products',
          tags: 'salem, erode, golden, fingers',
          url: '/assets/aistudio/salem-turmeric_d85d7181.png',
          thumbUrl: '/assets/aistudio/salem-turmeric_d85d7181.png',
          mediumUrl: '/assets/aistudio/salem-turmeric_d85d7181.png',
          largeUrl: '/assets/aistudio/salem-turmeric_d85d7181.png',
          mimeType: 'image/png',
          width: 1200,
          height: 900,
          title: { mr: 'सेलम गोल्डन हळद कांड्या', hi: 'सेलम गोल्डन हल्दी फिंगर', en: 'Salem Golden Turmeric Fingers' },
          alt: { mr: 'मशीन ग्रेडेड सेलम पिवळी हळद', hi: 'मशीन ग्रेडेड सेलम सुनहरी हल्दी', en: 'Machine-graded Salem golden turmeric fingers' },
          uploadedBy: 'Babarao Kadam',
        },
        {
          filename: 'alleppey-export-grade-turmeric.webp',
          category: 'Premium Products',
          tags: 'alleppey, export, asta, unpolished',
          url: '/assets/aistudio/AlleppeyFingerurmeric_c20ed941.png',
          thumbUrl: '/assets/aistudio/AlleppeyFingerurmeric_c20ed941.png',
          mediumUrl: '/assets/aistudio/AlleppeyFingerurmeric_c20ed941.png',
          largeUrl: '/assets/aistudio/AlleppeyFingerurmeric_c20ed941.png',
          mimeType: 'image/png',
          width: 1200,
          height: 900,
          title: { mr: 'अलेप्पी फिंगर निर्यात हळद', hi: 'अलेप्पी फिंगर एक्सपोर्ट हल्दी', en: 'Alleppey Export Grade Turmeric' },
          alt: { mr: 'निर्यात दर्जाची अलेप्पी फिंगर हळद', hi: 'निर्यात ग्रेड अलेप्पी फिंगर हल्दी', en: 'ASTA export grade Alleppey finger turmeric lot' },
          uploadedBy: 'Babarao Kadam',
        },
        {
          filename: 'lakadong-organic-high-curcumin.webp',
          category: 'Premium Products',
          tags: 'lakadong, organic, high curcumin, meghalaya',
          url: '/assets/aistudio/lakadong-turmeric_6170eef1.png',
          thumbUrl: '/assets/aistudio/lakadong-turmeric_6170eef1.png',
          mediumUrl: '/assets/aistudio/lakadong-turmeric_6170eef1.png',
          largeUrl: '/assets/aistudio/lakadong-turmeric_6170eef1.png',
          mimeType: 'image/png',
          width: 1200,
          height: 900,
          title: { mr: 'लकाडोंग सेंद्रिय उच्च कर्क्युमिन हळद', hi: 'लकाडोंग ऑर्गेनिक हाई करक्यूमिन हल्दी', en: 'Lakadong Organic High-Curcumin Turmeric' },
          alt: { mr: '७.५ ते ९ टक्के कर्क्युमिन लकाडोंग सेंद्रिय हळद', hi: '7.5% से 9% करक्यूमिन लकाडोंग ऑर्गेनिक हल्दी', en: 'Certified organic Lakadong high-curcumin turmeric roots' },
          uploadedBy: 'Babarao Kadam',
        },
        {
          filename: 'mauli-cold-milled-turmeric-powder.webp',
          category: 'Premium Products',
          tags: 'powder, cold milled, 80 mesh, pure, chemical free',
          url: '/assets/aistudio/turmeric-powder_0628d6f6.png',
          thumbUrl: '/assets/aistudio/turmeric-powder_0628d6f6.png',
          mediumUrl: '/assets/aistudio/turmeric-powder_0628d6f6.png',
          largeUrl: '/assets/aistudio/turmeric-powder_0628d6f6.png',
          mimeType: 'image/png',
          width: 1200,
          height: 900,
          title: { mr: 'माऊली शुद्ध कोल्ड-मिल्ड हळद पावडर', hi: 'माउली शुद्ध कोल्ड-मिल्ड हल्दी पाउडर', en: 'Mauli Cold-Milled Pure Turmeric Powder' },
          alt: { mr: 'रसायनमुक्त ८० मेश शुद्ध हळद पावडर', hi: 'रसायन-मुक्त 80 मेश शुद्ध हल्दी पाउडर', en: '80-mesh cold-milled pure chemical-free turmeric powder' },
          uploadedBy: 'Babarao Kadam',
        },
        {
          filename: 'raw-unpolished-mother-rhizome-gatha.webp',
          category: 'Premium Products',
          tags: 'raw, gatha, mother rhizome, unpolished, farm direct',
          url: '/assets/aistudio/raw-turmeric_97e63735.png',
          thumbUrl: '/assets/aistudio/raw-turmeric_97e63735.png',
          mediumUrl: '/assets/aistudio/raw-turmeric_97e63735.png',
          largeUrl: '/assets/aistudio/raw-turmeric_97e63735.png',
          mimeType: 'image/png',
          width: 1200,
          height: 900,
          title: { mr: 'कच्ची बिनपॉलिश गठा हळद', hi: 'कच्ची अनपॉलिश गठा हल्दी', en: 'Raw Unpolished Mother Rhizome (Gatha)' },
          alt: { mr: 'थेट शेतकऱ्यांकडून बिनपॉलिश गठा हळद', hi: 'सीधे किसानों से अनपॉलिश गठा हल्दी', en: 'Farm-direct raw unpolished mother rhizomes (Gatha)' },
          uploadedBy: 'Babarao Kadam',
        },
        {
          filename: 'hingoli-turmeric-farm-field.webp',
          category: 'Our Farm',
          tags: 'farm, hingoli, vasmat, crop, chemical free',
          url: '/assets/aistudio/hero-farm_e588a84d.png',
          thumbUrl: '/assets/aistudio/hero-farm_e588a84d.png',
          mediumUrl: '/assets/aistudio/hero-farm_e588a84d.png',
          largeUrl: '/assets/aistudio/hero-farm_e588a84d.png',
          mimeType: 'image/png',
          width: 1400,
          height: 900,
          title: { mr: 'हिंगोली व वसमत हळद मळे', hi: 'हिंगोली और वसमत हल्दी खेत', en: 'Hingoli & Vasmat Turmeric Fields' },
          alt: { mr: 'हिंगोली जिल्ह्यातील हिरवेगार हळदीचे शेत', hi: 'हिंगोली जिले के हरे-भरे हल्दी के खेत', en: 'Lush green chemical-free turmeric farms in Hingoli belt' },
          uploadedBy: 'Babarao Kadam',
        },
        {
          filename: 'malvata-turmeric-harvesting-roots.webp',
          category: 'Harvesting',
          tags: 'harvest, farm, digging, fresh roots',
          url: '/assets/aistudio/farm-harvest_33791fd2.png',
          thumbUrl: '/assets/aistudio/farm-harvest_33791fd2.png',
          mediumUrl: '/assets/aistudio/farm-harvest_33791fd2.png',
          largeUrl: '/assets/aistudio/farm-harvest_33791fd2.png',
          mimeType: 'image/png',
          width: 1400,
          height: 900,
          title: { mr: 'ताज्या हळद कंदांची काढणी', hi: 'ताज़ा हल्दी राइज़ोम की कटाई', en: 'Fresh Turmeric Rhizome Harvesting' },
          alt: { mr: 'वसमत येथील ताज्या हळदीची काढणी', hi: 'वसमत क्षेत्र में ताज़ा हल्दी की कटाई', en: 'Farmers hand-harvesting fresh mature turmeric rhizomes' },
          uploadedBy: 'Babarao Kadam',
        },
        {
          filename: 'solar-drying-boiling-curing-yard.webp',
          category: 'Boiling & Drying',
          tags: 'boiling, solar drying, curing, chemical free',
          url: '/assets/aistudio/gallery-drying_83083462.png',
          thumbUrl: '/assets/aistudio/gallery-drying_83083462.png',
          mediumUrl: '/assets/aistudio/gallery-drying_83083462.png',
          largeUrl: '/assets/aistudio/gallery-drying_83083462.png',
          mimeType: 'image/png',
          width: 1400,
          height: 900,
          title: { mr: 'वाफ प्रक्रिया व सौर वाळवणी', hi: 'स्टीम प्रोसेसिंग व सोलर ड्राइंग', en: 'Steam Boiling & Solar Drying Yard' },
          alt: { mr: 'स्वच्छ प्लॅटफॉर्मवर सौर वाळवणी हळद', hi: 'साफ प्लेटफॉर्म पर सोलर सुखाई गई हल्दी', en: 'Solar curing and steam-cured turmeric rhizomes on raised platforms' },
          uploadedBy: 'Babarao Kadam',
        },
        {
          filename: 'turmeric-drum-polishing-processing.webp',
          category: 'Polishing',
          tags: 'polishing, grading, cleaning, processing',
          url: '/assets/aistudio/processing_3e5f2e2d.png',
          thumbUrl: '/assets/aistudio/processing_3e5f2e2d.png',
          mediumUrl: '/assets/aistudio/processing_3e5f2e2d.png',
          largeUrl: '/assets/aistudio/processing_3e5f2e2d.png',
          mimeType: 'image/png',
          width: 1400,
          height: 900,
          title: { mr: 'हळद ड्रम पॉलिशिंग व ग्रेडिंग', hi: 'हल्दी पॉलिशिंग व ग्रेडिंग लाइन', en: 'Turmeric Drum Polishing & Grading Line' },
          alt: { mr: 'स्टेनलेस-स्टील पॉलिशिंग व स्वच्छ धुलाई यंत्रणा', hi: 'स्टेनलेस-स्टील पॉलिशिंग व ग्रेडिंग मशीन', en: 'Mechanical turmeric drum polishing and stainless steel sorting unit' },
          uploadedBy: 'Babarao Kadam',
        },
        {
          filename: 'bulk-turmeric-jute-pp-packaging.webp',
          category: 'Packing',
          tags: 'packing, packaging, jute bag, pp sack, 50kg, export',
          url: '/assets/aistudio/packaging_55585f8c.png',
          thumbUrl: '/assets/aistudio/packaging_55585f8c.png',
          mediumUrl: '/assets/aistudio/packaging_55585f8c.png',
          largeUrl: '/assets/aistudio/packaging_55585f8c.png',
          mimeType: 'image/png',
          width: 1400,
          height: 900,
          title: { mr: 'घाऊक व निर्यात पॅकेजिंग लाइन', hi: 'थोक व एक्सपोर्ट पैकेजिंग लाइन', en: 'Wholesale & Export Turmeric Packaging' },
          alt: { mr: '२५ व ५० किलो जूट व पीपी बारदान पॅकिंग', hi: '25 व 50 किलो जूट और पीपी बैग पैकिंग', en: '25 kg and 50 kg moisture-lock wholesale turmeric packing line' },
          uploadedBy: 'Babarao Kadam',
        },
        {
          filename: 'vasmat-bulk-turmeric-warehouse.webp',
          category: 'Warehouse',
          tags: 'warehouse, godown, malvata, vasmat, dispatch',
          url: '/assets/aistudio/warehouse_56eaf6c8.png',
          thumbUrl: '/assets/aistudio/warehouse_56eaf6c8.png',
          mediumUrl: '/assets/aistudio/warehouse_56eaf6c8.png',
          largeUrl: '/assets/aistudio/warehouse_56eaf6c8.png',
          mimeType: 'image/png',
          width: 1400,
          height: 900,
          title: { mr: 'मळवटा वसमत आधुनिक गोदाम', hi: 'मलवटा वसमत आधुनिक गोदाम', en: 'Malvata Vasmat Bulk Warehouse & Dispatch' },
          alt: { mr: 'माऊली अ‍ॅग्रो गट क्र. ४४ मळवटा गोदाम', hi: 'माउली एग्रो गट क्र. 44 मलवटा गोदाम', en: 'Mauli Agro moisture-controlled bulk warehouse at Gat No. 44, Vasmat' },
          uploadedBy: 'Babarao Kadam',
        },
        {
          filename: 'happy-hingoli-turmeric-farmers.webp',
          category: 'Happy Farmers',
          tags: 'farmers, babarao kadam, story, about us',
          url: '/assets/aistudio/about-image_b101e142.png',
          thumbUrl: '/assets/aistudio/about-image_b101e142.png',
          mediumUrl: '/assets/aistudio/about-image_b101e142.png',
          largeUrl: '/assets/aistudio/about-image_b101e142.png',
          mimeType: 'image/png',
          width: 1400,
          height: 900,
          title: { mr: 'हिंगोलीचे आनंदी हळद उत्पादक शेतकरी', hi: 'हिंगोली के खुशहाल हल्दी किसान', en: 'Partner Farmers of Hingoli Turmeric Belt' },
          alt: { mr: 'माऊली अ‍ॅग्रो सोबत जोडलेले हिंगोली जिल्ह्यातील शेतकरी', hi: 'माउली एग्रो से जुड़े हिंगोली के हल्दी उत्पादक किसान', en: 'Smiling turmeric farming partners holding fresh harvest in Hingoli' },
          uploadedBy: 'Babarao Kadam',
        },
        {
          filename: 'hplc-curcumin-lab-quality-certificate.webp',
          category: 'Certificates',
          tags: 'lab report, curcumin, certificate, fssai, quality test',
          url: '/assets/aistudio/quality-check_86148619.png',
          thumbUrl: '/assets/aistudio/quality-check_86148619.png',
          mediumUrl: '/assets/aistudio/quality-check_86148619.png',
          largeUrl: '/assets/aistudio/quality-check_86148619.png',
          mimeType: 'image/png',
          width: 1400,
          height: 900,
          title: { mr: 'HPLC कर्क्युमिन प्रयोगशाळा गुणवत्ता चाचणी', hi: 'HPLC करक्यूमिन लैब गुणवत्ता परीक्षण', en: 'HPLC Curcumin & Purity Lab Verification' },
          alt: { mr: 'हळदीतील कर्क्युमिन व ओलावा तपासणी प्रमाणपत्र', hi: 'हल्दी करक्यूमिन व नमी जांच प्रमाणपत्र', en: 'In-house HPLC curcumin and moisture quality lab testing' },
          uploadedBy: 'Babarao Kadam',
        },
        {
          filename: 'mauli-agro-hero-turmeric-bowl.webp',
          category: 'Premium Products',
          tags: 'hero, banner, mauli agro, fresh turmeric',
          url: '/assets/aistudio/hero-turmeric.jpg_685cb79f.png',
          thumbUrl: '/assets/aistudio/hero-turmeric.jpg_685cb79f.png',
          mediumUrl: '/assets/aistudio/hero-turmeric.jpg_685cb79f.png',
          largeUrl: '/assets/aistudio/hero-turmeric.jpg_685cb79f.png',
          mimeType: 'image/png',
          width: 1400,
          height: 900,
          title: { mr: 'माऊली अ‍ॅग्रो मुख्य हळद ब्यानर', hi: 'माउली एग्रो मुख्य हल्दी बैनर', en: 'Mauli Agro Golden Turmeric Hero Banner' },
          alt: { mr: 'ताजे हळकुंड आणि शुद्ध हळद पावडर', hi: 'ताज़ी हल्दी गांठ और शुद्ध हल्दी पाउडर', en: 'Fresh whole turmeric rhizomes and golden pure turmeric powder bowl' },
          uploadedBy: 'Babarao Kadam',
        },
      ]);
    }

    // 13. FAQs
    const faqCount = (await db.select({ cnt: sql<number>`count(*)::int` }).from(faqs))[0]?.cnt || 0;
    if (faqCount === 0) {
      await db.insert(faqs).values([
        {
          category: 'Orders & MOQ',
          sortOrder: 1,
          question: {
            mr: 'माऊली अ‍ॅग्रोमधून घाऊक हळद खरेदीसाठी किमान ऑर्डर (MOQ) किती आहे?',
            hi: 'माउली एग्रो से थोक हल्दी खरीदने के लिए न्यूनतम ऑर्डर (MOQ) कितना है?',
            en: 'What is the minimum wholesale order quantity (MOQ) at Mauli Agro?',
          },
          answer: {
            mr: 'नमुना व स्थानिक व्यापाऱ्यांसाठी किमान ऑर्डर १०० किलो (१ क्विंटल) आहे. संपूर्ण महाराष्ट्रात आणि इतर राज्यांत १ टन ते २५ टन ट्रक लोड डिस्पॅच उपलब्ध आहे.',
            hi: 'सैंपल और स्थानीय व्यापारियों के लिए न्यूनतम ऑर्डर 100 किलो (1 क्विंटल) है। पूरे भारत में 1 टन से 25 टन ट्रक लोड सप्लाई उपलब्ध है।',
            en: 'Our wholesale minimum order starts at 100 kg (1 Quintal) for trial trader batches, scaling smoothly to 1 MT – 25 MT full truck loads across India.',
          },
        },
        {
          category: 'Purity & Lab Report',
          sortOrder: 2,
          question: {
            mr: 'हळद पूर्णपणे रसायनमुक्त व पिवळ्या रंगाशिवाय आहे का?',
            hi: 'क्या आपकी हल्दी पूरी तरह रसायन-मुक्त और बिना कृत्रिम रंग की है?',
            en: 'Is Mauli Agro turmeric 100% chemical-free and free from lead chromate polish?',
          },
          answer: {
            mr: 'होय. आमच्याकडे कृत्रिम पिवळा रंग, क्रोमेट किंवा केमिकल पॉलिशिंग अजिबात वापरले जात नाही. प्रत्येक बॅचसोबत कर्क्युमिन (%) व ओलावा लॅब रिपोर्ट दिला जातो.',
            hi: 'हाँ। हम किसी भी कृत्रिम रंग या लेड-क्रोमेट पॉलिशिंग का उपयोग नहीं करते। प्रत्येक लॉट के साथ HPLC करक्यूमिन और नमी रिपोर्ट दी जाती है।',
            en: 'Yes. Zero lead chromate, metanil yellow, or chemical dyes are ever used. Every 5 MT+ dispatch carries a moisture reading and HPLC curcumin certificate.',
          },
        },
        {
          category: 'Live Mandi Rates',
          sortOrder: 3,
          question: {
            mr: 'वेबसाइटवरील आजचे हळद भाव दररोज अपडेट होतात का?',
            hi: 'क्या वेबसाइट पर आज के हल्दी भाव रोज़ अपडेट होते हैं?',
            en: 'How frequently are live wholesale turmeric rates updated on the website?',
          },
          answer: {
            mr: 'वसमत व हिंगोली APMC मंडी आवकानुसार बाबाराव कदम दररोज सकाळी व बाजाराच्या बदलानुसार लाईव्ह दर अपडेट करतात.',
            hi: 'वसमत और हिंगोली APMC मंडी आवक के अनुसार बाबाराव कदम रोज़ाना लाइव थोक भाव अपडेट करते हैं।',
            en: 'Babarao Kadam publishes live Vasmat & Hingoli APMC benchmark rates daily, pushed instantly to the live ticker and rate board via WebSocket.',
          },
        },
        {
          category: 'Packaging & Logistics',
          sortOrder: 4,
          question: {
            mr: 'हळद पॅकेजिंग कशी असते आणि वाहतूक व्यवस्था काय आहे?',
            hi: 'हल्दी की पैकेजिंग कैसी होती है और ट्रांसपोर्ट कैसे मिलता है?',
            en: 'What packaging options and pan-India transport options are provided?',
          },
          answer: {
            mr: '२५ किलो व ५० किलो नवीन जूट बारदान, पीपी बॅग किंवा निर्यातदार मागणीनुसार मॉइश्चर-लॉक बॅगमध्ये पॅकिंग करून APMC गेट पास व GST बिलासह पाठवले जाते.',
            hi: '25 किलो और 50 किलो जूट बोरी, पीपी बैग या एक्सपोर्ट मॉइश्चर-लॉक पैकिंग में APMC गेट पास और GST इनवॉइस के साथ डिस्पैच किया जाता है।',
            en: 'We pack in 25 kg & 50 kg breathable jute gunny sacks, food-grade PP bags, or export kraft liners with full HSN 0910 GST invoicing and Vasmat transport dispatch.',
          },
        },
        {
          category: 'Farmer Selling',
          sortOrder: 5,
          question: {
            mr: 'हिंगोली व वसमत परिसरातील शेतकरी आपली हळद माऊली अ‍ॅग्रोला विकू शकतात का?',
            hi: 'क्या हिंगोली और वसमत क्षेत्र के किसान अपनी हल्दी माउली एग्रो को बेच सकते हैं?',
            en: 'Can farmers in Hingoli & Vasmat sell raw or cured turmeric directly to Mauli Agro?',
          },
          answer: {
            mr: 'होय, गट क्र. ४४, मळवटा (वसमत) येथे इलेक्ट्रॉनिक काटा वजन, पारदर्शक मंडी दर आणि तात्काळ बँक पेमेंटसह थेट शेतकरी खरेदी केली जाते.',
            hi: 'हाँ, गट क्र. 44, मलवटा (वसमत) गोदाम में इलेक्ट्रॉनिक कांटा तौल और तुरंत बैंक भुगतान के साथ सीधी किसान खरीद की जाती है।',
            en: 'Yes. Farmers across Hingoli, Vasmat, and Nanded sell directly at our Malvata yard with digital weighbridge receipts and prompt bank settlement.',
          },
        },
        {
          category: 'Varieties & Curcumin',
          sortOrder: 6,
          question: {
            mr: 'वायगाव, राजापुरी, सेलम, अलेप्पी आणि लकाडोंग यापैकी कोणती हळद सर्वोत्तम आहे?',
            hi: 'वायगांव, राजापुरी, सेलम, अलेप्पी और लकाडोंग में से कौन सी हल्दी सबसे अच्छी है?',
            en: 'Which variety is best among Waigaon, Rajapuri, Salem, Alleppey & Lakadong?',
          },
          answer: {
            mr: 'मसाला मिल्ससाठी राजापुरी व सेलम लोकप्रिय आहेत, उच्च रंग व सुगंधासाठी वायगाव (५.८%+) उत्तम आहे, तर आयुर्वेद व निर्यातीसाठी अलेप्पी व लकाडोंग (७.५%+) सर्वोत्तम मानली जाते.',
            hi: 'मसाला मिलों के लिए राजापुरी व सेलम, गहरे रंग के लिए वायगांव (5.8%+) तथा एक्सपोर्ट व आयुर्वेद के लिए अलेप्पी और लकाडोंग (7.5%+) सर्वश्रेष्ठ हैं।',
            en: 'Rajapuri & Salem lead commercial spice milling; Waigaon (5.8%+) excels in aroma & orange color; Alleppey & Lakadong (7.5%–9%) are top choices for pharma & exports.',
          },
        },
      ]);
    }

    // 14. CRM Saved Filters
    const filterCount = (await db.select({ cnt: sql<number>`count(*)::int` }).from(crmSavedFilters))[0]?.cnt || 0;
    if (filterCount === 0) {
      await db
        .insert(crmSavedFilters)
        .values([
          {
            name: 'Hingoli traders - Negotiation stage',
            filter: { q: 'Hingoli', stage: 'Negotiation', tag: '', staffId: '', followUpFrom: '', followUpTo: '' },
            createdBy: 'Babarao Kadam',
          },
          {
            name: 'Bulk Exporters & Spice Mills',
            filter: { q: '', stage: 'All', tag: 'Exporter', staffId: '', followUpFrom: '', followUpTo: '' },
            createdBy: 'System',
          },
        ])
        .onConflictDoNothing({ target: crmSavedFilters.name });
    }

    // 15. Dynamic QR Codes & Initial Scan Analytics
    const qrCount = (await db.select({ cnt: sql<number>`count(*)::int` }).from(qrCodes))[0]?.cnt || 0;
    if (qrCount === 0) {
      const existingProds = await db.select().from(products);
      const baseQrs: Array<typeof qrCodes.$inferInsert> = [
        {
          code: 'mauli-site',
          qrType: 'website',
          title: { mr: 'माऊली अ‍ॅग्रो मुख्य वेबसाइट', hi: 'माउली एग्रो मुख्य वेबसाइट', en: 'Mauli Agro Official Website' },
          targetUrl: '/',
          frameText: { mr: 'माऊली अ‍ॅग्रो वेबसाइट पहा', hi: 'माउली एग्रो वेबसाइट देखें', en: 'Visit Mauli Agro Website' },
          fgColor: '#2E7D32',
          accentColor: '#F4C430',
          includeLogo: true,
          scanCount: 42,
          createdBy: 'Babarao Kadam',
        },
        {
          code: 'rates',
          qrType: 'rates',
          title: { mr: 'आजचा हळद बाजार भाव', hi: 'आज का हल्दी मंडी भाव', en: "Today's Live Turmeric Rates" },
          targetUrl: '/rates',
          frameText: { mr: 'आजचा दर पाहण्यासाठी स्कॅन करा', hi: 'आज का भाव देखने के लिए स्कैन करें', en: "Scan for Today's Rate" },
          fgColor: '#2E7D32',
          accentColor: '#F4C430',
          includeLogo: true,
          scanCount: 68,
          createdBy: 'Babarao Kadam',
        },
        {
          code: 'whatsapp',
          qrType: 'whatsapp',
          title: { mr: 'WhatsApp घाऊक चौकशी', hi: 'WhatsApp थोक पूछताछ', en: 'WhatsApp Wholesale Inquiry' },
          targetUrl: 'https://wa.me/919822558922?text=Hello%20Mauli%20Agro%20Wholesale%20Rates',
          frameText: { mr: 'थेट WhatsApp वर भाव विचारा', hi: 'सीधे WhatsApp पर भाव पूछें', en: 'Chat on WhatsApp for Rates' },
          fgColor: '#2E7D32',
          accentColor: '#F4C430',
          includeLogo: true,
          scanCount: 31,
          createdBy: 'Babarao Kadam',
        },
        {
          code: 'call',
          qrType: 'call',
          title: { mr: 'बाबाराव कदम कॉल (+91 9822558922)', hi: 'बाबाराव कदम कॉल (+91 9822558922)', en: 'Call Babarao Kadam (+91 9822558922)' },
          targetUrl: 'tel:+919822558922',
          frameText: { mr: 'थेट फोन करण्यासाठी स्कॅन करा', hi: 'सीधे कॉल करने के लिए स्कैन करें', en: 'Scan to Call Mauli Agro' },
          fgColor: '#3E2723',
          accentColor: '#F4C430',
          includeLogo: true,
          scanCount: 19,
          createdBy: 'Babarao Kadam',
        },
        {
          code: 'maps',
          qrType: 'maps',
          title: { mr: 'गुगल मॅप स्थान (मळवटा, वसमत)', hi: 'गूगल मैप्स लोकेशन (मलवटा, वसमत)', en: 'Google Maps Location (Vasmat, Hingoli)' },
          targetUrl: 'https://maps.google.com/?q=19.3275,77.1525',
          frameText: { mr: 'गोदाम पत्ता नकाशा पहा', hi: 'गोदाम का नक्शा देखें', en: 'Scan for Godown Directions' },
          fgColor: '#2E7D32',
          accentColor: '#F4C430',
          includeLogo: true,
          scanCount: 24,
          createdBy: 'Babarao Kadam',
        },
        {
          code: 'vcard',
          qrType: 'vcard',
          title: { mr: 'संपर्क कार्ड (vCard — बाबाराव कदम)', hi: 'संपर्क कार्ड (vCard — बाबाराव कदम)', en: 'Contact vCard (Babarao Kadam)' },
          targetUrl:
            'BEGIN:VCARD\nVERSION:3.0\nN:Kadam;Babarao;;;\nFN:Babarao Kadam - Mauli Agro\nORG:Mauli Agro\nTEL;TYPE=CELL:+919822558922\nTEL;TYPE=WORK:+917447239908\nEMAIL:sales@mauliagro.in\nADR:;;Gat No. 44, Nanded Road, Malvata;Vasmat;Hingoli;431512;India\nEND:VCARD',
          frameText: { mr: 'फोनमध्ये नंबर सेव्ह करा', hi: 'फ़ोन में नंबर सेव करें', en: 'Save Contact to Phone' },
          fgColor: '#3E2723',
          accentColor: '#F4C430',
          includeLogo: true,
          scanCount: 27,
          createdBy: 'Babarao Kadam',
        },
        {
          code: 'review',
          qrType: 'review',
          title: { mr: 'Google पुनरावलोकन (Review)', hi: 'Google समीक्षा (Review)', en: 'Google Business Review' },
          targetUrl: 'https://search.google.com/local/writereview?placeid=MauliAgroVasmatHingoli',
          frameText: { mr: 'Google वर अभिप्राय नोंदवा', hi: 'Google पर अपना अनुभव साझा करें', en: 'Review Us on Google' },
          fgColor: '#2E7D32',
          accentColor: '#F4C430',
          includeLogo: true,
          scanCount: 15,
          createdBy: 'Babarao Kadam',
        },
        {
          code: 'register',
          qrType: 'registration',
          title: { mr: 'व्यापारी / ग्राहक नोंदणी', hi: 'व्यापारी / ग्राहक पंजीकरण', en: 'Wholesale Buyer Registration' },
          targetUrl: '/dashboard',
          frameText: { mr: 'ग्राहक नोंदणीसाठी स्कॅन करा', hi: 'ग्राहक पंजीकरण के लिए स्कैन करें', en: 'Scan to Register as Buyer' },
          fgColor: '#2E7D32',
          accentColor: '#F4C430',
          includeLogo: true,
          scanCount: 21,
          createdBy: 'Babarao Kadam',
        },
      ];

      for (const p of existingProds) {
        baseQrs.push({
          code: p.slug,
          qrType: 'product',
          productId: p.id,
          title: p.title,
          targetUrl: `/products/${p.slug}`,
          frameText: { mr: 'आजचा दर व तपशील पहा', hi: 'आज का भाव व विवरण देखें', en: "Scan for Today's Rate" },
          fgColor: '#2E7D32',
          accentColor: '#F4C430',
          includeLogo: true,
          scanCount: p.sortOrder === 1 ? 54 : p.sortOrder === 2 ? 39 : 18,
          createdBy: 'Babarao Kadam',
        });
      }

      await db
        .insert(qrCodes)
        .values(baseQrs)
        .onConflictDoNothing({ target: qrCodes.code });
    }

    const scanCount = (await db.select({ cnt: sql<number>`count(*)::int` }).from(qrScans))[0]?.cnt || 0;
    if (scanCount < 10) {
      const allQrs = await db.select().from(qrCodes);
      const ratesQr = allQrs.find((q) => q.code === 'rates');
      const siteQr = allQrs.find((q) => q.code === 'mauli-site');
      const whatsappQr = allQrs.find((q) => q.code === 'whatsapp');
      const vcardQr = allQrs.find((q) => q.code === 'vcard');
      const prodQrs = allQrs.filter((q) => q.qrType === 'product');

      const daysAgo = (d: number, hour = 10) => {
        const dt = new Date();
        dt.setUTCDate(dt.getUTCDate() - d);
        dt.setUTCHours(hour, 15, 0, 0);
        return dt;
      };

      const districts = ['Hingoli', 'Nanded', 'Vasmat', 'Pune', 'Sangli', 'Parbhani', 'Mumbai'];
      const devices = ['Android', 'Android', 'Android', 'iOS', 'Desktop'];
      const langs = ['mr', 'mr', 'hi', 'en'];
      const seedEvents: Array<typeof qrScans.$inferInsert> = [];

      // Multi-day Product QR scans across all seeded products
      const prodCountsByDay = [6, 8, 7, 11, 9, 13, 10];
      for (let d = 6; d >= 0; d--) {
        const count = prodCountsByDay[6 - d] || 6;
        for (let i = 0; i < count; i++) {
          const pQr = prodQrs[(i + d) % Math.max(1, prodQrs.length)];
          if (!pQr) continue;
          seedEvents.push({
            qrCodeId: pQr.id,
            code: pQr.code,
            productId: pQr.productId,
            scannedValue: `/q/${pQr.code}`,
            scanSource: i % 3 === 0 ? 'shortlink' : 'scanner',
            device: devices[(i + d) % devices.length],
            district: districts[(i + d) % districts.length],
            lang: langs[(i + d) % langs.length],
            scannedAt: daysAgo(d, 8 + (i % 10)),
          });
        }
      }

      // Multi-day General Website QR scans (Home, Live Rates, WhatsApp, vCard)
      const genPool = [ratesQr, siteQr, whatsappQr, vcardQr].filter(Boolean);
      const genCountsByDay = [4, 5, 6, 5, 8, 7, 9];
      for (let d = 6; d >= 0; d--) {
        const count = genCountsByDay[6 - d] || 5;
        for (let i = 0; i < count; i++) {
          const gQr = genPool[(i + d) % Math.max(1, genPool.length)];
          if (!gQr) continue;
          seedEvents.push({
            qrCodeId: gQr.id,
            code: gQr.code,
            productId: null,
            scannedValue: `/q/${gQr.code}`,
            scanSource: 'shortlink',
            device: devices[(i + d + 1) % devices.length],
            district: districts[(i + d + 2) % districts.length],
            lang: langs[(i + d) % langs.length],
            scannedAt: daysAgo(d, 9 + (i % 9)),
          });
        }
      }

      if (seedEvents.length > 0) {
        await db.insert(qrScans).values(seedEvents);
      }
    }
  } catch (error) {
    throw sanitizeDbError('ensureSeeded', error);
  }
}
