import {
  Bell,
  Bookmark,
  BookOpen,
  ChevronRight,
  Compass,
  Library,
  Newspaper,
  RefreshCw,
  Search,
  WifiOff,
  X,
} from 'lucide-react';
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { NewsImage } from './components/NewsImage';
import type { TranscriptTarget } from './components/VideoTranscriptModal';
import type { WolModalTarget } from './components/WolReaderModal';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { usePushNotifications } from './hooks/usePushNotifications';
import { useTheme } from './hooks/useTheme';
import {
  ALL_NEWS_CATEGORIES,
  type AlertLogEntry,
  type AppTab,
  type DailyTextData,
  type NewsApiResponse,
  type NewsArticle,
  type NewsCategory,
  type PollIntervalMinutes,
  type WolFootnote,
} from './types';
import {
  clearSwrCaches,
  fetchJsonCached,
  getLocalDateKey,
  getNewsCategoryAccent,
  prefetchJson,
  readCachedJson,
} from './utils/clientCache';
import { formatPublishedDate, formatRelativeTime } from './utils/format';

// Lazy-load secondary tabs and reader modals for faster initial boot
const WeeklyMeetingView = lazy(() =>
  import('./components/WeeklyMeetingView').then((m) => ({
    default: m.WeeklyMeetingView,
  })),
);
const BibleQuestionsView = lazy(() =>
  import('./components/BibleQuestionsView').then((m) => ({
    default: m.BibleQuestionsView,
  })),
);
const ResearchView = lazy(() =>
  import('./components/ResearchView').then((m) => ({
    default: m.ResearchView,
  })),
);
const AlertsView = lazy(() =>
  import('./components/AlertsView').then((m) => ({
    default: m.AlertsView,
  })),
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({
    default: m.SettingsView,
  })),
);
const ArticleReader = lazy(() =>
  import('./components/ArticleReader').then((m) => ({
    default: m.ArticleReader,
  })),
);
const WolReaderModal = lazy(() =>
  import('./components/WolReaderModal').then((m) => ({
    default: m.WolReaderModal,
  })),
);
const VideoTranscriptModal = lazy(() =>
  import('./components/VideoTranscriptModal').then((m) => ({
    default: m.VideoTranscriptModal,
  })),
);

const CACHE_KEY = 'jw-news-cached-articles';
const SAVED_KEY = 'jw-news-saved-articles';
const SEEN_KEY = 'jw-news-seen-ids';

type FilterOption = 'All' | 'Saved' | NewsCategory;

const FILTER_OPTIONS: FilterOption[] = ['All', 'Saved', ...ALL_NEWS_CATEGORIES];

const NAV_ITEMS: {
  id: AppTab;
  label: string;
  icon: typeof Newspaper;
  activeText: string;
  activeBorder: string;
  activeDot: string;
}[] = [
  {
    id: 'latest',
    label: 'News',
    icon: Newspaper,
    activeText: 'text-[#2557A7] dark:text-[#6DA3F5]',
    activeBorder: 'border-[#2557A7] dark:border-[#6DA3F5]',
    activeDot: 'bg-[#2557A7] dark:bg-[#6DA3F5]',
  },
  {
    id: 'meeting',
    label: 'Meeting',
    icon: BookOpen,
    activeText: 'text-[#0F766E] dark:text-[#4FD1C5]',
    activeBorder: 'border-[#0F766E] dark:border-[#4FD1C5]',
    activeDot: 'bg-[#0F766E] dark:bg-[#4FD1C5]',
  },
  {
    id: 'bible-qa',
    label: 'Explore',
    icon: Compass,
    activeText: 'text-[#5B46A8] dark:text-[#A995F5]',
    activeBorder: 'border-[#5B46A8] dark:border-[#A995F5]',
    activeDot: 'bg-[#5B46A8] dark:bg-[#A995F5]',
  },
  {
    id: 'research',
    label: 'Research',
    icon: Library,
    activeText: 'text-[#8E3B46] dark:text-[#EC929E]',
    activeBorder: 'border-[#8E3B46] dark:border-[#EC929E]',
    activeDot: 'bg-[#8E3B46] dark:bg-[#EC929E]',
  },
  {
    id: 'alerts',
    label: 'Alerts',
    icon: Bell,
    activeText: 'text-[#BE123C] dark:text-[#FB7185]',
    activeBorder: 'border-[#BE123C] dark:border-[#FB7185]',
    activeDot: 'bg-[#BE123C] dark:bg-[#FB7185]',
  },
];

function loadJsonArray<T>(key: string): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function ViewSkeleton() {
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="h-32 animate-pulse rounded-2xl bg-[#E8EAE4] dark:bg-[#19202B]" />
      <div className="h-24 animate-pulse rounded-2xl bg-[#ECEEE9] dark:bg-[#171D26]" />
      <div className="h-48 animate-pulse rounded-2xl bg-[#ECEEE9] dark:bg-[#171D26]" />
    </div>
  );
}

export default function App() {
  const isOnline = useOnlineStatus();
  const { theme, setTheme } = useTheme();

  const [activeTab, setActiveTab] = useState<AppTab>('latest');
  const [alertsSubTab, setAlertsSubTab] = useState<'alerts' | 'settings'>('alerts');

  const [articles, setArticles] = useState<NewsArticle[]>(() =>
    loadJsonArray<NewsArticle>(CACHE_KEY),
  );
  const [savedArticles, setSavedArticles] = useState<NewsArticle[]>(() =>
    loadJsonArray<NewsArticle>(SAVED_KEY),
  );
  const [seenIds, setSeenIds] = useState<string[]>(() =>
    loadJsonArray<string>(SEEN_KEY),
  );
  const [alertHistory, setAlertHistory] = useState<AlertLogEntry[]>([]);
  const [feedSource, setFeedSource] = useState(
    'https://www.jw.org/en/news/rss/FullNewsRSS/feed.xml',
  );
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [pollIntervalMinutes, setPollIntervalMinutes] =
    useState<PollIntervalMinutes>(15);
  const [subscriberCount, setSubscriberCount] = useState(0);

  const [todayText, setTodayText] = useState<DailyTextData | null>(() => {
    const key = `/api/daily-text?date=${encodeURIComponent(getLocalDateKey())}`;
    return readCachedJson<DailyTextData>(key, 1000 * 60 * 60 * 12)?.data ?? null;
  });

  const [loading, setLoading] = useState(articles.length === 0);
  const [checking, setChecking] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedFilter, setSelectedFilter] = useState<FilterOption>('All');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedArticle, setSelectedArticle] = useState<NewsArticle | null>(
    null,
  );
  const [wolModalTarget, setWolModalTarget] = useState<WolModalTarget | null>(
    null,
  );
  const [transcriptTarget, setTranscriptTarget] =
    useState<TranscriptTarget | null>(null);

  const [toast, setToast] = useState<{
    title: string;
    body: string;
    articleId?: string;
  } | null>(null);

  const push = usePushNotifications(setAlertHistory);

  const savedIdSet = useMemo(
    () => new Set(savedArticles.map((a) => a.id)),
    [savedArticles],
  );
  const seenIdSet = useMemo(() => new Set(seenIds), [seenIds]);

  const showToast = useCallback(
    (title: string, body: string, articleId?: string) => {
      setToast({ title, body, articleId });
    },
    [],
  );

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  const persistArticlesCache = useCallback((nextArticles: NewsArticle[]) => {
    setArticles(nextArticles);
    try {
      window.localStorage.setItem(CACHE_KEY, JSON.stringify(nextArticles));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const markSeen = useCallback((ids: string[]) => {
    setSeenIds((prev) => {
      const merged = Array.from(new Set([...prev, ...ids])).slice(-300);
      try {
        window.localStorage.setItem(SEEN_KEY, JSON.stringify(merged));
      } catch {
        // Ignore
      }
      return merged;
    });
  }, []);

  // Load initial news feed
  useEffect(() => {
    let cancelled = false;

    fetch('/api/news')
      .then(async (res) => {
        const data = (await res.json()) as NewsApiResponse & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Could not load jw.org newsroom.');
        }
        return data;
      })
      .then((data) => {
        if (cancelled) return;
        persistArticlesCache(data.articles);
        setFeedSource(data.feedSource);
        setLastCheckedAt(data.lastCheckedAt);
        setPollIntervalMinutes(data.pollIntervalMinutes);
        setSubscriberCount(data.subscriberCount);
        setAlertHistory(data.alertHistory || []);
        setLoadError(null);

        if (loadJsonArray<string>(SEEN_KEY).length === 0) {
          markSeen(data.articles.map((a) => a.id));
        }

        const params = new URLSearchParams(window.location.search);
        const linkedId = params.get('article');
        if (linkedId) {
          const match = data.articles.find((a) => a.id === linkedId);
          if (match) {
            setSelectedArticle(match);
          }
          window.history.replaceState({}, '', '/');
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Unable to reach the jw.org newsroom feed.',
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [persistArticlesCache, markSeen]);

  // Idle prefetch for Daily Text, Week 0 Meeting, and Featured Videos so tab switching is instant
  useEffect(() => {
    let cancelled = false;
    const run = () => {
      if (cancelled || !navigator.onLine) return;
      const dtUrl = `/api/daily-text?date=${encodeURIComponent(getLocalDateKey())}`;
      fetchJsonCached<DailyTextData>(dtUrl, { ttlMs: 1000 * 60 * 60 * 6 })
        .then((dt) => {
          if (!cancelled) setTodayText(dt);
        })
        .catch(() => {});
      prefetchJson('/api/meetings?weekOffset=0', 1000 * 60 * 60 * 3);
      prefetchJson('/api/jw/videos/featured', 1000 * 60 * 30);
    };

    const timer = window.setTimeout(() => {
      const ric = (
        window as Window & {
          requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        }
      ).requestIdleCallback;
      if (typeof ric === 'function') {
        ric(run, { timeout: 2500 });
      } else {
        run();
      }
    }, 900);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  const handleCheckNow = useCallback(async () => {
    setChecking(true);
    try {
      const res = await fetch('/api/news/check', { method: 'POST' });
      const data = (await res.json()) as {
        checkedAt?: string;
        newArticles?: NewsArticle[];
        articles?: NewsArticle[];
        pollIntervalMinutes?: PollIntervalMinutes;
        subscriberCount?: number;
        alertHistory?: AlertLogEntry[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Could not refresh the RSS feed.');
      }

      if (Array.isArray(data.articles)) {
        persistArticlesCache(data.articles);
      }
      if (data.checkedAt) setLastCheckedAt(data.checkedAt);
      if (data.pollIntervalMinutes)
        setPollIntervalMinutes(data.pollIntervalMinutes);
      if (typeof data.subscriberCount === 'number')
        setSubscriberCount(data.subscriberCount);
      if (Array.isArray(data.alertHistory)) setAlertHistory(data.alertHistory);
      setLoadError(null);

      const newCount = data.newArticles?.length ?? 0;
      if (newCount > 0 && data.newArticles) {
        const newest = data.newArticles[0];
        if (push.inAppAlertsEnabled) {
          showToast(
            `${newCount} new article${newCount === 1 ? '' : 's'} published`,
            newest.title,
            newest.id,
          );
        }
      } else {
        showToast('Up to date', 'No newer articles on jw.org newsroom yet.');
      }
    } catch (err) {
      showToast(
        'Check failed',
        err instanceof Error ? err.message : 'Unable to reach jw.org feed.',
      );
    } finally {
      setChecking(false);
    }
  }, [persistArticlesCache, push.inAppAlertsEnabled, showToast]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        fetch('/api/news')
          .then((res) => (res.ok ? res.json() : null))
          .then((data: NewsApiResponse | null) => {
            if (!data) return;
            const prevIds = new Set(articles.map((a) => a.id));
            const arrived = data.articles.filter((a) => !prevIds.has(a.id));
            persistArticlesCache(data.articles);
            setLastCheckedAt(data.lastCheckedAt);
            setAlertHistory(data.alertHistory || []);
            if (arrived.length > 0 && push.inAppAlertsEnabled) {
              showToast(
                `New on jw.org · ${arrived[0].region}`,
                arrived[0].title,
                arrived[0].id,
              );
            }
          })
          .catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [articles, persistArticlesCache, push.inAppAlertsEnabled, showToast]);

  const handleOpenArticle = useCallback(
    (article: NewsArticle) => {
      setSelectedArticle(article);
      markSeen([article.id]);
    },
    [markSeen],
  );

  const handleToggleSave = useCallback((article: NewsArticle) => {
    setSavedArticles((prev) => {
      const exists = prev.some((item) => item.id === article.id);
      const next = exists
        ? prev.filter((item) => item.id !== article.id)
        : [article, ...prev];
      try {
        window.localStorage.setItem(SAVED_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const handleChangeInterval = useCallback(
    async (minutes: PollIntervalMinutes) => {
      setPollIntervalMinutes(minutes);
      try {
        await fetch('/api/push/preferences', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pollIntervalMinutes: minutes }),
        });
        showToast(
          'Schedule updated',
          `Checking jw.org newsroom every ${minutes} minutes.`,
        );
      } catch {
        showToast('Update failed', 'Could not save check frequency.');
      }
    },
    [showToast],
  );

  const handleToggleCategory = useCallback(
    (category: NewsCategory) => {
      const exists = push.categories.includes(category);
      const next = exists
        ? push.categories.filter((c) => c !== category)
        : [...push.categories, category];
      if (next.length > 0) {
        push.persistCategories(next);
      }
    },
    [push],
  );

  const handleSendTest = useCallback(async () => {
    const preview = await push.sendTestNotification();
    if (preview && push.inAppAlertsEnabled) {
      showToast(preview.title, preview.body, preview.articleId);
    }
  }, [push, showToast]);

  const handleClearCache = useCallback(() => {
    window.localStorage.removeItem(CACHE_KEY);
    clearSwrCaches();
    if ('caches' in window) {
      caches.delete('jw-news-api-cache').catch(() => {});
      caches.delete('jw-study-api-cache').catch(() => {});
      caches.delete('jw-news-images-cache').catch(() => {});
    }
    showToast('Cache cleared', 'Offline feed and study caches have been reset.');
  }, [showToast]);

  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pool = selectedFilter === 'Saved' ? savedArticles : articles;
    return pool.filter((article) => {
      const matchesFilter =
        selectedFilter === 'All' ||
        selectedFilter === 'Saved' ||
        article.category === selectedFilter;
      const matchesSearch =
        !q ||
        article.title.toLowerCase().includes(q) ||
        article.region.toLowerCase().includes(q) ||
        article.summary.toLowerCase().includes(q);
      return matchesFilter && matchesSearch;
    });
  }, [articles, savedArticles, selectedFilter, searchQuery]);

  const leadArticle = filteredArticles[0] ?? null;
  const secondaryArticles = filteredArticles.slice(1, 3);
  const archiveArticles = filteredArticles.slice(3);

  const unreadCount = useMemo(
    () =>
      seenIds.length === 0
        ? 0
        : articles.filter((a) => !seenIdSet.has(a.id)).length,
    [articles, seenIdSet, seenIds.length],
  );

  const handleSelectArticleById = useCallback(
    (id: string) => {
      const found = articles.find((a) => a.id === id);
      if (found) {
        handleOpenArticle(found);
      }
    },
    [articles, handleOpenArticle],
  );

  const handleOpenWolUrl = useCallback((url: string, title?: string) => {
    setWolModalTarget({ kind: 'url', value: url, title });
  }, []);

  const handleOpenLookup = useCallback((query: string) => {
    setWolModalTarget({ kind: 'lookup', value: query, title: query });
  }, []);

  const handleOpenFootnote = useCallback(
    (
      footnoteId: string,
      footnotes: WolFootnote[],
      href?: string,
      marker?: string,
    ) => {
      const label = `Footnote ${marker || ''}`.trim();
      if (footnotes.some((f) => f.id === footnoteId)) {
        setWolModalTarget({
          kind: 'footnote',
          value: href || 'https://wol.jw.org/en/wol/h/r1/lp-e',
          title: label,
          preloadedFootnotes: footnotes,
          footnoteId,
        });
      } else if (href) {
        setWolModalTarget({ kind: 'url', value: href, title: label });
      }
    },
    [],
  );

  return (
    <div className="min-h-screen bg-[#F6F7F4] text-[#14171A] dark:bg-[#0D1117] dark:text-[#F0F3F6]">
      {/* Desktop 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 hidden border-b border-[#E2E5DE] bg-[#F6F7F4]/92 backdrop-blur-md md:block dark:border-[#212A36] dark:bg-[#0D1117]/92">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setActiveTab('latest')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#2557A7] text-xs font-bold text-white shadow-xs">
              JW
            </span>
            <span className="font-editorial text-xl font-semibold tracking-tight text-[#14171A] dark:text-[#F0F3F6]">
              JW Newsroom
            </span>
          </button>

          <nav
            className="flex items-center gap-7 text-sm font-semibold"
            aria-label="Primary navigation"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1.5 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? `${item.activeBorder} ${item.activeText}`
                      : 'border-transparent text-[#52606D] hover:text-[#14171A] dark:text-[#9AA5B1] dark:hover:text-[#F0F3F6]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => {
              if (push.permission === 'granted' && push.isSubscribed) {
                handleCheckNow();
              } else {
                setActiveTab('alerts');
                setAlertsSubTab('alerts');
              }
            }}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#2557A7] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E478A] whitespace-nowrap shrink-0"
          >
            {push.permission === 'granted' && push.isSubscribed ? (
              <>
                <RefreshCw
                  className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`}
                  strokeWidth={2}
                />
                <span>{checking ? 'Checking…' : 'Check Feed'}</span>
              </>
            ) : (
              <>
                <Bell className="h-3.5 w-3.5" strokeWidth={2} />
                <span>Enable Alerts</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Mobile Compact Sticky Top App Bar (52px) */}
      <header className="sticky top-0 z-30 flex h-[52px] items-center justify-between border-b border-[#E2E5DE] bg-[#F6F7F4]/92 px-4 backdrop-blur-md md:hidden pt-safe dark:border-[#212A36] dark:bg-[#0D1117]/92">
        <button
          type="button"
          onClick={() => setActiveTab('latest')}
          className="flex items-center gap-2 truncate whitespace-nowrap"
        >
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#2557A7] text-[10px] font-bold text-white">
            JW
          </span>
          <span className="font-editorial text-lg font-semibold tracking-tight text-[#14171A] truncate dark:text-[#F0F3F6]">
            JW Newsroom
          </span>
        </button>

        <div className="flex items-center shrink-0">
          {activeTab === 'latest' && (
            <>
              <button
                type="button"
                onClick={() => setSearchOpen((v) => !v)}
                aria-label="Search articles"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#2557A7] dark:text-[#6DA3F5]"
              >
                {searchOpen ? (
                  <X className="h-5 w-5" strokeWidth={1.8} />
                ) : (
                  <Search className="h-5 w-5" strokeWidth={1.8} />
                )}
              </button>
              <button
                type="button"
                onClick={handleCheckNow}
                disabled={checking}
                aria-label="Check for new articles"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#2557A7] disabled:opacity-50 dark:text-[#6DA3F5]"
              >
                <RefreshCw
                  className={`h-[18px] w-[18px] ${checking ? 'animate-spin' : ''}`}
                  strokeWidth={1.9}
                />
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto max-w-7xl px-4 pt-5 pb-24 md:px-6 md:pt-8 md:pb-14 lg:px-8">
        {!isOnline && (
          <div className="mb-5 flex items-center gap-2.5 rounded-xl border border-[#F5DAB0] bg-[#FEF6E8] px-4 py-2.5 text-sm text-[#92400E] dark:border-[#4A341A] dark:bg-[#2A1E11] dark:text-[#F6AD55]">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>Offline mode — showing cached articles and study materials.</span>
          </div>
        )}

        {/* NEWSROOM TAB */}
        {activeTab === 'latest' && (
          <div className="space-y-6">
            {/* Compact Color-Coded Quick Access Strip */}
            <section
              aria-label="Daily study shortcuts"
              className="grid gap-3 sm:grid-cols-3"
            >
              <button
                type="button"
                onClick={() => setActiveTab('meeting')}
                className="group flex items-center justify-between gap-3 rounded-2xl border border-[#BEE7E1] bg-[#EAF8F6] px-4 py-3.5 text-left transition-colors hover:bg-[#DCF2EE] dark:border-[#1C4744] dark:bg-[#0F2726] dark:hover:bg-[#143433]"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0F766E] dark:text-[#4FD1C5]">
                    Daily Text &amp; Meeting
                  </p>
                  <p className="mt-0.5 truncate text-sm font-semibold text-[#14171A] dark:text-[#F0F3F6]">
                    {todayText?.dateLabel || 'Open today’s text & schedule'}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#0F766E] transition-transform group-hover:translate-x-0.5 dark:text-[#4FD1C5]" />
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('bible-qa')}
                className="group flex items-center justify-between gap-3 rounded-2xl border border-[#DCD2F6] bg-[#F2EFFC] px-4 py-3.5 text-left transition-colors hover:bg-[#E8E2FA] dark:border-[#362A5B] dark:bg-[#1D1732] dark:hover:bg-[#261E41]"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5B46A8] dark:text-[#A995F5]">
                    Explore Library
                  </p>
                  <p className="mt-0.5 truncate text-sm font-semibold text-[#14171A] dark:text-[#F0F3F6]">
                    Bible Q&amp;A &amp; Video Transcripts
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#5B46A8] transition-transform group-hover:translate-x-0.5 dark:text-[#A995F5]" />
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('research')}
                className="group flex items-center justify-between gap-3 rounded-2xl border border-[#EFCDD2] bg-[#FCF1F2] px-4 py-3.5 text-left transition-colors hover:bg-[#F7E3E6] dark:border-[#4A252D] dark:bg-[#2A161B] dark:hover:bg-[#351C22]"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8E3B46] dark:text-[#EC929E]">
                    Research Index
                  </p>
                  <p className="mt-0.5 truncate text-sm font-semibold text-[#14171A] dark:text-[#F0F3F6]">
                    Beliefs Clarified &amp; Readers
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#8E3B46] transition-transform group-hover:translate-x-0.5 dark:text-[#EC929E]" />
              </button>
            </section>

            {/* Filters & Search */}
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
                {FILTER_OPTIONS.map((option) => {
                  const active = selectedFilter === option;
                  const label =
                    option === 'Saved' && savedArticles.length > 0
                      ? `Saved (${savedArticles.length})`
                      : option;
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setSelectedFilter(option)}
                      className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                        active
                          ? 'bg-[#2557A7] text-white'
                          : 'bg-[#E9ECE6] text-[#374151] hover:bg-[#DDE2DA] dark:bg-[#1C2430] dark:text-[#CBD2D9] dark:hover:bg-[#253040]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-3">
                <p className="hidden text-xs text-[#6B7280] lg:block tabular-nums whitespace-nowrap dark:text-[#9CA3AF]">
                  Updated {formatRelativeTime(lastCheckedAt)}
                  {unreadCount > 0 ? ` · ${unreadCount} unread` : ''}
                </p>
                <div
                  className={`${
                    searchOpen ? 'flex' : 'hidden md:flex'
                  } relative w-full md:w-60`}
                >
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280] dark:text-[#9CA3AF]"
                    strokeWidth={1.8}
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter headline or region…"
                    className="min-h-[40px] w-full rounded-lg border border-[#D8DCD4] bg-white pl-9 pr-3 text-sm text-[#14171A] placeholder:text-[#7B8794] focus:border-[#2557A7] focus:outline-none dark:border-[#263140] dark:bg-[#151B24] dark:text-[#F0F3F6]"
                  />
                </div>
              </div>
            </div>

            {loading && (
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="h-80 animate-pulse rounded-2xl bg-[#E4E9F1] lg:col-span-7 dark:bg-[#16202F]" />
                <div className="space-y-4 lg:col-span-5">
                  <div className="h-24 animate-pulse rounded-2xl bg-[#E8EAE4] dark:bg-[#19202B]" />
                  <div className="h-24 animate-pulse rounded-2xl bg-[#E8EAE4] dark:bg-[#19202B]" />
                  <div className="h-24 animate-pulse rounded-2xl bg-[#E8EAE4] dark:bg-[#19202B]" />
                </div>
              </div>
            )}

            {!loading && articles.length === 0 && loadError && (
              <div className="rounded-2xl border border-[#E2E5DE] bg-white px-6 py-12 text-center dark:border-[#242E3B] dark:bg-[#151B24]">
                <h2 className="font-editorial text-xl font-semibold text-[#14171A] dark:text-[#F0F3F6]">
                  Unable to reach jw.org newsroom
                </h2>
                <p className="mt-2 text-sm text-[#52606D] dark:text-[#9CA3AF]">
                  {loadError}
                </p>
                <button
                  type="button"
                  onClick={handleCheckNow}
                  className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2557A7] px-5 py-2 text-sm font-medium text-white hover:bg-[#1E478A]"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>Try Again</span>
                </button>
              </div>
            )}

            {!loading &&
              filteredArticles.length === 0 &&
              (articles.length > 0 || selectedFilter === 'Saved') && (
                <div className="rounded-2xl border border-[#E2E5DE] bg-white px-6 py-12 text-center dark:border-[#242E3B] dark:bg-[#151B24]">
                  <p className="text-sm text-[#52606D] dark:text-[#9CA3AF]">
                    {selectedFilter === 'Saved'
                      ? 'No saved articles yet. Tap the bookmark icon on any release to keep it here for offline reading.'
                      : 'No newsroom articles match your current filter.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFilter('All');
                      setSearchQuery('');
                    }}
                    className="mt-4 min-h-[40px] rounded-lg bg-[#EDF3FC] px-4 py-2 text-sm font-semibold text-[#2557A7] hover:bg-[#DFEAF9] dark:bg-[#132136] dark:text-[#6DA3F5]"
                  >
                    Show All News
                  </button>
                </div>
              )}

            {!loading && leadArticle && (
              <div className="space-y-10">
                <div className="grid gap-6 lg:grid-cols-12 lg:items-stretch">
                  <article className="group flex flex-col overflow-hidden rounded-2xl border border-[#E2E5DE] bg-white transition-colors hover:border-[#CFE0F8] lg:col-span-7 dark:border-[#242E3B] dark:bg-[#151B24] dark:hover:border-[#243C5E]">
                    <button
                      type="button"
                      onClick={() => handleOpenArticle(leadArticle)}
                      className="flex flex-1 flex-col text-left"
                    >
                      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#E6EDF7] dark:bg-[#1A2535]">
                        <NewsImage
                          imageUrl={leadArticle.imageUrl}
                          thumbnailUrl={leadArticle.thumbnailUrl}
                          alt={leadArticle.title}
                          region={leadArticle.region}
                          className="h-full w-full transition-transform duration-300 group-hover:scale-[1.02]"
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/35 to-transparent" />
                      </div>
                      <div className="flex flex-1 flex-col p-5 sm:p-6">
                        <p className="text-xs text-[#52606D] dark:text-[#9CA3AF]">
                          <span className="font-semibold text-[#2557A7] dark:text-[#6DA3F5]">
                            {leadArticle.region}
                          </span>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span
                            className={`font-medium ${getNewsCategoryAccent(leadArticle.category)}`}
                          >
                            {leadArticle.category}
                          </span>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span className="tabular-nums">
                            {formatPublishedDate(leadArticle.publishedAt)}
                          </span>
                          {!seenIdSet.has(leadArticle.id) &&
                            seenIds.length > 0 && (
                              <>
                                <span className="mx-1.5" aria-hidden="true">
                                  ·
                                </span>
                                <span className="font-semibold text-[#B45309] dark:text-[#F6AD55]">
                                  New
                                </span>
                              </>
                            )}
                        </p>

                        <h1 className="mt-2.5 font-editorial text-2xl font-semibold leading-tight tracking-tight text-[#14171A] transition-colors group-hover:text-[#2557A7] sm:text-3xl dark:text-[#F0F3F6] dark:group-hover:text-[#6DA3F5]">
                          {leadArticle.title}
                        </h1>

                        {leadArticle.summary && (
                          <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-[#4B5563] sm:text-[15px] dark:text-[#B8C0CA]">
                            {leadArticle.summary}
                          </p>
                        )}
                      </div>
                    </button>
                  </article>

                  {secondaryArticles.length > 0 && (
                    <div className="flex flex-col gap-5 lg:col-span-5">
                      {secondaryArticles.map((article) => {
                        const saved = savedIdSet.has(article.id);
                        return (
                          <article
                            key={article.id}
                            className="group flex flex-1 flex-col overflow-hidden rounded-2xl border border-[#E2E5DE] bg-white transition-colors hover:border-[#CFE0F8] dark:border-[#242E3B] dark:bg-[#151B24] dark:hover:border-[#243C5E]"
                          >
                            <button
                              type="button"
                              onClick={() => handleOpenArticle(article)}
                              className="flex flex-1 gap-4 p-4 text-left sm:flex-col sm:p-5"
                            >
                              <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-[#E6EDF7] sm:h-40 sm:w-full dark:bg-[#1A2535]">
                                <NewsImage
                                  imageUrl={article.imageUrl}
                                  thumbnailUrl={article.thumbnailUrl}
                                  alt={article.title}
                                  region={article.region}
                                  className="h-full w-full transition-transform duration-300 group-hover:scale-[1.02]"
                                />
                              </div>
                              <div className="flex min-w-0 flex-1 flex-col justify-between">
                                <div>
                                  <p className="text-xs text-[#52606D] dark:text-[#9CA3AF]">
                                    <span className="font-medium text-[#2557A7] dark:text-[#6DA3F5]">
                                      {article.region}
                                    </span>
                                    <span className="mx-1.5" aria-hidden="true">
                                      ·
                                    </span>
                                    <span className="tabular-nums">
                                      {formatPublishedDate(article.publishedAt)}
                                    </span>
                                  </p>
                                  <h2 className="mt-1.5 font-editorial text-lg font-semibold leading-snug text-[#14171A] transition-colors group-hover:text-[#2557A7] line-clamp-3 dark:text-[#F0F3F6] dark:group-hover:text-[#6DA3F5]">
                                    {article.title}
                                  </h2>
                                </div>
                                <div className="mt-2 flex items-center justify-between">
                                  <span
                                    className={`text-xs font-medium ${getNewsCategoryAccent(article.category)}`}
                                  >
                                    {article.category}
                                  </span>
                                  {saved && (
                                    <span className="text-xs font-medium text-[#2557A7] dark:text-[#6DA3F5]">
                                      Saved
                                    </span>
                                  )}
                                </div>
                              </div>
                            </button>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>

                {archiveArticles.length > 0 && (
                  <section>
                    <div className="mb-3 flex items-baseline justify-between gap-4 border-b border-[#DCE0D8] pb-2.5 dark:border-[#242E3B]">
                      <h2 className="font-editorial text-xl font-semibold text-[#14171A] dark:text-[#F0F3F6]">
                        Recent Releases
                      </h2>
                      <span className="text-xs text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
                        {archiveArticles.length} more
                      </span>
                    </div>

                    <div className="divide-y divide-[#E2E5DE] dark:divide-[#212A36]">
                      {archiveArticles.map((article) => {
                        const saved = savedIdSet.has(article.id);
                        const isNew =
                          !seenIdSet.has(article.id) && seenIds.length > 0;
                        return (
                          <div
                            key={article.id}
                            className="flex items-start justify-between gap-4 py-4"
                          >
                            <button
                              type="button"
                              onClick={() => handleOpenArticle(article)}
                              className="group flex min-w-0 flex-1 items-start gap-4 text-left"
                            >
                              <div className="h-[72px] w-[72px] shrink-0 overflow-hidden rounded-xl bg-[#E6EDF7] sm:h-20 sm:w-28 dark:bg-[#1A2535]">
                                <NewsImage
                                  imageUrl={article.imageUrl}
                                  thumbnailUrl={article.thumbnailUrl}
                                  alt={article.title}
                                  region={article.region}
                                  preferThumbnail
                                  className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-xs text-[#52606D] dark:text-[#9CA3AF]">
                                  <span className="font-medium text-[#2557A7] dark:text-[#6DA3F5]">
                                    {article.region}
                                  </span>
                                  <span className="mx-1.5" aria-hidden="true">
                                    ·
                                  </span>
                                  <span
                                    className={`font-medium ${getNewsCategoryAccent(article.category)}`}
                                  >
                                    {article.category}
                                  </span>
                                  <span className="mx-1.5" aria-hidden="true">
                                    ·
                                  </span>
                                  <span className="tabular-nums">
                                    {formatPublishedDate(article.publishedAt)}
                                  </span>
                                  {isNew && (
                                    <>
                                      <span className="mx-1.5" aria-hidden="true">
                                        ·
                                      </span>
                                      <span className="font-semibold text-[#B45309] dark:text-[#F6AD55]">
                                        New
                                      </span>
                                    </>
                                  )}
                                </p>
                                <h3 className="mt-1 text-[15px] font-semibold leading-snug text-[#14171A] transition-colors group-hover:text-[#2557A7] sm:text-base line-clamp-2 dark:text-[#F0F3F6] dark:group-hover:text-[#6DA3F5]">
                                  {article.title}
                                </h3>
                                {article.summary && (
                                  <p className="mt-1 hidden text-sm text-[#52606D] sm:line-clamp-1 dark:text-[#9CA3AF]">
                                    {article.summary}
                                  </p>
                                )}
                              </div>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleSave(article)}
                              aria-label={
                                saved ? 'Remove saved article' : 'Save article'
                              }
                              className={`flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg transition-colors ${
                                saved
                                  ? 'text-[#2557A7] dark:text-[#6DA3F5]'
                                  : 'text-[#6B7280] hover:bg-[#EDF3FC] dark:text-[#9CA3AF] dark:hover:bg-[#132136]'
                              }`}
                            >
                              <Bookmark
                                className="h-[18px] w-[18px]"
                                fill={saved ? 'currentColor' : 'none'}
                                strokeWidth={1.8}
                              />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
              </div>
            )}
          </div>
        )}

        {/* WEEKLY MEETING TAB (Teal + Amber) */}
        {activeTab === 'meeting' && (
          <Suspense fallback={<ViewSkeleton />}>
            <WeeklyMeetingView
              onOpenWolUrl={handleOpenWolUrl}
              onOpenLookup={handleOpenLookup}
              onOpenFootnote={handleOpenFootnote}
              onOpenTranscript={setTranscriptTarget}
            />
          </Suspense>
        )}

        {/* EXPLORE TAB: BIBLE Q&A & FEATURED VIDEOS (Indigo) */}
        {activeTab === 'bible-qa' && (
          <Suspense fallback={<ViewSkeleton />}>
            <BibleQuestionsView
              onOpenWolUrl={handleOpenWolUrl}
              onOpenLookup={handleOpenLookup}
              onOpenTranscript={setTranscriptTarget}
            />
          </Suspense>
        )}

        {/* RESEARCH TAB: BELIEFS CLARIFIED & QUESTIONS FROM READERS (Burgundy) */}
        {activeTab === 'research' && (
          <Suspense fallback={<ViewSkeleton />}>
            <ResearchView
              onOpenWolUrl={handleOpenWolUrl}
              onOpenLookup={handleOpenLookup}
            />
          </Suspense>
        )}

        {/* ALERTS & SETTINGS TAB (Crimson) */}
        {activeTab === 'alerts' && (
          <Suspense fallback={<ViewSkeleton />}>
            <div className="space-y-6">
              <div className="mx-auto max-w-4xl">
                <div
                  className="inline-grid grid-cols-2 gap-1 rounded-xl border border-[#F2C7CE] bg-[#FEF2F4] p-1 dark:border-[#4D232B] dark:bg-[#241317]"
                  role="tablist"
                  aria-label="Alerts and settings"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={alertsSubTab === 'alerts'}
                    onClick={() => setAlertsSubTab('alerts')}
                    className={`min-h-[40px] rounded-lg px-4 text-sm font-semibold transition-colors whitespace-nowrap ${
                      alertsSubTab === 'alerts'
                        ? 'bg-[#BE123C] text-white shadow-sm dark:bg-[#D12C54]'
                        : 'text-[#881337] hover:bg-white/60 dark:text-[#F4A0B0] dark:hover:bg-[#331B20]'
                    }`}
                  >
                    Push Alerts
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={alertsSubTab === 'settings'}
                    onClick={() => setAlertsSubTab('settings')}
                    className={`min-h-[40px] rounded-lg px-4 text-sm font-semibold transition-colors whitespace-nowrap ${
                      alertsSubTab === 'settings'
                        ? 'bg-[#BE123C] text-white shadow-sm dark:bg-[#D12C54]'
                        : 'text-[#881337] hover:bg-white/60 dark:text-[#F4A0B0] dark:hover:bg-[#331B20]'
                    }`}
                  >
                    App Settings
                  </button>
                </div>
              </div>

              {alertsSubTab === 'alerts' ? (
                <AlertsView
                  permission={push.permission}
                  isSubscribed={push.isSubscribed}
                  inAppAlertsEnabled={push.inAppAlertsEnabled}
                  categories={push.categories}
                  pollIntervalMinutes={pollIntervalMinutes}
                  lastCheckedAt={lastCheckedAt}
                  subscriberCount={subscriberCount}
                  alertHistory={alertHistory}
                  busy={push.busy}
                  checking={checking}
                  feedback={push.feedback}
                  onEnablePush={push.enablePush}
                  onDisablePush={push.disablePush}
                  onSendTest={handleSendTest}
                  onToggleCategory={handleToggleCategory}
                  onChangeInterval={handleChangeInterval}
                  onToggleInAppAlerts={push.toggleInAppAlerts}
                  onCheckNow={handleCheckNow}
                  onSelectArticleById={handleSelectArticleById}
                />
              ) : (
                <SettingsView
                  theme={theme}
                  onChangeTheme={setTheme}
                  cachedArticleCount={articles.length}
                  savedCount={savedArticles.length}
                  feedSource={feedSource}
                  onClearCache={handleClearCache}
                />
              )}
            </div>
          </Suspense>
        )}
      </main>

      {/* Mobile Fixed Bottom Tab Bar — 5 balanced, color-coded thumb-zone tabs */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E2E5DE] bg-white/94 backdrop-blur-md pb-safe md:hidden dark:border-[#212A36] dark:bg-[#11161F]/94"
      >
        <div className="grid h-[62px] grid-cols-5 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative flex min-h-[48px] flex-col items-center justify-center gap-1 transition-colors ${
                  active
                    ? item.activeText
                    : 'text-[#6B7280] dark:text-[#9CA3AF]'
                }`}
              >
                <Icon
                  className="h-[22px] w-[22px]"
                  strokeWidth={active ? 2.25 : 1.75}
                />
                <span className="text-[10.5px] font-semibold leading-none tracking-tight">
                  {item.label}
                </span>
                {active && (
                  <span
                    className={`mt-0.5 h-1 w-4 rounded-full ${item.activeDot}`}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* In-App Alert Toast */}
      {toast && (
        <div
          className="fixed inset-x-4 bottom-20 z-50 mx-auto max-w-md rounded-2xl border border-[#CFE0F8] bg-white p-4 shadow-xl md:bottom-6 md:left-auto md:right-6 dark:border-[#243C5E] dark:bg-[#17202D] animate-slide-up"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#2557A7] text-white">
              <Bell className="h-4 w-4" strokeWidth={2} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#2557A7] dark:text-[#6DA3F5]">
                {toast.title}
              </p>
              <button
                type="button"
                onClick={() => {
                  if (toast.articleId) {
                    handleSelectArticleById(toast.articleId);
                  }
                  setToast(null);
                }}
                className="mt-0.5 text-left text-sm font-medium leading-snug text-[#14171A] line-clamp-2 hover:underline dark:text-[#F0F3F6]"
              >
                {toast.body}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F2] dark:text-[#9CA3AF] dark:hover:bg-[#242D38]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Lazy-loaded Modals */}
      <Suspense fallback={null}>
        {selectedArticle && (
          <ArticleReader
            article={selectedArticle}
            isSaved={savedIdSet.has(selectedArticle.id)}
            onToggleSave={handleToggleSave}
            onOpenLookup={handleOpenLookup}
            onClose={() => setSelectedArticle(null)}
          />
        )}

        {wolModalTarget && (
          <WolReaderModal
            target={wolModalTarget}
            onNavigate={setWolModalTarget}
            onClose={() => setWolModalTarget(null)}
          />
        )}

        {transcriptTarget && (
          <VideoTranscriptModal
            target={transcriptTarget}
            onClose={() => setTranscriptTarget(null)}
            onOpenLookup={handleOpenLookup}
          />
        )}
      </Suspense>
    </div>
  );
}
