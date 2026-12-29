import * as cheerio from 'cheerio';
import type { AnyNode, Element } from 'domhandler';
import type {
  BibleQuestionCategory,
  BibleQuestionDetail,
  BibleQuestionItem,
  BibleQuestionsResponse,
  FeaturedVideoItem,
  FeaturedVideosResponse,
  MeetingVideo,
  RichSegment,
  VideoTranscriptLine,
  VideoTranscriptResponse,
  WolFootnote,
} from '../src/types';

const JW_ORIGIN = 'https://www.jw.org';
const BQA_INDEX_URL = 'https://www.jw.org/en/bible-teachings/questions/';
const MEDIATOR_BASE = 'https://b.jw-cdn.org/apis/mediator/v1';
const REQUEST_TIMEOUT_MS = 14000;

const JW_HEADERS: Record<string, string> = {
  'User-Agent': 'JWNewsroomTracker/1.0 (+https://www.jw.org/en/news/)',
  'Accept-Language': 'en-US,en;q=0.9',
};

const BQA_CACHE_TTL_MS = 1000 * 60 * 60 * 3; // 3 hours
const VIDEOS_CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutes
const TRANSCRIPT_CACHE_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const bqaCache = new Map<string, CacheEntry<BibleQuestionsResponse>>();
const bqaArticleCache = new Map<string, CacheEntry<BibleQuestionDetail>>();
const featuredVideosCache = new Map<string, CacheEntry<FeaturedVideosResponse>>();
const categoryVideosCache = new Map<string, CacheEntry<FeaturedVideoItem[]>>();
const transcriptCache = new Map<string, CacheEntry<VideoTranscriptResponse>>();

function getCached<T>(map: Map<string, CacheEntry<T>>, key: string): T | null {
  const entry = map.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    map.delete(key);
    return null;
  }
  return entry.value;
}

function setCached<T>(
  map: Map<string, CacheEntry<T>>,
  key: string,
  value: T,
  ttlMs: number,
): void {
  if (map.size > 120) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function cleanText(raw: string): string {
  return raw
    .replace(/\u00a0/g, ' ')
    .replace(/\u200b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isAllowedHostUrl(
  raw: string,
  host: string,
  pathPrefix: string,
): boolean {
  try {
    const parsed = new URL(raw);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname.toLowerCase() === host &&
      parsed.pathname.startsWith(pathPrefix)
    );
  } catch {
    return false;
  }
}

export function isAllowedBqaUrl(raw: string): boolean {
  return isAllowedHostUrl(raw, 'www.jw.org', '/en/bible-teachings/questions/');
}

export function isAllowedJwVideoPageUrl(raw: string): boolean {
  return (
    isAllowedHostUrl(raw, 'www.jw.org', '/en/library/videos/') ||
    isAllowedHostUrl(raw, 'www.jw.org', '/finder') ||
    isAllowedHostUrl(raw, 'wol.jw.org', '/en/wol/')
  );
}

function isAllowedSubtitleUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    return (
      parsed.protocol === 'https:' &&
      (host === 'cfp2.jw-cdn.org' ||
        host === 'download-a.akamaihd.net' ||
        host.endsWith('.jw-cdn.org')) &&
      /\.vtt$/i.test(parsed.pathname)
    );
  } catch {
    return false;
  }
}

function sanitizeImageUrl(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed, JW_ORIGIN);
    if (
      parsed.protocol === 'https:' &&
      parsed.hostname.toLowerCase() === 'cms-imgp.jw-cdn.org' &&
      parsed.pathname.startsWith('/img/')
    ) {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function isValidLank(raw: string | undefined | null): raw is string {
  if (!raw) return false;
  return /^[A-Za-z0-9._-]{4,80}$/.test(raw.trim());
}

async function fetchText(
  url: string,
  extraHeaders: Record<string, string> = {},
): Promise<{ status: number; url: string; text: string }> {
  const res = await fetch(url, {
    headers: { ...JW_HEADERS, ...extraHeaders },
    redirect: 'follow',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Upstream request failed (${res.status}) for ${url}`);
  }
  return { status: res.status, url: res.url, text };
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    headers: { ...JW_HEADERS, Accept: 'application/json' },
    redirect: 'follow',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`Mediator request failed (${res.status}) for ${url}`);
  }
  return (await res.json()) as T;
}

function resolveJwHref(href: string | undefined): {
  url: string;
  kind: RichSegment['kind'];
} | null {
  if (!href) return null;
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith('javascript:')) return null;
  if (trimmed.startsWith('#footnote')) return null;

  try {
    const parsed = new URL(trimmed, JW_ORIGIN);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();

    if (
      host === 'www.jw.org' &&
      parsed.pathname.includes('/library/bible/')
    ) {
      return { url: parsed.toString(), kind: 'scripture' };
    }
    if (host === 'wol.jw.org') {
      return {
        url: parsed.toString(),
        kind: parsed.pathname.includes('/wol/b') ? 'scripture' : 'publication',
      };
    }
    if (host === 'www.jw.org') {
      return { url: parsed.toString(), kind: 'external' };
    }
  } catch {
    return null;
  }
  return null;
}

function extractJwRichSegments(
  $: cheerio.CheerioAPI,
  el: AnyNode,
): RichSegment[] {
  const segments: RichSegment[] = [];

  const pushText = (text: string) => {
    if (!text) return;
    if (segments.length > 0 && !segments[segments.length - 1].href && !segments[segments.length - 1].footnoteId) {
      segments[segments.length - 1].text += text;
    } else {
      segments.push({ text });
    }
  };

  const walk = (node: AnyNode) => {
    if (node.type === 'text') {
      pushText((node.data || '').replace(/\u00a0/g, ' ').replace(/\u200b/g, ''));
      return;
    }
    if (node.type !== 'tag') return;
    const tag = (node as Element).name?.toLowerCase();
    const $node = $(node);

    if (
      $node.hasClass('parNum') ||
      $node.hasClass('refID') ||
      tag === 'script' ||
      tag === 'style'
    ) {
      return;
    }

    if (tag === 'a') {
      const href = $node.attr('href') || '';
      const anchor = $node.attr('data-anchor') || '';
      const text = cleanText($node.text());
      if (!text) return;

      if ($node.hasClass('footnoteLink') || anchor.startsWith('#footnote') || /#footnote\d+/i.test(href)) {
        const fnIdMatch = (anchor || href).match(/#(footnote\d+)/i);
        if (fnIdMatch) {
          segments.push({
            text,
            kind: 'footnote',
            footnoteId: fnIdMatch[1].toLowerCase(),
          });
          return;
        }
      }

      const resolved = resolveJwHref(href);
      if (resolved) {
        segments.push({
          text,
          href: resolved.url,
          kind: $node.hasClass('jsBibleLink') ? 'scripture' : resolved.kind,
        });
        return;
      }
      pushText(text);
      return;
    }

    if (tag === 'br') {
      pushText(' ');
      return;
    }

    $node.contents().each((_, child) => walk(child));
  };

  walk(el);

  return segments
    .map((s) => ({ ...s, text: s.text.replace(/\s+/g, ' ') }))
    .filter((s) => s.text.length > 0);
}

const DEFAULT_BQA_CATEGORIES: BibleQuestionCategory[] = [
  { slug: 'about-god', label: 'God', url: `${BQA_INDEX_URL}about-god/` },
  { slug: 'about-the-bible', label: 'The Bible', url: `${BQA_INDEX_URL}about-the-bible/` },
  { slug: 'about-jesus', label: 'Jesus', url: `${BQA_INDEX_URL}about-jesus/` },
  { slug: 'about-gods-kingdom', label: 'God’s Kingdom', url: `${BQA_INDEX_URL}about-gods-kingdom/` },
  { slug: 'about-spirit-realm', label: 'Spirit Realm', url: `${BQA_INDEX_URL}about-spirit-realm/` },
  { slug: 'about-life-and-death', label: 'Life & Death', url: `${BQA_INDEX_URL}about-life-and-death/` },
  { slug: 'about-suffering', label: 'Suffering', url: `${BQA_INDEX_URL}about-suffering/` },
  { slug: 'about-faith-and-worship', label: 'Faith & Worship', url: `${BQA_INDEX_URL}about-faith-and-worship/` },
  { slug: 'about-holidays-celebrations', label: 'Holidays & Celebrations', url: `${BQA_INDEX_URL}about-holidays-celebrations/` },
  { slug: 'about-lifestyle-morals', label: 'Lifestyle & Morals', url: `${BQA_INDEX_URL}about-lifestyle-morals/` },
];

function extractBqaCategories($: cheerio.CheerioAPI): BibleQuestionCategory[] {
  const seen = new Set<string>();
  const cats: BibleQuestionCategory[] = [];
  $('a[href^="/en/bible-teachings/questions/about-"]').each((_, el) => {
    const rawHref = ($(el).attr('href') || '').split('#')[0];
    const match = rawHref.match(/^\/en\/bible-teachings\/questions\/(about-[a-z0-9-]+)\/?$/i);
    if (!match) return;
    const slug = match[1].toLowerCase();
    const label = cleanText($(el).text());
    if (!label || label.length > 48 || seen.has(slug)) return;
    seen.add(slug);
    cats.push({
      slug,
      label,
      url: `${JW_ORIGIN}/en/bible-teachings/questions/${slug}/`,
    });
  });
  return cats.length >= 4 ? cats : DEFAULT_BQA_CATEGORIES;
}

function extractCardImage($: cheerio.CheerioAPI, el: AnyNode): string | null {
  const $card = $(el);
  const candidate =
    $card.find('span.jsRespImg, img').first().attr('data-img-size-md') ||
    $card.find('span.jsRespImg, img').first().attr('data-img-size-lg') ||
    $card.find('span.jsRespImg, img').first().attr('data-img-size-sm') ||
    $card.find('span.jsRespImg, img').first().attr('data-img-size-xs') ||
    $card.find('img').first().attr('src') ||
    '';
  return sanitizeImageUrl(candidate);
}

function extractCardTitle($: cheerio.CheerioAPI, el: AnyNode): string {
  const $card = $(el);
  const h = cleanText($card.find('h2, h3, h4, .cardTitle, .syn-body h3').first().text());
  if (h) return h;
  const textLinks = $card
    .find('a[href^="/en/bible-teachings/questions/"]')
    .toArray()
    .map((a) => {
      const clone = $(a).clone();
      clone.find('img, svg, picture').remove();
      return cleanText(clone.text());
    })
    .filter((t) => t.length > 3);
  return textLinks[0] || '';
}

function extractBqaItems(
  $: cheerio.CheerioAPI,
  categorySlug: string,
  categoryLabel: string,
): BibleQuestionItem[] {
  const byUrl = new Map<string, BibleQuestionItem>();

  const registerCard = (el: AnyNode, catSlug: string, catLabel: string) => {
    const $card = $(el);
    const links = $card
      .find('a[href^="/en/bible-teachings/questions/"]')
      .toArray()
      .map((a) => ($(a).attr('href') || '').split('#')[0])
      .filter(Boolean);
    const articlePath = links.find((href) => {
      const trimmed = href.replace(/^\/en\/bible-teachings\/questions\//, '').replace(/\/$/, '');
      return (
        trimmed.length > 0 &&
        !trimmed.includes('/') &&
        !trimmed.startsWith('about-') &&
        trimmed !== 'page'
      );
    });
    if (!articlePath) return;

    const fullUrl = `${JW_ORIGIN}${articlePath.endsWith('/') ? articlePath : `${articlePath}/`}`;
    const title = extractCardTitle($, el);
    if (!title || title.length < 4 || /see all|show more|more answers/i.test(title)) {
      return;
    }

    const imageUrl = extractCardImage($, el);
    const summaryEl = $card.find('.desc, .syn-body p, .cardDescription, p.contextTitle').first();
    const rawSummary = cleanText(summaryEl.text());
    const summary =
      rawSummary &&
      rawSummary !== title &&
      !/^bible teachings$/i.test(rawSummary) &&
      rawSummary.length > 10
        ? rawSummary
        : undefined;

    const existing = byUrl.get(fullUrl);
    if (existing) {
      if (!existing.imageUrl && imageUrl) existing.imageUrl = imageUrl;
      if (!existing.summary && summary) existing.summary = summary;
      if (existing.title.length < title.length && !title.includes('<img')) {
        existing.title = title;
      }
      return;
    }

    const slug = articlePath
      .replace(/^\/en\/bible-teachings\/questions\//, '')
      .replace(/\/$/, '');
    byUrl.set(fullUrl, {
      id: `bqa-${slug}`,
      title,
      url: fullUrl,
      categorySlug: catSlug,
      categoryLabel: catLabel,
      summary,
      imageUrl,
    });
  };

  if (categorySlug === 'all') {
    // Walk top-level section headers so every item on the main page gets its category label
    let currentSlug = 'featured';
    let currentLabel = 'Featured';
    $('main h2, main .sect-syn-header, article h2, .synopsis').each((_, el) => {
      const $el = $(el);
      if (el.tagName.toLowerCase() === 'h2' || $el.hasClass('sect-syn-header')) {
        const headingText = cleanText($el.find('h2').first().text() || $el.text());
        if (/study the bible|jehovah’s witnesses/i.test(headingText)) return;
        const matched = DEFAULT_BQA_CATEGORIES.find(
          (c) =>
            c.label.toLowerCase() === headingText.toLowerCase() ||
            c.label.replace('&', 'and').toLowerCase() ===
              headingText.replace('&', 'and').toLowerCase(),
        );
        if (matched) {
          currentSlug = matched.slug;
          currentLabel = matched.label;
        }
        return;
      }
      if ($el.hasClass('synopsis')) {
        registerCard(el, currentSlug, currentLabel);
      }
    });

    if (byUrl.size === 0) {
      $('.synopsis, .card').each((_, el) => registerCard(el, 'featured', 'Bible Q&A'));
    }
  } else {
    $('.synopsis, .card').each((_, el) => registerCard(el, categorySlug, categoryLabel));
  }

  return Array.from(byUrl.values());
}

export async function fetchBibleQuestions(
  categorySlug = 'all',
): Promise<BibleQuestionsResponse> {
  const normalizedSlug =
    categorySlug && /^about-[a-z0-9-]+$/i.test(categorySlug.trim())
      ? categorySlug.trim().toLowerCase()
      : 'all';

  const cached = getCached(bqaCache, normalizedSlug);
  if (cached) return cached;

  const targetUrl =
    normalizedSlug === 'all'
      ? BQA_INDEX_URL
      : `${BQA_INDEX_URL}${normalizedSlug}/`;

  const { text: html } = await fetchText(targetUrl);
  const $ = cheerio.load(html);

  const categories =
    normalizedSlug === 'all'
      ? extractBqaCategories($)
      : (() => {
          const fromPage = extractBqaCategories($);
          return fromPage.length >= 4 ? fromPage : DEFAULT_BQA_CATEGORIES;
        })();

  const activeCatObj = categories.find((c) => c.slug === normalizedSlug);
  const activeLabel = activeCatObj?.label || 'All Topics';

  const items = extractBqaItems($, normalizedSlug, activeLabel);

  const response: BibleQuestionsResponse = {
    sourceUrl: targetUrl,
    fetchedAt: new Date().toISOString(),
    activeCategory: normalizedSlug,
    categories,
    items,
  };

  setCached(bqaCache, normalizedSlug, response, BQA_CACHE_TTL_MS);
  return response;
}

export async function fetchBibleQuestionDetail(
  rawUrl: string,
): Promise<BibleQuestionDetail> {
  if (!isAllowedBqaUrl(rawUrl)) {
    throw new Error('Only official jw.org Bible Questions Answered URLs are allowed.');
  }
  const cleanUrl = new URL(rawUrl).toString();
  const cached = getCached(bqaArticleCache, cleanUrl);
  if (cached) return cached;

  const { text: html } = await fetchText(cleanUrl);
  const $ = cheerio.load(html);

  const title = cleanText($('article h1, main h1, h1').first().text()) || 'Bible Question';
  const categoryLabel =
    cleanText($('.contextTtl, .contextTitle, .eyebrow').first().text()) || null;
  const ogImg = $('meta[property="og:image"]').attr('content');
  const firstFigImg =
    $('article figure img, article figure span.jsRespImg').first().attr('data-img-size-lg') ||
    $('article figure img, article figure span.jsRespImg').first().attr('data-img-size-md') ||
    $('article figure img').first().attr('src');
  const imageUrl = sanitizeImageUrl(ogImg || firstFigImg);

  const blocks: BibleQuestionDetail['blocks'] = [];
  const root = $('.bodyTxt').first().length > 0 ? $('.bodyTxt').first() : $('article').first();

  root.find('h2, h3, p, li').each((_, el) => {
    const $el = $(el);
    if (
      $el.closest('figure, .groupFootnote, .footnote, .relatedContent, nav, .shareButton, .jsVideoContainer, .mediaPlayer').length > 0 ||
      $el.hasClass('imgCredit') ||
      $el.hasClass('contextTtl')
    ) {
      return;
    }
    const tag = el.tagName.toLowerCase();
    // Skip <p> inside <li> so list items aren't duplicated
    if (tag === 'p' && $el.parent().is('li')) return;

    const text = cleanText($el.text());
    if (!text || text.length < 2) return;
    if (/^learn more$|^related articles$/i.test(text) && tag === 'h2') return;

    const segments = extractJwRichSegments($, el);
    blocks.push({
      kind: tag === 'h2' || tag === 'h3' ? 'heading' : tag === 'li' ? 'list-item' : 'paragraph',
      text,
      segments: segments.length > 0 ? segments : [{ text }],
    });
  });

  // Extract footnotes
  const footnotes: WolFootnote[] = [];
  $('.groupFootnote .footnote, div[id^="footnote"]').each((idx, el) => {
    const $fn = $(el);
    const id = ($fn.attr('id') || `footnote${idx + 1}`).toLowerCase();
    if (!/^footnote\d+$/.test(id)) return;
    const text = cleanText($fn.text());
    if (!text) return;
    const marker = String.fromCharCode(97 + (idx % 26));
    footnotes.push({
      id,
      marker,
      text: text.replace(/^[a-z]\s+/, ''),
      segments: extractJwRichSegments($, el),
    });
  });

  // Extract any embedded videos inside the article
  const videos: MeetingVideo[] = [];
  const seenVid = new Set<string>();
  root.find('a[href*="/library/videos/"], a[href*="lank="], .jsIncludeVideo').each((_, el) => {
    const $el = $(el);
    const dataJsonUrl = $el.attr('data-jsonurl') || '';
    const href = $el.attr('href') || '';
    const poster = sanitizeImageUrl($el.attr('data-poster'));

    let lank: string | undefined;
    let url = '';

    const lankMatch = href.match(/[?&]lank=([A-Za-z0-9._-]+)/i);
    if (lankMatch && isValidLank(lankMatch[1])) {
      lank = lankMatch[1];
      url = `https://www.jw.org/finder?lank=${encodeURIComponent(lank)}&wtlocale=E`;
    } else if (dataJsonUrl) {
      const pubMatch = dataJsonUrl.match(/[?&]pub=([A-Za-z0-9-]+)/i);
      const trackMatch = dataJsonUrl.match(/[?&]track=(\d+)/i);
      const docMatch = dataJsonUrl.match(/[?&]docid=(\d+)/i);
      if (pubMatch && trackMatch) {
        lank = `pub-${pubMatch[1]}_${trackMatch[1]}_VIDEO`;
        url = `https://www.jw.org/finder?lank=${encodeURIComponent(lank)}&wtlocale=E`;
      } else if (docMatch) {
        lank = `docid-${docMatch[1]}_1_VIDEO`;
        url = `https://www.jw.org/finder?lank=${encodeURIComponent(lank)}&wtlocale=E`;
      }
    } else if (/\/en\/library\/videos\/[^/#]+\/[^/#]+/i.test(href)) {
      url = new URL(href, JW_ORIGIN).toString();
    }

    if (!url || seenVid.has(lank || url)) return;
    seenVid.add(lank || url);
    const vidTitle =
      cleanText($el.attr('title') || $el.text()) ||
      cleanText($el.closest('figure, .synopsis, .card').find('figcaption, h3, h4').first().text()) ||
      'Watch Video';
    videos.push({
      id: `bqa-vid-${videos.length + 1}`,
      title: vidTitle.replace(/\s*\(\d+:\d{2}\)\s*$/, ''),
      url,
      lank,
      thumbnailUrl: poster,
    });
  });

  const detail: BibleQuestionDetail = {
    url: cleanUrl,
    title,
    categoryLabel,
    imageUrl,
    blocks: blocks.slice(0, 120),
    footnotes,
    videos,
  };

  setCached(bqaArticleCache, cleanUrl, detail, BQA_CACHE_TTL_MS);
  return detail;
}

interface MediatorMediaFile {
  progressiveDownloadURL?: string;
  subtitles?: { url?: string };
  label?: string;
}

interface MediatorMediaItem {
  guid?: string;
  languageAgnosticNaturalKey?: string;
  primaryCategory?: string;
  title?: string;
  description?: string;
  firstPublished?: string;
  durationFormattedMinSec?: string;
  images?: Record<string, Record<string, string | undefined>>;
  files?: MediatorMediaFile[];
}

interface MediatorCategoryResponse {
  category?: {
    key?: string;
    name?: string;
    media?: MediatorMediaItem[];
    subcategories?: { key?: string; name?: string }[];
  };
}

function pickMediatorImage(
  images?: Record<string, Record<string, string | undefined>>,
): string | null {
  if (!images) return null;
  const order = ['lsr', 'wsr', 'pnr', 'lss', 'wss', 'sqr'];
  for (const key of order) {
    const group = images[key];
    if (!group) continue;
    const preferred =
      group.xl || group.lg || group.md || group.sm || Object.values(group)[0];
    const clean = sanitizeImageUrl(preferred);
    if (clean) return clean;
  }
  return null;
}

function pickMediatorSubtitle(files?: MediatorMediaFile[]): string | null {
  if (!Array.isArray(files)) return null;
  for (const f of files) {
    const url = f.subtitles?.url;
    if (url && isAllowedSubtitleUrl(url)) {
      return url;
    }
  }
  return null;
}

function mapMediatorItem(
  m: MediatorMediaItem,
  group: FeaturedVideoItem['group'],
  fallbackCategory: string,
): FeaturedVideoItem | null {
  const lank = m.languageAgnosticNaturalKey || '';
  const title = cleanText(m.title || '');
  if (!lank || !title) return null;
  const subtitleUrl = pickMediatorSubtitle(m.files);
  return {
    id: m.guid || lank,
    lank,
    title,
    category: formatVideoCategoryName(m.primaryCategory || fallbackCategory),
    group,
    duration: m.durationFormattedMinSec || '',
    publishedAt: m.firstPublished || null,
    description: cleanText(m.description || ''),
    imageUrl: pickMediatorImage(m.images),
    jwUrl: `https://www.jw.org/finder?wtlocale=E&lank=${encodeURIComponent(lank)}`,
    hasTranscript: Boolean(subtitleUrl),
    subtitleUrl,
  };
}

function formatVideoCategoryName(raw: string): string {
  const known: Record<string, string> = {
    StudioMonthlyPrograms: 'JW Broadcasting',
    StudioNewsReports: 'News Reports',
    StudioTalks: 'Talks',
    StudioFeatured: 'Featured',
    LatestVideos: 'Latest Video',
    VODBible: 'The Bible',
    VODChildren: 'Children',
    VODTeenagers: 'Teenagers',
    VODFamily: 'Family',
    VODMinistry: 'Ministry & Meetings',
    VODOurActivities: 'Our Activities',
    VODOurOrganization: 'Our Organization',
    VODProgramsEvents: 'Programs & Events',
    VODMovies: 'Dramas',
    VODSeries: 'Series',
    VODMusicVideos: 'Music',
    VODIntExp: 'Interviews & Experiences',
    SeriesBJFSongs: 'Original Songs',
    SeriesOurHistory: 'Our History',
    SeriesEBTV: 'Whiteboard & Explainers',
  };
  if (known[raw]) return known[raw];
  return raw
    .replace(/^(Studio|VOD|Series)/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim() || 'Featured Video';
}

async function resolveLankFromJwVideoPage(pageUrl: string): Promise<string | null> {
  try {
    const { text: html } = await fetchText(pageUrl);
    const $ = cheerio.load(html);

    // 1. Check .jsIncludeVideo data-jsonurl (most reliable on jw.org video pages)
    let found: string | null = null;
    $('.jsIncludeVideo[data-jsonurl], a[data-jsonurl]').each((_, el) => {
      if (found) return;
      const jurl = $(el).attr('data-jsonurl') || '';
      if (!/fileformat=.*mp4|fileformat=.*m4v|fileformat=.*3gp/i.test(jurl) && !$(el).hasClass('jsIncludeVideo')) {
        return;
      }
      const pubMatch = jurl.match(/[?&]pub=([A-Za-z0-9-]+)/i);
      const trackMatch = jurl.match(/[?&]track=(\d+)/i);
      const docMatch = jurl.match(/[?&]docid=(\d+)/i);
      if (pubMatch && trackMatch) {
        const candidate = `pub-${pubMatch[1]}_${trackMatch[1]}_VIDEO`;
        if (isValidLank(candidate)) found = candidate;
      } else if (docMatch) {
        const candidate = `docid-${docMatch[1]}_1_VIDEO`;
        if (isValidLank(candidate)) found = candidate;
      }
    });
    if (found) return found;

    // 2. Regex fallback for explicit lank key
    const lankMatch = html.match(/\b((?:pub-[A-Za-z0-9-]+|docid-\d+)_\d+_VIDEO)\b/);
    if (lankMatch && isValidLank(lankMatch[1])) return lankMatch[1];

    return null;
  } catch {
    return null;
  }
}

async function fetchHomepageFeaturedVideos(
  excludeLanks: Set<string>,
): Promise<FeaturedVideoItem[]> {
  try {
    const { text: html } = await fetchText(`${JW_ORIGIN}/en/`);
    const $ = cheerio.load(html);
    const candidateHrefs: string[] = [];
    const seen = new Set<string>();

    $('a[href*="/en/library/videos/"]').each((_, el) => {
      const rawHref = ($(el).attr('href') || '').split('#')[0];
      if (!rawHref || rawHref.includes('/categories/')) return;
      // Only concrete episode/video pages (depth >= 5 segments)
      const segs = rawHref.split('/').filter(Boolean);
      if (segs.length < 5 || segs[segs.length - 1] === 'videos') return;
      const full = new URL(rawHref, JW_ORIGIN).toString();
      if (seen.has(full)) return;
      seen.add(full);
      candidateHrefs.push(full);
    });

    const slice = candidateHrefs.slice(0, 6);
    const resolved = await Promise.allSettled(
      slice.map(async (pageUrl) => {
        const lank = await resolveLankFromJwVideoPage(pageUrl);
        if (!lank || excludeLanks.has(lank)) return null;
        const payload = await fetchJson<{ media?: MediatorMediaItem[] }>(
          `${MEDIATOR_BASE}/media-items/E/${encodeURIComponent(lank)}?clientType=www`,
        );
        const media = payload.media?.[0];
        if (!media) return null;
        const item = mapMediatorItem(media, 'homepage', 'Featured on jw.org');
        if (!item) return null;
        return { ...item, jwUrl: pageUrl };
      }),
    );

    const out: FeaturedVideoItem[] = [];
    for (const r of resolved) {
      if (r.status === 'fulfilled' && r.value && !excludeLanks.has(r.value.lank)) {
        excludeLanks.add(r.value.lank);
        out.push(r.value);
      }
    }
    return out;
  } catch {
    return [];
  }
}

export async function fetchFeaturedVideos(): Promise<FeaturedVideosResponse> {
  const cached = getCached(featuredVideosCache, 'default');
  if (cached) return cached;

  const [studioRes, latestRes, vodRes] = await Promise.allSettled([
    fetchJson<MediatorCategoryResponse>(
      `${MEDIATOR_BASE}/categories/E/StudioFeatured?detailed=1&clientType=www`,
    ),
    fetchJson<MediatorCategoryResponse>(
      `${MEDIATOR_BASE}/categories/E/LatestVideos?detailed=1&clientType=www`,
    ),
    fetchJson<MediatorCategoryResponse>(
      `${MEDIATOR_BASE}/categories/E/VideoOnDemand?detailed=0&clientType=www`,
    ),
  ]);

  const seenLanks = new Set<string>();
  const featured: FeaturedVideoItem[] = [];
  const latest: FeaturedVideoItem[] = [];

  if (studioRes.status === 'fulfilled') {
    for (const m of studioRes.value.category?.media ?? []) {
      const mapped = mapMediatorItem(m, 'featured', 'Featured');
      if (mapped && !seenLanks.has(mapped.lank)) {
        seenLanks.add(mapped.lank);
        featured.push(mapped);
      }
    }
  }

  // Include concrete featured videos linked from the jw.org homepage
  const homepageVideos = await fetchHomepageFeaturedVideos(seenLanks);
  featured.push(...homepageVideos);

  if (latestRes.status === 'fulfilled') {
    for (const m of latestRes.value.category?.media ?? []) {
      const mapped = mapMediatorItem(m, 'latest', 'Latest Videos');
      if (mapped && !seenLanks.has(mapped.lank)) {
        seenLanks.add(mapped.lank);
        latest.push(mapped);
      }
    }
  }

  const categories =
    vodRes.status === 'fulfilled'
      ? (vodRes.value.category?.subcategories ?? [])
          .filter((s) => s.key && s.name && s.key !== 'VODAudioDescriptions')
          .map((s) => ({ key: s.key!, name: s.name! }))
      : [];

  const result: FeaturedVideosResponse = {
    fetchedAt: new Date().toISOString(),
    featured,
    latest,
    categories,
  };

  setCached(featuredVideosCache, 'default', result, VIDEOS_CACHE_TTL_MS);
  return result;
}

export async function fetchCategoryVideos(categoryKey: string): Promise<FeaturedVideoItem[]> {
  if (!/^[A-Za-z0-9_-]{3,40}$/.test(categoryKey)) {
    throw new Error('Invalid video category key.');
  }
  const cached = getCached(categoryVideosCache, categoryKey);
  if (cached) return cached;

  const data = await fetchJson<MediatorCategoryResponse>(
    `${MEDIATOR_BASE}/categories/E/${encodeURIComponent(categoryKey)}?detailed=1&clientType=www`,
  );

  const items: FeaturedVideoItem[] = [];
  const seen = new Set<string>();
  for (const m of data.category?.media ?? []) {
    const mapped = mapMediatorItem(m, 'latest', data.category?.name || categoryKey);
    if (mapped && !seen.has(mapped.lank)) {
      seen.add(mapped.lank);
      items.push(mapped);
    }
  }

  // Some container categories hold subcategories with media; grab the first few if media is empty
  if (items.length === 0 && (data.category?.subcategories?.length ?? 0) > 0) {
    const subKeys = data.category!.subcategories!
      .slice(0, 3)
      .map((s) => s.key)
      .filter((k): k is string => Boolean(k));
    const subResults = await Promise.allSettled(
      subKeys.map((k) =>
        fetchJson<MediatorCategoryResponse>(
          `${MEDIATOR_BASE}/categories/E/${encodeURIComponent(k)}?detailed=1&clientType=www`,
        ),
      ),
    );
    for (const sr of subResults) {
      if (sr.status !== 'fulfilled') continue;
      for (const m of (sr.value.category?.media ?? []).slice(0, 6)) {
        const mapped = mapMediatorItem(
          m,
          'latest',
          sr.value.category?.name || data.category?.name || categoryKey,
        );
        if (mapped && !seen.has(mapped.lank)) {
          seen.add(mapped.lank);
          items.push(mapped);
        }
      }
    }
  }

  setCached(categoryVideosCache, categoryKey, items.slice(0, 30), VIDEOS_CACHE_TTL_MS);
  return items.slice(0, 30);
}

function formatVttTimestamp(raw: string): string {
  const match = raw.match(/(\d{2}):(\d{2}):(\d{2})[.,]\d{3}/);
  if (!match) return '';
  const hh = Number.parseInt(match[1], 10);
  const mm = match[2];
  const ss = match[3];
  return hh > 0 ? `${hh}:${mm}:${ss}` : `${Number.parseInt(mm, 10)}:${ss}`;
}

export function parseWebVtt(vtt: string): VideoTranscriptLine[] {
  const normalized = vtt.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const blocks = normalized.split(/\n{2,}/);
  const lines: VideoTranscriptLine[] = [];

  for (const block of blocks) {
    const rawLines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (rawLines.length === 0) continue;
    if (/^WEBVTT|^NOTE|^STYLE|^REGION/i.test(rawLines[0])) continue;

    let timeIdx = rawLines.findIndex((l) => l.includes('-->'));
    if (timeIdx === -1) continue;

    const timeLine = rawLines[timeIdx];
    const startPart = timeLine.split('-->')[0]?.trim() || '';
    const timestamp = formatVttTimestamp(startPart);
    const textLines = rawLines
      .slice(timeIdx + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/\u200b/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!textLines) continue;
    if (lines.length > 0 && lines[lines.length - 1].text === textLines) {
      continue;
    }
    lines.push({ timestamp, text: textLines });
  }

  return lines;
}

export async function resolveVideoTranscript(params: {
  lank?: string;
  url?: string;
  title?: string;
}): Promise<VideoTranscriptResponse> {
  let lank = isValidLank(params.lank) ? params.lank.trim() : null;
  const rawUrl = params.url?.trim() || '';

  if (!lank && rawUrl) {
    if (!isAllowedJwVideoPageUrl(rawUrl)) {
      throw new Error('Only official jw.org and wol.jw.org video URLs are allowed.');
    }
    try {
      const parsed = new URL(rawUrl);
      const qLank = parsed.searchParams.get('lank');
      if (isValidLank(qLank)) {
        lank = qLank.trim();
      } else if (parsed.hostname.toLowerCase() === 'www.jw.org' && parsed.pathname.startsWith('/en/library/videos/')) {
        lank = await resolveLankFromJwVideoPage(parsed.toString());
      } else if (parsed.hostname.toLowerCase() === 'wol.jw.org') {
        const { url: resolvedUrl, text: html } = await fetchText(parsed.toString());
        const resolvedQ = new URL(resolvedUrl).searchParams.get('lank');
        if (isValidLank(resolvedQ)) {
          lank = resolvedQ.trim();
        } else {
          const match = html.match(/lank=([A-Za-z0-9._-]+_VIDEO)/i);
          if (match && isValidLank(match[1])) lank = match[1];
        }
      }
    } catch {
      // Fall through to error if still missing
    }
  }

  if (!lank) {
    throw new Error('Could not find a video transcript identifier for this link.');
  }

  const cached = getCached(transcriptCache, lank);
  if (cached) return cached;

  const data = await fetchJson<{ media?: MediatorMediaItem[] }>(
    `${MEDIATOR_BASE}/media-items/E/${encodeURIComponent(lank)}?clientType=www`,
  );
  const media = data.media?.[0];
  if (!media) {
    throw new Error('This video could not be found in the official media library.');
  }

  const subtitleUrl = pickMediatorSubtitle(media.files);
  if (!subtitleUrl) {
    throw new Error('No English transcript (subtitles) is published for this video yet.');
  }

  const { text: vtt } = await fetchText(subtitleUrl);
  const lines = parseWebVtt(vtt);
  if (lines.length === 0) {
    throw new Error('The transcript file for this video was empty.');
  }

  const fullText = lines.map((l) => l.text).join(' ');
  const response: VideoTranscriptResponse = {
    title: cleanText(media.title || params.title || 'Video Transcript'),
    lank,
    duration: media.durationFormattedMinSec || null,
    description: cleanText(media.description || ''),
    jwUrl:
      rawUrl && isAllowedHostUrl(rawUrl, 'www.jw.org', '/en/library/videos/')
        ? rawUrl
        : `https://www.jw.org/finder?wtlocale=E&lank=${encodeURIComponent(lank)}`,
    thumbnailUrl: pickMediatorImage(media.images),
    subtitleUrl,
    lines,
    fullText,
    fetchedAt: new Date().toISOString(),
  };

  setCached(transcriptCache, lank, response, TRANSCRIPT_CACHE_TTL_MS);
  return response;
}
