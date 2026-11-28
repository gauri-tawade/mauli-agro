import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';

export const Preloader: React.FC = () => {
  const { business, lang } = useApp();
  const [visible, setVisible] = useState(true);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const t1 = window.setTimeout(() => setFading(true), 420);
    const t2 = window.setTimeout(() => setVisible(false), 720);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  if (!visible) return null;

  const brandName =
    lang === 'mr'
      ? business.business_name_mr || business.name
      : lang === 'hi'
      ? business.business_name_hi || business.name
      : business.business_name_en || business.name;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#FDFBF7] transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center gap-4">
        <div className="relative h-20 w-20 rounded-2xl bg-white p-2 shadow-sm border border-[#E6DEC8] flex items-center justify-center">
          <img
            src={business.logo_url || '/assets/aistudio/17_87aab12c.png'}
            alt={brandName}
            className="h-full w-full object-contain"
          />
        </div>
        <div className="text-center">
          <div className="font-display text-2xl font-bold tracking-tight text-[#3E2723]">{brandName}</div>
          <div className="mt-1 text-xs font-medium text-[#6D4C41]">हिंगोलीची अस्सल हळद · Vasmat, Maharashtra</div>
        </div>
        <div className="h-1 w-32 overflow-hidden rounded-full bg-[#EFE7D6]">
          <div className="h-full w-1/2 rounded-full bg-[#EAA221] animate-[pulse_0.9s_ease-in-out_infinite]" />
        </div>
      </div>
    </div>
  );
};
