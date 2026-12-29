interface CacheEnvelope<T> {
  savedAt: number;
  data: T;
}

const STORAGE_PREFIX = 'jw-swr:';
const memoryCache = new Map<string, CacheEnvelope<unknown>>();
const inFlightRequests = new Map<string, Promise<unknown>>();

export function readCachedJson<T>(
  key: string,
  maxAgeMs: number = 1000 * 60 * 60 * 24 * 7,
): { data: T; fresh: boolean; savedAt: number } | null {
  const now = Date.now();
  const mem = memoryCache.get(key) as CacheEnvelope<T> | undefined;
  if (mem) {
    return {
      data: mem.data,
      fresh: now - mem.savedAt < maxAgeMs,
      savedAt: mem.savedAt,
    };
  }

  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    if (
      !parsed ||
      typeof parsed.savedAt !== 'number' ||
      parsed.data === undefined
    ) {
      return null;
    }
    memoryCache.set(key, parsed);
    return {
      data: parsed.data,
      fresh: now - parsed.savedAt < maxAgeMs,
      savedAt: parsed.savedAt,
    };
  } catch {
    return null;
  }
}

export function writeCachedJson<T>(key: string, data: T): void {
  const env: CacheEnvelope<T> = { savedAt: Date.now(), data };
  memoryCache.set(key, env);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(env));
  } catch {
    // Storage quota full — prune oldest jw-swr entries once and retry
    try {
      const entries: { key: string; savedAt: number }[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(STORAGE_PREFIX)) {
          try {
            const p = JSON.parse(window.localStorage.getItem(k) || '') as {
              savedAt?: number;
            };
            entries.push({ key: k, savedAt: p?.savedAt ?? 0 });
          } catch {
            entries.push({ key: k, savedAt: 0 });
          }
        }
      }
      entries.sort((a, b) => a.savedAt - b.savedAt);
      for (const item of entries.slice(0, Math.max(4, Math.floor(entries.length / 3)))) {
        window.localStorage.removeItem(item.key);
      }
      window.localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(env));
    } catch {
      // Ignore if still full
    }
  }
}

export async function fetchJsonCached<T>(
  url: string,
  options?: {
    cacheKey?: string;
    ttlMs?: number;
    force?: boolean;
  },
): Promise<T> {
  const cacheKey = options?.cacheKey ?? url;
  const ttlMs = options?.ttlMs ?? 1000 * 60 * 15;
  const force = options?.force === true;

  if (!force) {
    const hit = readCachedJson<T>(cacheKey, ttlMs);
    if (hit && hit.fresh) {
      return hit.data;
    }
  }

  const existing = inFlightRequests.get(cacheKey) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }

  const promise = fetch(url)
    .then(async (res) => {
      const json = (await res.json()) as T & { error?: string };
      if (!res.ok) {
        throw new Error(json.error || `Request failed (${res.status})`);
      }
      writeCachedJson(cacheKey, json);
      return json;
    })
    .finally(() => {
      inFlightRequests.delete(cacheKey);
    });

  inFlightRequests.set(cacheKey, promise);
  return promise;
}

export function prefetchJson(url: string, ttlMs: number = 1000 * 60 * 30): void {
  const hit = readCachedJson(url, ttlMs);
  if (hit && hit.fresh) return;
  fetchJsonCached(url, { ttlMs }).catch(() => {
    // Non-critical prefetch failure
  });
}

export function clearSwrCaches(): void {
  memoryCache.clear();
  if (typeof window === 'undefined') return;
  const toRemove: string[] = [];
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const k = window.localStorage.key(i);
    if (k && k.startsWith(STORAGE_PREFIX)) {
      toRemove.push(k);
    }
  }
  for (const k of toRemove) {
    window.localStorage.removeItem(k);
  }
}

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getNewsCategoryAccent(category: string): string {
  switch (category) {
    case 'Legal & Rights':
      return 'text-[#2557A7] dark:text-[#78ABF7]';
    case 'Governing Body':
      return 'text-[#5B46A8] dark:text-[#B19FF7]';
    case 'Disaster Relief':
      return 'text-[#B45309] dark:text-[#F6AD55]';
    case 'Ministry & Events':
      return 'text-[#0F766E] dark:text-[#4FD1C5]';
    default:
      return 'text-[#8E3B46] dark:text-[#EC929E]';
  }
}
