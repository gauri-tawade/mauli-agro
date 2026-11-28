import React from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';

export interface BreadcrumbItem {
  label: string;
  path?: string;
}

interface PageTopBarProps {
  crumbs: BreadcrumbItem[];
  onBack?: () => void;
}

export const PageTopBar: React.FC<PageTopBarProps> = ({ crumbs, onBack }) => {
  const { lang, goBack, navigate } = useApp();

  const backLabel = lang === 'mr' ? 'मागे जा' : lang === 'hi' ? 'वापस जाएं' : 'Back';
  const homeLabel = lang === 'mr' ? 'मुख्यपृष्ठ' : lang === 'hi' ? 'होम' : 'Home';

  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE7D6] pb-4">
      <button
        type="button"
        onClick={() => (onBack ? onBack() : goBack())}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEC8] bg-[#FDFBF7] px-3 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#EFE7D6] transition-colors cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>{backLabel}</span>
      </button>

      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-[#6D4C41]">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="font-medium hover:text-[#3E2723] hover:underline cursor-pointer"
        >
          {homeLabel}
        </button>
        {crumbs.map((c, idx) => (
          <React.Fragment key={`${c.label}-${idx}`}>
            <ChevronRight className="h-3.5 w-3.5 text-[#B8A99A]" />
            {c.path && idx < crumbs.length - 1 ? (
              <button
                type="button"
                onClick={() => navigate(c.path!)}
                className="font-medium hover:text-[#3E2723] hover:underline cursor-pointer"
              >
                {c.label}
              </button>
            ) : (
              <span className="font-semibold text-[#3E2723]">{c.label}</span>
            )}
          </React.Fragment>
        ))}
      </nav>
    </div>
  );
};
