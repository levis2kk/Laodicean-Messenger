import { HelpCircle, ScrollText } from 'lucide-react';
import { useState } from 'react';
import { BeliefsView } from './BeliefsView';
import { QuestionsView } from './QuestionsView';

interface ResearchViewProps {
  onOpenWolUrl: (url: string, title?: string) => void;
  onOpenLookup: (query: string) => void;
}

type ResearchSubTab = 'beliefs' | 'readers';

export function ResearchView({
  onOpenWolUrl,
  onOpenLookup,
}: ResearchViewProps) {
  const [subTab, setSubTab] = useState<ResearchSubTab>('beliefs');

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div
        className="grid w-full grid-cols-2 gap-1.5 rounded-xl border border-[#EFCDD2] bg-[#FCF1F2] p-1 sm:inline-grid sm:w-auto dark:border-[#4A252D] dark:bg-[#231418]"
        role="tablist"
        aria-label="Research library section"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'beliefs'}
          onClick={() => setSubTab('beliefs')}
          className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors whitespace-nowrap ${
            subTab === 'beliefs'
              ? 'bg-[#8E3B46] text-white shadow-sm dark:bg-[#A64B58]'
              : 'text-[#6E2C36] hover:bg-white/60 dark:text-[#E7B5BC] dark:hover:bg-[#311B20]'
          }`}
        >
          <ScrollText className="h-4 w-4 shrink-0" strokeWidth={1.9} />
          <span>Beliefs Clarified</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'readers'}
          onClick={() => setSubTab('readers')}
          className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors whitespace-nowrap ${
            subTab === 'readers'
              ? 'bg-[#8E3B46] text-white shadow-sm dark:bg-[#A64B58]'
              : 'text-[#6E2C36] hover:bg-white/60 dark:text-[#E7B5BC] dark:hover:bg-[#311B20]'
          }`}
        >
          <HelpCircle className="h-4 w-4 shrink-0" strokeWidth={1.9} />
          <span>Questions From Readers</span>
        </button>
      </div>

      {subTab === 'beliefs' ? (
        <BeliefsView
          onOpenWolUrl={onOpenWolUrl}
          onOpenLookup={onOpenLookup}
        />
      ) : (
        <QuestionsView
          onOpenWolUrl={onOpenWolUrl}
          onOpenLookup={onOpenLookup}
        />
      )}
    </div>
  );
}
