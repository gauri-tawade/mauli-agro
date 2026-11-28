import React from 'react';
import { useApp } from '../context/AppContext.tsx';
import { formatUnitShort, pickLang } from '../types.ts';

export const LiveRateTicker: React.FC = () => {
  const { rates, lang, navigate, wsConnected } = useApp();

  if (!rates.length) return null;

  const items = [...rates, ...rates];

  return (
    <div className="border-b border-[#EFE7D6] bg-[#FDFBF7] text-xs text-[#3E2723]">
      <div className="mx-auto flex max-w-7xl items-center">
        <button
          type="button"
          onClick={() => navigate('/rates')}
          className="flex items-center gap-2 border-r border-[#E6DEC8] bg-[#F7F2E7] px-3 sm:px-4 py-2 font-semibold text-[#3E2723] whitespace-nowrap shrink-0 hover:bg-[#EFE7D6] transition-colors cursor-pointer"
        >
          <span
            className={`h-2 w-2 rounded-full ${wsConnected ? 'bg-[#2E7D32]' : 'bg-[#EAA221]'}`}
            title={wsConnected ? 'Live WebSocket Feed Active' : 'Connecting Live Feed'}
          />
          <span>{lang === 'mr' ? 'आजचे भाव' : lang === 'hi' ? 'आज के भाव' : 'Live Rates'}</span>
        </button>

        <div className="relative flex-1 overflow-hidden py-2">
          <div className="ticker-track">
            {items.map((r, idx) => {
              const diff = r.rate_inr - r.prev_rate_inr;
              const isUp = diff > 0;
              const isDown = diff < 0;
              return (
                <button
                  key={`${r.product_id}-${idx}`}
                  type="button"
                  onClick={() => navigate('/rates')}
                  className="inline-flex items-center gap-2 px-5 whitespace-nowrap hover:underline cursor-pointer"
                >
                  <span className="font-medium text-[#3E2723]">
                    {pickLang(r as unknown as Record<string, unknown>, 'title', lang)}
                  </span>
                  <span className="font-mono-num font-semibold text-[#3E2723]">
                    ₹{r.rate_inr.toLocaleString('en-IN')}/{formatUnitShort(r.unit)}
                  </span>
                  <span
                    className={`font-mono-num text-[11px] font-semibold ${
                      isUp ? 'text-[#2E7D32]' : isDown ? 'text-[#C62828]' : 'text-[#6D4C41]'
                    }`}
                  >
                    {isUp ? `▲ +₹${diff}` : isDown ? `▼ -₹${Math.abs(diff)}` : '—'}
                  </span>
                  <span className="text-[#D7CCB8]" aria-hidden="true">·</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
