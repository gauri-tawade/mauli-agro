import type { BusinessInfo, Lang, Quotation } from '../types.ts';

const LABELS: Record<Lang, Record<string, string>> = {
  mr: {
    heading: 'अधिकृत घाऊक दरपत्रक (QUOTATION)',
    quoteNo: 'दरपत्रक क्र.',
    date: 'दिनांक',
    validUntil: 'वैधता दिनांक',
    buyer: 'ग्राहक / व्यापारी तपशील',
    product: 'हळदीचा प्रकार व दर्जा',
    qty: 'एकूण वजन',
    rateKg: 'दर (प्रति किलो)',
    subtotal: 'एकूण रक्कम (करपूर्व)',
    gst: 'GST (५% - HSN 0910)',
    grandTotal: 'एकूण देय रक्कम',
    termsTitle: 'अटी व शर्ती',
    terms: '१. दरपत्रक जारी केल्यापासून ७ दिवसांसाठी वैध राहील. २. वाहतूक खर्च अंतरानुसार व लोडनुसार लागू राहील. ३. सर्व लॉट HPLC कर्क्युमिन व ओलावा तपासणीसह दिले जातात.',
    signature: 'अधिकृत स्वाक्षरी',
  },
  hi: {
    heading: 'आधिकारिक थोक कोटेशन (QUOTATION)',
    quoteNo: 'कोटेशन क्र.',
    date: 'दिनांक',
    validUntil: 'वैधता तिथि',
    buyer: 'ग्राहक / खरीदार विवरण',
    product: 'हल्दी किस्म एवं ग्रेड',
    qty: 'कुल मात्रा',
    rateKg: 'दर (प्रति किलो)',
    subtotal: 'उप-योग',
    gst: 'GST (5% - HSN 0910)',
    grandTotal: 'कुल अनुमानित राशि',
    termsTitle: 'नियम एवं शर्तें',
    terms: '1. यह कोटेशन 7 दिनों के लिए मान्य है। 2. ट्रांसपोर्ट शुल्क दूरी व लोड के अनुसार लागू होगा। 3. सभी लॉट रसायन-मुक्त व लैब जांच रिपोर्ट सहित उपलब्ध हैं।',
    signature: 'अधिकृत हस्ताक्षर',
  },
  en: {
    heading: 'OFFICIAL WHOLESALE QUOTATION',
    quoteNo: 'Quote No.',
    date: 'Issue Date',
    validUntil: 'Valid Until',
    buyer: 'Buyer / Organization',
    product: 'Turmeric Variety & Grade',
    qty: 'Order Quantity',
    rateKg: 'Net Rate / Kg',
    subtotal: 'Taxable Subtotal',
    gst: 'GST (5% · HSN 0910)',
    grandTotal: 'Estimated Total Payable',
    termsTitle: 'Commercial Terms',
    terms: '1. Quotation valid for 7 days from issue date subject to APMC mandi variance. 2. Ex-Godown pricing; pan-India truck/container dispatch available. 3. 100% chemical-free, lab curcumin report provided with invoice.',
    signature: 'Authorized Signatory',
  },
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildQuotationHtml(q: Quotation, lang: Lang, business?: BusinessInfo): string {
  const L = LABELS[lang] || LABELS.en;
  const company =
    lang === 'mr'
      ? business?.business_name_mr || business?.name || 'माऊली अ‍ॅग्रो'
      : lang === 'hi'
      ? business?.business_name_hi || business?.name || 'माउली एग्रो'
      : business?.business_name_en || business?.name || 'Mauli Agro';
  const owner =
    lang === 'mr'
      ? business?.owner_name_mr || business?.owner || 'बाबाराव कदम'
      : lang === 'hi'
      ? business?.owner_name_hi || business?.owner || 'बाबाराव कदम'
      : business?.owner_name_en || business?.owner || 'Babarao Kadam';
  const addr =
    lang === 'mr'
      ? business?.address_mr || business?.address || 'गट क्र. ४४, नांदेड रोड, मळवटा, ता. वसमत, जि. हिंगोली'
      : lang === 'hi'
      ? business?.address_hi || business?.address || 'गट क्र. 44, नांदेड रोड, मलवटा, ता. वसमत, जि. हिंगोली'
      : business?.address_en || business?.address || 'Gat No. 44, Nanded Road, Malvata, Tq. Vasmat, Dist. Hingoli';
  const phones = business?.phones?.length ? business.phones.join(', ') : '+91 9822558922, +91 7447239908';
  const fssai = business?.fssai || '11524041000218';
  const gst = business?.gst || '27ABKPK8922H1Z4';
  const borderCol = business?.secondary_color || '#EAA221';
  const greenCol = business?.green_color || '#2E7D32';

  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(q.quote_number)} - ${escapeHtml(company)}</title>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;600;700&family=Plus+Jakarta+Sans:wght@400;600;700&display=swap" rel="stylesheet" />
<style>
  body { font-family: 'Noto Sans Devanagari', 'Plus Jakarta Sans', sans-serif; color: #3E2723; margin: 0; padding: 36px; background: #fff; }
  .sheet { max-width: 780px; margin: 0 auto; border: 1px solid #E6DEC8; padding: 32px; border-radius: 8px; }
  .top { display: flex; justify-content: space-between; border-bottom: 2px solid ${escapeHtml(borderCol)}; padding-bottom: 18px; margin-bottom: 20px; }
  .brand { font-size: 24px; font-weight: 700; color: #3E2723; }
  .meta { text-align: right; font-size: 13px; color: #6D4C41; }
  .badge { font-size: 12px; font-weight: 700; color: ${escapeHtml(greenCol)}; letter-spacing: 0.04em; margin-bottom: 6px; }
  table { width: 100%; border-collapse: collapse; margin: 22px 0; font-size: 14px; }
  th { background: #FDFBF7; text-align: left; padding: 10px 12px; border-bottom: 1px solid #E6DEC8; color: #3E2723; }
  td { padding: 12px; border-bottom: 1px solid #F1ECE1; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .totals { width: 320px; margin-left: auto; font-size: 14px; }
  .totals div { display: flex; justify-content: space-between; padding: 6px 0; }
  .grand { border-top: 2px solid #3E2723; margin-top: 6px; padding-top: 10px !important; font-weight: 700; font-size: 17px; color: ${escapeHtml(greenCol)}; }
  .terms { margin-top: 28px; padding: 14px; background: #FDFBF7; border-radius: 6px; font-size: 12px; color: #5D4037; line-height: 1.6; }
  .sign { margin-top: 38px; text-align: right; font-size: 13px; font-weight: 600; }
  @media print { body { padding: 0; } .sheet { border: none; } }
</style>
</head>
<body>
  <div class="sheet">
    <div class="top">
      <div>
        <div class="badge">${escapeHtml(L.heading)}</div>
        <div class="brand">${escapeHtml(company)}</div>
        <div style="font-size:13px;margin-top:4px;">${escapeHtml(owner)} · ${escapeHtml(phones)}</div>
        <div style="font-size:12px;color:#6D4C41;margin-top:2px;">${escapeHtml(addr)}</div>
        <div style="font-size:11px;color:#6D4C41;margin-top:2px;">FSSAI: ${escapeHtml(fssai)} · GSTIN: ${escapeHtml(gst)}</div>
      </div>
      <div class="meta">
        <div><strong>${escapeHtml(L.quoteNo)}:</strong> ${escapeHtml(q.quote_number)}</div>
        <div><strong>${escapeHtml(L.date)}:</strong> ${escapeHtml(q.created_at.slice(0, 10))}</div>
        <div><strong>${escapeHtml(L.validUntil)}:</strong> ${escapeHtml(q.valid_until)}</div>
      </div>
    </div>

    <div style="background:#FDFBF7;padding:12px 14px;border-radius:6px;font-size:13px;">
      <strong>${escapeHtml(L.buyer)}:</strong> ${escapeHtml(q.customer_name)} ${q.company_name ? `(${escapeHtml(q.company_name)})` : ''} · +91 ${escapeHtml(q.customer_mobile)}
      ${q.district ? ` · ${escapeHtml(q.district)}` : ''}
      ${q.gst_number ? ` · GSTIN: ${escapeHtml(q.gst_number)}` : ''}
    </div>

    <table>
      <thead>
        <tr>
          <th>${escapeHtml(L.product)}</th>
          <th class="num">${escapeHtml(L.qty)}</th>
          <th class="num">${escapeHtml(L.rateKg)}</th>
          <th class="num">${escapeHtml(L.subtotal)}</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>
            <div style="font-weight:600;">${escapeHtml(q.product_name)}</div>
            <div style="font-size:12px;color:#6D4C41;">${escapeHtml(q.grade)}</div>
          </td>
          <td class="num">${q.quantity_kg.toLocaleString('en-IN')} kg</td>
          <td class="num">₹${q.unit_rate_per_kg.toLocaleString('en-IN')}</td>
          <td class="num">₹${q.subtotal_inr.toLocaleString('en-IN')}</td>
        </tr>
      </tbody>
    </table>

    <div class="totals">
      <div><span>${escapeHtml(L.subtotal)}</span><span>₹${q.subtotal_inr.toLocaleString('en-IN')}</span></div>
      <div><span>${escapeHtml(L.gst)}</span><span>₹${q.gst_inr.toLocaleString('en-IN')}</span></div>
      <div class="grand"><span>${escapeHtml(L.grandTotal)}</span><span>₹${q.total_inr.toLocaleString('en-IN')}</span></div>
    </div>

    <div class="terms">
      <strong>${escapeHtml(L.termsTitle)}:</strong><br />
      ${escapeHtml(L.terms)}
    </div>

    <div class="sign">${escapeHtml(L.signature)} — ${escapeHtml(company)}</div>
  </div>
</body>
</html>`;
}

export function downloadBrandedQuotation(q: Quotation, lang: Lang, mode: 'print' | 'download' = 'print', business?: BusinessInfo) {
  const html = buildQuotationHtml(q, lang, business);
  if (mode === 'download') {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${q.quote_number}-${lang}.html`;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }

  // Hidden iframe print (avoids window.open popup blocks inside iFrame environments)
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => document.body.removeChild(iframe), 1500);
    }, 350);
  }
}
