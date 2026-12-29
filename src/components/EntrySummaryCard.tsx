import { ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import type { WolEntrySummary } from '../types';
import { LinkedText } from './RichText';

interface EntrySummaryCardProps {
  kind: 'belief' | 'question';
  summary?: WolEntrySummary;
  loading?: boolean;
  error?: string | null;
  onRetry: () => void;
  onOpenWolUrl: (url: string, title?: string) => void;
  onOpenLookup: (query: string) => void;
}

export function EntrySummaryCard({
  kind,
  summary,
  loading,
  error,
  onRetry,
  onOpenWolUrl,
  onOpenLookup,
}: EntrySummaryCardProps) {
  const isBelief = kind === 'belief';

  if (loading && !summary) {
    return (
      <div className="mt-3 rounded-xl border border-[#EFCDD2] bg-[#FCF1F2] px-4 py-3 text-sm text-[#6E2C36] dark:border-[#4A252D] dark:bg-[#261419] dark:text-[#E7B5BC]">
        <div className="flex items-center gap-2">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#8E3B46] dark:text-[#EC929E]" />
          <span>
            {isBelief
              ? 'Summarizing clarified belief from wol.jw.org…'
              : 'Summarizing answer from wol.jw.org…'}
          </span>
        </div>
      </div>
    );
  }

  if (error && !summary) {
    return (
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F2C7CE] bg-[#FEF2F4] px-4 py-3 text-xs text-[#BE123C] dark:border-[#4D232B] dark:bg-[#2A1519] dark:text-[#FB7185]">
        <span>{error}</span>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-[32px] items-center gap-1 font-semibold underline-offset-2 hover:underline whitespace-nowrap"
        >
          <RefreshCw className="h-3 w-3" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  if (!summary) return null;

  return (
    <div className="mt-3 space-y-2.5 rounded-xl border border-[#EFCDD2] bg-[#FCF1F2] px-4 py-3.5 dark:border-[#4A252D] dark:bg-[#261419]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8E3B46] dark:text-[#EC929E]">
          {isBelief ? 'Summary of Clarified Belief' : 'Answer Summary'}
        </span>
        {summary.sourceUrl && (
          <button
            type="button"
            onClick={() => onOpenWolUrl(summary.sourceUrl, summary.sourceTitle)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6E2C36] hover:text-[#8E3B46] hover:underline whitespace-nowrap dark:text-[#E7B5BC] dark:hover:text-[#F5C5CB]"
          >
            <span>Read source</span>
            <ExternalLink className="h-2.5 w-2.5 opacity-80" />
          </button>
        )}
      </div>

      <p className="text-sm leading-relaxed text-[#14171A] dark:text-[#F0E6E8]">
        <LinkedText text={summary.summary} onOpenLookup={onOpenLookup} />
      </p>

      {summary.keyChangeOrTakeaway && (
        <p className="text-xs leading-relaxed text-[#4B3A3D] dark:text-[#D5C3C6]">
          <span className="font-semibold text-[#8E3B46] dark:text-[#EC929E]">
            {isBelief ? 'Clarification: ' : 'Bottom line: '}
          </span>
          <LinkedText
            text={summary.keyChangeOrTakeaway}
            onOpenLookup={onOpenLookup}
          />
        </p>
      )}

      {summary.keyScriptures.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5 text-xs text-[#6E5659] dark:text-[#C5AEB2]">
          <span className="font-medium">Key scriptures:</span>
          {summary.keyScriptures.map((scr, idx) => (
            <span key={`${scr}-${idx}`} className="inline-flex items-center">
              {idx > 0 && (
                <span className="mr-2 opacity-60" aria-hidden="true">
                  ·
                </span>
              )}
              <button
                type="button"
                onClick={() => onOpenLookup(scr)}
                className="font-medium text-[#0F766E] hover:underline dark:text-[#4FD1C5]"
              >
                {scr}
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
