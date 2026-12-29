import {
  AlertCircle,
  BookOpenCheck,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  Film,
  Loader2,
  Play,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  BibleQuestionDetail,
  BibleQuestionItem,
  BibleQuestionsResponse,
  FeaturedVideoItem,
  FeaturedVideosResponse,
} from '../types';
import { fetchJsonCached, readCachedJson } from '../utils/clientCache';
import { formatPublishedDate } from '../utils/format';
import { NewsImage } from './NewsImage';
import { RichText } from './RichText';
import type { TranscriptTarget } from './VideoTranscriptModal';

interface BibleQuestionsViewProps {
  onOpenWolUrl: (url: string, title?: string) => void;
  onOpenLookup: (query: string) => void;
  onOpenTranscript: (target: TranscriptTarget) => void;
}

type SubTab = 'questions' | 'videos';

export function BibleQuestionsView({
  onOpenWolUrl,
  onOpenLookup,
  onOpenTranscript,
}: BibleQuestionsViewProps) {
  const [subTab, setSubTab] = useState<SubTab>('questions');

  // Bible Questions Answered state
  const [bqaData, setBqaData] = useState<BibleQuestionsResponse | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [bqaLoading, setBqaLoading] = useState(true);
  const [bqaError, setBqaError] = useState<string | null>(null);
  const [bqaSearch, setBqaSearch] = useState('');

  // Reader modal state
  const [activeArticle, setActiveArticle] = useState<BibleQuestionItem | null>(null);
  const [articleDetail, setArticleDetail] = useState<BibleQuestionDetail | null>(null);
  const [articleLoading, setArticleLoading] = useState(false);
  const [articleError, setArticleError] = useState<string | null>(null);

  // Featured Videos state
  const [videosData, setVideosData] = useState<FeaturedVideosResponse | null>(null);
  const [videosLoading, setVideosLoading] = useState(true);
  const [videosError, setVideosError] = useState<string | null>(null);
  const [videoCategoryKey, setVideoCategoryKey] = useState<string>('featured');
  const [categoryVideos, setCategoryVideos] = useState<FeaturedVideoItem[]>([]);
  const [categoryLoading, setCategoryLoading] = useState(false);
  const [videoSearch, setVideoSearch] = useState('');

  const loadQuestions = useCallback(async (category: string, force = false) => {
    const url = `/api/jw/bible-questions?category=${encodeURIComponent(category)}`;
    if (!force) {
      const cached = readCachedJson<BibleQuestionsResponse>(url, 1000 * 60 * 60 * 3);
      if (cached) {
        setBqaData(cached.data);
        setBqaLoading(false);
        if (cached.fresh) return;
      } else {
        setBqaLoading(true);
      }
    } else {
      setBqaLoading(true);
    }
    setBqaError(null);
    try {
      const json = await fetchJsonCached<BibleQuestionsResponse>(url, {
        ttlMs: 1000 * 60 * 60 * 3,
        force,
      });
      setBqaData(json);
    } catch (err) {
      if (!readCachedJson(url)) {
        setBqaError(
          err instanceof Error
            ? err.message
            : 'Unable to load Bible Questions Answered.',
        );
      }
    } finally {
      setBqaLoading(false);
    }
  }, []);

  const loadVideos = useCallback(async (force = false) => {
    const url = '/api/jw/videos/featured';
    if (!force) {
      const cached = readCachedJson<FeaturedVideosResponse>(url, 1000 * 60 * 30);
      if (cached) {
        setVideosData(cached.data);
        setVideosLoading(false);
        if (cached.fresh) return;
      } else {
        setVideosLoading(true);
      }
    } else {
      setVideosLoading(true);
    }
    setVideosError(null);
    try {
      const json = await fetchJsonCached<FeaturedVideosResponse>(url, {
        ttlMs: 1000 * 60 * 30,
        force,
      });
      setVideosData(json);
    } catch (err) {
      if (!readCachedJson(url)) {
        setVideosError(
          err instanceof Error ? err.message : 'Unable to load featured videos.',
        );
      }
    } finally {
      setVideosLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQuestions(selectedCategory);
  }, [selectedCategory, loadQuestions]);

  useEffect(() => {
    loadVideos();
  }, [loadVideos]);

  useEffect(() => {
    if (videoCategoryKey === 'featured' || videoCategoryKey === 'latest') {
      return;
    }
    let cancelled = false;
    setCategoryLoading(true);
    fetch(`/api/jw/videos/category?key=${encodeURIComponent(videoCategoryKey)}`)
      .then(async (res) => {
        const json = (await res.json()) as {
          items?: FeaturedVideoItem[];
          error?: string;
        };
        if (!res.ok) throw new Error(json.error || 'Unable to load category videos.');
        return json.items ?? [];
      })
      .then((items) => {
        if (!cancelled) setCategoryVideos(items);
      })
      .catch(() => {
        if (!cancelled) setCategoryVideos([]);
      })
      .finally(() => {
        if (!cancelled) setCategoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [videoCategoryKey]);

  const openArticle = useCallback(async (item: BibleQuestionItem) => {
    setActiveArticle(item);
    setArticleDetail(null);
    setArticleError(null);
    setArticleLoading(true);
    try {
      const res = await fetch(
        `/api/jw/bible-questions/article?url=${encodeURIComponent(item.url)}`,
      );
      const json = (await res.json()) as BibleQuestionDetail & { error?: string };
      if (!res.ok) throw new Error(json.error || 'Unable to load article.');
      setArticleDetail(json);
    } catch (err) {
      setArticleError(
        err instanceof Error ? err.message : 'Unable to load article.',
      );
    } finally {
      setArticleLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!activeArticle) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveArticle(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeArticle]);

  const filteredItems = useMemo(() => {
    const items = bqaData?.items ?? [];
    const q = bqaSearch.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.categoryLabel.toLowerCase().includes(q) ||
        (item.summary?.toLowerCase().includes(q) ?? false),
    );
  }, [bqaData, bqaSearch]);

  const visibleVideos = useMemo(() => {
    let base: FeaturedVideoItem[] = [];
    if (videoCategoryKey === 'featured') {
      base = videosData?.featured ?? [];
    } else if (videoCategoryKey === 'latest') {
      base = videosData?.latest ?? [];
    } else {
      base = categoryVideos;
    }
    const q = videoSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (v) =>
        v.title.toLowerCase().includes(q) ||
        v.category.toLowerCase().includes(q) ||
        v.description.toLowerCase().includes(q),
    );
  }, [videoCategoryKey, videosData, categoryVideos, videoSearch]);

  // Helper so scripture links from jw.org BQA articles open inside our WOL scripture lookup modal
  const handleArticleRefUrl = useCallback(
    (url: string, title?: string) => {
      if (url.includes('www.jw.org/en/library/bible/') && title) {
        onOpenLookup(title);
      } else if (url.includes('wol.jw.org')) {
        onOpenWolUrl(url, title);
      } else if (title) {
        onOpenLookup(title);
      }
    },
    [onOpenWolUrl, onOpenLookup],
  );

  const handleArticleFootnote = useCallback(
    (footnoteId: string) => {
      const fn = articleDetail?.footnotes.find((f) => f.id === footnoteId);
      if (fn) {
        const el = document.getElementById(`bqa-${fn.id}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    },
    [articleDetail],
  );

  const renderVideoCard = (video: FeaturedVideoItem, featuredStyle = false) => (
    <article
      key={video.id}
      className={`group flex flex-col overflow-hidden rounded-xl border border-[#E2E4E7] bg-white transition-colors hover:border-[#C5CDD5] dark:border-[#242C36] dark:bg-[#141A22] dark:hover:border-[#344150] ${
        featuredStyle ? 'sm:flex-row' : ''
      }`}
    >
      <div
        className={`relative shrink-0 overflow-hidden bg-[#E8EEF4] dark:bg-[#1C2530] ${
          featuredStyle ? 'aspect-video w-full sm:w-64' : 'aspect-video w-full'
        }`}
      >
        <NewsImage
          imageUrl={video.imageUrl}
          alt={video.title}
          className="h-full w-full"
        />
        {video.duration && (
          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[11px] font-medium text-white backdrop-blur-sm">
            <Clock className="h-3 w-3" />
            {video.duration}
          </span>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-medium text-[#5B46A8] dark:text-[#A995F5]">
          <span className="uppercase tracking-wider">{video.category}</span>
          {video.publishedAt && (
            <span className="text-[#68717A] dark:text-[#8E99A4]">
              · {formatPublishedDate(video.publishedAt)}
            </span>
          )}
        </div>

        <h3 className="mt-1 font-['Fraunces'] text-base font-semibold leading-snug text-[#14171A] dark:text-[#F0F3F6]">
          {video.title}
        </h3>

        {video.description && (
          <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[#535B63] dark:text-[#9AA5B1]">
            {video.description}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-3">
          <button
            type="button"
            onClick={() =>
              onOpenTranscript({
                lank: video.lank,
                url: video.jwUrl,
                title: video.title,
                duration: video.duration,
                thumbnailUrl: video.imageUrl,
              })
            }
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#5B46A8] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#49378A] dark:bg-[#6E56C4] dark:hover:bg-[#5B46A8]"
          >
            <FileText className="h-3.5 w-3.5" />
            Transcript
          </button>
          <a
            href={video.jwUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#DCD2F6] bg-white px-3 text-xs font-medium text-[#5B46A8] transition-colors hover:bg-[#F2EFFC] dark:border-[#362A5B] dark:bg-[#1D1732] dark:text-[#C4B7FB] dark:hover:bg-[#272042]"
          >
            <Play className="h-3.5 w-3.5" />
            Watch
            <ExternalLink className="h-3 w-3 opacity-60" />
          </a>
        </div>
      </div>
    </article>
  );

  return (
    <div className="space-y-5">
      {/* Section Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-[#5B46A8] dark:text-[#A995F5]">
            jw.org Library
          </p>
          <h1 className="mt-0.5 font-editorial text-2xl font-semibold tracking-tight text-[#14171A] dark:text-[#F0F3F6] sm:text-3xl">
            Bible Questions &amp; Featured Videos
          </h1>
          <p className="mt-1 text-sm text-[#535B63] dark:text-[#9AA5B1]">
            Explore Bible Questions Answered and featured videos with full transcripts.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (subTab === 'questions') void loadQuestions(selectedCategory, true);
            else void loadVideos(true);
          }}
          className="inline-flex min-h-[40px] self-start items-center gap-1.5 rounded-lg border border-[#DCD2F6] bg-white px-3 text-xs font-medium text-[#5B46A8] transition-colors hover:bg-[#F2EFFC] dark:border-[#362A5B] dark:bg-[#151B24] dark:text-[#C4B7FB] dark:hover:bg-[#1D1732] sm:self-auto"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex gap-1.5 rounded-xl border border-[#DCD2F6] bg-[#F2EFFC] p-1 dark:border-[#362A5B] dark:bg-[#1A142D]">
        <button
          type="button"
          onClick={() => setSubTab('questions')}
          className={`flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors ${
            subTab === 'questions'
              ? 'bg-[#5B46A8] text-white shadow-sm dark:bg-[#6E56C4]'
              : 'text-[#4B398C] hover:bg-white/60 dark:text-[#C8BCF8] dark:hover:bg-[#251D3F]'
          }`}
        >
          <BookOpenCheck className="h-4 w-4" />
          <span>Bible Q&amp;A</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('videos')}
          className={`flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors ${
            subTab === 'videos'
              ? 'bg-[#5B46A8] text-white shadow-sm dark:bg-[#6E56C4]'
              : 'text-[#4B398C] hover:bg-white/60 dark:text-[#C8BCF8] dark:hover:bg-[#251D3F]'
          }`}
        >
          <Film className="h-4 w-4" />
          <span>Featured Videos</span>
        </button>
      </div>

      {/* Featured Videos preview strip when browsing Bible Q&A */}
      {subTab === 'questions' && (videosData?.featured?.length ?? 0) > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-['Fraunces'] text-lg font-semibold text-[#14171A] dark:text-[#F0F3F6]">
              Featured Videos on jw.org
            </h2>
            <button
              type="button"
              onClick={() => setSubTab('videos')}
              className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-[#5B46A8] hover:underline dark:text-[#A995F5]"
            >
              See all videos
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {videosData!.featured.slice(0, 2).map((video) => renderVideoCard(video, false))}
          </div>
        </section>
      )}

      {/* BIBLE QUESTIONS ANSWERED TAB */}
      {subTab === 'questions' && (
        <section className="space-y-4">
          {/* Search + Category filter */}
          <div className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#68717A] dark:text-[#8E99A4]" />
              <input
                type="search"
                value={bqaSearch}
                onChange={(e) => setBqaSearch(e.target.value)}
                placeholder="Search Bible questions..."
                className="min-h-[44px] w-full rounded-xl border border-[#D8DCE0] bg-white pl-10 pr-4 text-sm text-[#14171A] placeholder:text-[#8A929A] focus:border-[#5B46A8] focus:outline-none dark:border-[#2B3440] dark:bg-[#141A22] dark:text-[#F0F3F6] dark:focus:border-[#A995F5]"
              />
            </div>

            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 no-scrollbar">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`min-h-[36px] shrink-0 rounded-lg border px-3 text-xs font-medium transition-colors ${
                  selectedCategory === 'all'
                    ? 'border-[#5B46A8] bg-[#5B46A8] text-white dark:border-[#6E56C4] dark:bg-[#6E56C4]'
                    : 'border-[#D8DCE0] bg-white text-[#374047] hover:bg-[#F2EFFC] dark:border-[#2B3440] dark:bg-[#151B24] dark:text-[#D1D7DD]'
                }`}
              >
                All Topics
              </button>
              {(bqaData?.categories ?? []).map((cat) => (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => setSelectedCategory(cat.slug)}
                  className={`min-h-[36px] shrink-0 rounded-lg border px-3 text-xs font-medium transition-colors ${
                    selectedCategory === cat.slug
                      ? 'border-[#5B46A8] bg-[#5B46A8] text-white dark:border-[#6E56C4] dark:bg-[#6E56C4]'
                      : 'border-[#D8DCE0] bg-white text-[#374047] hover:bg-[#F2EFFC] dark:border-[#2B3440] dark:bg-[#151B24] dark:text-[#D1D7DD]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {bqaLoading && (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-[#E2E4E7] bg-white py-14 dark:border-[#242C36] dark:bg-[#141A22]">
              <Loader2 className="h-6 w-6 animate-spin text-[#5B46A8] dark:text-[#A995F5]" />
              <p className="text-sm text-[#535B63] dark:text-[#9AA5B1]">
                Loading Bible Questions Answered from jw.org…
              </p>
            </div>
          )}

          {!bqaLoading && bqaError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-medium">Could not load Bible Questions Answered</p>
                <p className="mt-0.5 opacity-90">{bqaError}</p>
              </div>
            </div>
          )}

          {!bqaLoading && !bqaError && filteredItems.length === 0 && (
            <div className="rounded-xl border border-[#E2E4E7] bg-white p-8 text-center text-sm text-[#68717A] dark:border-[#242C36] dark:bg-[#141A22] dark:text-[#9AA5B1]">
              No questions matched your filter.
            </div>
          )}

          {!bqaLoading && !bqaError && filteredItems.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openArticle(item)}
                  className="group flex flex-col overflow-hidden rounded-xl border border-[#E2E4E7] bg-white text-left transition-colors hover:border-[#5B46A8]/50 dark:border-[#242C36] dark:bg-[#141A22] dark:hover:border-[#A995F5]/50"
                >
                  <div className="aspect-[16/10] w-full overflow-hidden bg-[#F2EFFC] dark:bg-[#1D1732]">
                    <NewsImage
                      imageUrl={item.imageUrl}
                      alt={item.title}
                      className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="flex flex-1 flex-col p-3.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5B46A8] dark:text-[#A995F5]">
                      {item.categoryLabel}
                    </span>
                    <h3 className="mt-1 font-editorial text-base font-semibold leading-snug text-[#14171A] group-hover:text-[#5B46A8] dark:text-[#F0F3F6] dark:group-hover:text-[#C4B7FB]">
                      {item.title}
                    </h3>
                    {item.summary && (
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#535B63] dark:text-[#9AA5B1]">
                        {item.summary}
                      </p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* FEATURED VIDEOS TAB */}
      {subTab === 'videos' && (
        <section className="space-y-4">
          <div className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#68717A] dark:text-[#8E99A4]" />
              <input
                type="search"
                value={videoSearch}
                onChange={(e) => setVideoSearch(e.target.value)}
                placeholder="Search videos..."
                className="min-h-[44px] w-full rounded-xl border border-[#D8DCE0] bg-white pl-10 pr-4 text-sm text-[#14171A] placeholder:text-[#8A929A] focus:border-[#5B46A8] focus:outline-none dark:border-[#2B3440] dark:bg-[#141A22] dark:text-[#F0F3F6] dark:focus:border-[#A995F5]"
              />
            </div>

            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 no-scrollbar">
              <button
                type="button"
                onClick={() => setVideoCategoryKey('featured')}
                className={`min-h-[36px] shrink-0 rounded-lg border px-3 text-xs font-medium transition-colors ${
                  videoCategoryKey === 'featured'
                    ? 'border-[#5B46A8] bg-[#5B46A8] text-white dark:border-[#6E56C4] dark:bg-[#6E56C4]'
                    : 'border-[#D8DCE0] bg-white text-[#374047] hover:bg-[#F2EFFC] dark:border-[#2B3440] dark:bg-[#151B24] dark:text-[#D1D7DD]'
                }`}
              >
                Featured
              </button>
              <button
                type="button"
                onClick={() => setVideoCategoryKey('latest')}
                className={`min-h-[36px] shrink-0 rounded-lg border px-3 text-xs font-medium transition-colors ${
                  videoCategoryKey === 'latest'
                    ? 'border-[#5B46A8] bg-[#5B46A8] text-white dark:border-[#6E56C4] dark:bg-[#6E56C4]'
                    : 'border-[#D8DCE0] bg-white text-[#374047] hover:bg-[#F2EFFC] dark:border-[#2B3440] dark:bg-[#151B24] dark:text-[#D1D7DD]'
                }`}
              >
                Latest Videos
              </button>
              {(videosData?.categories ?? []).map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setVideoCategoryKey(cat.key)}
                  className={`min-h-[36px] shrink-0 rounded-lg border px-3 text-xs font-medium transition-colors ${
                    videoCategoryKey === cat.key
                      ? 'border-[#5B46A8] bg-[#5B46A8] text-white dark:border-[#6E56C4] dark:bg-[#6E56C4]'
                      : 'border-[#D8DCE0] bg-white text-[#374047] hover:bg-[#F2EFFC] dark:border-[#2B3440] dark:bg-[#151B24] dark:text-[#D1D7DD]'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          {(videosLoading || categoryLoading) && (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-[#E2E4E7] bg-white py-14 dark:border-[#242C36] dark:bg-[#141A22]">
              <Loader2 className="h-6 w-6 animate-spin text-[#5B46A8] dark:text-[#A995F5]" />
              <p className="text-sm text-[#535B63] dark:text-[#9AA5B1]">
                Loading videos from jw.org…
              </p>
            </div>
          )}

          {!videosLoading && videosError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-medium">Could not load videos</p>
                <p className="mt-0.5 opacity-90">{videosError}</p>
              </div>
            </div>
          )}

          {!videosLoading && !categoryLoading && !videosError && visibleVideos.length === 0 && (
            <div className="rounded-xl border border-[#E2E4E7] bg-white p-8 text-center text-sm text-[#68717A] dark:border-[#242C36] dark:bg-[#141A22] dark:text-[#9AA5B1]">
              No videos found for this selection.
            </div>
          )}

          {!videosLoading && !categoryLoading && !videosError && visibleVideos.length > 0 && (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {visibleVideos.map((video) => renderVideoCard(video, false))}
              </div>

              {videoCategoryKey === 'featured' && (videosData?.latest?.length ?? 0) > 0 && !videoSearch.trim() && (
                <div className="space-y-3 pt-4">
                  <div className="flex items-center justify-between border-t border-[#E2E4E7] pt-5 dark:border-[#242C36]">
                    <h2 className="font-['Fraunces'] text-xl font-semibold text-[#14171A] dark:text-[#F0F3F6]">
                      Latest Releases
                    </h2>
                    <button
                      type="button"
                      onClick={() => setVideoCategoryKey('latest')}
                      className="text-xs font-semibold text-[#5B46A8] hover:underline dark:text-[#A995F5]"
                    >
                      View all
                    </button>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {videosData!.latest.slice(0, 6).map((video) => renderVideoCard(video, false))}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* BQA Article Reader Modal */}
      {activeArticle && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/55 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={activeArticle.title}
          onClick={() => setActiveArticle(null)}
        >
          <div
            className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[#E2E4E7] bg-white shadow-2xl dark:border-[#242C36] dark:bg-[#141A22] sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E6E8EB] px-4 py-3.5 dark:border-[#242C36] sm:px-5">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5B46A8] dark:text-[#A995F5]">
                  {articleDetail?.categoryLabel || activeArticle.categoryLabel}
                </p>
                <h2 className="mt-0.5 font-['Fraunces'] text-lg font-semibold leading-snug text-[#14171A] dark:text-[#F0F3F6] sm:text-xl">
                  {articleDetail?.title || activeArticle.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveArticle(null)}
                aria-label="Close article"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#535B63] transition-colors hover:bg-[#F0F2F5] dark:text-[#9AA5B1] dark:hover:bg-[#1E2631]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
              {articleLoading && (
                <div className="flex flex-col items-center justify-center gap-3 py-14">
                  <Loader2 className="h-6 w-6 animate-spin text-[#5B46A8] dark:text-[#A995F5]" />
                  <p className="text-sm text-[#535B63] dark:text-[#9AA5B1]">
                    Loading article from jw.org…
                  </p>
                </div>
              )}

              {!articleLoading && articleError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
                  {articleError}
                </div>
              )}

              {!articleLoading && articleDetail && (
                <div className="space-y-4">
                  {(articleDetail.imageUrl || activeArticle.imageUrl) && (
                    <div className="overflow-hidden rounded-xl border border-[#E6E8EB] dark:border-[#242C36]">
                      <NewsImage
                        imageUrl={articleDetail.imageUrl || activeArticle.imageUrl}
                        alt={articleDetail.title}
                        className="aspect-video w-full"
                      />
                    </div>
                  )}

                  {articleDetail.videos.length > 0 && (
                    <div className="space-y-2 rounded-xl border border-[#DCD2F6] bg-[#F2EFFC] p-3.5 dark:border-[#362A5B] dark:bg-[#1D1732]">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#5B46A8] dark:text-[#A995F5]">
                        Related Videos
                      </p>
                      <div className="space-y-2">
                        {articleDetail.videos.map((vid) => (
                          <div
                            key={vid.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-2.5 dark:bg-[#141A22]"
                          >
                            <span className="min-w-0 flex-1 text-sm font-medium text-[#14171A] dark:text-[#F0F3F6]">
                              {vid.title}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenTranscript({
                                  lank: vid.lank,
                                  url: vid.url,
                                  title: vid.title,
                                  duration: vid.duration,
                                  thumbnailUrl: vid.thumbnailUrl,
                                })
                              }
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#5B46A8] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#49378A] dark:bg-[#6E56C4] dark:hover:bg-[#5B46A8]"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              Transcript
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-3">
                    {articleDetail.blocks.map((block, idx) => {
                      if (block.kind === 'heading') {
                        return (
                          <h3
                            key={idx}
                            className="pt-2 font-['Fraunces'] text-lg font-semibold text-[#14171A] dark:text-[#F0F3F6]"
                          >
                            {block.text}
                          </h3>
                        );
                      }
                      if (block.kind === 'list-item') {
                        return (
                          <div
                            key={idx}
                            className="flex gap-2.5 pl-1 text-[15px] leading-[1.7] text-[#1B1F24] dark:text-[#E6ECF2]"
                          >
                            <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#5B46A8] dark:bg-[#A995F5]" />
                            <div className="min-w-0 flex-1">
                              <RichText
                                segments={block.segments}
                                fallbackText={block.text}
                                onOpenWolUrl={handleArticleRefUrl}
                                onOpenLookup={onOpenLookup}
                                onOpenFootnote={handleArticleFootnote}
                              />
                            </div>
                          </div>
                        );
                      }
                      return (
                        <p
                          key={idx}
                          className="text-[15px] leading-[1.75] text-[#1B1F24] dark:text-[#E6ECF2]"
                        >
                          <RichText
                            segments={block.segments}
                            fallbackText={block.text}
                            onOpenWolUrl={handleArticleRefUrl}
                            onOpenLookup={onOpenLookup}
                            onOpenFootnote={handleArticleFootnote}
                          />
                        </p>
                      );
                    })}
                  </div>

                  {articleDetail.footnotes.length > 0 && (
                    <div className="mt-6 space-y-2 border-t border-[#E6E8EB] pt-4 dark:border-[#242C36]">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#68717A] dark:text-[#9AA5B1]">
                        Footnotes
                      </p>
                      {articleDetail.footnotes.map((fn) => (
                        <p
                          key={fn.id}
                          id={`bqa-${fn.id}`}
                          className="text-xs leading-relaxed text-[#535B63] dark:text-[#9AA5B1]"
                        >
                          <span className="mr-1.5 font-mono font-semibold text-[#5B46A8] dark:text-[#A995F5]">
                            {fn.marker}.
                          </span>
                          <RichText
                            segments={fn.segments}
                            fallbackText={fn.text}
                            onOpenWolUrl={handleArticleRefUrl}
                            onOpenLookup={onOpenLookup}
                          />
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-[#E6E8EB] bg-[#F7F8FA] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-[#242C36] dark:bg-[#10151C] sm:px-5">
              <span className="text-xs text-[#68717A] dark:text-[#8E99A4]">
                Bible Questions Answered
              </span>
              <a
                href={activeArticle.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#5B46A8] px-3.5 text-sm font-medium text-white transition-colors hover:bg-[#49378A] dark:bg-[#6E56C4] dark:hover:bg-[#5B46A8]"
              >
                Open on jw.org
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
