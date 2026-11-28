import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, BarChart3, CalendarRange, Globe2, Package, QrCode, RefreshCw, TrendingUp } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { QRCodeItem, QRScanAnalytics } from '../types.ts';

type RangeDays = 7 | 30 | 90;
type SourceFilter = 'all' | 'product' | 'website';

export const AdminAnalyticsTab: React.FC = () => {
  const { apiFetch } = useApp();
  const [days, setDays] = useState<RangeDays>(7);
  const [analytics, setAnalytics] = useState<QRScanAnalytics | null>(null);
  const [qrCodes, setQrCodes] = useState<QRCodeItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [hiddenSeries, setHiddenSeries] = useState<{ productQr: boolean; websiteQr: boolean }>({
    productQr: false,
    websiteQr: false,
  });

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setErrMsg('');
    try {
      const res = await apiFetch<{
        qrCodes: QRCodeItem[];
        analytics: QRScanAnalytics;
      }>(`/api/admin/qr?days=${days}`);
      setQrCodes(res.qrCodes);
      setAnalytics(res.analytics);
    } catch (err) {
      setErrMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [apiFetch, days]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const handleLegendClick = useCallback((entry: { dataKey?: unknown }) => {
    const key = String(entry?.dataKey || '');
    if (key === 'productQr' || key === 'websiteQr') {
      setHiddenSeries((prev) => ({
        ...prev,
        [key]: !prev[key as 'productQr' | 'websiteQr'],
      }));
    }
  }, []);

  const summary = useMemo(() => {
    const productQr = analytics?.sourceSummary?.productQr ?? 0;
    const websiteQr = analytics?.sourceSummary?.websiteQr ?? 0;
    const total = Math.max(analytics?.totalScans ?? 0, productQr + websiteQr);
    const productPct = total > 0 ? Math.round((productQr / total) * 100) : 0;
    const websitePct = total > 0 ? 100 - productPct : 0;
    const mostScanned = analytics?.mostScannedProduct || analytics?.topProducts?.[0] || null;
    return { total, productQr, websiteQr, productPct, websitePct, mostScanned };
  }, [analytics]);

  const productBarData = useMemo(() => {
    const rows = analytics?.scansPerProduct || [];
    if (sourceFilter === 'product') {
      return rows.filter((r) => r.slug !== 'website-general');
    }
    if (sourceFilter === 'website') {
      return rows.filter((r) => r.slug === 'website-general' || r.websiteQr > 0);
    }
    return rows;
  }, [analytics, sourceFilter]);

  const timeSeriesData = useMemo(() => {
    return analytics?.scansOverTime || [];
  }, [analytics]);

  const generalWebsiteQrs = useMemo(() => {
    return qrCodes.filter((q) => q.qr_type !== 'product').sort((a, b) => b.scan_count - a.scan_count);
  }, [qrCodes]);

  return (
    <div className="space-y-6">
      {/* Header, Date Window & Source Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E6DEC8] bg-white p-5">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[#2E7D32]" />
            <h2 className="font-display text-xl font-bold text-[#3E2723]">
              QR Traffic &amp; Source Analytics
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[#6D4C41]">
            Compare scans from Product Bag/Sticker QRs vs General Website QRs. Click any legend label below a chart to hide or show its source across both charts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Date Window Filter (7 / 30 / 90 days) */}
          <div className="inline-flex items-center rounded-lg border border-[#E6DEC8] bg-[#FDFBF7] p-0.5 text-xs">
            <CalendarRange className="h-3.5 w-3.5 text-[#6D4C41] ml-2 mr-1" />
            {([7, 30, 90] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`rounded-md px-2.5 py-1.5 font-mono-num font-semibold transition-colors cursor-pointer ${
                  days === d ? 'bg-[#F4C430] text-[#3E2723]' : 'text-[#5D4037] hover:text-[#3E2723]'
                }`}
              >
                {d}d
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-lg border border-[#E6DEC8] bg-[#FDFBF7] p-0.5 text-xs">
            {(
              [
                { id: 'all', label: 'All Sources' },
                { id: 'product', label: 'Product QR' },
                { id: 'website', label: 'Website QR' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSourceFilter(opt.id)}
                className={`rounded-md px-3 py-1.5 font-semibold transition-colors cursor-pointer ${
                  sourceFilter === opt.id ? 'bg-[#3E2723] text-white' : 'text-[#5D4037] hover:text-[#3E2723]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void loadAnalytics()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7CCB8] bg-white px-3 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#FDFBF7] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {errMsg && (
        <div className="rounded-xl border border-[#C62828]/40 bg-[#C62828]/5 px-4 py-3 text-xs font-semibold text-[#C62828]">
          {errMsg}
        </div>
      )}

      {/* 4-Card Summary Strip: Total Scans · Product QR % · General Website QR % · Most-Scanned Product */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5">
          <div className="flex items-center justify-between text-xs text-[#6D4C41]">
            <span>Total Scans ({days} Days)</span>
            <QrCode className="h-4 w-4 text-[#3E2723]" />
          </div>
          <div className="mt-1.5 font-mono-num text-3xl font-bold text-[#3E2723]">
            {summary.total.toLocaleString('en-IN')}
          </div>
          <div className="mt-1 text-[11px] text-[#6D4C41]">
            Tracked via /r/ &amp; /q/ dynamic links and camera scanner
          </div>
        </div>

        <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5">
          <div className="flex items-center justify-between text-xs text-[#6D4C41]">
            <span>Product QR Share</span>
            <Package className="h-4 w-4 text-[#EAA221]" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono-num text-3xl font-bold text-[#EAA221]">{summary.productPct}%</span>
            <span className="font-mono-num text-xs font-semibold text-[#5D4037]">
              ({summary.productQr.toLocaleString('en-IN')} scans)
            </span>
          </div>
          <div className="mt-1 text-[11px] text-[#6D4C41]">
            Scans from bag labels &amp; product stickers
          </div>
        </div>

        <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5">
          <div className="flex items-center justify-between text-xs text-[#6D4C41]">
            <span>General Website QR Share</span>
            <Globe2 className="h-4 w-4 text-[#2E7D32]" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono-num text-3xl font-bold text-[#2E7D32]">{summary.websitePct}%</span>
            <span className="font-mono-num text-xs font-semibold text-[#5D4037]">
              ({summary.websiteQr.toLocaleString('en-IN')} scans)
            </span>
          </div>
          <div className="mt-1 text-[11px] text-[#6D4C41]">
            Home, Live Rates, WhatsApp, Call, Maps &amp; vCard
          </div>
        </div>

        <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5">
          <div className="flex items-center justify-between text-xs text-[#6D4C41]">
            <span>Most-Scanned Product</span>
            <Award className="h-4 w-4 text-[#EAA221]" />
          </div>
          <div className="mt-1.5 font-display text-lg font-bold text-[#3E2723] truncate" title={summary.mostScanned?.title_en || 'N/A'}>
            {summary.mostScanned?.title_en || 'No product scans'}
          </div>
          <div className="mt-1 font-mono-num text-xs font-semibold text-[#2E7D32]">
            {summary.mostScanned ? `${summary.mostScanned.count.toLocaleString('en-IN')} scans in last ${days}d` : 'Awaiting scans'}
          </div>
        </div>
      </div>

      {/* Main Recharts Visualizations */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Horizontal Stacked Bar Chart: Scans per Product grouped by Source */}
        <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-lg font-bold text-[#3E2723]">Scans per Product</h3>
              <p className="text-xs text-[#6D4C41]">
                Horizontal stacked comparison: Product QR vs General Website QR (click legend to toggle)
              </p>
            </div>
            <BarChart3 className="h-4 w-4 text-[#EAA221]" />
          </div>

          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={productBarData} layout="vertical" margin={{ top: 8, right: 20, left: 10, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFE7D6" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#5D4037' }} allowDecimals={false} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={132}
                  tick={{ fontSize: 11, fill: '#3E2723' }}
                  interval={0}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E6DEC8',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                  labelFormatter={(_label, payload) => {
                    const row = payload?.[0]?.payload as { fullName?: string } | undefined;
                    return row?.fullName || '';
                  }}
                />
                <Legend
                  onClick={handleLegendClick}
                  wrapperStyle={{ fontSize: '12px', paddingTop: '6px', cursor: 'pointer' }}
                  formatter={(value, entry) => {
                    const dk = String(entry?.dataKey || '');
                    const isHidden = dk === 'productQr' ? hiddenSeries.productQr : hiddenSeries.websiteQr;
                    return (
                      <span className={isHidden ? 'line-through opacity-50' : 'font-semibold'}>
                        {value}
                      </span>
                    );
                  }}
                />
                {sourceFilter !== 'website' && (
                  <Bar
                    dataKey="productQr"
                    stackId="a"
                    name="Product QR"
                    fill="#EAA221"
                    hide={hiddenSeries.productQr}
                    radius={[0, 6, 6, 0]}
                  />
                )}
                {sourceFilter !== 'product' && (
                  <Bar
                    dataKey="websiteQr"
                    stackId="a"
                    name="General Website QR"
                    fill="#2E7D32"
                    hide={hiddenSeries.websiteQr}
                    radius={[0, 6, 6, 0]}
                  />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Line Chart: Scans over Time grouped by Source */}
        <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-lg font-bold text-[#3E2723]">Scans over Time ({days}d)</h3>
              <p className="text-xs text-[#6D4C41]">
                Daily trend comparing Product QR vs General Website QR (click legend to toggle)
              </p>
            </div>
            <TrendingUp className="h-4 w-4 text-[#2E7D32]" />
          </div>

          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={timeSeriesData} margin={{ top: 10, right: 16, left: 0, bottom: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFE7D6" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#5D4037' }} />
                <YAxis tick={{ fontSize: 11, fill: '#5D4037' }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E6DEC8',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Legend
                  onClick={handleLegendClick}
                  wrapperStyle={{ fontSize: '12px', paddingTop: '6px', cursor: 'pointer' }}
                  formatter={(value, entry) => {
                    const dk = String(entry?.dataKey || '');
                    const isHidden = dk === 'productQr' ? hiddenSeries.productQr : hiddenSeries.websiteQr;
                    return (
                      <span className={isHidden ? 'line-through opacity-50' : 'font-semibold'}>
                        {value}
                      </span>
                    );
                  }}
                />
                {sourceFilter !== 'website' && (
                  <Line
                    type="monotone"
                    dataKey="productQr"
                    name="Product QR"
                    stroke="#EAA221"
                    strokeWidth={2.5}
                    hide={hiddenSeries.productQr}
                    dot={{ r: 4, fill: '#EAA221' }}
                    activeDot={{ r: 6 }}
                  />
                )}
                {sourceFilter !== 'product' && (
                  <Line
                    type="monotone"
                    dataKey="websiteQr"
                    name="General Website QR"
                    stroke="#2E7D32"
                    strokeWidth={2.5}
                    hide={hiddenSeries.websiteQr}
                    dot={{ r: 4, fill: '#2E7D32' }}
                    activeDot={{ r: 6 }}
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* General Website QR Hub Breakdown + District / Device */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-3">
          <h3 className="font-display text-base font-bold text-[#3E2723]">General Website QR Breakdown</h3>
          <div className="divide-y divide-[#F5EFE2] text-xs">
            {generalWebsiteQrs.map((q) => (
              <div key={q.id} className="flex items-center justify-between py-2 gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-[#3E2723] truncate">{q.title_en}</div>
                  <div className="font-mono-num text-[10px] text-[#6D4C41]">
                    /r/{q.code} · {q.qr_type}
                  </div>
                </div>
                <span className="font-mono-num font-bold text-[#2E7D32] shrink-0">
                  {q.scan_count.toLocaleString('en-IN')}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-3">
          <h3 className="font-display text-base font-bold text-[#3E2723]">Scans by District</h3>
          <div className="divide-y divide-[#F5EFE2] text-xs">
            {(analytics?.byDistrict || []).map((d) => (
              <div key={d.district} className="flex items-center justify-between py-2">
                <span className="font-medium text-[#3E2723]">{d.district}</span>
                <span className="font-mono-num font-bold text-[#3E2723]">{d.count}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-3">
          <h3 className="font-display text-base font-bold text-[#3E2723]">Scans by Device &amp; Language</h3>
          <div className="space-y-3 text-xs">
            <div className="divide-y divide-[#F5EFE2]">
              {(analytics?.byDevice || []).map((d) => (
                <div key={d.device} className="flex items-center justify-between py-1.5">
                  <span className="font-medium text-[#3E2723]">{d.device}</span>
                  <span className="font-mono-num font-bold text-[#2E7D32]">{d.count}</span>
                </div>
              ))}
            </div>
            <div className="border-t border-[#E6DEC8] pt-2 divide-y divide-[#F5EFE2]">
              {(analytics?.byLang || []).map((l) => (
                <div key={l.lang} className="flex items-center justify-between py-1.5">
                  <span className="uppercase font-medium text-[#3E2723]">Language: {l.lang}</span>
                  <span className="font-mono-num font-bold text-[#EAA221]">{l.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
