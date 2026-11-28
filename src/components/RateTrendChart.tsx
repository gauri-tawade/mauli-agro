import React, { useState } from 'react';
import type { RatePoint } from '../types.ts';

interface RateTrendChartProps {
  points: RatePoint[];
  productName: string;
}

export const RateTrendChart: React.FC<RateTrendChartProps> = ({ points, productName }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!points.length) {
    return (
      <div className="flex h-48 items-center justify-center rounded-xl border border-[#EFE7D6] bg-[#FDFBF7] text-sm text-[#6D4C41]">
        No 30-day rate history recorded yet.
      </div>
    );
  }

  const rates = points.map((p) => p.rate);
  const minVal = Math.min(...rates) - 120;
  const maxVal = Math.max(...rates) + 120;
  const span = Math.max(100, maxVal - minVal);
  const w = 680;
  const h = 210;
  const padX = 16;
  const padY = 18;

  const coords = points.map((pt, i) => {
    const x = padX + (i / Math.max(1, points.length - 1)) * (w - padX * 2);
    const y = h - padY - ((pt.rate - minVal) / span) * (h - padY * 2);
    return { x, y, ...pt };
  });

  const linePath = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${h - padY} L ${coords[0].x.toFixed(1)} ${h - padY} Z`;

  const active = hoverIdx !== null ? coords[hoverIdx] : coords[coords.length - 1];
  const high = Math.max(...rates);
  const low = Math.min(...rates);
  const avg = Math.round(rates.reduce((a, b) => a + b, 0) / rates.length);

  return (
    <div className="rounded-2xl border border-[#E6DEC8] bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-[#6D4C41]">30-Day Mandi Trend · {productName}</div>
          <div className="mt-1 flex items-baseline gap-3">
            <span className="font-mono-num text-2xl font-bold text-[#3E2723]">
              ₹{active.rate.toLocaleString('en-IN')}
            </span>
            <span className="text-xs text-[#6D4C41] font-mono-num">{active.date} · Quintal</span>
          </div>
        </div>
        <div className="flex items-center gap-5 text-xs">
          <div>
            <div className="text-[#6D4C41]">30d High</div>
            <div className="font-mono-num font-semibold text-[#2E7D32]">₹{high.toLocaleString('en-IN')}</div>
          </div>
          <div>
            <div className="text-[#6D4C41]">30d Low</div>
            <div className="font-mono-num font-semibold text-[#C62828]">₹{low.toLocaleString('en-IN')}</div>
          </div>
          <div>
            <div className="text-[#6D4C41]">Average</div>
            <div className="font-mono-num font-semibold text-[#3E2723]">₹{avg.toLocaleString('en-IN')}</div>
          </div>
        </div>
      </div>

      <div className="mt-4 w-full">
        <svg viewBox={`0 0 ${w} ${h}`} className="h-48 w-full overflow-visible" role="img" aria-label={`30-day rate trend for ${productName}`}>
          <defs>
            <linearGradient id="turmericAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F4C430" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#F4C430" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75].map((pct) => (
            <line
              key={pct}
              x1={padX}
              x2={w - padX}
              y1={padY + pct * (h - padY * 2)}
              y2={padY + pct * (h - padY * 2)}
              stroke="#EFE7D6"
              strokeDasharray="4 4"
            />
          ))}
          <path d={areaPath} fill="url(#turmericAreaGrad)" />
          <path d={linePath} fill="none" stroke="#EAA221" strokeWidth="2.75" strokeLinejoin="round" strokeLinecap="round" />

          {active && (
            <>
              <line x1={active.x} x2={active.x} y1={padY} y2={h - padY} stroke="#3E2723" strokeOpacity="0.25" strokeDasharray="3 3" />
              <circle cx={active.x} cy={active.y} r="5" fill="#2E7D32" stroke="#FFFFFF" strokeWidth="2" />
            </>
          )}

          {coords.map((c, idx) => (
            <rect
              key={c.date}
              x={c.x - w / (points.length * 2)}
              y={0}
              width={w / points.length}
              height={h}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
            />
          ))}
        </svg>
      </div>
    </div>
  );
};
