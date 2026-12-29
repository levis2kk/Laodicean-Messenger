import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import zlib from 'zlib';
import * as webpush from 'web-push';
import {
  JW_NEWS_RSS_URL,
  fetchJwArticleDetail,
  fetchJwNewsroomFeed,
  isAllowedJwArticleUrl,
  isAllowedJwImageUrl,
  type NewsArticle,
  type NewsCategory,
} from './server/rss.ts';
import {
  isValidPushEndpoint,
  loadTrackerState,
  saveTrackerState,
  type AlertLogEntry,
  type PollIntervalMinutes,
  type PushSubscriptionRecord,
} from './server/store.ts';
import {
  buildWolLookupUrl,
  fetchBeliefsClarified,
  fetchDailyText,
  fetchQuestionsFromReaders,
  fetchWeeklyMeeting,
  fetchWolArticleDetail,
  isAllowedWolUrl,
  type BeliefsResponse,
  type DailyTextData,
  type ReaderQuestionsResponse,
  type WeeklyMeetingData,
  type WolArticleDetail,
} from './server/wol.ts';
import {
  askMeetingResearchQuestion,
  generateChairmanScript,
  generateDailyTextConductorOutline,
  generateMeetingAiGuide,
  summarizeWolEntry,
} from './server/ai.ts';
import {
  fetchBibleQuestionDetail,
  fetchBibleQuestions,
  fetchCategoryVideos,
  fetchFeaturedVideos,
  isAllowedBqaUrl,
  isAllowedJwVideoPageUrl,
  resolveVideoTranscript,
} from './server/jw.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ALL_CATEGORIES: NewsCategory[] = [
  'Legal & Rights',
  'Governing Body',
  'Disaster Relief',
  'Ministry & Events',
  'Newsroom',
];

const ALLOWED_INTERVALS: PollIntervalMinutes[] = [5, 15, 30, 60];

// Load VAPID keys from environment, falling back to ephemeral in-memory keys in preview
const envPublic = process.env.VAPID_PUBLIC_KEY?.trim();
const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim();
const envSubject =
  process.env.VAPID_SUBJECT?.trim() || 'mailto:alerts@example.com';

const vapidKeys =
  envPublic && envPrivate
    ? { publicKey: envPublic, privateKey: envPrivate }
    : webpush.generateVAPIDKeys();

webpush.setVapidDetails(envSubject, vapidKeys.publicKey, vapidKeys.privateKey);

const state = loadTrackerState();
const articleDetailCache = new Map<
  string,
  { fetchedAt: number; data: Awaited<ReturnType<typeof fetchJwArticleDetail>> }
>();
const DETAIL_CACHE_TTL_MS = 1000 * 60 * 30;

let pollTimer: NodeJS.Timeout | null = null;
let checkInFlight: Promise<{
  checkedAt: string;
  total: number;
  newArticles: NewsArticle[];
  articles: NewsArticle[];
  feedSource: string;
  notificationsSent: number;
}> | null = null;

function sanitizeCategories(input: unknown): NewsCategory[] {
  if (!Array.isArray(input)) return [...ALL_CATEGORIES];
  const valid = input.filter(
    (item): item is NewsCategory =>
      typeof item === 'string' &&
      ALL_CATEGORIES.includes(item as NewsCategory),
  );
  return valid.length > 0 ? Array.from(new Set(valid)) : [...ALL_CATEGORIES];
}

async function sendWebPushBatch(
  subscriptions: PushSubscriptionRecord[],
  payload: {
    title: string;
    body: string;
    url: string;
    articleId: string;
    category: string;
    imageUrl?: string | null;
  },
): Promise<number> {
  if (subscriptions.length === 0) return 0;

  const message = JSON.stringify(payload);
  let sentCount = 0;
  const expiredEndpoints = new Set<string>();

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            expirationTime: sub.expirationTime,
            keys: sub.keys,
          },
          message,
          { TTL: 60 * 60 * 12 },
        );
        sentCount += 1;
      } catch (err: unknown) {
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          expiredEndpoints.add(sub.endpoint);
        } else {
          console.error('Web Push delivery error:', statusCode || 'unknown');
        }
      }
    }),
  );

  if (expiredEndpoints.size > 0) {
    state.subscriptions = state.subscriptions.filter(
      (s) => !expiredEndpoints.has(s.endpoint),
    );
    saveTrackerState(state);
  }

  return sentCount;
}

async function runNewsroomCheck(
  source: 'rss-poll' | 'manual-check',
): Promise<{
  checkedAt: string;
  total: number;
  newArticles: NewsArticle[];
  articles: NewsArticle[];
  feedSource: string;
  notificationsSent: number;
}> {
  if (checkInFlight) {
    return checkInFlight;
  }

  checkInFlight = (async () => {
    try {
      const feed = await fetchJwNewsroomFeed();
      const isInitialSeed = state.knownArticleIds.length === 0;
      const knownSet = new Set(state.knownArticleIds);

      const newlyPublished = isInitialSeed
        ? []
        : feed.articles.filter((article) => !knownSet.has(article.id));

      for (const article of feed.articles) {
        knownSet.add(article.id);
      }

      state.knownArticleIds = Array.from(knownSet).slice(-500);
      state.cachedArticles = feed.articles;
      state.lastCheckedAt = feed.fetchedAt;
      state.lastError = null;

      let notificationsSent = 0;

      if (newlyPublished.length > 0) {
        for (const article of newlyPublished) {
          const eligibleSubs = state.subscriptions.filter((sub) =>
            sub.categories.includes(article.category),
          );
          const sent = await sendWebPushBatch(eligibleSubs, {
            title: `New on jw.org · ${article.region}`,
            body: article.title,
            url: `/?article=${encodeURIComponent(article.id)}`,
            articleId: article.id,
            category: article.category,
            imageUrl: article.imageUrl,
          });
          notificationsSent += sent;

          const entry: AlertLogEntry = {
            id: `${article.id}-${Date.now()}`,
            articleId: article.id,
            title: article.title,
            region: article.region,
            category: article.category,
            link: article.link,
            detectedAt: feed.fetchedAt,
            notifiedCount: sent,
            source,
          };
          state.alertHistory = [entry, ...state.alertHistory].slice(0, 50);
        }
      } else if (isInitialSeed && feed.articles.length > 0 && state.alertHistory.length === 0) {
        const latest = feed.articles[0];
        state.alertHistory = [
          {
            id: `seed-${latest.id}`,
            articleId: latest.id,
            title: latest.title,
            region: latest.region,
            category: latest.category,
            link: latest.link,
            detectedAt: latest.publishedAt,
            notifiedCount: 0,
            source: 'rss-poll',
          },
        ];
      }

      saveTrackerState(state);

      return {
        checkedAt: feed.fetchedAt,
        total: feed.articles.length,
        newArticles: newlyPublished,
        articles: feed.articles,
        feedSource: feed.feedUrl,
        notificationsSent,
      };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to reach jw.org RSS feed.';
      state.lastError = message;
      saveTrackerState(state);
      throw err;
    } finally {
      checkInFlight = null;
    }
  })();

  return checkInFlight;
}

function schedulePoller(): void {
  if (pollTimer) {
    clearInterval(pollTimer);
  }
  const intervalMs = state.pollIntervalMinutes * 60 * 1000;
  pollTimer = setInterval(() => {
    runNewsroomCheck('rss-poll').catch((err) => {
      console.error('Scheduled RSS poll failed:', err instanceof Error ? err.message : err);
    });
  }, intervalMs);
}

// In-flight promise deduplication for upstream scrapes so concurrent taps share one request
const inFlightTasks = new Map<string, Promise<unknown>>();
function dedupInFlight<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inFlightTasks.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const promise = fn().finally(() => {
    inFlightTasks.delete(key);
  });
  inFlightTasks.set(key, promise);
  return promise;
}

const app = express();
app.use(express.json({ limit: '64kb' }));

// Security headers + lightweight gzip compression for API JSON responses > 1KB
app.use('/api', (req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  const canGzip =
    req.method === 'GET' &&
    req.path !== '/image-proxy' &&
    /\bgzip\b/i.test(acceptEncoding);

  if (!canGzip) {
    next();
    return;
  }

  const originalJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    try {
      const payload = Buffer.from(JSON.stringify(body), 'utf8');
      if (payload.length < 1024 || res.headersSent) {
        return originalJson(body);
      }
      const compressed = zlib.gzipSync(payload, { level: 6 });
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Length', String(compressed.length));
      res.end(compressed);
      return res;
    } catch {
      return originalJson(body);
    }
  }) as typeof res.json;

  next();
});

// GET /api/news — Return latest cached articles (fetching live on cold start)
app.get('/api/news', async (_req: Request, res: Response) => {
  try {
    if (state.cachedArticles.length === 0) {
      await runNewsroomCheck('rss-poll');
    }
    res.json({
      feedSource: JW_NEWS_RSS_URL,
      lastCheckedAt: state.lastCheckedAt,
      lastError: state.lastError,
      pollIntervalMinutes: state.pollIntervalMinutes,
      subscriberCount: state.subscriptions.length,
      articles: state.cachedArticles,
      alertHistory: state.alertHistory,
    });
  } catch (err) {
    res.status(502).json({
      error:
        err instanceof Error
          ? err.message
          : 'Failed to load jw.org newsroom feed.',
      articles: state.cachedArticles,
      lastCheckedAt: state.lastCheckedAt,
      feedSource: JW_NEWS_RSS_URL,
    });
  }
});

// POST /api/news/check — Trigger an immediate RSS check & dispatch push alerts for new releases
app.post('/api/news/check', async (_req: Request, res: Response) => {
  try {
    const result = await runNewsroomCheck('manual-check');
    res.json({
      ...result,
      pollIntervalMinutes: state.pollIntervalMinutes,
      subscriberCount: state.subscriptions.length,
      alertHistory: state.alertHistory,
    });
  } catch (err) {
    res.status(502).json({
      error:
        err instanceof Error
          ? err.message
          : 'Failed to refresh jw.org newsroom feed.',
      lastCheckedAt: state.lastCheckedAt,
      articles: state.cachedArticles,
    });
  }
});

// GET /api/news/article?url=... — Safe server-side reader extraction strictly for jw.org newsroom URLs
app.get('/api/news/article', async (req: Request, res: Response) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!isAllowedJwArticleUrl(rawUrl)) {
    res.status(400).json({ error: 'Invalid or unsupported article URL.' });
    return;
  }

  const cached = articleDetailCache.get(rawUrl);
  if (cached && Date.now() - cached.fetchedAt < DETAIL_CACHE_TTL_MS) {
    res.json(cached.data);
    return;
  }

  try {
    const detail = await fetchJwArticleDetail(rawUrl);
    articleDetailCache.set(rawUrl, { fetchedAt: Date.now(), data: detail });
    res.json(detail);
  } catch (err) {
    res.status(502).json({
      error:
        err instanceof Error ? err.message : 'Unable to load article preview.',
    });
  }
});

// GET /api/image-proxy?url=... — Safe proxy strictly for cms-imgp.jw-cdn.org images for offline caching
app.get('/api/image-proxy', async (req: Request, res: Response) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!isAllowedJwImageUrl(rawUrl)) {
    res.status(400).end();
    return;
  }

  try {
    const upstream = await fetch(rawUrl, { method: 'GET' });
    if (!upstream.ok) {
      res.status(upstream.status).end();
      return;
    }
    const contentType = upstream.headers.get('content-type') || '';
    if (!contentType.startsWith('image/')) {
      res.status(415).end();
      return;
    }
    const buffer = Buffer.from(await upstream.arrayBuffer());
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(buffer);
  } catch {
    res.status(502).end();
  }
});

// GET /api/push/vapid-public-key — Public key only
app.get('/api/push/vapid-public-key', (_req: Request, res: Response) => {
  res.json({
    publicKey: vapidKeys.publicKey,
    usingPersistentKeys: Boolean(envPublic && envPrivate),
  });
});

// POST /api/push/subscribe — Register a Web Push subscription
app.post('/api/push/subscribe', (req: Request, res: Response) => {
  const body = req.body as {
    subscription?: {
      endpoint?: unknown;
      expirationTime?: unknown;
      keys?: { p256dh?: unknown; auth?: unknown };
    };
    categories?: unknown;
  };

  const sub = body?.subscription;
  const endpoint = typeof sub?.endpoint === 'string' ? sub.endpoint.trim() : '';
  const p256dh = typeof sub?.keys?.p256dh === 'string' ? sub.keys.p256dh.trim() : '';
  const auth = typeof sub?.keys?.auth === 'string' ? sub.keys.auth.trim() : '';

  if (!isValidPushEndpoint(endpoint) || p256dh.length < 20 || auth.length < 10) {
    res.status(400).json({ error: 'Invalid push subscription payload.' });
    return;
  }

  const now = new Date().toISOString();
  const categories = sanitizeCategories(body.categories);
  const expirationTime =
    typeof sub?.expirationTime === 'number' ? sub.expirationTime : null;

  const existingIdx = state.subscriptions.findIndex(
    (item) => item.endpoint === endpoint,
  );
  const record: PushSubscriptionRecord = {
    endpoint,
    expirationTime,
    keys: { p256dh, auth },
    categories,
    createdAt: existingIdx >= 0 ? state.subscriptions[existingIdx].createdAt : now,
    updatedAt: now,
  };

  if (existingIdx >= 0) {
    state.subscriptions[existingIdx] = record;
  } else {
    state.subscriptions.push(record);
  }
  saveTrackerState(state);

  res.status(201).json({
    subscribed: true,
    categories,
    subscriberCount: state.subscriptions.length,
  });
});

// POST /api/push/unsubscribe — Remove a Web Push subscription
app.post('/api/push/unsubscribe', (req: Request, res: Response) => {
  const body = req.body as { endpoint?: unknown };
  const endpoint = typeof body?.endpoint === 'string' ? body.endpoint.trim() : '';
  if (!endpoint) {
    res.status(400).json({ error: 'Endpoint is required.' });
    return;
  }
  const before = state.subscriptions.length;
  state.subscriptions = state.subscriptions.filter(
    (item) => item.endpoint !== endpoint,
  );
  if (state.subscriptions.length !== before) {
    saveTrackerState(state);
  }
  res.json({
    subscribed: false,
    subscriberCount: state.subscriptions.length,
  });
});

// PATCH /api/push/preferences — Update topic filter and/or server polling interval
app.patch('/api/push/preferences', (req: Request, res: Response) => {
  const body = req.body as {
    endpoint?: unknown;
    categories?: unknown;
    pollIntervalMinutes?: unknown;
  };

  let updatedInterval = state.pollIntervalMinutes;
  if (typeof body.pollIntervalMinutes === 'number') {
    if (ALLOWED_INTERVALS.includes(body.pollIntervalMinutes as PollIntervalMinutes)) {
      updatedInterval = body.pollIntervalMinutes as PollIntervalMinutes;
      state.pollIntervalMinutes = updatedInterval;
      schedulePoller();
    } else {
      res.status(400).json({ error: 'Unsupported polling interval.' });
      return;
    }
  }

  let updatedCategories: NewsCategory[] | null = null;
  if (typeof body.endpoint === 'string' && body.endpoint.trim()) {
    const sub = state.subscriptions.find(
      (item) => item.endpoint === body.endpoint,
    );
    if (sub && body.categories !== undefined) {
      sub.categories = sanitizeCategories(body.categories);
      sub.updatedAt = new Date().toISOString();
      updatedCategories = sub.categories;
    }
  }

  saveTrackerState(state);
  res.json({
    pollIntervalMinutes: updatedInterval,
    categories: updatedCategories,
    subscriberCount: state.subscriptions.length,
  });
});

// POST /api/push/test — Dispatch a real test push notification using the latest article
app.post('/api/push/test', async (req: Request, res: Response) => {
  const body = req.body as { endpoint?: unknown };
  const targetEndpoint =
    typeof body?.endpoint === 'string' ? body.endpoint.trim() : '';

  const latestArticle = state.cachedArticles[0];
  const payload = {
    title: latestArticle
      ? `Test Alert · ${latestArticle.region}`
      : 'JW Newsroom Tracker',
    body: latestArticle
      ? latestArticle.title
      : 'Push alerts are connected and monitoring jw.org/en/news.',
    url: latestArticle
      ? `/?article=${encodeURIComponent(latestArticle.id)}`
      : '/',
    articleId: latestArticle?.id || 'test-alert',
    category: latestArticle?.category || 'Newsroom',
    imageUrl: latestArticle?.imageUrl || null,
  };

  const targetSubs = targetEndpoint
    ? state.subscriptions.filter((sub) => sub.endpoint === targetEndpoint)
    : state.subscriptions;

  const sentCount = await sendWebPushBatch(targetSubs, payload);

  const testEntry: AlertLogEntry = {
    id: `test-${Date.now()}`,
    articleId: payload.articleId,
    title: payload.body,
    region: latestArticle?.region || 'Global',
    category: (latestArticle?.category || 'Newsroom') as NewsCategory,
    link: latestArticle?.link || 'https://www.jw.org/en/news/',
    detectedAt: new Date().toISOString(),
    notifiedCount: sentCount,
    source: 'test',
  };
  state.alertHistory = [testEntry, ...state.alertHistory].slice(0, 50);
  saveTrackerState(state);

  res.json({
    delivered: sentCount,
    preview: payload,
    alertHistory: state.alertHistory,
  });
});

// GET /api/tracker/status — Aggregate status only (never exposes endpoints)
app.get('/api/tracker/status', (_req: Request, res: Response) => {
  res.json({
    feedSource: JW_NEWS_RSS_URL,
    lastCheckedAt: state.lastCheckedAt,
    lastError: state.lastError,
    pollIntervalMinutes: state.pollIntervalMinutes,
    subscriberCount: state.subscriptions.length,
    trackedCount: state.knownArticleIds.length,
    usingPersistentVapidKeys: Boolean(envPublic && envPrivate),
  });
});

// Cached WOL data stores (in-memory with generous TTL)
const WOL_CACHE_TTL_MS = 1000 * 60 * 60 * 3;
const meetingCache = new Map<number, { fetchedAt: number; data: WeeklyMeetingData }>();
const dailyTextCache = new Map<string, { fetchedAt: number; data: DailyTextData }>();
const beliefsCache = new Map<string, { fetchedAt: number; data: BeliefsResponse }>();
let questionsCache: { fetchedAt: number; data: ReaderQuestionsResponse } | null = null;
const wolArticleCache = new Map<string, { fetchedAt: number; data: WolArticleDetail }>();

// GET /api/meetings?weekOffset=0 — Live Weekly Meeting (Midweek + Watchtower Study)
app.get('/api/meetings', async (req: Request, res: Response) => {
  const rawOffset = Number(req.query.weekOffset ?? 0);
  const weekOffset = Number.isFinite(rawOffset)
    ? Math.max(-4, Math.min(8, Math.trunc(rawOffset)))
    : 0;

  res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=3600');
  const cached = meetingCache.get(weekOffset);
  if (cached && Date.now() - cached.fetchedAt < WOL_CACHE_TTL_MS) {
    res.json(cached.data);
    return;
  }

  try {
    const data = await dedupInFlight(`meeting:${weekOffset}`, async () => {
      const fresh = await fetchWeeklyMeeting(weekOffset);
      meetingCache.set(weekOffset, { fetchedAt: Date.now(), data: fresh });
      return fresh;
    });
    res.json(data);
  } catch (err) {
    res.status(502).json({
      error:
        err instanceof Error
          ? err.message
          : 'Unable to load weekly meeting schedule from wol.jw.org.',
    });
  }
});

// POST /api/meetings/ai-guide — Answer all questions and prepare research highlights via Gemini
app.post('/api/meetings/ai-guide', async (req: Request, res: Response) => {
  const body = req.body as {
    weekOffset?: unknown;
    part?: unknown;
    forceRefresh?: unknown;
  };
  const rawOffset = Number(body?.weekOffset ?? 0);
  const weekOffset = Number.isFinite(rawOffset)
    ? Math.max(-4, Math.min(8, Math.trunc(rawOffset)))
    : 0;
  const part: 'watchtower' | 'midweek' | 'cbs' =
    body?.part === 'midweek'
      ? 'midweek'
      : body?.part === 'cbs'
        ? 'cbs'
        : 'watchtower';
  const forceRefresh = body?.forceRefresh === true;

  try {
    let meeting = meetingCache.get(weekOffset)?.data;
    if (!meeting) {
      meeting = await fetchWeeklyMeeting(weekOffset);
      meetingCache.set(weekOffset, { fetchedAt: Date.now(), data: meeting });
    }

    let citedExcerpts: { title: string; publication: string; url: string; text: string }[] = [];
    if (part === 'cbs' && meeting.midweek?.bibleStudy) {
      const uniqueCitedUrls = Array.from(
        new Set(
          meeting.midweek.bibleStudy.questions
            .flatMap((q) => q.citedUrls ?? [])
            .filter((u) => isAllowedWolUrl(u)),
        ),
      ).slice(0, 6);

      if (uniqueCitedUrls.length > 0) {
        const settled = await Promise.allSettled(
          uniqueCitedUrls.map(async (url) => {
            const cached = wolArticleCache.get(url);
            let detail: WolArticleDetail;
            if (cached && Date.now() - cached.fetchedAt < DETAIL_CACHE_TTL_MS) {
              detail = cached.data;
            } else {
              detail = await fetchWolArticleDetail(url);
              wolArticleCache.set(url, { fetchedAt: Date.now(), data: detail });
            }
            return {
              title: detail.title,
              publication: detail.publication,
              url: detail.url,
              text: detail.paragraphs.map((p) => p.text).join('\n\n').slice(0, 1800),
            };
          }),
        );
        citedExcerpts = settled
          .filter(
            (r): r is PromiseFulfilledResult<{ title: string; publication: string; url: string; text: string }> =>
              r.status === 'fulfilled' && r.value.text.trim().length > 0,
          )
          .map((r) => r.value);
      }
    }

    const guide = await generateMeetingAiGuide(
      meeting,
      part,
      forceRefresh,
      citedExcerpts,
    );
    res.json(guide);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to generate AI study guide.';
    const status = /GEMINI_API_KEY/i.test(message) ? 503 : 502;
    res.status(status).json({ error: message });
  }
});

// POST /api/meetings/ai-ask — Follow-up research question grounded in this week's meeting
app.post('/api/meetings/ai-ask', async (req: Request, res: Response) => {
  const body = req.body as {
    weekOffset?: unknown;
    part?: unknown;
    question?: unknown;
  };
  const rawOffset = Number(body?.weekOffset ?? 0);
  const weekOffset = Number.isFinite(rawOffset)
    ? Math.max(-4, Math.min(8, Math.trunc(rawOffset)))
    : 0;
  const part: 'watchtower' | 'midweek' | 'cbs' =
    body?.part === 'midweek'
      ? 'midweek'
      : body?.part === 'cbs'
        ? 'cbs'
        : 'watchtower';
  const question = typeof body?.question === 'string' ? body.question.trim() : '';
  if (!question) {
    res.status(400).json({ error: 'Please enter a question to research.' });
    return;
  }

  try {
    let meeting = meetingCache.get(weekOffset)?.data;
    if (!meeting) {
      meeting = await fetchWeeklyMeeting(weekOffset);
      meetingCache.set(weekOffset, { fetchedAt: Date.now(), data: meeting });
    }
    const answer = await askMeetingResearchQuestion(meeting, part, question);
    res.json({ question, answer, answeredAt: new Date().toISOString() });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to answer your question.';
    const status = /GEMINI_API_KEY/i.test(message) ? 503 : 502;
    res.status(status).json({ error: message });
  }
});

// GET /api/beliefs?includeArchive=false — Pull all "Beliefs Clarified" from wol.jw.org Index
app.get('/api/beliefs', async (req: Request, res: Response) => {
  const includeArchive = req.query.includeArchive === 'true';
  const key = includeArchive ? 'full' : 'modern';

  res.setHeader('Cache-Control', 'public, max-age=600, stale-while-revalidate=7200');
  const cached = beliefsCache.get(key);
  if (cached && Date.now() - cached.fetchedAt < WOL_CACHE_TTL_MS) {
    res.json(cached.data);
    return;
  }

  try {
    const data = await dedupInFlight(`beliefs:${key}`, async () => {
      const fresh = await fetchBeliefsClarified(includeArchive);
      beliefsCache.set(key, { fetchedAt: Date.now(), data: fresh });
      return fresh;
    });
    res.json(data);
  } catch (err) {
    res.status(502).json({
      error:
        err instanceof Error
          ? err.message
          : 'Unable to load Beliefs Clarified index.',
    });
  }
});

// GET /api/questions — Pull all "Questions From Readers" from wol.jw.org Index
app.get('/api/questions', async (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'public, max-age=600, stale-while-revalidate=7200');
  if (questionsCache && Date.now() - questionsCache.fetchedAt < WOL_CACHE_TTL_MS) {
    res.json(questionsCache.data);
    return;
  }

  try {
    const data = await dedupInFlight('questions:all', async () => {
      const fresh = await fetchQuestionsFromReaders();
      questionsCache = { fetchedAt: Date.now(), data: fresh };
      return fresh;
    });
    res.json(data);
  } catch (err) {
    res.status(502).json({
      error:
        err instanceof Error
          ? err.message
          : 'Unable to load Questions From Readers index.',
    });
  }
});

// POST /api/meetings/ai-chairman — Generate tailored Midweek Meeting chairman's script
app.post('/api/meetings/ai-chairman', async (req: Request, res: Response) => {
  const body = req.body as {
    weekOffset?: unknown;
    forceRefresh?: unknown;
  };
  const rawOffset = Number(body?.weekOffset ?? 0);
  const weekOffset = Number.isFinite(rawOffset)
    ? Math.max(-4, Math.min(8, Math.trunc(rawOffset)))
    : 0;
  const forceRefresh = body?.forceRefresh === true;

  try {
    let meeting = meetingCache.get(weekOffset)?.data;
    if (!meeting) {
      meeting = await fetchWeeklyMeeting(weekOffset);
      meetingCache.set(weekOffset, { fetchedAt: Date.now(), data: meeting });
    }
    const script = await generateChairmanScript(meeting, forceRefresh);
    res.json(script);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to generate chairman script.';
    const status = /GEMINI_API_KEY/i.test(message) ? 503 : 502;
    res.status(status).json({ error: message });
  }
});

// GET /api/wol/lookup?q=... — Safe scripture or publication citation lookup via wol.jw.org/en/wol/l/
app.get('/api/wol/lookup', async (req: Request, res: Response) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!query || query.length > 120) {
    res.status(400).json({ error: 'A valid scripture or publication citation is required.' });
    return;
  }

  const lookupUrl = buildWolLookupUrl(query);
  const cached = wolArticleCache.get(lookupUrl);
  if (cached && Date.now() - cached.fetchedAt < DETAIL_CACHE_TTL_MS) {
    res.json(cached.data);
    return;
  }

  try {
    const detail = await fetchWolArticleDetail(lookupUrl);
    wolArticleCache.set(lookupUrl, { fetchedAt: Date.now(), data: detail });
    res.json(detail);
  } catch (err) {
    res.status(502).json({
      error:
        err instanceof Error
          ? err.message
          : 'Unable to resolve this reference on wol.jw.org.',
    });
  }
});

// GET /api/wol/article?url=... — Safe inline reader strictly for wol.jw.org URLs
app.get('/api/wol/article', async (req: Request, res: Response) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!isAllowedWolUrl(rawUrl)) {
    res.status(400).json({ error: 'Only official wol.jw.org URLs are supported.' });
    return;
  }

  const cached = wolArticleCache.get(rawUrl);
  if (cached && Date.now() - cached.fetchedAt < DETAIL_CACHE_TTL_MS) {
    res.json(cached.data);
    return;
  }

  try {
    const detail = await fetchWolArticleDetail(rawUrl);
    wolArticleCache.set(rawUrl, { fetchedAt: Date.now(), data: detail });
    res.json(detail);
  } catch (err) {
    res.status(502).json({
      error:
        err instanceof Error
          ? err.message
          : 'Unable to load publication preview from wol.jw.org.',
    });
  }
});

// POST /api/wol/summarize — Grounded AI summary for Beliefs Clarified and Questions From Readers entries
app.post('/api/wol/summarize', async (req: Request, res: Response) => {
  const body = req.body as {
    id?: unknown;
    kind?: unknown;
    label?: unknown;
    urls?: unknown;
    forceRefresh?: unknown;
  };

  const id = typeof body?.id === 'string' ? body.id.trim().slice(0, 120) : '';
  const kind =
    body?.kind === 'belief' || body?.kind === 'question' ? body.kind : null;
  const label =
    typeof body?.label === 'string' ? body.label.trim().slice(0, 400) : '';
  const forceRefresh = body?.forceRefresh === true;

  const rawUrls = Array.isArray(body?.urls) ? body.urls : [];
  const urls = Array.from(
    new Set(
      rawUrls
        .filter((u): u is string => typeof u === 'string' && isAllowedWolUrl(u.trim()))
        .map((u) => u.trim()),
    ),
  ).slice(0, 2);

  if (!kind || !label || urls.length === 0) {
    res.status(400).json({
      error: 'A valid entry type, label, and wol.jw.org reference URL are required.',
    });
    return;
  }

  try {
    const excerpts = await Promise.all(
      urls.map(async (url) => {
        const cached = wolArticleCache.get(url);
        let detail: WolArticleDetail;
        if (cached && Date.now() - cached.fetchedAt < DETAIL_CACHE_TTL_MS) {
          detail = cached.data;
        } else {
          detail = await fetchWolArticleDetail(url);
          wolArticleCache.set(url, { fetchedAt: Date.now(), data: detail });
        }
        return {
          title: detail.title,
          publication: detail.publication,
          url: detail.url,
          text: detail.paragraphs.map((p) => p.text).join('\n\n').slice(0, 6500),
        };
      }),
    );

    const summary = await summarizeWolEntry({
      id: id || `${kind}-${Date.now()}`,
      kind,
      label,
      urls,
      articleExcerpts: excerpts.filter((e) => e.text.trim().length > 0),
      forceRefresh,
    });
    res.json(summary);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to summarize this entry.';
    const status = /GEMINI_API_KEY/i.test(message) ? 503 : 502;
    res.status(status).json({ error: message });
  }
});

// GET /api/jw/bible-questions?category=all — Live jw.org Bible Questions Answered categories & Q&A list
app.get('/api/jw/bible-questions', async (req: Request, res: Response) => {
  const category =
    typeof req.query.category === 'string' ? req.query.category.trim() : 'all';
  res.setHeader('Cache-Control', 'public, max-age=600, stale-while-revalidate=7200');
  try {
    const data = await dedupInFlight(`bqa:${category}`, () =>
      fetchBibleQuestions(category),
    );
    res.json(data);
  } catch (err) {
    res.status(502).json({
      error:
        err instanceof Error
          ? err.message
          : 'Unable to load Bible Questions Answered from jw.org.',
    });
  }
});

// GET /api/jw/bible-questions/article?url=... — Full Q&A article reader strictly for jw.org BQA URLs
app.get('/api/jw/bible-questions/article', async (req: Request, res: Response) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!isAllowedBqaUrl(rawUrl)) {
    res.status(400).json({ error: 'Only official jw.org Bible Questions Answered URLs are supported.' });
    return;
  }
  res.setHeader('Cache-Control', 'public, max-age=600, stale-while-revalidate=7200');
  try {
    const detail = await dedupInFlight(`bqa-art:${rawUrl}`, () =>
      fetchBibleQuestionDetail(rawUrl),
    );
    res.json(detail);
  } catch (err) {
    res.status(502).json({
      error:
        err instanceof Error
          ? err.message
          : 'Unable to load this Bible Question article.',
    });
  }
});

// GET /api/jw/videos/featured — Featured & Latest Videos from jw.org / Mediator API
app.get('/api/jw/videos/featured', async (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=3600');
  try {
    const data = await dedupInFlight('videos:featured', () => fetchFeaturedVideos());
    res.json(data);
  } catch (err) {
    res.status(502).json({
      error:
        err instanceof Error
          ? err.message
          : 'Unable to load featured videos from jw.org.',
    });
  }
});

// GET /api/jw/videos/category?key=... — Browse videos in a Mediator category
app.get('/api/jw/videos/category', async (req: Request, res: Response) => {
  const key = typeof req.query.key === 'string' ? req.query.key.trim() : '';
  if (!/^[A-Za-z0-9_-]{3,40}$/.test(key)) {
    res.status(400).json({ error: 'A valid video category key is required.' });
    return;
  }
  res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=3600');
  try {
    const items = await dedupInFlight(`videos:cat:${key}`, () =>
      fetchCategoryVideos(key),
    );
    res.json({ key, items });
  } catch (err) {
    res.status(502).json({
      error:
        err instanceof Error
          ? err.message
          : 'Unable to load videos for this category.',
    });
  }
});

// GET /api/jw/videos/transcript?lank=...&url=...&title=... — Fetch and parse official WebVTT transcript
app.get('/api/jw/videos/transcript', async (req: Request, res: Response) => {
  const lank = typeof req.query.lank === 'string' ? req.query.lank.trim() : undefined;
  const url = typeof req.query.url === 'string' ? req.query.url.trim() : undefined;
  const title = typeof req.query.title === 'string' ? req.query.title.trim() : undefined;

  if (!lank && !url) {
    res.status(400).json({ error: 'A video identifier (lank) or official jw.org video URL is required.' });
    return;
  }
  if (!lank && url && !isAllowedJwVideoPageUrl(url)) {
    res.status(400).json({ error: 'Only official jw.org and wol.jw.org video URLs are supported.' });
    return;
  }

  res.setHeader('Cache-Control', 'public, max-age=1800, stale-while-revalidate=86400');
  try {
    const dedupKey = `transcript:${lank || ''}:${url || ''}`;
    const transcript = await dedupInFlight(dedupKey, () =>
      resolveVideoTranscript({ lank, url, title }),
    );
    res.json(transcript);
  } catch (err) {
    res.status(404).json({
      error:
        err instanceof Error
          ? err.message
          : 'No transcript is available for this video.',
    });
  }
});

// GET /api/daily-text?date=YYYY-MM-DD — Live Examining the Scriptures Daily + source paragraphs & questions
app.get('/api/daily-text', async (req: Request, res: Response) => {
  const rawDate = typeof req.query.date === 'string' ? req.query.date.trim() : '';
  const dateParam = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : undefined;
  const cacheKey = dateParam || new Date().toISOString().slice(0, 10);

  res.setHeader('Cache-Control', 'public, max-age=600, stale-while-revalidate=7200');
  const cached = dailyTextCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < WOL_CACHE_TTL_MS) {
    res.json(cached.data);
    return;
  }

  try {
    const data = await dedupInFlight(`daily-text:${cacheKey}`, async () => {
      const fresh = await fetchDailyText(dateParam);
      dailyTextCache.set(fresh.dateKey, { fetchedAt: Date.now(), data: fresh });
      return fresh;
    });
    res.json(data);
  } catch (err) {
    res.status(502).json({
      error:
        err instanceof Error
          ? err.message
          : 'Unable to load Examining the Scriptures Daily from wol.jw.org.',
    });
  }
});

// POST /api/daily-text/conductor — Generate 5-minute conductor's outline drawn from source material
app.post('/api/daily-text/conductor', async (req: Request, res: Response) => {
  const body = req.body as { date?: unknown; forceRefresh?: unknown };
  const rawDate = typeof body?.date === 'string' ? body.date.trim() : '';
  const dateParam = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : undefined;
  const cacheKey = dateParam || new Date().toISOString().slice(0, 10);
  const forceRefresh = body?.forceRefresh === true;

  try {
    let dt = dailyTextCache.get(cacheKey)?.data;
    if (!dt || Date.now() - (dailyTextCache.get(cacheKey)?.fetchedAt ?? 0) >= WOL_CACHE_TTL_MS) {
      dt = await fetchDailyText(dateParam);
      dailyTextCache.set(dt.dateKey, { fetchedAt: Date.now(), data: dt });
    }
    const outline = await generateDailyTextConductorOutline(dt, forceRefresh);
    res.json(outline);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to generate conductor outline.';
    const status = /GEMINI_API_KEY/i.test(message) ? 503 : 502;
    res.status(status).json({ error: message });
  }
});

async function startServer(): Promise<void> {
  const httpServer = http.createServer(app);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        watch: null,
        ws: { server: httpServer },
        hmr: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output missing.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`JW Newsroom Tracker listening on http://0.0.0.0:${PORT}`);
    // Initial non-blocking feed sync + recurring poller
    runNewsroomCheck('rss-poll').catch((err) => {
      console.error('Initial RSS fetch failed:', err instanceof Error ? err.message : err);
    });
    schedulePoller();

    // Non-blocking warm-up so first taps on Meeting / Daily Text / Videos hit warm memory
    setTimeout(() => {
      const today = new Date().toISOString().slice(0, 10);
      dedupInFlight(`daily-text:${today}`, async () => {
        const fresh = await fetchDailyText(today);
        dailyTextCache.set(fresh.dateKey, { fetchedAt: Date.now(), data: fresh });
        return fresh;
      }).catch(() => {});
      dedupInFlight('meeting:0', async () => {
        const fresh = await fetchWeeklyMeeting(0);
        meetingCache.set(0, { fetchedAt: Date.now(), data: fresh });
        return fresh;
      }).catch(() => {});
      dedupInFlight('videos:featured', () => fetchFeaturedVideos()).catch(() => {});
    }, 1500);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
