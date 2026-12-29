import { useCallback, useEffect, useState } from 'react';
import type { WolEntrySummary } from '../types';

export interface SummarizableEntry {
  id: string;
  label: string;
  urls: string[];
}

function loadCachedSummaries(storageKey: string): Record<string, WolEntrySummary> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, WolEntrySummary>;
    }
    return {};
  } catch {
    return {};
  }
}

export function useWolSummaries(kind: 'belief' | 'question') {
  const storageKey =
    kind === 'belief' ? 'jw-belief-summaries-v1' : 'jw-question-summaries-v1';

  const [summaries, setSummaries] = useState<Record<string, WolEntrySummary>>(() =>
    loadCachedSummaries(storageKey),
  );
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [loadingIds, setLoadingIds] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [batchProgress, setBatchProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(summaries));
    } catch {
      // Ignore quota errors
    }
  }, [storageKey, summaries]);

  const fetchSummary = useCallback(
    async (entry: SummarizableEntry, forceRefresh = false): Promise<void> => {
      if (entry.urls.length === 0) return;
      setExpandedIds((prev) => ({ ...prev, [entry.id]: true }));
      if (!forceRefresh && summaries[entry.id]) {
        return;
      }

      setLoadingIds((prev) => ({ ...prev, [entry.id]: true }));
      setErrors((prev) => {
        if (!prev[entry.id]) return prev;
        const next = { ...prev };
        delete next[entry.id];
        return next;
      });

      try {
        const res = await fetch('/api/wol/summarize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: entry.id,
            kind,
            label: entry.label,
            urls: entry.urls.slice(0, 2),
            forceRefresh,
          }),
        });
        const data = (await res.json()) as WolEntrySummary & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Could not generate summary.');
        }
        setSummaries((prev) => ({ ...prev, [entry.id]: data }));
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to summarize this entry.';
        setErrors((prev) => ({ ...prev, [entry.id]: message }));
      } finally {
        setLoadingIds((prev) => {
          const next = { ...prev };
          delete next[entry.id];
          return next;
        });
      }
    },
    [kind, summaries],
  );

  const toggleSummary = useCallback(
    (entry: SummarizableEntry) => {
      const hasSummary = Boolean(summaries[entry.id]);
      const isExpanded = Boolean(expandedIds[entry.id]);
      if (hasSummary && isExpanded) {
        setExpandedIds((prev) => ({ ...prev, [entry.id]: false }));
      } else {
        setExpandedIds((prev) => ({ ...prev, [entry.id]: true }));
        if (!hasSummary && !loadingIds[entry.id]) {
          void fetchSummary(entry);
        }
      }
    },
    [expandedIds, fetchSummary, loadingIds, summaries],
  );

  const summarizeBatch = useCallback(
    async (entries: SummarizableEntry[]) => {
      const pending = entries.filter(
        (e) => e.urls.length > 0 && !summaries[e.id],
      );
      if (pending.length === 0) return;

      setBatchProgress({ done: 0, total: pending.length });
      let done = 0;

      // Run with gentle concurrency of 2 to stay responsive without flooding the API
      for (let i = 0; i < pending.length; i += 2) {
        const chunk = pending.slice(i, i + 2);
        await Promise.all(
          chunk.map(async (entry) => {
            await fetchSummary(entry);
            done += 1;
            setBatchProgress({ done, total: pending.length });
          }),
        );
      }

      setBatchProgress(null);
    },
    [fetchSummary, summaries],
  );

  return {
    summaries,
    expandedIds,
    loadingIds,
    errors,
    batchProgress,
    fetchSummary,
    toggleSummary,
    summarizeBatch,
  };
}
