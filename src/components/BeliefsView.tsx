import { ChevronDown, ChevronUp, ExternalLink, Loader2, Search, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useWolSummaries } from '../hooks/useWolSummaries';
import type { BeliefEntry, BeliefsResponse } from '../types';
import { fetchJsonCached, readCachedJson } from '../utils/clientCache';
import { EntrySummaryCard } from './EntrySummaryCard';
import { RichText } from './RichText';

interface BeliefsViewProps {
  onOpenWolUrl: (url: string, title?: string) => void;
  onOpenLookup: (query: string) => void;
}

function toSummarizable(entry: BeliefEntry) {
  const urls =
    entry.references.length > 0
      ? entry.references.slice(0, 2).map((r) => r.url)
      : entry.scriptures.slice(0, 1).map((s) => s.url);
  const label = entry.year ? `${entry.year}: ${entry.text}` : entry.text;
  return { id: entry.id, label, urls };
}

export function BeliefsView({ onOpenWolUrl, onOpenLookup }: BeliefsViewProps) {
  const [data, setData] = useState<BeliefsResponse | null>(null);
  const [includeArchive, setIncludeArchive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedYear, setSelectedYear] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const {
    summaries,
    expandedIds,
    loadingIds,
    errors,
    batchProgress,
    fetchSummary,
    toggleSummary,
    summarizeBatch,
  } = useWolSummaries('belief');
  const autoLoadedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const url = `/api/beliefs?includeArchive=${includeArchive ? 'true' : 'false'}`;
    const cached = readCachedJson<BeliefsResponse>(url, 1000 * 60 * 60 * 3);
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

    fetchJsonCached<BeliefsResponse>(url, { ttlMs: 1000 * 60 * 60 * 3 })
      .then((json) => {
        if (!cancelled) setData(json);
      })
      .catch((err) => {
        if (!cancelled && !cached) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load Beliefs Clarified.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [includeArchive]);

  // Auto-summarize the top 3 recent entries once so summaries are immediately visible
  useEffect(() => {
    if (!data || loading || autoLoadedRef.current) return;
    autoLoadedRef.current = true;
    const topEntries = data.entries
      .slice(0, 3)
      .map(toSummarizable)
      .filter((e) => e.urls.length > 0);
    if (topEntries.length > 0) {
      void summarizeBatch(topEntries);
    }
  }, [data, loading, summarizeBatch]);

  const filteredEntries = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.entries.filter((entry) => {
      const matchesYear =
        selectedYear === 'All' ||
        (selectedYear === 'Topics'
          ? entry.group === 'topic'
          : entry.year === selectedYear);
      const matchesSearch =
        !q ||
        entry.text.toLowerCase().includes(q) ||
        entry.scriptures.some((s) => s.label.toLowerCase().includes(q)) ||
        entry.references.some((r) => r.label.toLowerCase().includes(q)) ||
        (summaries[entry.id]?.summary.toLowerCase().includes(q) ?? false);
      return matchesYear && matchesSearch;
    });
  }, [data, selectedYear, searchQuery, summaries]);

  const grouped = useMemo(() => {
    const map = new Map<string, typeof filteredEntries>();
    for (const entry of filteredEntries) {
      const heading =
        entry.group === 'topic'
          ? 'Topical References'
          : entry.year || 'Timeline';
      if (!map.has(heading)) map.set(heading, []);
      map.get(heading)!.push(entry);
    }
    return Array.from(map.entries());
  }, [filteredEntries]);

  const nextUnsummarized = useMemo(
    () =>
      filteredEntries
        .map(toSummarizable)
        .filter((e) => e.urls.length > 0 && !summaries[e.id])
        .slice(0, 5),
    [filteredEntries, summaries],
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold tracking-tight text-[#14171A] sm:text-3xl dark:text-[#F0F3F6]">
            Beliefs Clarified
          </h1>
          <p className="mt-1 text-sm text-[#52606D] dark:text-[#9CA3AF]">
            Clarified understandings with grounded summaries from wol.jw.org.
            {data && (
              <span className="ml-1 tabular-nums">({data.total} entries)</span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {!loading && nextUnsummarized.length > 0 && (
            <button
              type="button"
              disabled={Boolean(batchProgress)}
              onClick={() => void summarizeBatch(nextUnsummarized)}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#8E3B46] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#752F39] disabled:opacity-60 whitespace-nowrap dark:bg-[#A64B58] dark:hover:bg-[#8E3B46]"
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
          <button
            type="button"
            onClick={() => setIncludeArchive((prev) => !prev)}
            className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-[#EFCDD2] bg-white px-4 py-2 text-xs font-medium text-[#6E2C36] transition-colors hover:bg-[#FCF1F2] whitespace-nowrap dark:border-[#4A252D] dark:bg-[#151B24] dark:text-[#E7B5BC] dark:hover:bg-[#261419]"
          >
            {includeArchive ? 'Showing 1930–2026' : 'Include 1930–1985'}
          </button>
        </div>
      </div>

      {/* Search & Year Selector */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280] dark:text-[#9CA3AF]"
            strokeWidth={1.8}
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search topic, scripture, or reference (e.g., 1914, blood, peace)…"
            className="min-h-[44px] w-full rounded-xl border border-[#DCDCD7] bg-white pl-9 pr-3 text-sm text-[#14171A] placeholder:text-[#7B8794] focus:border-[#8E3B46] focus:outline-none dark:border-[#242E3B] dark:bg-[#151B24] dark:text-[#F0F3F6]"
          />
        </div>

        <select
          aria-label="Filter by year"
          value={selectedYear}
          onChange={(e) => setSelectedYear(e.target.value)}
          className="min-h-[44px] rounded-xl border border-[#DCDCD7] bg-white px-3.5 text-sm font-medium text-[#14171A] focus:border-[#8E3B46] focus:outline-none dark:border-[#242E3B] dark:bg-[#151B24] dark:text-[#F0F3F6]"
        >
          <option value="All">All Years</option>
          <option value="Topics">Topical Overview</option>
          {(data?.years ?? []).map((yr) => (
            <option key={yr} value={yr}>
              {yr}
            </option>
          ))}
        </select>
      </div>

      {loading && (
        <div className="flex items-center gap-2.5 py-8 text-sm text-[#52606D] dark:text-[#9CA3AF]">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Pulling Beliefs Clarified index from wol.jw.org…</span>
        </div>
      )}

      {!loading && error && (
        <div className="rounded-2xl border border-[#E4E4DF] bg-white p-6 text-sm text-[#9B1C1C] dark:border-[#252D37] dark:bg-[#161B22] dark:text-[#F8A5A5]">
          {error}
        </div>
      )}

      {!loading && !error && grouped.length === 0 && (
        <div className="rounded-2xl border border-[#E4E4DF] bg-white p-8 text-center text-sm text-[#52606D] dark:border-[#252D37] dark:bg-[#161B22] dark:text-[#9CA3AF]">
          No clarified belief entries matched your filter.
        </div>
      )}

      {!loading && !error && (
        <div className="space-y-8">
          {grouped.map(([heading, items]) => (
            <section key={heading}>
              <div className="mb-3 flex items-baseline justify-between border-b border-[#DCDCD7] pb-2 dark:border-[#252D37]">
                <h2 className="font-editorial text-xl font-semibold text-[#14171A] tabular-nums dark:text-[#F0F3F6]">
                  {heading}
                </h2>
                <span className="text-xs text-[#6B7280] tabular-nums dark:text-[#9CA3AF]">
                  {items.length}
                </span>
              </div>

              <div className="divide-y divide-[#E4E4DF] rounded-2xl border border-[#E4E4DF] bg-white px-5 dark:divide-[#212832] dark:border-[#252D37] dark:bg-[#161B22]">
                {items.map((entry) => {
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
                      <p className="text-[15px] leading-relaxed text-[#14171A] dark:text-[#F0F3F6]">
                        <RichText
                          segments={entry.segments}
                          fallbackText={entry.text}
                          onOpenWolUrl={onOpenWolUrl}
                          onOpenLookup={onOpenLookup}
                        />
                      </p>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                          {entry.scriptures.map((scr, idx) => (
                            <button
                              key={`${scr.url}-${idx}`}
                              type="button"
                              onClick={() => onOpenWolUrl(scr.url, scr.label)}
                              className="inline-flex min-h-[32px] items-center gap-1 font-medium text-[#0F766E] hover:underline dark:text-[#4FD1C5]"
                            >
                              <span>{scr.label}</span>
                              <ExternalLink className="h-3 w-3 opacity-70" />
                            </button>
                          ))}
                        </div>

                        {summarizable.urls.length > 0 && (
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
                                  {entrySummary ? 'Show summary' : 'Summary'}
                                </span>
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      {isOpen && (
                        <EntrySummaryCard
                          kind="belief"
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
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

