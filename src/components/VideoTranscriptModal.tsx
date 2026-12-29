import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { VideoTranscriptResponse } from '../types';
import { NewsImage } from './NewsImage';
import { LinkedText } from './RichText';

export interface TranscriptTarget {
  lank?: string;
  url?: string;
  title: string;
  duration?: string;
  thumbnailUrl?: string | null;
}

interface VideoTranscriptModalProps {
  target: TranscriptTarget | null;
  onClose: () => void;
  onOpenLookup: (query: string) => void;
}

export function VideoTranscriptModal({
  target,
  onClose,
  onOpenLookup,
}: VideoTranscriptModalProps) {
  const [data, setData] = useState<VideoTranscriptResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showTimestamps, setShowTimestamps] = useState(true);
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!target) {
      setData(null);
      setError(null);
      setQuery('');
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setData(null);
    setQuery('');
    setCopied(false);

    const params = new URLSearchParams();
    if (target.lank) params.set('lank', target.lank);
    if (target.url) params.set('url', target.url);
    if (target.title) params.set('title', target.title);

    fetch(`/api/jw/videos/transcript?${params.toString()}`)
      .then(async (res) => {
        const json = (await res.json()) as VideoTranscriptResponse & { error?: string };
        if (!res.ok) {
          throw new Error(json.error || 'No transcript is available for this video.');
        }
        return json;
      })
      .then((json) => {
        if (!cancelled) setData(json);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load the video transcript.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, onClose]);

  const filteredLines = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    if (!q) return data.lines;
    return data.lines.filter(
      (line) =>
        line.text.toLowerCase().includes(q) ||
        line.timestamp.toLowerCase().includes(q),
    );
  }, [data, query]);

  const handleCopy = async () => {
    if (!data) return;
    const textToCopy = showTimestamps
      ? data.lines.map((l) => (l.timestamp ? `[${l.timestamp}] ${l.text}` : l.text)).join('\n')
      : data.fullText;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  if (!target) return null;

  const displayTitle = data?.title || target.title;
  const displayDuration = data?.duration || target.duration || '';
  const displayThumb = data?.thumbnailUrl || target.thumbnailUrl || null;
  const watchHref =
    data?.jwUrl ||
    target.url ||
    (target.lank
      ? `https://www.jw.org/finder?wtlocale=E&lank=${encodeURIComponent(target.lank)}`
      : 'https://www.jw.org/en/library/videos/');

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Transcript: ${displayTitle}`}
      onClick={onClose}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[#E2E4E7] bg-white shadow-2xl dark:border-[#242C36] dark:bg-[#141A22] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E6E8EB] px-4 py-3.5 dark:border-[#242C36] sm:px-5">
          <div className="flex min-w-0 items-start gap-3">
            {displayThumb && (
              <NewsImage
                imageUrl={displayThumb}
                alt={displayTitle}
                className="hidden h-14 w-24 shrink-0 rounded-lg sm:block"
              />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#5B46A8] dark:text-[#A995F5]">
                <FileText className="h-3.5 w-3.5 shrink-0" />
                <span>Video Transcript</span>
                {displayDuration && (
                  <span className="inline-flex items-center gap-1 font-mono text-[#68717A] dark:text-[#9AA5B1]">
                    <Clock className="h-3 w-3" />
                    {displayDuration}
                  </span>
                )}
              </div>
              <h2 className="mt-0.5 line-clamp-2 font-editorial text-lg font-semibold leading-snug text-[#14171A] dark:text-[#F0F3F6]">
                {displayTitle}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close transcript"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#535B63] transition-colors hover:bg-[#F2EFFC] dark:text-[#9AA5B1] dark:hover:bg-[#231D38]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Toolbar */}
        {data && (
          <div className="flex flex-wrap items-center gap-2 border-b border-[#E6E8EB] bg-[#F7F6FC] px-4 py-2.5 dark:border-[#242E3B] dark:bg-[#141222] sm:px-5">
            <div className="relative min-w-[160px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#68717A] dark:text-[#8E99A4]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search transcript..."
                className="min-h-[38px] w-full rounded-lg border border-[#DCD6F0] bg-white pl-8 pr-3 text-sm text-[#14171A] placeholder:text-[#8A929A] focus:border-[#5B46A8] focus:outline-none dark:border-[#342A54] dark:bg-[#181B26] dark:text-[#F0F3F6]"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowTimestamps((v) => !v)}
              className={`min-h-[38px] rounded-lg border px-3 text-xs font-medium transition-colors ${
                showTimestamps
                  ? 'border-[#5B46A8] bg-[#F2EFFC] text-[#5B46A8] dark:border-[#8C76DB] dark:bg-[#241C40] dark:text-[#C4B7FB]'
                  : 'border-[#D8DCE0] bg-white text-[#535B63] dark:border-[#2B3440] dark:bg-[#151B24] dark:text-[#9AA5B1]'
              }`}
            >
              Timestamps
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D8DCE0] bg-white px-3 text-xs font-medium text-[#374047] transition-colors hover:bg-[#F2EFFC] dark:border-[#2B3440] dark:bg-[#151B24] dark:text-[#D1D7DD] dark:hover:bg-[#231D38]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#4FD1C5]" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </>
              )}
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          {loading && (
            <div className="flex flex-col items-center justify-center gap-3 py-14 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-[#5B46A8] dark:text-[#A995F5]" />
              <p className="text-sm text-[#535B63] dark:text-[#9AA5B1]">
                Loading official video transcript…
              </p>
            </div>
          )}

          {!loading && error && (
            <div className="rounded-xl border border-[#F5DAB0] bg-[#FEF6E8] p-4 text-sm text-[#92400E] dark:border-[#4A341A] dark:bg-[#2A1E11] dark:text-[#F6AD55]">
              <p className="font-medium">Transcript unavailable</p>
              <p className="mt-1 opacity-90">{error}</p>
            </div>
          )}

          {!loading && data && (
            <div className="space-y-4">
              {data.description && (
                <p className="rounded-xl bg-[#F2EFFC] px-3.5 py-2.5 text-sm leading-relaxed text-[#433A63] dark:bg-[#1D1732] dark:text-[#C8C0E2]">
                  {data.description}
                </p>
              )}

              {filteredLines.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#68717A] dark:text-[#9AA5B1]">
                  No lines match “{query}”.
                </p>
              ) : showTimestamps ? (
                <div className="divide-y divide-[#EEF0F2] dark:divide-[#1F2731]">
                  {filteredLines.map((line, idx) => (
                    <div
                      key={`${line.timestamp}-${idx}`}
                      className="flex gap-3 py-2 text-[15px] leading-relaxed"
                    >
                      <span className="mt-0.5 w-12 shrink-0 font-mono text-xs text-[#68717A] tabular-nums dark:text-[#8E99A4]">
                        {line.timestamp}
                      </span>
                      <div className="min-w-0 flex-1 text-[#1B1F24] dark:text-[#E6ECF2]">
                        <LinkedText text={line.text} onOpenLookup={onOpenLookup} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="whitespace-pre-line text-[15px] leading-[1.75] text-[#1B1F24] dark:text-[#E6ECF2]">
                  <LinkedText
                    text={
                      query.trim()
                        ? filteredLines.map((l) => l.text).join(' ')
                        : data.fullText
                    }
                    onOpenLookup={onOpenLookup}
                  />
                </p>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-[#E6E8EB] bg-[#F7F6FC] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-[#242E3B] dark:bg-[#141222] sm:px-5">
          <span className="text-xs text-[#68717A] dark:text-[#8E99A4]">
            {data ? `${filteredLines.length} lines` : 'Official jw.org subtitles'}
          </span>
          <a
            href={watchHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#5B46A8] px-3.5 text-sm font-medium text-white transition-colors hover:bg-[#49378A] dark:bg-[#6E56C4] dark:hover:bg-[#5B46A8]"
          >
            Watch on jw.org
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
