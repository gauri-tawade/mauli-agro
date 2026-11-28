import React from 'react';
import { Phone, MessageCircle, QrCode } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';

interface StickyContactBarProps {
  onOpenScanner?: () => void;
}

export const StickyContactBar: React.FC<StickyContactBarProps> = ({ onOpenScanner }) => {
  const { lang, business } = useApp();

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

  const waText = encodeURIComponent(
    lang === 'mr'
      ? `नमस्कार ${ownerName} जी, मला ${brandName} कडून हळद घाऊक भावाची माहिती हवी आहे.`
      : lang === 'hi'
      ? `नमस्ते ${ownerName} जी, मुझे ${brandName} से हल्दी थोक भाव की जानकारी चाहिए।`
      : `Hello ${ownerName} Ji, I would like wholesale turmeric rates from ${brandName}.`
  );

  const primaryPhone = business.phones[0] || '+91 9822558922';

  return (
    <div className="fixed bottom-4 right-4 z-40 flex items-center gap-2">
      {business.scanner_enabled !== false && onOpenScanner && (
        <button
          type="button"
          onClick={onOpenScanner}
          aria-label={lang === 'mr' ? 'QR स्कॅन करा' : lang === 'hi' ? 'QR स्कैन करें' : 'Scan QR'}
          className="sm:hidden inline-flex h-11 items-center gap-1.5 rounded-full bg-[#F4C430] px-3.5 text-xs font-semibold text-[#3E2723] shadow-md hover:bg-[#EAA221] transition-colors whitespace-nowrap cursor-pointer"
        >
          <QrCode className="h-4 w-4" />
          <span>{lang === 'mr' ? 'QR स्कॅन' : lang === 'hi' ? 'QR' : 'Scan QR'}</span>
        </button>
      )}
      <a
        href={`tel:${primaryPhone.replace(/\s+/g, '')}`}
        aria-label={`Call ${brandName}`}
        className="inline-flex h-11 items-center gap-2 rounded-full border border-[#E6DEC8] bg-white px-4 text-xs font-semibold text-[#3E2723] shadow-md hover:bg-[#FDFBF7] transition-colors whitespace-nowrap"
      >
        <Phone className="h-4 w-4 text-[#3E2723]" />
        <span className="hidden sm:inline font-mono-num">{primaryPhone}</span>
      </a>
      <a
        href={`https://wa.me/${business.whatsapp}?text=${waText}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`WhatsApp ${brandName}`}
        className="inline-flex h-11 items-center gap-2 rounded-full bg-[#2E7D32] px-4 text-xs font-semibold text-white shadow-md hover:bg-[#236327] transition-colors whitespace-nowrap"
      >
        <MessageCircle className="h-4 w-4" />
        <span>WhatsApp</span>
      </a>
    </div>
  );
};
