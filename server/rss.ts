import { XMLParser } from 'fast-xml-parser';
import * as cheerio from 'cheerio';

export const JW_NEWS_RSS_URL =
  'https://www.jw.org/en/news/rss/FullNewsRSS/feed.xml';

const ALLOWED_ARTICLE_HOST = 'www.jw.org';
const ALLOWED_IMAGE_HOST = 'cms-imgp.jw-cdn.org';
const REQUEST_TIMEOUT_MS = 12000;

export type NewsCategory =
  | 'Legal & Rights'
  | 'Governing Body'
  | 'Disaster Relief'
  | 'Ministry & Events'
  | 'Newsroom';

export interface NewsArticle {
  id: string;
  rawTitle: string;
  kicker: string;
  title: string;
  link: string;
  pubDate: string;
  publishedAt: string;
  region: string;
  category: NewsCategory;
  summary: string;
  imageUrl: string | null;
  thumbnailUrl: string | null;
}

export interface ArticleDetail {
  url: string;
  title: string;
  description: string;
  imageUrl: string | null;
  publishedLabel: string | null;
  paragraphs: string[];
}

export interface ParsedRssFeed {
  feedTitle: string;
  feedDescription: string;
  feedUrl: string;
  fetchedAt: string;
  articles: NewsArticle[];
}

interface RawRssItem {
  guid?: string | { '#text'?: string };
  title?: string;
  link?: string;
  description?: string;
  pubDate?: string;
}

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: true,
  parseTagValue: false,
});

function isAllowedUrl(raw: string, expectedHost: string, pathPrefix: string): boolean {
  try {
    const parsed = new URL(raw);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname.toLowerCase() === expectedHost &&
      parsed.pathname.startsWith(pathPrefix)
    );
  } catch {
    return false;
  }
}

export function isAllowedJwArticleUrl(raw: string): boolean {
  return isAllowedUrl(raw, ALLOWED_ARTICLE_HOST, '/en/news/');
}

export function isAllowedJwImageUrl(raw: string): boolean {
  return (
    isAllowedUrl(raw, ALLOWED_IMAGE_HOST, '/img/') ||
    isAllowedUrl(raw, 'wol.jw.org', '/en/wol/mp/')
  );
}

function formatRegionFromUrl(link: string): string {
  try {
    const pathname = new URL(link).pathname;
    const match = pathname.match(/\/en\/news\/region\/([^/]+)\//i);
    if (!match) return 'Global';
    const slug = decodeURIComponent(match[1]).replace(/[-_]+/g, ' ');
    return slug
      .split(' ')
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
      .join(' ');
  } catch {
    return 'Global';
  }
}

function normalizeAllCapsSegment(segment: string): string {
  const letters = segment.replace(/[^A-Za-z]/g, '');
  if (letters.length > 4 && letters === letters.toUpperCase()) {
    return segment
      .toLowerCase()
      .replace(/(^|[\s—–-])([a-z])/g, (_, sep: string, ch: string) => sep + ch.toUpperCase());
  }
  return segment;
}

function splitTitleAndKicker(rawTitle: string): { kicker: string; title: string } {
  const parts = rawTitle
    .split('|')
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length >= 2) {
    const kicker = parts[0]
      .toLowerCase()
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
    const headline = parts
      .slice(1)
      .map((part) => normalizeAllCapsSegment(part))
      .join(' — ');
    return { kicker, title: headline };
  }

  return { kicker: 'News Releases', title: normalizeAllCapsSegment(rawTitle.trim()) };
}

function classifyArticle(title: string, summary: string, region: string): NewsCategory {
  const text = `${title} ${summary} ${region}`.toLowerCase();
  if (/governing body update/.test(text)) {
    return 'Governing Body';
  }
  if (/flood|earthquake|hurricane|typhoon|cyclone|wildfire|disaster|storm|rain|relief|drought/.test(text)) {
    return 'Disaster Relief';
  }
  if (/imprison|convict|sentence|court|arrest|raid|ban|dies while|legal|persecut|detain|release|acquitted|trial|prosecut/.test(text)) {
    return 'Legal & Rights';
  }
  if (/convention|campaign|preaching|assembly|memorial|dedication|branch|baptis|bible|language|school|kingdom hall/.test(text)) {
    return 'Ministry & Events';
  }
  return 'Newsroom';
}

function upgradeToLandscapeImage(smUrl: string): string {
  // jw-cdn.org serves `_univ_lsr_lg.jpg` alongside `_univ_sqs_sm.jpg` for crisp editorial framing
  if (smUrl.includes('_univ_sqs_sm.jpg')) {
    return smUrl.replace('_univ_sqs_sm.jpg', '_univ_lsr_lg.jpg');
  }
  return smUrl;
}

function extractDescriptionParts(htmlFragment: string): {
  summary: string;
  thumbnailUrl: string | null;
  imageUrl: string | null;
} {
  if (!htmlFragment) {
    return { summary: '', thumbnailUrl: null, imageUrl: null };
  }

  const $ = cheerio.load(htmlFragment);
  const rawImg = $('img').first().attr('src')?.trim() ?? '';
  const thumbnailUrl = isAllowedJwImageUrl(rawImg) ? rawImg : null;
  const imageUrl = thumbnailUrl ? upgradeToLandscapeImage(thumbnailUrl) : null;

  const paragraphText = $('p')
    .map((_, el) => $(el).text())
    .get()
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  const summary =
    paragraphText ||
    $.text()
      .replace(/\s+/g, ' ')
      .trim();

  return { summary, thumbnailUrl, imageUrl };
}

function parsePubDateToIso(pubDate: string): string {
  const parsed = new Date(pubDate);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toISOString();
  }
  return parsed.toISOString();
}

export function parseJwNewsRssXml(xmlString: string): ParsedRssFeed {
  const parsed = xmlParser.parse(xmlString) as {
    rss?: {
      channel?: {
        title?: string;
        description?: string;
        item?: RawRssItem | RawRssItem[];
      };
    };
  };

  const channel = parsed?.rss?.channel;
  if (!channel) {
    throw new Error('Unexpected RSS structure: missing channel element.');
  }

  const rawItems = Array.isArray(channel.item)
    ? channel.item
    : channel.item
      ? [channel.item]
      : [];

  const articles: NewsArticle[] = [];

  for (const item of rawItems) {
    const rawLink = typeof item.link === 'string' ? item.link.trim() : '';
    if (!isAllowedJwArticleUrl(rawLink)) {
      continue;
    }

    const rawGuid =
      typeof item.guid === 'string'
        ? item.guid.trim()
        : typeof item.guid?.['#text'] === 'string'
          ? item.guid['#text'].trim()
          : '';
    const id = rawGuid || rawLink;

    const rawTitle = typeof item.title === 'string' ? item.title.trim() : 'Untitled release';
    const { kicker, title } = splitTitleAndKicker(rawTitle);
    const pubDate = typeof item.pubDate === 'string' ? item.pubDate.trim() : '';
    const publishedAt = parsePubDateToIso(pubDate);
    const region = formatRegionFromUrl(rawLink);
    const rawDescription = typeof item.description === 'string' ? item.description : '';
    const { summary, thumbnailUrl, imageUrl } = extractDescriptionParts(rawDescription);
    const category = classifyArticle(title, summary, region);

    articles.push({
      id,
      rawTitle,
      kicker,
      title,
      link: rawLink,
      pubDate,
      publishedAt,
      region,
      category,
      summary,
      imageUrl,
      thumbnailUrl,
    });
  }

  articles.sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
  );

  return {
    feedTitle: typeof channel.title === 'string' ? channel.title : 'JW.ORG Newsroom',
    feedDescription:
      typeof channel.description === 'string'
        ? channel.description.trim()
        : 'Recent news releases and updates from jw.org',
    feedUrl: JW_NEWS_RSS_URL,
    fetchedAt: new Date().toISOString(),
    articles,
  };
}

export async function fetchJwNewsroomFeed(): Promise<ParsedRssFeed> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(JW_NEWS_RSS_URL, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      },
    });

    if (!response.ok) {
      throw new Error(`JW.ORG RSS feed returned HTTP ${response.status}.`);
    }

    const xml = await response.text();
    if (!xml.includes('<rss') && !xml.includes('<channel')) {
      throw new Error('JW.ORG RSS feed returned an unexpected response payload.');
    }

    return parseJwNewsRssXml(xml);
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchJwArticleDetail(articleUrl: string): Promise<ArticleDetail> {
  if (!isAllowedJwArticleUrl(articleUrl)) {
    throw new Error('Only official jw.org newsroom article URLs are supported.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(articleUrl, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Accept: 'text/html,application/xhtml+xml',
      },
    });

    if (!response.ok) {
      throw new Error(`Article page returned HTTP ${response.status}.`);
    }

    const html = await response.text();
    const $ = cheerio.load(html);

    const ogTitle =
      $('meta[property="og:title"]').attr('content')?.trim() ||
      $('h1').first().text().trim() ||
      'JW.ORG Newsroom';
    const description =
      $('meta[property="og:description"]').attr('content')?.trim() ||
      $('meta[name="description"]').attr('content')?.trim() ||
      '';
    const ogImage = $('meta[property="og:image"]').attr('content')?.trim() || '';
    const imageUrl = isAllowedJwImageUrl(ogImage) ? ogImage : null;
    const publishedLabel =
      $('time').first().text().trim() ||
      $('.pubDate, .contextTitle').first().text().trim() ||
      null;

    // Extract clean plain-text body paragraphs from the article container
    const container =
      $('article').first().length > 0
        ? $('article').first()
        : $('#article').first().length > 0
          ? $('#article').first()
          : $('.article').first().length > 0
            ? $('.article').first()
            : $('main').first();

    const paragraphs: string[] = [];
    container.find('p').each((_, el) => {
      const text = $(el).text().replace(/\s+/g, ' ').trim();
      if (
        text.length >= 40 &&
        !text.toLowerCase().startsWith('copyright ©') &&
        !text.toLowerCase().includes('jw.org uses cookies')
      ) {
        paragraphs.push(text);
      }
    });

    const uniqueParagraphs = Array.from(new Set(paragraphs)).slice(0, 12);

    return {
      url: articleUrl,
      title: ogTitle,
      description,
      imageUrl,
      publishedLabel,
      paragraphs: uniqueParagraphs,
    };
  } finally {
    clearTimeout(timer);
  }
}
