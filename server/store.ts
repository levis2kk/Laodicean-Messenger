import fs from 'fs';
import path from 'path';
import type { NewsArticle, NewsCategory } from './rss.ts';

export type PollIntervalMinutes = 5 | 15 | 30 | 60;

export interface PushSubscriptionRecord {
  endpoint: string;
  expirationTime: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
  categories: NewsCategory[];
  createdAt: string;
  updatedAt: string;
}

export interface AlertLogEntry {
  id: string;
  articleId: string;
  title: string;
  region: string;
  category: NewsCategory;
  link: string;
  detectedAt: string;
  notifiedCount: number;
  source: 'rss-poll' | 'manual-check' | 'test';
}

export interface TrackerState {
  lastCheckedAt: string | null;
  lastError: string | null;
  pollIntervalMinutes: PollIntervalMinutes;
  knownArticleIds: string[];
  cachedArticles: NewsArticle[];
  alertHistory: AlertLogEntry[];
  subscriptions: PushSubscriptionRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STATE_FILE = path.resolve(DATA_DIR, 'tracker-state.json');

const DEFAULT_STATE: TrackerState = {
  lastCheckedAt: null,
  lastError: null,
  pollIntervalMinutes: 15,
  knownArticleIds: [],
  cachedArticles: [],
  alertHistory: [],
  subscriptions: [],
};

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadTrackerState(): TrackerState {
  try {
    ensureDataDir();
    if (!fs.existsSync(STATE_FILE)) {
      return { ...DEFAULT_STATE };
    }
    const raw = fs.readFileSync(STATE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<TrackerState>;
    const allowedIntervals: PollIntervalMinutes[] = [5, 15, 30, 60];
    const pollInterval = allowedIntervals.includes(
      parsed.pollIntervalMinutes as PollIntervalMinutes,
    )
      ? (parsed.pollIntervalMinutes as PollIntervalMinutes)
      : 15;

    return {
      lastCheckedAt:
        typeof parsed.lastCheckedAt === 'string' ? parsed.lastCheckedAt : null,
      lastError: typeof parsed.lastError === 'string' ? parsed.lastError : null,
      pollIntervalMinutes: pollInterval,
      knownArticleIds: Array.isArray(parsed.knownArticleIds)
        ? parsed.knownArticleIds.filter((x): x is string => typeof x === 'string').slice(0, 500)
        : [],
      cachedArticles: Array.isArray(parsed.cachedArticles)
        ? (parsed.cachedArticles as NewsArticle[]).slice(0, 60)
        : [],
      alertHistory: Array.isArray(parsed.alertHistory)
        ? (parsed.alertHistory as AlertLogEntry[]).slice(0, 50)
        : [],
      subscriptions: Array.isArray(parsed.subscriptions)
        ? (parsed.subscriptions as PushSubscriptionRecord[]).slice(0, 200)
        : [],
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

export function saveTrackerState(state: TrackerState): void {
  try {
    ensureDataDir();
    // Atomic write confined to DATA_DIR
    const tempFile = path.resolve(DATA_DIR, 'tracker-state.tmp');
    if (
      !tempFile.startsWith(DATA_DIR + path.sep) ||
      !STATE_FILE.startsWith(DATA_DIR + path.sep)
    ) {
      throw new Error('Invalid state file path.');
    }
    fs.writeFileSync(tempFile, JSON.stringify(state, null, 2), 'utf-8');
    fs.renameSync(tempFile, STATE_FILE);
  } catch (err) {
    console.error('Failed to persist tracker state:', err);
  }
}

const PRIVATE_HOST_REGEX =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|192\.168\.\d+\.\d+|169\.254\.\d+\.\d+|\[?::1\]?|0\.0\.0\.0)$/i;

export function isValidPushEndpoint(endpoint: string): boolean {
  if (!endpoint || endpoint.length > 2048) return false;
  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== 'https:') return false;
    if (PRIVATE_HOST_REGEX.test(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}
