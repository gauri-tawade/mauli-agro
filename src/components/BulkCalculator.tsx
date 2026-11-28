import React, { useMemo, useState } from 'react';
import { Calculator, CheckCircle2, FileDown, Printer } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { formatUnitShort, pickLang, rateToPerKg, type Quotation } from '../types.ts';
import { downloadBrandedQuotation } from '../utils/pdfQuote.ts';

interface BulkCalculatorProps {
  defaultProductId?: number;
}

export const BulkCalculator: React.FC<BulkCalculatorProps> = ({ defaultProductId }) => {
  const { rates, lang, user, apiFetch, business, activeQrSource } = useApp();
  const [selectedPid, setSelectedPid] = useState<number>(defaultProductId || rates[0]?.product_id || 1);
  const [qtyKg, setQtyKg] = useState<number>(1000);
  const [custName, setCustName] = useState(user?.name || '');
  const [custMobile, setCustMobile] = useState(user?.mobile || '');
  const [company, setCompany] = useState(user?.company_name || '');
  const [district, setDistrict] = useState(user?.district || 'Hingoli');
  const [submitting, setSubmitting] = useState(false);
  const [quote, setQuote] = useState<Quotation | null>(null);
  const [err, setErr] = useState('');

  const activeRate = useMemo(() => {
    return rates.find((r) => r.product_id === selectedPid) || rates[0];
  }, [rates, selectedPid]);

  const calc = useMemo(() => {
    if (!activeRate) return { baseKg: 0, discountPct: 0, netKg: 0, subtotal: 0, gst: 0, total: 0 };
    const baseKg = rateToPerKg(activeRate.rate_inr, activeRate.unit);
    const discountPct = qtyKg >= 5000 ? 2.5 : qtyKg >= 2000 ? 1.5 : 0;
    const netKg = Math.round(baseKg * (1 - discountPct / 100) * 100) / 100;
    const subtotal = Math.round(netKg * qtyKg);
    const gst = Math.round(subtotal * 0.05);
    const total = subtotal + gst;
    return { baseKg, discountPct, netKg, subtotal, gst, total };
  }, [activeRate, qtyKg]);

  const handleGenerateQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!activeRate) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<{ quotation: Quotation }>('/api/quotations', {
        method: 'POST',
        body: JSON.stringify({
          product_id: activeRate.product_id,
          quantity_kg: qtyKg,
          customer_name: custName || user?.name,
          customer_mobile: custMobile || user?.mobile,
          company_name: company || user?.company_name,
          district: district || user?.district,
          gst_number: user?.gst_number || '',
          lang,
          qr_source: activeQrSource || '',
        }),
      });
      setQuote(res.quotation);
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!rates.length) return null;

  return (
    <div className="rounded-2xl border border-[#E6DEC8] bg-[#FDFBF7] p-6">
      <div className="flex items-center gap-2.5 border-b border-[#E6DEC8] pb-4">
        <Calculator className="h-5 w-5 text-[#2E7D32]" />
        <h3 className="font-display text-xl font-bold text-[#3E2723]">
          {lang === 'mr'
            ? 'घाऊक खरेदी कॅल्क्युलेटर व झटपट कोटेशन'
            : lang === 'hi'
            ? 'थोक खरीद कैलकुलेटर और तुरंत कोटेशन'
            : 'Bulk Wholesale Calculator & Instant PDF Quote'}
        </h3>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-5">
          <div>
            <label className="block text-xs font-semibold text-[#5D4037] mb-1.5">
              {lang === 'mr' ? 'हळदीचा प्रकार निवडा' : lang === 'hi' ? 'हल्दी किस्म चुनें' : 'Select Turmeric Variety'}
            </label>
            <select
              value={activeRate?.product_id || ''}
              onChange={(e) => {
                setSelectedPid(Number(e.target.value));
                setQuote(null);
              }}
              className="w-full rounded-lg border border-[#D7CCB8] bg-white px-3.5 py-2.5 text-sm font-medium text-[#3E2723] focus:border-[#EAA221] focus:outline-none"
            >
              {rates.map((r) => (
                <option key={r.product_id} value={r.product_id}>
                  {pickLang(r as unknown as Record<string, unknown>, 'title', lang)} — ₹{r.rate_inr.toLocaleString('en-IN')}/{formatUnitShort(r.unit)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-[#5D4037] mb-2">
              <span>{lang === 'mr' ? 'अंदाजे वजन (१०० किलो ते २० टन)' : lang === 'hi' ? 'मात्रा चुनें (100 किलो से 20 टन)' : 'Quantity (100 kg to 20 Tonnes)'}</span>
              <span className="font-mono-num text-sm font-bold text-[#3E2723]">
                {qtyKg.toLocaleString('en-IN')} kg ({(qtyKg / 1000).toFixed(2)} MT)
              </span>
            </div>
            <input
              type="range"
              min={100}
              max={20000}
              step={100}
              value={qtyKg}
              onChange={(e) => {
                setQtyKg(Number(e.target.value));
                setQuote(null);
              }}
              className="w-full accent-[#EAA221] cursor-pointer"
            />
            <div className="mt-1 flex justify-between text-[11px] text-[#6D4C41] font-mono-num">
              <span>100 kg</span>
              <span>2 MT (-1.5%)</span>
              <span>5+ MT (-2.5%)</span>
              <span>20 MT</span>
            </div>
          </div>

          <div className="rounded-xl border border-[#E6DEC8] bg-white p-4 space-y-2 text-sm">
            <div className="flex justify-between text-[#5D4037]">
              <span>Base Rate / kg</span>
              <span className="font-mono-num">₹{calc.baseKg.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-[#2E7D32]">
              <span>Bulk Volume Discount</span>
              <span className="font-mono-num font-semibold">-{calc.discountPct}% (₹{calc.netKg.toFixed(2)}/kg)</span>
            </div>
            <div className="flex justify-between text-[#5D4037]">
              <span>Taxable Subtotal</span>
              <span className="font-mono-num">₹{calc.subtotal.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between text-[#5D4037]">
              <span>GST (5% · HSN 0910)</span>
              <span className="font-mono-num">₹{calc.gst.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between border-t border-[#EFE7D6] pt-2 text-base font-bold text-[#3E2723]">
              <span>{lang === 'mr' ? 'अंदाजे एकूण रक्कम' : lang === 'hi' ? 'कुल अनुमानित राशि' : 'Estimated Total'}</span>
              <span className="font-mono-num text-[#2E7D32]">₹{calc.total.toLocaleString('en-IN')}</span>
            </div>
          </div>
        </div>

        <form onSubmit={handleGenerateQuote} className="space-y-3.5 rounded-xl border border-[#E6DEC8] bg-white p-5">
          <div className="text-sm font-semibold text-[#3E2723]">
            {lang === 'mr' ? 'अधिकृत PDF दरपत्रक (Quotation) मिळवा' : lang === 'hi' ? 'आधिकारिक PDF कोटेशन डाउनलोड करें' : 'Generate Branded PDF Quotation'}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              placeholder={lang === 'mr' ? 'तुमचे नाव *' : lang === 'hi' ? 'आपका नाम *' : 'Your Full Name *'}
              value={custName}
              onChange={(e) => setCustName(e.target.value)}
              className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-sm text-[#3E2723] focus:border-[#EAA221] focus:outline-none"
            />
            <input
              type="tel"
              required
              placeholder={lang === 'mr' ? 'मोबाईल नंबर *' : lang === 'hi' ? 'मोबाइल नंबर *' : 'Mobile Number *'}
              value={custMobile}
              onChange={(e) => setCustMobile(e.target.value)}
              className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-sm text-[#3E2723] focus:border-[#EAA221] focus:outline-none"
            />
            <input
              type="text"
              placeholder={lang === 'mr' ? 'कंपनी / फर्मचे नाव' : lang === 'hi' ? 'कंपनी / फर्म का नाम' : 'Company / Mill Name'}
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-sm text-[#3E2723] focus:border-[#EAA221] focus:outline-none"
            />
            <input
              type="text"
              placeholder={lang === 'mr' ? 'जिल्हा / शहर' : lang === 'hi' ? 'जिला / शहर' : 'District / City'}
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-sm text-[#3E2723] focus:border-[#EAA221] focus:outline-none"
            />
          </div>

          {err && <p className="text-xs text-[#C62828]">{err}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#F4C430] px-4 py-2.5 text-sm font-semibold text-[#3E2723] hover:bg-[#EAA221] transition-colors disabled:opacity-60 cursor-pointer"
          >
            {submitting
              ? '...'
              : lang === 'mr'
              ? 'दरपत्रक तयार करा'
              : lang === 'hi'
              ? 'कोटेशन बनाएं'
              : 'Generate Official Quote'}
          </button>

          {quote && (
            <div className="rounded-lg border border-[#2E7D32]/30 bg-[#2E7D32]/5 p-3.5 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#2E7D32]">
                <CheckCircle2 className="h-4 w-4" />
                <span>{quote.quote_number} Ready</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => downloadBrandedQuotation(quote, lang, 'print', business)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#3E2723] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2A1A17] cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print / Save PDF ({lang.toUpperCase()})</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadBrandedQuotation(quote, lang, 'download', business)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7CCB8] bg-white px-3 py-1.5 text-xs font-medium text-[#3E2723] hover:bg-[#FDFBF7] cursor-pointer"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span>Download Quote</span>
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
};
