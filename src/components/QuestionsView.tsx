import { ChevronDown, ChevronUp, Loader2, Search, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useWolSummaries } from '../hooks/useWolSummaries';
import type { ReaderQuestionEntry, ReaderQuestionsResponse } from '../types';
import { fetchJsonCached, readCachedJson } from '../utils/clientCache';
import { EntrySummaryCard } from './EntrySummaryCard';
import { RichText } from './RichText';

interface QuestionsViewProps {
  onOpenWolUrl: (url: string, title?: string) => void;
  onOpenLookup: (query: string) => void;
}

type BrowseMode = 'recent' | 'topic' | 'scripture';

function toSummarizable(entry: ReaderQuestionEntry) {
  const urls = entry.references.slice(0, 2).map((r) => r.url);
  const label = entry.question.startsWith(entry.groupLabel)
    ? entry.question
    : `${entry.groupLabel}: ${entry.question}`;
  return { id: entry.id, label, urls };
}

export function QuestionsView({
  onOpenWolUrl,
  onOpenLookup,
}: QuestionsViewProps) {
  const [data, setData] = useState<ReaderQuestionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [mode, setMode] = useState<BrowseMode>('recent');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(60);

  const {
    summaries,
    expandedIds,
    loadingIds,
    errors,
    batchProgress,
    fetchSummary,
    toggleSummary,
    summarizeBatch,
  } = useWolSummaries('question');
  const autoLoadedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const url = '/api/questions';
    const cached = readCachedJson<ReaderQuestionsResponse>(url, 1000 * 60 * 60 * 3);
    if (cached) {
      setData(cached.data);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);

    if (cached?.fresh) {
      return () => {
        cancelled = true;
      };
    }

    fetchJsonCached<ReaderQuestionsResponse>(url, { ttlMs: 1000 * 60 * 60 * 3 })
      .then((json) => {
        if (!cancelled) setData(json);
      })
      .catch((err) => {
        if (!cancelled && !cached) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load Questions From Readers.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-summarize the top 3 most recent questions once so answers are immediately visible
  useEffect(() => {
    if (!data || loading || autoLoadedRef.current) return;
    autoLoadedRef.current = true;
    const recentTop = [...data.entries]
      .filter((e) => e.mode === 'topic')
      .sort((a, b) => b.yearNum - a.yearNum)
      .slice(0, 3)
      .map(toSummarizable)
      .filter((e) => e.urls.length > 0);
    if (recentTop.length > 0) {
      void summarizeBatch(recentTop);
    }
  }, [data, loading, summarizeBatch]);

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();

    const base =
      mode === 'recent'
        ? [...data.entries]
            .filter((e) => e.mode === 'topic')
            .sort((a, b) => b.yearNum - a.yearNum)
        : data.entries.filter((e) => e.mode === mode);

    if (!q) return base;
    return base.filter(
      (entry) =>
        entry.question.toLowerCase().includes(q) ||
        entry.groupLabel.toLowerCase().includes(q) ||
        entry.references.some((r) => r.label.toLowerCase().includes(q)) ||
        (summaries[entry.id]?.summary.toLowerCase().includes(q) ?? false),
    );
  }, [data, mode, searchQuery, summaries]);

  const displayed = filtered.slice(0, visibleLimit);

  const nextUnsummarized = useMemo(
    () =>
      displayed
        .map(toSummarizable)
        .filter((e) => e.urls.length > 0 && !summaries[e.id])
        .slice(0, 5),
    [displayed, summaries],
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold tracking-tight text-[#14171A] sm:text-3xl dark:text-[#F0F3F6]">
            Questions From Readers
          </h1>
          <p className="mt-1 text-sm text-[#52606D] dark:text-[#9CA3AF]">
            Watchtower Q&amp;A index with grounded answer summaries from wol.jw.org.
            {data && (
              <span className="ml-1 tabular-nums">({data.total} entries)</span>
            )}
          </p>
        </div>

        {!loading && nextUnsummarized.length > 0 && (
          <button
            type="button"
            disabled={Boolean(batchProgress)}
            onClick={() => void summarizeBatch(nextUnsummarized)}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#8E3B46] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#752F39] disabled:opacity-60 whitespace-nowrap self-start sm:self-auto dark:bg-[#A64B58] dark:hover:bg-[#8E3B46]"
          >
            {batchProgress ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span className="tabular-nums">
                  Summarizing {batchProgress.done}/{batchProgress.total}
                </span>
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                <span>Summarize next {nextUnsummarized.length}</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Mode Switch + Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div
          className="grid grid-cols-3 gap-1 rounded-xl bg-[#ECECE7] p-1 shrink-0 dark:bg-[#1C222B]"
          role="tablist"
          aria-label="Browse Questions From Readers"
        >
          {(
            [
              { id: 'recent', label: 'Recent' },
              { id: 'topic', label: 'By Topic' },
              { id: 'scripture', label: 'By Scripture' },
            ] as const
          ).map((tab) => {
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setMode(tab.id);
                  setVisibleLimit(60);
                }}
                className={`min-h-[40px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white text-[#14171A] shadow-sm dark:bg-[#2A3340] dark:text-[#F0F3F6]'
                    : 'text-[#52606D] hover:text-[#14171A] dark:text-[#9CA3AF] dark:hover:text-[#F0F3F6]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280] dark:text-[#9CA3AF]"
            strokeWidth={1.8}
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setVisibleLimit(60);
            }}
            placeholder="Search question, topic, or scripture (e.g., Galatians 4:24)…"
            className="min-h-[44px] w-full rounded-xl border border-[#DCDCD7] bg-white pl-9 pr-3 text-sm text-[#14171A] placeholder:text-[#7B8794] focus:border-[#8E3B46] focus:outline-none dark:border-[#242E3B] dark:bg-[#151B24] dark:text-[#F0F3F6]"
          />
        </div>
      </div>

      {loading && (
        <div className="flex items-center gap-2.5 py-8 text-sm text-[#52606D] dark:text-[#9CA3AF]">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Pulling Questions From Readers index from wol.jw.org…</span>
        </div>
      )}

      {!loading && error && (
        <div className="rounded-2xl border border-[#E4E4DF] bg-white p-6 text-sm text-[#9B1C1C] dark:border-[#252D37] dark:bg-[#161B22] dark:text-[#F8A5A5]">
          {error}
        </div>
      )}

      {!loading && !error && displayed.length === 0 && (
        <div className="rounded-2xl border border-[#E4E4DF] bg-white p-8 text-center text-sm text-[#52606D] dark:border-[#252D37] dark:bg-[#161B22] dark:text-[#9CA3AF]">
          No Questions From Readers matched your search.
        </div>
      )}

      {!loading && !error && displayed.length > 0 && (
        <div className="space-y-4">
          <div className="divide-y divide-[#E4E4DF] rounded-2xl border border-[#E4E4DF] bg-white px-5 dark:divide-[#212832] dark:border-[#252D37] dark:bg-[#161B22]">
            {displayed.map((entry) => {
              const summarizable = toSummarizable(entry);
              const entrySummary = summaries[entry.id];
              const isLoadingSummary = Boolean(loadingIds[entry.id]);
              const entryError = errors[entry.id];
              const isOpen =
                expandedIds[entry.id] !== undefined
                  ? expandedIds[entry.id]
                  : Boolean(entrySummary);

              return (
                <div key={entry.id} className="py-4">
                  <p className="text-xs text-[#52606D] dark:text-[#9CA3AF]">
                    <span className="font-medium text-[#8E3B46] dark:text-[#EC929E]">
                      {entry.groupLabel}
                    </span>
                    {entry.yearNum > 0 && (
                      <>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span className="tabular-nums">{entry.yearNum}</span>
                      </>
                    )}
                  </p>
                  <p className="mt-1 text-[15px] leading-relaxed text-[#14171A] dark:text-[#F0F3F6]">
                    <RichText
                      segments={entry.segments}
                      fallbackText={entry.question}
                      onOpenWolUrl={onOpenWolUrl}
                      onOpenLookup={onOpenLookup}
                    />
                  </p>

                  {summarizable.urls.length > 0 && (
                    <div className="mt-2 flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => toggleSummary(summarizable)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-[#8E3B46] transition-colors hover:bg-[#FCF1F2] whitespace-nowrap dark:text-[#EC929E] dark:hover:bg-[#2A161B]"
                      >
                        {isLoadingSummary ? (
                          <>
                            <Loader2 className="h-3 w-3 animate-spin" />
                            <span>Summarizing…</span>
                          </>
                        ) : isOpen && entrySummary ? (
                          <>
                            <ChevronUp className="h-3.5 w-3.5" />
                            <span>Hide summary</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" />
                            <span>
                              {entrySummary ? 'Show answer summary' : 'Answer summary'}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {isOpen && (
                    <EntrySummaryCard
                      kind="question"
                      summary={entrySummary}
                      loading={isLoadingSummary}
                      error={entryError}
                      onRetry={() => void fetchSummary(summarizable, true)}
                      onOpenWolUrl={onOpenWolUrl}
                      onOpenLookup={onOpenLookup}
                    />
                  )}
                </div>
              );
            })}
          </div>

          {filtered.length > visibleLimit && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleLimit((n) => n + 60)}
                className="min-h-[44px] rounded-xl border border-[#DADCD7] bg-white px-6 py-2 text-sm font-medium text-[#14171A] transition-colors hover:bg-[#F3F4F2] dark:border-[#2B333E] dark:bg-[#161B22] dark:text-[#F0F3F6] dark:hover:bg-[#1E252E]"
              >
                Show more ({filtered.length - visibleLimit} remaining)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

