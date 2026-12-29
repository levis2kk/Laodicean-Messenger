import { ArrowLeft, ExternalLink, Loader2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { WolArticleDetail, WolFootnote } from '../types';
import { RichText } from './RichText';

export interface WolModalTarget {
  kind: 'url' | 'lookup' | 'footnote';
  value: string;
  title?: string;
  preloadedFootnotes?: WolFootnote[];
  footnoteId?: string;
}

interface WolReaderModalProps {
  target: WolModalTarget | null;
  onNavigate: (next: WolModalTarget) => void;
  onClose: () => void;
}

function safeWolHref(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (
      parsed.protocol === 'https:' &&
      parsed.hostname.toLowerCase() === 'wol.jw.org'
    ) {
      return parsed.toString();
    }
  } catch {
    // Fallback below
  }
  return 'https://wol.jw.org/en/wol/h/r1/lp-e';
}

export function WolReaderModal({
  target,
  onNavigate,
  onClose,
}: WolReaderModalProps) {
  const [history, setHistory] = useState<WolModalTarget[]>([]);
  const [current, setCurrent] = useState<WolModalTarget | null>(target);
  const [detail, setDetail] = useState<WolArticleDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [highlightedFn, setHighlightedFn] = useState<string | null>(null);
  const footnoteRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Sync external target changes into modal history stack
  useEffect(() => {
    setHistory([]);
    setCurrent(target);
    setHighlightedFn(target?.footnoteId ?? null);
  }, [target]);

  useEffect(() => {
    if (!current) {
      setDetail(null);
      setError(null);
      return;
    }

    if (current.kind === 'footnote') {
      const fnList = current.preloadedFootnotes ?? [];
      setDetail({
        url: current.value,
        title: current.title || 'Footnote',
        publication: 'Footnote Reference',
        paragraphs: fnList.map((f) => ({
          text: f.text,
          segments: f.segments,
        })),
        footnotes: [],
      });
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    const endpoint =
      current.kind === 'lookup'
        ? `/api/wol/lookup?q=${encodeURIComponent(current.value)}`
        : `/api/wol/article?url=${encodeURIComponent(current.value)}`;

    fetch(endpoint)
      .then(async (res) => {
        const data = (await res.json()) as WolArticleDetail & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Could not load this reference.');
        }
        return data;
      })
      .then((data) => {
        if (!cancelled) {
          setDetail(data);
          if (current.footnoteId) {
            setHighlightedFn(current.footnoteId);
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load reference preview.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKey);
    };
  }, [current, onClose]);

  useEffect(() => {
    if (highlightedFn && footnoteRefs.current[highlightedFn]) {
      footnoteRefs.current[highlightedFn]?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [highlightedFn, detail]);

  if (!current) return null;

  const pushTarget = (next: WolModalTarget) => {
    setHistory((prev) => [...prev, current]);
    setCurrent(next);
    setHighlightedFn(next.footnoteId ?? null);
    onNavigate(next);
  };

  const handleBack = () => {
    if (history.length === 0) {
      onClose();
      return;
    }
    const previous = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    setCurrent(previous);
    setHighlightedFn(null);
  };

  const handleFootnoteClick = (
    fnId: string,
    href?: string,
    marker?: string,
  ) => {
    const existsInCurrent = detail?.footnotes?.some((f) => f.id === fnId);
    if (existsInCurrent) {
      setHighlightedFn(fnId);
      return;
    }
    if (href) {
      pushTarget({
        kind: 'url',
        value: href,
        title: `Footnote ${marker || ''}`.trim(),
      });
    }
  };

  const externalHref =
    current.kind === 'lookup'
      ? `https://wol.jw.org/en/wol/l/r1/lp-e?q=${encodeURIComponent(current.value)}`
      : safeWolHref(detail?.url || current.value);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs md:items-stretch md:justify-end animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wol-reader-title"
      onClick={onClose}
    >
      <div
        className="flex h-[88vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl md:h-full md:max-w-2xl md:rounded-none md:rounded-l-2xl dark:bg-[#161B22] animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-3 pb-1 md:hidden">
          <div className="h-1.5 w-10 rounded-full bg-[#D5D7D2] dark:bg-[#323B47]" />
        </div>

        <div className="flex items-center justify-between gap-3 border-b border-[#ECECE7] px-4 py-3 sm:px-5 dark:border-[#252D37]">
          <div className="flex min-w-0 items-center gap-1.5">
            {history.length > 0 && (
              <button
                type="button"
                onClick={handleBack}
                aria-label="Back to previous reference"
                className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg text-[#374151] hover:bg-[#F3F4F2] dark:text-[#D1D5DB] dark:hover:bg-[#1F2730]"
              >
                <ArrowLeft className="h-4 w-4" strokeWidth={2} />
              </button>
            )}
            <p className="min-w-0 truncate text-xs font-medium text-[#0F766E] dark:text-[#4FD1C5]">
              {detail?.publication || 'Watchtower Online Library'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reference reader"
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-[#52606D] hover:bg-[#F3F4F2] dark:text-[#9CA3AF] dark:hover:bg-[#1F2730]"
          >
            <X className="h-5 w-5" strokeWidth={1.8} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-8">
          <div className="mx-auto max-w-[65ch]">
            <h2
              id="wol-reader-title"
              className="font-editorial text-2xl font-semibold leading-tight text-[#14171A] dark:text-[#F0F3F6]"
            >
              {detail?.title || current.title || 'Reference'}
            </h2>

            <div className="mt-5 space-y-4 text-[16px] leading-[1.75] text-[#24292F] dark:text-[#D5DBE1]">
              {loading && (
                <div className="flex items-center gap-2.5 py-6 text-sm text-[#52606D] dark:text-[#9CA3AF]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Loading reference from wol.jw.org…</span>
                </div>
              )}

              {!loading && error && (
                <p className="text-sm text-[#9B1C1C] dark:text-[#F8A5A5]">
                  {error}
                </p>
              )}

              {!loading &&
                !error &&
                detail &&
                detail.paragraphs.length === 0 && (
                  <p className="text-sm text-[#52606D] dark:text-[#9CA3AF]">
                    Open this reference directly on wol.jw.org for the complete
                    entry.
                  </p>
                )}

              {!loading &&
                !error &&
                detail &&
                detail.paragraphs.map((p, idx) => (
                  <p key={idx}>
                    <RichText
                      segments={p.segments}
                      fallbackText={p.text}
                      onOpenWolUrl={(url, title) =>
                        pushTarget({ kind: 'url', value: url, title })
                      }
                      onOpenLookup={(query) =>
                        pushTarget({ kind: 'lookup', value: query, title: query })
                      }
                      onOpenFootnote={handleFootnoteClick}
                    />
                  </p>
                ))}
            </div>

            {/* Footnotes Section */}
            {!loading && !error && detail && detail.footnotes.length > 0 && (
              <section className="mt-8 border-t border-[#ECECE7] pt-5 dark:border-[#252D37]">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#52606D] dark:text-[#9CA3AF]">
                  Footnotes
                </h3>
                <div className="mt-3 space-y-3">
                  {detail.footnotes.map((fn) => {
                    const isHighlighted = highlightedFn === fn.id;
                    return (
                      <div
                        key={fn.id}
                        ref={(el) => {
                          footnoteRefs.current[fn.id] = el;
                        }}
                        className={`rounded-xl px-3.5 py-2.5 text-sm leading-relaxed transition-colors ${
                          isHighlighted
                            ? 'bg-[#EAF8F6] text-[#14171A] dark:bg-[#13292B] dark:text-[#F0F3F6]'
                            : 'text-[#4B5563] dark:text-[#B8C0CA]'
                        }`}
                      >
                        <RichText
                          segments={fn.segments}
                          fallbackText={fn.text}
                          onOpenWolUrl={(url, title) =>
                            pushTarget({ kind: 'url', value: url, title })
                          }
                          onOpenLookup={(query) =>
                            pushTarget({
                              kind: 'lookup',
                              value: query,
                              title: query,
                            })
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        </div>

        <div className="border-t border-[#ECECE7] bg-white px-5 py-4 pb-safe dark:border-[#252D37] dark:bg-[#161B22]">
          <a
            href={externalHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-[#0D625B] dark:bg-[#148E84] dark:hover:bg-[#0F766E]"
          >
            <span>Open on wol.jw.org</span>
            <ExternalLink className="h-4 w-4 shrink-0" strokeWidth={1.9} />
          </a>
        </div>
      </div>
    </div>
  );
}
