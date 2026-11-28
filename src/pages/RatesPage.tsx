import React, { useMemo, useState } from 'react';
import { BellRing, CheckCircle2, LineChart, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { useSEO } from '../hooks/useSEO.ts';
import { pickLang, rateToPerKg, rateToQuintal } from '../types.ts';
import { RateTrendChart } from '../components/RateTrendChart.tsx';
import { BulkCalculator } from '../components/BulkCalculator.tsx';
import { PageTopBar } from '../components/PageTopBar.tsx';

export const RatesPage: React.FC = () => {
  const { lang, rates, historyByProduct, seoMeta, wsConnected, user, navigate, setReturnUrl, apiFetch, refreshBootstrap, business } = useApp();
  const [unitMode, setUnitMode] = useState<'quintal' | 'kg'>('quintal');
  const [selectedPid, setSelectedPid] = useState<number>(rates[0]?.product_id || 1);

  // Rate Alert form state
  const [alertPid, setAlertPid] = useState<number>(rates[0]?.product_id || 1);
  const [targetRate, setTargetRate] = useState<string>('15500');
  const [alertChannel, setAlertChannel] = useState<'whatsapp' | 'sms'>('whatsapp');
  const [alertStatus, setAlertStatus] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [savingAlert, setSavingAlert] = useState(false);

  useSEO({ lang, pageKey: 'rates', seoMetaList: seoMeta, business });

  const selectedRateObj = useMemo(
    () => rates.find((r) => r.product_id === selectedPid) || rates[0],
    [rates, selectedPid]
  );

  const selectedName = selectedRateObj
    ? pickLang(selectedRateObj as unknown as Record<string, unknown>, 'title', lang)
    : 'Turmeric';

  const handleSetAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlertStatus(null);
    if (!user) {
      setReturnUrl('/rates');
      navigate('/dashboard');
      return;
    }
    setSavingAlert(true);
    try {
      await apiFetch('/api/customer/rate-alerts', {
        method: 'POST',
        body: JSON.stringify({
          product_id: alertPid,
          target_rate_quintal: Number(targetRate),
          channel: alertChannel,
        }),
      });
      setAlertStatus({
        type: 'ok',
        msg:
          lang === 'mr'
            ? 'दर अलर्ट जतन केला! लक्ष्य दर गाठताच तुम्हाला WhatsApp/SMS येईल.'
            : lang === 'hi'
            ? 'रेट अलर्ट सेट हो गया! लक्ष्य भाव आते ही सूचना मिलेगी।'
            : 'Rate alert saved! You will be notified immediately when the mandi reaches your target.',
      });
    } catch (err) {
      setAlertStatus({ type: 'err', msg: (err as Error).message });
    } finally {
      setSavingAlert(false);
    }
  };

  const ratesCrumb = lang === 'mr' ? 'आजचे भाव' : lang === 'hi' ? 'आज के भाव' : "Today's Rates";

  return (
    <div className="bg-white py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
        <PageTopBar crumbs={[{ label: ratesCrumb }]} />
        {/* Page Header + Unit Toggle */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#EFE7D6] pb-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#2E7D32]">
              <span className={`h-2 w-2 rounded-full ${wsConnected ? 'bg-[#2E7D32]' : 'bg-[#EAA221]'}`} />
              <span>{wsConnected ? 'Live Auto-Updating WebSocket Feed' : 'Vasmat APMC Wholesale Board'}</span>
            </div>
            <h1 className="mt-1 font-display text-3xl font-bold text-[#3E2723] sm:text-4xl">
              {lang === 'mr'
                ? 'आजचे हळद बाजार भाव (वसमत व हिंगोली)'
                : lang === 'hi'
                ? 'आज के ताज़ा थोक हल्दी भाव'
                : "Today's Live Wholesale Turmeric Rates"}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <div className="inline-flex rounded-lg border border-[#E6DEC8] bg-[#FDFBF7] p-1">
              <button
                type="button"
                onClick={() => setUnitMode('quintal')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  unitMode === 'quintal' ? 'bg-[#3E2723] text-white' : 'text-[#5D4037]'
                }`}
              >
                ₹ / Quintal (100 kg)
              </button>
              <button
                type="button"
                onClick={() => setUnitMode('kg')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  unitMode === 'kg' ? 'bg-[#3E2723] text-white' : 'text-[#5D4037]'
                }`}
              >
                ₹ / Kg
              </button>
            </div>
            <button
              type="button"
              onClick={() => refreshBootstrap()}
              title="Refresh Rates"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E6DEC8] bg-white text-[#5D4037] hover:bg-[#FDFBF7] cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Full Live Rates Table */}
        <div className="overflow-x-auto rounded-2xl border border-[#E6DEC8] bg-white shadow-xs">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="border-b border-[#EFE7D6] bg-[#FDFBF7] text-xs font-semibold uppercase tracking-wider text-[#6D4C41]">
              <tr>
                <th className="px-5 py-4">{lang === 'mr' ? 'हळद प्रकार' : lang === 'hi' ? 'हल्दी उत्पाद' : 'Product'}</th>
                <th className="px-4 py-4">{lang === 'mr' ? 'दर्जा (Grade)' : lang === 'hi' ? 'ग्रेड' : 'Grade'}</th>
                <th className="px-4 py-4">{lang === 'mr' ? 'किमान ऑर्डर' : lang === 'hi' ? 'न्यूनतम मात्रा' : 'Min Order'}</th>
                <th className="px-4 py-4 text-right">
                  {unitMode === 'quintal' ? 'Rate / Quintal' : 'Rate / Kg'}
                </th>
                <th className="px-4 py-4 text-right">Change vs Yesterday</th>
                <th className="px-4 py-4">Last Updated</th>
                <th className="px-5 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5EFE2]">
              {rates.map((r) => {
                const displayRate = unitMode === 'kg' ? rateToPerKg(r.rate_inr, r.unit) : rateToQuintal(r.rate_inr, r.unit);
                const prevDisplay = unitMode === 'kg' ? rateToPerKg(r.prev_rate_inr, r.unit) : rateToQuintal(r.prev_rate_inr, r.unit);
                const diff = displayRate - prevDisplay;
                const isSelected = selectedPid === r.product_id;
                return (
                  <tr
                    key={r.product_id}
                    className={`transition-colors ${isSelected ? 'bg-[#FDFBF7]' : 'hover:bg-[#FDFBF7]'}`}
                  >
                    <td className="px-5 py-4">
                      <button
                        type="button"
                        onClick={() => navigate(`/products/${r.slug}`)}
                        className="font-semibold text-[#3E2723] hover:underline text-left cursor-pointer"
                      >
                        {pickLang(r as unknown as Record<string, unknown>, 'title', lang)}
                      </button>
                      <div className="text-xs text-[#6D4C41]">
                        {r.variety} · {r.curcumin_pct} Curcumin
                      </div>
                    </td>
                    <td className="px-4 py-4 text-[#5D4037]">
                      {pickLang(r as unknown as Record<string, unknown>, 'grade', lang)}
                    </td>
                    <td className="px-4 py-4 font-mono-num text-[#5D4037]">{r.min_order_kg} kg</td>
                    <td className="px-4 py-4 text-right font-mono-num text-lg font-bold text-[#3E2723]">
                      ₹{displayRate.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                    </td>
                    <td className="px-4 py-4 text-right font-mono-num font-semibold">
                      {diff > 0 ? (
                        <span className="inline-flex items-center gap-1 text-[#2E7D32]">
                          <TrendingUp className="h-3.5 w-3.5" /> +₹{diff.toFixed(unitMode === 'kg' ? 2 : 0)}
                        </span>
                      ) : diff < 0 ? (
                        <span className="inline-flex items-center gap-1 text-[#C62828]">
                          <TrendingDown className="h-3.5 w-3.5" /> -₹{Math.abs(diff).toFixed(unitMode === 'kg' ? 2 : 0)}
                        </span>
                      ) : (
                        <span className="text-[#6D4C41]">—</span>
                      )}
                    </td>
                    <td className="px-4 py-4 font-mono-num text-xs text-[#6D4C41]">
                      {r.updated_at?.slice(0, 16).replace('T', ' ')}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedPid(r.product_id)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                            isSelected
                              ? 'border-[#3E2723] bg-[#3E2723] text-white'
                              : 'border-[#E6DEC8] bg-white text-[#3E2723] hover:bg-[#FDFBF7]'
                          }`}
                        >
                          <LineChart className="h-3.5 w-3.5" />
                          <span>30d Chart</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* 30-Day Trend Chart + Rate Alert Setter */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <RateTrendChart
              points={historyByProduct[selectedRateObj?.product_id || 1] || []}
              productName={selectedName}
            />
          </div>

          <div className="lg:col-span-4 rounded-2xl border border-[#E6DEC8] bg-[#FDFBF7] p-6">
            <div className="flex items-center gap-2 text-base font-bold text-[#3E2723]">
              <BellRing className="h-5 w-5 text-[#EAA221]" />
              <h2>
                {lang === 'mr' ? 'भाव अलर्ट (Rate Alert)' : lang === 'hi' ? 'भाव अलर्ट सेट करें' : 'Set Target Price Alert'}
              </h2>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6D4C41]">
              {lang === 'mr'
                ? 'तुमच्या अपेक्षित दरावर हळद येताच त्वरित WhatsApp किंवा SMS सूचना मिळवा.'
                : lang === 'hi'
                ? 'आपके तय लक्ष्य भाव पर पहुँचते ही तुरंत WhatsApp या SMS अलर्ट प्राप्त करें।'
                : 'Get notified via WhatsApp or SMS the moment mandi prices drop to your target buy rate.'}
            </p>

            <form onSubmit={handleSetAlert} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#5D4037] mb-1">Variety</label>
                <select
                  value={alertPid}
                  onChange={(e) => setAlertPid(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#D7CCB8] bg-white px-3 py-2 text-sm text-[#3E2723]"
                >
                  {rates.map((r) => (
                    <option key={r.product_id} value={r.product_id}>
                      {pickLang(r as unknown as Record<string, unknown>, 'title', lang)} (Now ₹{r.rate_inr})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5D4037] mb-1">Target Price (₹ / Quintal)</label>
                <input
                  type="number"
                  min={1000}
                  step={50}
                  required
                  value={targetRate}
                  onChange={(e) => setTargetRate(e.target.value)}
                  className="w-full rounded-lg border border-[#D7CCB8] bg-white px-3 py-2 font-mono-num text-sm text-[#3E2723]"
                />
              </div>
              <div className="flex gap-3 text-xs font-medium text-[#3E2723]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="alertCh"
                    checked={alertChannel === 'whatsapp'}
                    onChange={() => setAlertChannel('whatsapp')}
                  />
                  <span>WhatsApp</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="alertCh"
                    checked={alertChannel === 'sms'}
                    onChange={() => setAlertChannel('sms')}
                  />
                  <span>SMS</span>
                </label>
              </div>

              {alertStatus && (
                <div
                  className={`flex items-start gap-2 rounded-lg p-2.5 text-xs ${
                    alertStatus.type === 'ok' ? 'bg-[#2E7D32]/10 text-[#2E7D32]' : 'bg-[#C62828]/10 text-[#C62828]'
                  }`}
                >
                  {alertStatus.type === 'ok' && <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />}
                  <span>{alertStatus.msg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={savingAlert}
                className="w-full rounded-lg bg-[#3E2723] py-2.5 text-xs font-semibold text-white hover:bg-[#2A1A17] cursor-pointer"
              >
                {user
                  ? savingAlert
                    ? 'Saving...'
                    : lang === 'mr'
                    ? 'अलर्ट जतन करा'
                    : lang === 'hi'
                    ? 'अलर्ट सेव करें'
                    : 'Activate Rate Alert'
                  : lang === 'mr'
                  ? 'अलर्टसाठी मोबाईल OTP लॉगिन करा'
                  : lang === 'hi'
                  ? 'अलर्ट के लिए OTP लॉगिन करें'
                  : 'Login with Mobile OTP to Set Alert'}
              </button>
            </form>
          </div>
        </div>

        {/* Full Bulk Calculator */}
        <BulkCalculator defaultProductId={selectedRateObj?.product_id} />
      </div>
    </div>
  );
};
