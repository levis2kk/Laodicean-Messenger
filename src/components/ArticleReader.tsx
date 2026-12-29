import {
  Bookmark,
  ExternalLink,
  Loader2,
  Share2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ArticleDetail, NewsArticle } from '../types';
import { formatPublishedDate, safeJwHref } from '../utils/format';
import { NewsImage } from './NewsImage';
import { LinkedText } from './RichText';

interface ArticleReaderProps {
  article: NewsArticle | null;
  isSaved: boolean;
  onToggleSave: (article: NewsArticle) => void;
  onOpenLookup: (query: string) => void;
  onClose: () => void;
}

export function ArticleReader({
  article,
  isSaved,
  onToggleSave,
  onOpenLookup,
  onClose,
}: ArticleReaderProps) {
  const [detail, setDetail] = useState<ArticleDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);

  useEffect(() => {
    if (!article) {
      setDetail(null);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setShareNote(null);

    fetch(`/api/news/article?url=${encodeURIComponent(article.link)}`)
      .then(async (res) => {
        if (!res.ok) {
          throw new Error('Could not load article text preview.');
        }
        return (await res.json()) as ArticleDetail;
      })
      .then((data) => {
        if (!cancelled) setDetail(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Preview unavailable offline.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [article, onClose]);

  if (!article) return null;

  const handleShare = async () => {
    const shareUrl = safeJwHref(article.link);
    try {
      if (navigator.share) {
        await navigator.share({
          title: article.title,
          text: article.summary || `JW.ORG Newsroom — ${article.region}`,
          url: shareUrl,
        });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        setShareNote('Link copied');
        setTimeout(() => setShareNote(null), 2200);
      }
    } catch {
      // User dismissed native share dialog
    }
  };

  const href = safeJwHref(article.link);
  const paragraphs = detail?.paragraphs ?? [];
  const leadSummary = detail?.description || article.summary;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs md:items-stretch md:justify-end animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reader-article-title"
      onClick={onClose}
    >
      <div
        className="flex h-[90vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl dark:bg-[#161B22] md:h-full md:max-w-2xl md:rounded-none md:rounded-l-2xl animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-3 pb-1 md:hidden">
          <div className="h-1.5 w-10 rounded-full bg-[#D5D7D2] dark:bg-[#323B47]" />
        </div>

        {/* Sticky reader top bar */}
        <div className="flex items-center justify-between gap-4 border-b border-[#ECECE7] px-5 py-3 dark:border-[#252D37]">
          <div className="min-w-0 flex items-center gap-2 text-xs text-[#52606D] dark:text-[#9CA3AF]">
            <span className="truncate font-medium text-[#2557A7] dark:text-[#6DA3F5]">
              {article.region}
            </span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap tabular-nums">
              {formatPublishedDate(article.publishedAt)}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onToggleSave(article)}
              aria-label={isSaved ? 'Remove bookmark' : 'Save article'}
              className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg transition-colors ${
                isSaved
                  ? 'text-[#2557A7] dark:text-[#6DA3F5]'
                  : 'text-[#52606D] hover:bg-[#F3F4F2] dark:text-[#9CA3AF] dark:hover:bg-[#1F2730]'
              }`}
            >
              <Bookmark
                className="h-5 w-5"
                fill={isSaved ? 'currentColor' : 'none'}
                strokeWidth={1.8}
              />
            </button>
            <button
              type="button"
              onClick={handleShare}
              aria-label="Share article link"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#52606D] transition-colors hover:bg-[#F3F4F2] dark:text-[#9CA3AF] dark:hover:bg-[#1F2730]"
            >
              <Share2 className="h-5 w-5" strokeWidth={1.8} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close reader"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#52606D] transition-colors hover:bg-[#F3F4F2] dark:text-[#9CA3AF] dark:hover:bg-[#1F2730]"
            >
              <X className="h-5 w-5" strokeWidth={1.8} />
            </button>
          </div>
        </div>

        {/* Scrollable reading body */}
        <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-8">
          <div className="mx-auto max-w-[65ch]">
            {shareNote && (
              <p className="mb-4 text-xs font-medium text-[#2557A7] dark:text-[#6DA3F5]">
                {shareNote}
              </p>
            )}

            <p className="text-xs text-[#52606D] dark:text-[#9CA3AF]">
              <span>{article.category}</span>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span>{article.kicker}</span>
            </p>

            <h2
              id="reader-article-title"
              className="mt-2 font-editorial text-2xl font-semibold leading-tight tracking-tight text-[#14171A] sm:text-3xl dark:text-[#F0F3F6]"
            >
              {article.title}
            </h2>

            {(article.imageUrl || detail?.imageUrl) && (
              <div className="mt-6 overflow-hidden rounded-2xl bg-[#E8EEF4] dark:bg-[#1C2530]">
                <NewsImage
                  imageUrl={detail?.imageUrl || article.imageUrl}
                  thumbnailUrl={article.thumbnailUrl}
                  alt={article.title}
                  region={article.region}
                  className="aspect-[16/10] w-full"
                />
              </div>
            )}

            <div className="mt-6 space-y-4 text-[16px] leading-[1.75] text-[#24292F] dark:text-[#D5DBE1]">
              {loading && (
                <div className="flex items-center gap-2.5 py-6 text-sm text-[#52606D] dark:text-[#9CA3AF]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading full release from jw.org…
                </div>
              )}

              {!loading && paragraphs.length > 0 && (
                <>
                  {paragraphs.map((paragraph, idx) => (
                    <p
                      key={idx}
                      className={
                        idx === 0
                          ? 'text-[17px] leading-[1.7] text-[#14171A] dark:text-[#F0F3F6]'
                          : ''
                      }
                    >
                      <LinkedText
                        text={paragraph}
                        onOpenLookup={onOpenLookup}
                      />
                    </p>
                  ))}
                </>
              )}

              {!loading && paragraphs.length === 0 && leadSummary && (
                <p className="text-[17px] leading-[1.7] text-[#14171A] dark:text-[#F0F3F6]">
                  <LinkedText text={leadSummary} onOpenLookup={onOpenLookup} />
                </p>
              )}

              {!loading && paragraphs.length === 0 && !leadSummary && (
                <p className="text-sm text-[#52606D] dark:text-[#9CA3AF]">
                  {error ||
                    'Read the complete release and accompanying media directly on jw.org.'}
                </p>
              )}
            </div>

            <div className="mt-8 border-t border-[#ECECE7] pt-5 dark:border-[#252D37]">
              <p className="text-xs leading-relaxed text-[#52606D] dark:text-[#9CA3AF]">
                Published {formatPublishedDate(article.publishedAt)} on the
                official jw.org newsroom RSS feed.
              </p>
            </div>
          </div>
        </div>

        {/* Sticky bottom primary action */}
        <div className="border-t border-[#ECECE7] bg-white px-5 py-4 pb-safe dark:border-[#252D37] dark:bg-[#161B22]">
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#2557A7] px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-[#1E478A] active:scale-[0.99]"
          >
            <span>Open Full Article on jw.org</span>
            <ExternalLink className="h-4 w-4 shrink-0" strokeWidth={1.9} />
          </a>
        </div>
      </div>
    </div>
  );
}
