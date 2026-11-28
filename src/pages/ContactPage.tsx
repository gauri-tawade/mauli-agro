import React, { useState } from 'react';
import { CheckCircle2, ExternalLink, MapPin, MessageCircle, Phone, Star } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { useSEO } from '../hooks/useSEO.ts';
import { pickLang } from '../types.ts';
import { PageTopBar } from '../components/PageTopBar.tsx';

export const ContactPage: React.FC = () => {
  const { lang, t, seoMeta, business, products, apiFetch, activeQrSource } = useApp();
  useSEO({ lang, pageKey: 'contact', seoMetaList: seoMeta, business });

  const brandName =
    lang === 'mr'
      ? business.business_name_mr || business.name
      : lang === 'hi'
      ? business.business_name_hi || business.name
      : business.business_name_en || business.name;
  const ownerName =
    lang === 'mr'
      ? business.owner_name_mr || business.owner
      : lang === 'hi'
      ? business.owner_name_hi || business.owner
      : business.owner_name_en || business.owner;
  const addr =
    lang === 'mr'
      ? business.address_mr || business.address
      : lang === 'hi'
      ? business.address_hi || business.address
      : business.address_en || business.address;

  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [businessType, setBusinessType] = useState('Trader');
  const [company, setCompany] = useState('');
  const [district, setDistrict] = useState('Hingoli');
  const [productInterest, setProductInterest] = useState(products[0]?.title_en || 'Waigaon Turmeric Fingers');
  const [qtyKg, setQtyKg] = useState('1000');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [doneMsg, setDoneMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDoneMsg('');
    setErrMsg('');
    setSubmitting(true);
    try {
      await apiFetch('/api/inquiries', {
        method: 'POST',
        body: JSON.stringify({
          name,
          mobile,
          email,
          business_type: businessType,
          company,
          district,
          product_interest: productInterest,
          quantity_kg: Number(qtyKg) || 500,
          notes,
          source: 'website_form',
          qr_source: activeQrSource || '',
        }),
      });
      setDoneMsg(
        lang === 'mr'
          ? 'तुमची घाऊक चौकशी यशस्वीरित्या नोंदवली आहे! बाबाराव कदम टीम लवकरच संपर्क करेल.'
          : lang === 'hi'
          ? 'आपकी थोक पूछताछ दर्ज हो गई है! बाबाराव कदम की टीम शीघ्र आपसे संपर्क करेगी।'
          : 'Inquiry submitted! Our Vasmat sales desk has logged your requirement and will reach out shortly.'
      );
      setName('');
      setMobile('');
      setNotes('');
    } catch (err) {
      setErrMsg((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
        <PageTopBar crumbs={[{ label: t('nav.contact', 'Contact') }]} />
        <div className="border-b border-[#EFE7D6] pb-6">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#2E7D32]">Vasmat APMC Wholesale Desk</div>
          <h1 className="mt-1 font-display text-3xl font-bold text-[#3E2723] sm:text-4xl">
            {t('contact.heading', 'Contact & Wholesale Inquiry')}
          </h1>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Contact Details + Map */}
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-2xl border border-[#E6DEC8] bg-[#FDFBF7] p-6 space-y-4">
              <div>
                <div className="font-display text-xl font-bold text-[#3E2723]">{brandName}</div>
                <div className="text-sm font-medium text-[#6D4C41]">Proprietor: {ownerName}</div>
              </div>

              <div className="space-y-3 text-sm text-[#3E2723]">
                <div className="flex items-start gap-2.5">
                  <MapPin className="h-4 w-4 text-[#2E7D32] shrink-0 mt-1" />
                  <span>{addr}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Phone className="h-4 w-4 text-[#2E7D32] shrink-0" />
                  <div className="font-mono-num font-semibold flex flex-wrap gap-2">
                    {business.phones.map((ph, idx) => (
                      <React.Fragment key={ph}>
                        {idx > 0 && <span>·</span>}
                        <a href={`tel:${ph.replace(/\s+/g, '')}`} className="hover:underline">
                          {ph}
                        </a>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-2">
                <a
                  href={`https://wa.me/${business.whatsapp}?text=${encodeURIComponent('Hello Mauli Agro, I want to inquire about wholesale turmeric supply.')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#2E7D32] px-4 py-2 text-xs font-semibold text-white hover:bg-[#236327]"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>WhatsApp Inquiry</span>
                </a>
                <a
                  href="https://maps.google.com/?q=Vasmat+Hingoli+Maharashtra+431512"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-lg border border-[#D7CCB8] bg-white px-4 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#FDFBF7]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>{t('contact.directions', 'Get Directions')}</span>
                </a>
              </div>

              <div className="flex items-center gap-2 border-t border-[#E6DEC8] pt-3 text-xs text-[#5D4037]">
                <div className="flex text-[#EAA221]">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star key={n} className="h-3.5 w-3.5 fill-[#F4C430]" />
                  ))}
                </div>
                <span className="font-semibold">4.9 / 5.0</span>
                <span>Verified Wholesale Google Business Reviews</span>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-[#E6DEC8]">
              <iframe
                title="Mauli Agro Vasmat Hingoli Location Map"
                src="https://maps.google.com/maps?q=Vasmat%20Hingoli%20Maharashtra&t=&z=12&ie=UTF8&iwloc=&output=embed"
                className="h-64 w-full border-0"
                loading="lazy"
              />
            </div>
          </div>

          {/* CRM Lead Form */}
          <div className="lg:col-span-7">
            <form onSubmit={handleSubmit} className="rounded-2xl border border-[#E6DEC8] bg-white p-6 sm:p-8 space-y-5 shadow-xs">
              <h2 className="font-display text-2xl font-bold text-[#3E2723]">
                {lang === 'mr' ? 'थेट घाऊक चौकशी फॉर्म' : lang === 'hi' ? 'थोक पूछताछ फॉर्म' : 'Send Wholesale Requirement'}
              </h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#5D4037] mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-lg border border-[#D7CCB8] px-3.5 py-2.5 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5D4037] mb-1">Mobile / WhatsApp *</label>
                  <input
                    type="tel"
                    required
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="9822558922"
                    className="w-full rounded-lg border border-[#D7CCB8] px-3.5 py-2.5 font-mono-num text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5D4037] mb-1">Buyer Type</label>
                  <select
                    value={businessType}
                    onChange={(e) => setBusinessType(e.target.value)}
                    className="w-full rounded-lg border border-[#D7CCB8] bg-white px-3.5 py-2.5 text-sm text-[#3E2723]"
                  >
                    <option value="Trader">Mandi Trader / Broker</option>
                    <option value="Spice Mill">Spice Grinding Mill</option>
                    <option value="Distributor">Wholesale Distributor</option>
                    <option value="Exporter">Merchant Exporter</option>
                    <option value="Corporate">Corporate / FMCG Buyer</option>
                    <option value="Farmer">Turmeric Farmer (Seller)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5D4037] mb-1">Company / Firm</label>
                  <input
                    type="text"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    className="w-full rounded-lg border border-[#D7CCB8] px-3.5 py-2.5 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5D4037] mb-1">District / City</label>
                  <input
                    type="text"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full rounded-lg border border-[#D7CCB8] px-3.5 py-2.5 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5D4037] mb-1">Email (Optional)</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-[#D7CCB8] px-3.5 py-2.5 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5D4037] mb-1">Turmeric Variety</label>
                  <select
                    value={productInterest}
                    onChange={(e) => setProductInterest(e.target.value)}
                    className="w-full rounded-lg border border-[#D7CCB8] bg-white px-3.5 py-2.5 text-sm text-[#3E2723]"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.title_en}>
                        {pickLang(p as unknown as Record<string, unknown>, 'title', lang)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5D4037] mb-1">Quantity (Kg)</label>
                  <input
                    type="number"
                    min={100}
                    step={50}
                    value={qtyKg}
                    onChange={(e) => setQtyKg(e.target.value)}
                    className="w-full rounded-lg border border-[#D7CCB8] px-3.5 py-2.5 font-mono-num text-sm text-[#3E2723]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#5D4037] mb-1">Packaging / Delivery Notes</label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="25kg/50kg bag preference, curcumin spec, destination city..."
                  className="w-full rounded-lg border border-[#D7CCB8] px-3.5 py-2.5 text-sm text-[#3E2723]"
                />
              </div>

              {doneMsg && (
                <div className="flex items-start gap-2 rounded-lg bg-[#2E7D32]/10 p-3 text-sm text-[#2E7D32]">
                  <CheckCircle2 className="h-5 w-5 shrink-0" />
                  <span>{doneMsg}</span>
                </div>
              )}
              {errMsg && <p className="text-sm text-[#C62828]">{errMsg}</p>}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-[#F4C430] py-3 text-sm font-semibold text-[#3E2723] hover:bg-[#EAA221] transition-colors cursor-pointer"
              >
                {submitting ? 'Submitting...' : lang === 'mr' ? 'चौकशी पाठवा' : lang === 'hi' ? 'पूछताछ भेजें' : 'Submit Wholesale Inquiry'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
