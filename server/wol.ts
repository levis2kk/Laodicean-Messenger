import * as cheerio from 'cheerio';

const WOL_ORIGIN = 'https://wol.jw.org';
const REQUEST_TIMEOUT_MS = 14000;

export const BELIEFS_CLARIFIED_URL =
  'https://wol.jw.org/en/wol/d/r1/lp-e/1200277174';
export const BELIEFS_CLARIFIED_ARCHIVE_URL =
  'https://wol.jw.org/en/wol/d/r1/lp-e/1200028612';
export const QUESTIONS_FROM_READERS_URL =
  'https://wol.jw.org/en/wol/d/r1/lp-e/1200274728';

export interface RichSegment {
  text: string;
  href?: string;
  kind?: 'scripture' | 'publication' | 'footnote' | 'external';
  footnoteId?: string;
}

export interface WolReference {
  label: string;
  url: string;
  kind?: 'scripture' | 'publication' | 'footnote' | 'external';
}

export interface WolFootnote {
  id: string;
  marker: string;
  text: string;
  segments: RichSegment[];
}

export interface MeetingImage {
  id: string;
  url: string;
  smallUrl?: string | null;
  caption?: string;
  description?: string;
  credit?: string;
  width?: number;
  height?: number;
  afterIndex?: number;
}

export interface MeetingVideo {
  id: string;
  title: string;
  duration?: string;
  url: string;
  lank?: string;
  thumbnailUrl?: string | null;
  context?: string;
}

export interface MeetingQuestion {
  id: string;
  numberLabel: string;
  sectionLabel?: string;
  question: string;
  questionSegments: RichSegment[];
  context: string;
  contextBlocks: RichSegment[][];
  citedUrls?: string[];
  images?: MeetingImage[];
}

export interface CbsParagraph {
  id: string;
  numberLabel?: string;
  heading?: string;
  text: string;
  segments: RichSegment[];
  images?: MeetingImage[];
}

export interface CbsBox {
  title: string;
  paragraphs: { text: string; segments: RichSegment[] }[];
  images?: MeetingImage[];
}

export interface CongregationBibleStudy {
  assignment: string;
  duration: string;
  title: string;
  subtitle: string;
  bibleAccount?: string;
  bibleAccountSegments?: RichSegment[];
  sourceUrl: string;
  additionalLinks: { label: string; url: string }[];
  paragraphs: CbsParagraph[];
  boxes: CbsBox[];
  introImages?: MeetingImage[];
  questions: MeetingQuestion[];
  footnotes: WolFootnote[];
  videos?: MeetingVideo[];
  fullTextSnippet: string;
}

export interface MeetingSectionItem {
  heading: string;
  duration: string;
  points: string[];
  pointSegments: RichSegment[][];
  questions: string[];
  questionSegments: RichSegment[][];
  images?: MeetingImage[];
  videos?: MeetingVideo[];
}

export interface MeetingSectionGroup {
  title: string;
  images?: MeetingImage[];
  items: MeetingSectionItem[];
}

export interface WeeklyMeetingData {
  id: string;
  year: number;
  week: number;
  dateRange: string;
  wolUrl: string;
  fetchedAt: string;
  nextWeekPreview: {
    dateRange: string;
    bibleReading: string;
  } | null;
  midweek: {
    title: string;
    bibleReading: string;
    openingSong: string;
    middleSong: string;
    closingSong: string;
    sourceUrl: string;
    sections: MeetingSectionGroup[];
    questions: MeetingQuestion[];
    bibleStudy: CongregationBibleStudy | null;
  } | null;
  watchtower: {
    title: string;
    dateLabel: string;
    song: string;
    themeScripture: string;
    themeScriptureSegments: RichSegment[];
    focus: string;
    sourceLabel: string;
    sourceUrl: string;
    studyQuestions: MeetingQuestion[];
    reviewQuestions: string[];
    footnotes: WolFootnote[];
    videos?: MeetingVideo[];
    fullTextSnippet: string;
  } | null;
}

export interface BeliefEntry {
  id: string;
  year: string | null;
  yearNum: number;
  group: 'timeline' | 'topic';
  text: string;
  segments: RichSegment[];
  scriptures: WolReference[];
  references: WolReference[];
}

export interface BeliefsResponse {
  sourceUrl: string;
  archiveIncluded: boolean;
  fetchedAt: string;
  total: number;
  years: string[];
  entries: BeliefEntry[];
}

export interface ReaderQuestionEntry {
  id: string;
  mode: 'topic' | 'scripture';
  groupLabel: string;
  question: string;
  segments: RichSegment[];
  yearNum: number;
  references: WolReference[];
}

export interface ReaderQuestionsResponse {
  sourceUrl: string;
  fetchedAt: string;
  total: number;
  topicCount: number;
  scriptureCount: number;
  entries: ReaderQuestionEntry[];
}

export interface WolArticleDetail {
  url: string;
  title: string;
  publication: string;
  paragraphs: { text: string; segments: RichSegment[] }[];
  footnotes: WolFootnote[];
}

export function isAllowedWolUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname.toLowerCase() === 'wol.jw.org' &&
      parsed.pathname.startsWith('/en/wol/')
    );
  } catch {
    return false;
  }
}

export function isAllowedExternalJwLink(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'www.jw.org' || host === 'jw.org' || host === 'wol.jw.org';
  } catch {
    return false;
  }
}

export function buildWolLookupUrl(query: string): string {
  const clean = query.trim().slice(0, 120);
  return `${WOL_ORIGIN}/en/wol/l/r1/lp-e?q=${encodeURIComponent(clean)}`;
}

function toAbsoluteLink(href: string | undefined): {
  url: string;
  kind: 'scripture' | 'publication' | 'footnote' | 'external';
} | null {
  if (!href) return null;
  try {
    if (href.startsWith('http://') || href.startsWith('https://')) {
      if (isAllowedWolUrl(href)) {
        const lower = href.toLowerCase();
        if (lower.includes('/wol/bc/')) return { url: href, kind: 'scripture' };
        if (lower.includes('/wol/fn/')) return { url: href, kind: 'footnote' };
        return { url: href, kind: 'publication' };
      }
      if (isAllowedExternalJwLink(href)) {
        return { url: href, kind: 'external' };
      }
      return null;
    }
    const abs = new URL(href, WOL_ORIGIN).toString();
    if (!isAllowedWolUrl(abs)) return null;
    if (abs.includes('/wol/bc/')) return { url: abs, kind: 'scripture' };
    if (abs.includes('/wol/fn/')) return { url: abs, kind: 'footnote' };
    return { url: abs, kind: 'publication' };
  } catch {
    return null;
  }
}

function cleanText(raw: string): string {
  return raw
    .replace(/\u200b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function toAbsoluteWolImageUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const abs = new URL(raw.trim(), WOL_ORIGIN).toString();
    const parsed = new URL(abs);
    if (
      parsed.protocol === 'https:' &&
      parsed.hostname.toLowerCase() === 'wol.jw.org' &&
      parsed.pathname.startsWith('/en/wol/mp/')
    ) {
      return abs;
    }
    return null;
  } catch {
    return null;
  }
}

function extractFigureImage(
  $: cheerio.CheerioAPI,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  figureEl: any,
  idPrefix: string,
  afterIndex?: number,
): MeetingImage | null {
  const $fig = $(figureEl);
  if ($fig.closest('.thumbnail').length > 0) return null;

  const $img = $fig.find('img').first();
  if (!$img.length) return null;

  const url = toAbsoluteWolImageUrl($img.attr('src'));
  if (!url) return null;

  const smallUrl = toAbsoluteWolImageUrl($img.attr('data-img-small-src'));
  const widthNum = Number($img.attr('width') || 0);
  const heightNum = Number($img.attr('height') || 0);

  const $creditEl = $fig.find('.imgCredit').first();
  const credit = $creditEl.length ? cleanText($creditEl.text()) : '';

  // Read figcaption text excluding imgCredit inside it
  let caption = '';
  const $capEl = $fig.find('figcaption').first();
  if ($capEl.length) {
    const $capClone = $capEl.clone();
    $capClone.find('.imgCredit').remove();
    caption = cleanText($capClone.text());
  }

  // Metadata description from img alt, title, or aria-label
  const rawDesc =
    $img.attr('alt') || $img.attr('title') || $img.attr('aria-label') || '';
  let description = cleanText(rawDesc);
  if (
    description &&
    caption &&
    description.toLowerCase() === caption.toLowerCase()
  ) {
    description = '';
  }

  // Skip thin decorative section/chapter banner dividers with no metadata
  if (
    heightNum > 0 &&
    heightNum <= 120 &&
    !caption &&
    !description &&
    !credit
  ) {
    return null;
  }

  const wrapperId = $fig.parent().attr('id') || '';
  return {
    id: `${idPrefix}-${wrapperId || Math.abs(url.length)}`,
    url,
    smallUrl,
    ...(caption ? { caption } : {}),
    ...(description ? { description } : {}),
    ...(credit ? { credit } : {}),
    ...(widthNum > 0 ? { width: widthNum } : {}),
    ...(heightNum > 0 ? { height: heightNum } : {}),
    ...(afterIndex !== undefined ? { afterIndex } : {}),
  };
}

function extractRichSegments(
  $: cheerio.CheerioAPI,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  containerEl: any,
): RichSegment[] {
  const segments: RichSegment[] = [];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const walk = (node: any) => {
    if (node.type === 'text') {
      const txt = (node.data || '').replace(/\u200b/g, '');
      if (txt) {
        if (segments.length > 0 && !segments[segments.length - 1].href) {
          segments[segments.length - 1].text += txt;
        } else {
          segments.push({ text: txt });
        }
      }
      return;
    }
    if (node.type !== 'tag') return;

    const tag = String(node.name || '').toLowerCase();
    if (tag === 'a') {
      const $a = $(node);
      const rawText = $a.text().replace(/\u200b/g, '');
      if (!rawText) return;
      const resolved = toAbsoluteLink($a.attr('href'));
      if (resolved) {
        const cls = $a.attr('class') || '';
        const isFn =
          resolved.kind === 'footnote' ||
          cls.split(/\s+/).includes('fn') ||
          $a.attr('data-fn') !== undefined;
        const fnMatch = resolved.url.match(/\/fn\/[^/]+\/[^/]+\/[^/]+\/(\d+)/);
        segments.push({
          text: rawText,
          href: resolved.url,
          kind: isFn
            ? 'footnote'
            : cls.split(/\s+/).includes('b')
              ? 'scripture'
              : resolved.kind,
          ...(isFn ? { footnoteId: fnMatch ? `fn-${fnMatch[1]}` : `fn-${rawText.trim()}` } : {}),
        });
      } else {
        segments.push({ text: rawText });
      }
      return;
    }

    if (node.children) {
      for (const child of node.children) {
        walk(child);
      }
    }
  };

  walk(containerEl);

  // Normalize whitespace gently on leading/trailing unlinked text segments
  return segments
    .map((seg) => ({
      ...seg,
      text: seg.text.replace(/\s+/g, ' '),
    }))
    .filter((seg, idx, arr) => {
      if (seg.href) return seg.text.trim().length > 0;
      if (idx === 0 && arr.length > 1) return seg.text.trimStart().length > 0;
      return seg.text.length > 0;
    });
}

function extractFootnotes($: cheerio.CheerioAPI): WolFootnote[] {
  const footnotes: WolFootnote[] = [];
  const seen = new Set<string>();

  $('article .groupFootnote p, #article .groupFootnote p, article .footnote p, #article .footnote p').each(
    (idx, el) => {
      const $el = $(el);
      const rawText = cleanText($el.text());
      if (!rawText) return;
      const markerEl = $el.find('a.fn, a[href*="/wol/fn/"]').first();
      const markerRaw =
        cleanText(markerEl.text()) ||
        rawText.match(/^([a-z*†‡\d]+)\s/)?.[1] ||
        String.fromCharCode(97 + idx);
      const fnHref = markerEl.attr('href') || '';
      const fnMatch = fnHref.match(/\/fn\/[^/]+\/[^/]+\/[^/]+\/(\d+)/);
      const id = fnMatch ? `fn-${fnMatch[1]}` : `fn-${idx}`;
      if (seen.has(rawText)) return;
      seen.add(rawText);

      footnotes.push({
        id,
        marker: markerRaw,
        text: rawText,
        segments: extractRichSegments($, el),
      });
    },
  );

  return footnotes;
}

async function fetchWolHtml(url: string): Promise<{ html: string; finalUrl: string }> {
  if (!isAllowedWolUrl(url)) {
    throw new Error('Only official wol.jw.org URLs are permitted.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        Accept: 'text/html,application/xhtml+xml',
      },
    });

    if (!res.ok) {
      throw new Error(`WOL returned HTTP ${res.status}.`);
    }
    if (!isAllowedWolUrl(res.url)) {
      throw new Error('Redirect resolved outside wol.jw.org.');
    }
    const html = await res.text();
    return { html, finalUrl: res.url };
  } finally {
    clearTimeout(timer);
  }
}

function getIsoWeekForOffset(weekOffset: number): { year: number; week: number } {
  const now = new Date();
  const shifted = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + weekOffset * 7),
  );
  const dayNum = shifted.getUTCDay() || 7;
  shifted.setUTCDate(shifted.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(shifted.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((shifted.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return { year: shifted.getUTCFullYear(), week: weekNo };
}

function extractYearFromRefLabel(label: string): number {
  const mDot = label.match(/\b(?:w|g|wp|yb|km|rr|kr)(\d{2})\./i);
  if (mDot) {
    const yy = Number(mDot[1]);
    return yy <= 40 ? 2000 + yy : 1900 + yy;
  }
  const mSpace = label.match(/\b(?:w|g|wp|yb|km|rr|kr)(\d{2})\s/i);
  if (mSpace) {
    const yy = Number(mSpace[1]);
    return yy <= 40 ? 2000 + yy : 1900 + yy;
  }
  const mFull = label.match(/\b(18|19|20)\d{2}\b/);
  if (mFull) return Number(mFull[0]);
  return 0;
}

function parseWatchtowerStudy(
  html: string,
  sourceUrl: string,
  sourceLabel: string,
): NonNullable<WeeklyMeetingData['watchtower']> {
  const $ = cheerio.load(html);
  const title = cleanText($('article h1').first().text()) || 'Watchtower Study';
  const dateLabel = cleanText($('article .contextTtl').first().text());
  const song = cleanText(
    $('article .pubRefs')
      .filter((_, el) => /song/i.test($(el).text()))
      .first()
      .text(),
  );
  const themeEl = $('article .themeScrp').first();
  const themeScripture = cleanText(themeEl.text());
  const themeScriptureSegments =
    themeEl.length > 0 ? extractRichSegments($, themeEl[0]) : [];
  const focus = cleanText(
    $('article .pubRefs')
      .filter((_, el) => {
        const txt = cleanText($(el).text());
        return txt.length > 20 && !/^song\s/i.test(txt) && !/^focus$/i.test(txt);
      })
      .first()
      .text(),
  );

  const studyQuestions: MeetingQuestion[] = [];
  const allBodyParagraphs: string[] = [];
  const footnotes = extractFootnotes($);

  const bodyRoot = $('article .bodyTxt').first();
  let currentQuestion: {
    numberLabel: string;
    question: string;
    questionSegments: RichSegment[];
    paras: string[];
    paraBlocks: RichSegment[][];
    images: MeetingImage[];
  } | null = null;
  const seenWtImgUrls = new Set<string>();

  const flushQuestion = () => {
    if (!currentQuestion) return;
    studyQuestions.push({
      id: `wt-q-${studyQuestions.length + 1}`,
      numberLabel: currentQuestion.numberLabel,
      question: currentQuestion.question,
      questionSegments: currentQuestion.questionSegments,
      context: currentQuestion.paras.join('\n\n').slice(0, 3200),
      contextBlocks: currentQuestion.paraBlocks,
      ...(currentQuestion.images.length > 0
        ? { images: currentQuestion.images }
        : {}),
    });
    currentQuestion = null;
  };

  bodyRoot.find('p, figure').each((_, el) => {
    const $el = $(el);
    if ($el.closest('.boxSupplement, .blockTeach, .groupFootnote, .footnote').length > 0) {
      return;
    }
    const tag = el.tagName.toLowerCase();
    if (tag === 'figure') {
      const afterIdx = currentQuestion ? currentQuestion.paraBlocks.length - 1 : -1;
      const img = extractFigureImage(
        $,
        el,
        `wt-img-${studyQuestions.length + 1}-${seenWtImgUrls.size + 1}`,
        afterIdx,
      );
      if (img && !seenWtImgUrls.has(img.url)) {
        seenWtImgUrls.add(img.url);
        if (currentQuestion) {
          currentQuestion.images.push(img);
        }
      }
      return;
    }
    if ($el.closest('figure').length > 0 || $el.hasClass('imgCredit')) {
      return;
    }
    const text = cleanText($el.text());
    if (!text) return;

    const segs = extractRichSegments($, el);

    if ($el.hasClass('qu')) {
      flushQuestion();
      const numMatch = text.match(/^(\d+(?:\s*[-–,]\s*\d+)?)\.\s*(.+)$/);
      currentQuestion = {
        numberLabel: numMatch ? numMatch[1].replace(/\s+/g, '') : `${studyQuestions.length + 1}`,
        question: numMatch ? numMatch[2] : text,
        questionSegments: segs,
        paras: [],
        paraBlocks: [],
        images: [],
      };
    } else if (currentQuestion) {
      currentQuestion.paras.push(text);
      currentQuestion.paraBlocks.push(segs);
      allBodyParagraphs.push(text);
    } else {
      allBodyParagraphs.push(text);
    }
  });
  flushQuestion();

  const reviewQuestions: string[] = [];
  $('article .blockTeach, article .boxSupplement').each((_, box) => {
    const heading = cleanText($(box).find('h2, h3, .title').first().text());
    if (/how would you answer/i.test(heading)) {
      $(box)
        .find('li, p')
        .each((__, item) => {
          const t = cleanText($(item).text());
          if (t && t.length > 10 && !/how would you answer/i.test(t)) {
            reviewQuestions.push(t);
          }
        });
    }
  });

  const wtVideos = extractMeetingVideosFromScope($, $('article'), 'wt-vid');

  return {
    title,
    dateLabel,
    song,
    themeScripture,
    themeScriptureSegments,
    focus,
    sourceLabel,
    sourceUrl,
    studyQuestions,
    reviewQuestions: Array.from(new Set(reviewQuestions)).slice(0, 6),
    footnotes,
    ...(wtVideos.length > 0 ? { videos: wtVideos } : {}),
    fullTextSnippet: allBodyParagraphs.join('\n').slice(0, 6000),
  };
}

function resolveWolThumbnailUrl(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed, WOL_ORIGIN);
    if (
      parsed.protocol === 'https:' &&
      ((parsed.hostname.toLowerCase() === 'wol.jw.org' &&
        parsed.pathname.startsWith('/en/wol/mp/')) ||
        (parsed.hostname.toLowerCase() === 'cms-imgp.jw-cdn.org' &&
          parsed.pathname.startsWith('/img/')))
    ) {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function extractVideoFromAnchor(
  $: cheerio.CheerioAPI,
  el: Parameters<cheerio.CheerioAPI>[0],
  id: string,
  context?: string,
): MeetingVideo | null {
  const $a = $(el);
  const href = ($a.attr('href') || '').trim();
  const dataVideo = ($a.attr('data-video') || '').trim();
  if (!href && !dataVideo) return null;

  let lank: string | undefined;
  let url = '';

  const lankMatch = href.match(/[?&]lank=([A-Za-z0-9._-]+_VIDEO)/i);
  if (lankMatch) {
    lank = lankMatch[1];
    url = `https://www.jw.org/finder?lank=${encodeURIComponent(lank)}&wtlocale=E`;
  } else if (dataVideo.startsWith('webpubvid://')) {
    const pubM = dataVideo.match(/[?&]pub=([A-Za-z0-9-]+)/i);
    const trackM = dataVideo.match(/[?&]track=(\d+)/i);
    const docM = dataVideo.match(/[?&]docid=(\d+)/i);
    if (pubM && trackM) {
      lank = `pub-${pubM[1]}_${trackM[1]}_VIDEO`;
      url = `https://www.jw.org/finder?lank=${encodeURIComponent(lank)}&wtlocale=E`;
    } else if (docM) {
      lank = `docid-${docM[1]}_1_VIDEO`;
      url = `https://www.jw.org/finder?lank=${encodeURIComponent(lank)}&wtlocale=E`;
    }
  }

  if (!lank && !url) return null;

  const parentText = cleanText($a.closest('p, li').text());
  const rawAnchorText = cleanText($a.text());
  const imgEl = $a.find('img').first();
  const thumb =
    resolveWolThumbnailUrl(imgEl.attr('src')) ||
    resolveWolThumbnailUrl(imgEl.attr('data-img-small-src'));

  // Determine best display title
  let title = rawAnchorText;
  let duration: string | undefined;

  if (!title || /^play the video$/i.test(title) || /^watch$/i.test(title) || /^video$/i.test(title)) {
    const afterPlay = parentText.match(/play the video\s+(.+?)(?:\.\s+Then|\.\s+Discuss|\.\s*$|\(|$)/i);
    if (afterPlay && afterPlay[1]) {
      title = cleanText(afterPlay[1]);
    } else {
      const emText = cleanText($a.closest('p, li').find('em, strong').text());
      title = emText && !/^play the video$/i.test(emText) ? emText : parentText.slice(0, 90);
    }
  }

  const durMatch = (rawAnchorText || parentText).match(/\((\d+:\d{2})\)/);
  if (durMatch) {
    duration = durMatch[1];
  }
  title = cleanText(title.replace(/\s*\(\d+:\d{2}\)\s*$/, '').replace(/^play the video\s+/i, ''));
  if (!title || title.length < 2) title = 'Meeting Video';

  return {
    id,
    title,
    ...(duration ? { duration } : {}),
    url,
    ...(lank ? { lank } : {}),
    ...(thumb ? { thumbnailUrl: thumb } : {}),
    ...(context ? { context } : {}),
  };
}

function extractMeetingVideosFromScope(
  $: cheerio.CheerioAPI,
  scope: ReturnType<cheerio.CheerioAPI>,
  idPrefix: string,
  context?: string,
): MeetingVideo[] {
  const byKey = new Map<string, MeetingVideo>();
  scope.find('a[href*="lank="], a[data-video]').each((_, el) => {
    const vid = extractVideoFromAnchor($, el, `${idPrefix}-${byKey.size + 1}`, context);
    if (!vid) return;
    const key = vid.lank || vid.url;
    const existing = byKey.get(key);
    if (existing) {
      if (!existing.thumbnailUrl && vid.thumbnailUrl) existing.thumbnailUrl = vid.thumbnailUrl;
      if (!existing.duration && vid.duration) existing.duration = vid.duration;
      if ((existing.title === 'Meeting Video' || existing.title.length < 4) && vid.title.length >= 4) {
        existing.title = vid.title;
      }
      return;
    }
    byKey.set(key, vid);
  });
  return Array.from(byKey.values());
}

function parseMidweekMeeting(
  html: string,
  sourceUrl: string,
): NonNullable<WeeklyMeetingData['midweek']> {
  const $ = cheerio.load(html);
  const headings = $('article h1, article h2, article h3')
    .map((_, el) => cleanText($(el).text()))
    .get()
    .filter(Boolean);

  const title = headings[0] || 'Life and Ministry Meeting';
  const bibleReading = headings[1] || '';
  const openingSong =
    headings.find((h) => /opening comments/i.test(h)) ||
    headings.find((h) => /^song\s+\d+/i.test(h)) ||
    '';
  const closingSong =
    headings.find((h) => /concluding comments/i.test(h)) || '';
  const middleSong =
    headings.find(
      (h) =>
        /^song\s+\d+/i.test(h) &&
        !/opening comments|concluding comments/i.test(h),
    ) || '';

  const sectionHeaders = [
    'TREASURES FROM GOD’S WORD',
    'APPLY YOURSELF TO THE FIELD MINISTRY',
    'LIVING AS CHRISTIANS',
  ];

  const sections: MeetingSectionGroup[] = [];
  let currentGroup: MeetingSectionGroup | null = null;
  let currentItem: MeetingSectionItem | null = null;
  const seenMwbImgUrls = new Set<string>();

  const commitItem = () => {
    if (currentGroup && currentItem) {
      currentGroup.items.push(currentItem);
      currentItem = null;
    }
  };
  const commitGroup = () => {
    commitItem();
    if (currentGroup && (currentGroup.items.length > 0 || (currentGroup.images?.length ?? 0) > 0)) {
      sections.push(currentGroup);
    }
    currentGroup = null;
  };

  $('article')
    .find('h2, h3, p, li, figure')
    .each((_, el) => {
      const $el = $(el);
      const tag = el.tagName.toLowerCase();

      if (tag === 'figure') {
        const afterIdx = currentItem ? currentItem.pointSegments.length - 1 : -1;
        const img = extractFigureImage(
          $,
          el,
          `mwb-img-${seenMwbImgUrls.size + 1}`,
          afterIdx,
        );
        if (img && !seenMwbImgUrls.has(img.url)) {
          seenMwbImgUrls.add(img.url);
          if (currentItem) {
            currentItem.images = [...(currentItem.images ?? []), img];
          } else if (currentGroup) {
            currentGroup.images = [...(currentGroup.images ?? []), img];
          }
        }
        return;
      }

      if ($el.closest('figure').length > 0 || $el.hasClass('imgCredit')) return;
      const text = cleanText($el.text());
      if (!text) return;

      const upper = text.toUpperCase().replace(/'/g, '’');
      if (tag === 'h2' && sectionHeaders.some((s) => upper.includes(s))) {
        commitGroup();
        const prettyTitle = text
          .toLowerCase()
          .replace(/(^|\s)([a-z])/g, (_, sep: string, ch: string) => sep + ch.toUpperCase());
        currentGroup = { title: prettyTitle, images: [], items: [] };
        return;
      }

      if (tag === 'h3' && /^\d+\./.test(text)) {
        commitItem();
        if (!currentGroup) {
          currentGroup = { title: 'Meeting Program', images: [], items: [] };
        }
        currentItem = {
          heading: text,
          duration: '',
          points: [],
          pointSegments: [],
          questions: [],
          questionSegments: [],
          images: [],
          videos: [],
        };
        return;
      }

      if (currentItem) {
        // Capture any video links embedded in this program item
        $el.find('a[href*="lank="], a[data-video]').each((__, aEl) => {
          const vid = extractVideoFromAnchor(
            $,
            aEl,
            `mwb-vid-${currentItem!.heading.split('.')[0] || 'x'}-${(currentItem!.videos?.length ?? 0) + 1}`,
            currentItem!.heading,
          );
          if (!vid) return;
          const existing = (currentItem!.videos ?? []).find(
            (v) => (v.lank && v.lank === vid.lank) || v.url === vid.url,
          );
          if (existing) {
            if (!existing.thumbnailUrl && vid.thumbnailUrl) existing.thumbnailUrl = vid.thumbnailUrl;
            if (!existing.duration && vid.duration) existing.duration = vid.duration;
            if (existing.title === 'Meeting Video' && vid.title !== 'Meeting Video') {
              existing.title = vid.title;
            }
          } else {
            currentItem!.videos = [...(currentItem!.videos ?? []), vid];
          }
        });

        const segs = extractRichSegments($, el);
        if (/^\(\d+\s*min\.?\)/i.test(text) && !currentItem.duration) {
          const m = text.match(/^\((\d+\s*min\.?)\)\s*(.*)$/i);
          if (m) {
            currentItem.duration = m[1];
            if (m[2]) {
              currentItem.points.push(m[2]);
              currentItem.pointSegments.push(segs);
            }
            return;
          }
        }
        if (tag === 'li' && text.length < 400) {
          if (text.includes('?')) {
            currentItem.questions.push(text);
            currentItem.questionSegments.push(segs);
          } else {
            currentItem.points.push(text);
            currentItem.pointSegments.push(segs);
          }
        } else if (tag === 'p' && text.length < 500) {
          if (text.includes('?') && !/^play the video/i.test(text)) {
            currentItem.questions.push(text);
            currentItem.questionSegments.push(segs);
          } else if (!currentItem.points.some((p) => p === text)) {
            currentItem.points.push(text);
            currentItem.pointSegments.push(segs);
          }
        }
      }
    });
  commitGroup();

  const questions: MeetingQuestion[] = [];
  for (const group of sections) {
    for (const item of group.items) {
      item.questions.forEach((q, qIdx) => {
        questions.push({
          id: `mwb-q-${questions.length + 1}`,
          numberLabel: item.heading.split('.')[0] || `${questions.length + 1}`,
          question: q,
          questionSegments: item.questionSegments[qIdx] ?? [{ text: q }],
          context: [item.heading, ...item.points.slice(0, 4)].join('\n').slice(0, 2000),
          contextBlocks: item.pointSegments.slice(0, 4),
          ...(qIdx === 0 && item.images && item.images.length > 0
            ? { images: item.images }
            : {}),
        });
      });
      if (
        item.questions.length === 0 &&
        /spiritual gems|bible study/i.test(item.heading)
      ) {
        const qTitle = item.heading.replace(/^\d+\.\s*/, '');
        questions.push({
          id: `mwb-q-${questions.length + 1}`,
          numberLabel: item.heading.split('.')[0] || `${questions.length + 1}`,
          question: qTitle,
          questionSegments: [{ text: qTitle }],
          context: item.points.slice(0, 4).join('\n').slice(0, 2000),
          contextBlocks: item.pointSegments.slice(0, 4),
        });
      }
    }
  }

  const cbsRef = extractCbsAssignment(html);

  return {
    title,
    bibleReading,
    openingSong,
    middleSong,
    closingSong,
    sourceUrl,
    sections,
    questions,
    bibleStudy: null,
    ...((cbsRef ? { _cbsRef: cbsRef } : {}) as object),
  } as NonNullable<WeeklyMeetingData['midweek']> & { _cbsRef?: CbsAssignmentRef };
}

interface CbsAssignmentRef {
  assignment: string;
  duration: string;
  primaryUrl: string;
  additionalLinks: { label: string; url: string }[];
}

function extractCbsAssignment(mwbHtml: string): CbsAssignmentRef | null {
  const $ = cheerio.load(mwbHtml);
  let result: CbsAssignmentRef | null = null;

  $('article h3').each((_, el) => {
    if (result) return;
    const heading = cleanText($(el).text());
    if (!/congregation bible study/i.test(heading)) return;

    const sib = $(el).next();
    if (!sib.length) return;
    const rawText = cleanText(sib.text());
    const durMatch = rawText.match(/^\((\d+\s*min\.?)\)\s*(.*)$/i);
    const duration = durMatch ? durMatch[1] : '30 min.';
    const assignment = durMatch ? durMatch[2].trim() : rawText;

    const links: { label: string; url: string }[] = [];
    sib.find('a').each((__, a) => {
      const label = cleanText($(a).text()).replace(/[,;]+$/, '');
      const resolved = toAbsoluteLink($(a).attr('href'));
      if (label && resolved && resolved.url.includes('/wol/')) {
        links.push({ label, url: resolved.url });
      }
    });

    if (links.length === 0) return;

    // Prefer the main chapter/lesson/book link when multiple links appear (e.g., "intro, timeline, and chap. 22")
    const primary =
      links.find((l) => /\b(chap|lesson|book|study|¶)/i.test(l.label)) ??
      links[links.length - 1];
    const additionalLinks = links.filter((l) => l.url !== primary.url);

    result = {
      assignment,
      duration,
      primaryUrl: primary.url,
      additionalLinks,
    };
  });

  return result;
}

function parseParagraphRange(assignment: string): [number, number] | null {
  const match = assignment.match(/¶\s*(\d+)(?:\s*[-–]\s*(\d+))?/);
  if (!match) return null;
  const start = Number(match[1]);
  const end = match[2] ? Number(match[2]) : start;
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return [Math.min(start, end), Math.max(start, end)];
}

function parseAssignedBoxes(assignment: string): string[] {
  const boxes: string[] = [];
  const pattern = /\bbox(?:es)?\s+([\w-]+(?:\s*(?:,|and)\s*[\w-]+)*)/gi;
  let m: RegExpExecArray | null;
  while ((m = pattern.exec(assignment)) !== null) {
    const parts = m[1].split(/\s*(?:,|and)\s*/i).map((s) => s.trim().toUpperCase());
    for (const part of parts) {
      if (part && /\d/.test(part)) boxes.push(part);
    }
  }
  return Array.from(new Set(boxes));
}

function questionRangeOverlaps(label: string, target: [number, number]): boolean {
  const nums = label.match(/\d+/g)?.map(Number) ?? [];
  if (nums.length === 0) return false;
  const qStart = Math.min(...nums);
  const qEnd = Math.max(...nums);
  return qStart <= target[1] && qEnd >= target[0];
}

function collectCitedPubUrls(segments: RichSegment[]): string[] {
  const urls: string[] = [];
  for (const seg of segments) {
    if (seg.href && seg.kind === 'publication' && isAllowedWolUrl(seg.href)) {
      urls.push(seg.href);
    }
  }
  return Array.from(new Set(urls));
}

function parseCongregationBibleStudy(
  html: string,
  finalUrl: string,
  ref: CbsAssignmentRef,
): CongregationBibleStudy {
  const $ = cheerio.load(html);
  const title = cleanText($('article h1').first().text()) || ref.assignment;
  const subtitle = cleanText($('article .contextTtl').first().text());
  const footnotes = extractFootnotes($);
  const bodyRoot = $('article .bodyTxt').first();

  const paraRange = parseParagraphRange(ref.assignment);
  const assignedBoxes = parseAssignedBoxes(ref.assignment);

  // Extract boxes (e.g., "26-A CONNECTIONS TO OTHER BIBLE BOOKS")
  const boxes: CbsBox[] = [];
  bodyRoot.find('.boxSupplement').each((_, boxEl) => {
    const $box = $(boxEl);
    const boxTitle = cleanText($box.find('h2, h3, .title').first().text());
    if (!boxTitle) return;
    if (assignedBoxes.length > 0) {
      const upperTitle = boxTitle.toUpperCase();
      if (!assignedBoxes.some((b) => upperTitle.startsWith(b) || upperTitle.includes(`${b} `))) {
        return;
      }
    } else if (paraRange) {
      // If a paragraph range is specified without explicit box labels, skip unrelated boxes
      return;
    }

    const boxParas: { text: string; segments: RichSegment[] }[] = [];
    const boxImages: MeetingImage[] = [];
    const seenBoxImgs = new Set<string>();
    $box.find('p, li, figure').each((__, pEl) => {
      const $p = $(pEl);
      if (pEl.tagName.toLowerCase() === 'figure') {
        const img = extractFigureImage(
          $,
          pEl,
          `cbs-box-${boxes.length + 1}-img-${seenBoxImgs.size + 1}`,
          boxParas.length - 1,
        );
        if (img && !seenBoxImgs.has(img.url)) {
          seenBoxImgs.add(img.url);
          boxImages.push(img);
        }
        return;
      }
      if ($p.closest('figure').length > 0 || $p.hasClass('imgCredit')) return;
      const t = cleanText($p.text());
      if (!t || /^(show|hide|show hide)$/i.test(t) || t === boxTitle) return;
      boxParas.push({
        text: t,
        segments: extractRichSegments($, pEl),
      });
    });

    if (boxParas.length > 0 || boxImages.length > 0) {
      boxes.push({
        title: boxTitle,
        paragraphs: boxParas.slice(0, 24),
        ...(boxImages.length > 0 ? { images: boxImages } : {}),
      });
    }
  });

  // Check if the publication uses standard numbered study questions (<p class="qu">)
  const hasQuQuestions = bodyRoot.find('p.qu').filter((_, el) => {
    return $(el).closest('.boxSupplement, .blockTeach, .groupFootnote, .footnote').length === 0;
  }).length > 0;

  const introImages: MeetingImage[] = [];
  const paragraphs: CbsParagraph[] = [];
  const questions: MeetingQuestion[] = [];
  const seenCbsImgUrls = new Set<string>();
  let bibleAccount: string | undefined;
  let bibleAccountSegments: RichSegment[] | undefined;

  // Capture any article-level lead/overview figures that sit just outside .bodyTxt (e.g., prophet portrait in gwt)
  $('article figure').each((_, el) => {
    const $fig = $(el);
    if ($fig.closest('.bodyTxt, .boxSupplement, .blockTeach, .thumbnail').length > 0) {
      return;
    }
    const img = extractFigureImage($, el, `cbs-intro-${introImages.length + 1}`);
    if (img && !seenCbsImgUrls.has(img.url)) {
      seenCbsImgUrls.add(img.url);
      introImages.push(img);
    }
  });

  if (hasQuQuestions) {
    // Style A: Numbered study-question publication (gwt, bt, rr, lff, etc.)
    let currentSectionHeading = '';
    let currentQ: {
      numberLabel: string;
      sectionLabel: string;
      question: string;
      questionSegments: RichSegment[];
      paras: CbsParagraph[];
      images: MeetingImage[];
    } | null = null;

    const flushQ = () => {
      if (!currentQ) return;
      const matchesRange =
        !paraRange || questionRangeOverlaps(currentQ.numberLabel, paraRange);
      if (matchesRange) {
        for (const p of currentQ.paras) {
          paragraphs.push(p);
        }
        questions.push({
          id: `cbs-q-${questions.length + 1}`,
          numberLabel: currentQ.numberLabel,
          sectionLabel: currentQ.sectionLabel || undefined,
          question: currentQ.question,
          questionSegments: currentQ.questionSegments,
          context: currentQ.paras.map((p) => p.text).join('\n\n').slice(0, 3200),
          contextBlocks: currentQ.paras.map((p) => p.segments),
          citedUrls: collectCitedPubUrls([
            ...currentQ.questionSegments,
            ...currentQ.paras.flatMap((p) => p.segments),
          ]),
          ...(currentQ.images.length > 0 ? { images: currentQ.images } : {}),
        });
      }
      currentQ = null;
    };

    bodyRoot.find('h2, h3, p, figure').each((_, el) => {
      const $el = $(el);
      if ($el.closest('.boxSupplement, .blockTeach, .groupFootnote, .footnote').length > 0) {
        return;
      }
      const tag = el.tagName.toLowerCase();

      if (tag === 'figure') {
        const img = extractFigureImage(
          $,
          el,
          `cbs-img-${seenCbsImgUrls.size + 1}`,
          currentQ ? currentQ.paras.length - 1 : -1,
        );
        if (img && !seenCbsImgUrls.has(img.url)) {
          seenCbsImgUrls.add(img.url);
          if (currentQ) {
            if (currentQ.paras.length > 0) {
              const lastP = currentQ.paras[currentQ.paras.length - 1];
              lastP.images = [...(lastP.images ?? []), img];
            } else {
              currentQ.images.push(img);
            }
          } else {
            introImages.push(img);
          }
        }
        return;
      }

      if ($el.closest('figure').length > 0 || $el.hasClass('imgCredit')) return;
      const text = cleanText($el.text());
      if (!text || $el.hasClass('contextTtl')) return;

      if (tag === 'h2' || tag === 'h3') {
        flushQ();
        currentSectionHeading = text;
        return;
      }

      const segs = extractRichSegments($, el);

      if ($el.hasClass('qu')) {
        flushQ();
        const numMatch = text.match(/^(\d+(?:\s*[-–,]\s*\d+)?)\.\s*(.+)$/);
        currentQ = {
          numberLabel: numMatch ? numMatch[1].replace(/\s+/g, '') : `${questions.length + 1}`,
          sectionLabel: currentSectionHeading,
          question: numMatch ? numMatch[2] : text,
          questionSegments: segs,
          paras: [],
          images: [],
        };
      } else if (currentQ) {
        if (/^picture\s+[a-z]:?$/i.test(text)) return;
        const pNumMatch = text.match(/^(\d+)\s+(.+)$/);
        currentQ.paras.push({
          id: `cbs-p-${paragraphs.length + currentQ.paras.length + 1}`,
          numberLabel: pNumMatch ? pNumMatch[1] : undefined,
          heading:
            currentQ.paras.length === 0 && currentSectionHeading
              ? currentSectionHeading
              : undefined,
          text,
          segments: segs,
        });
      }
    });
    flushQ();
  } else {
    // Style B: Narrative chapter publication (wcg, ia, lfb, etc.)
    const sectionOrder = [
      'For discussion',
      'Dig Deeper',
      'Reflect on the Lessons',
      'Meditate on the Bigger Picture',
      'Learn More',
    ];
    let currentHeading = '';
    let inQuestionArea = false;
    let expectingBibleAccount = false;
    let pendingStem: { text: string; segments: RichSegment[] } | null = null;
    const narrativeContextBlocks: RichSegment[][] = [];

    bodyRoot.find('h2, h3, p, figure').each((_, el) => {
      const $el = $(el);
      if ($el.closest('.boxSupplement, .blockTeach, .groupFootnote, .footnote').length > 0) {
        return;
      }
      const tag = el.tagName.toLowerCase();

      if (tag === 'figure') {
        const img = extractFigureImage(
          $,
          el,
          `cbs-img-${seenCbsImgUrls.size + 1}`,
        );
        if (img && !seenCbsImgUrls.has(img.url)) {
          seenCbsImgUrls.add(img.url);
          if (!inQuestionArea) {
            if (paragraphs.length > 0) {
              const lastP = paragraphs[paragraphs.length - 1];
              lastP.images = [...(lastP.images ?? []), img];
            } else {
              introImages.push(img);
            }
          } else if (questions.length > 0) {
            // Skip empty-metadata Learn More media thumbnails when they sit before a Learn More question
            const hasMeta = Boolean(img.caption || img.description || img.credit);
            if (currentHeading === 'Learn More' && !hasMeta) {
              const prevQ = questions[questions.length - 1];
              if (prevQ.sectionLabel === 'Learn More') {
                prevQ.images = [...(prevQ.images ?? []), img];
              }
            } else {
              const lastQ = questions[questions.length - 1];
              lastQ.images = [...(lastQ.images ?? []), img];
            }
          } else {
            introImages.push(img);
          }
        }
        return;
      }

      if ($el.closest('figure').length > 0 || $el.hasClass('imgCredit')) return;
      const text = cleanText($el.text());
      if (!text || $el.hasClass('contextTtl')) return;

      if (tag === 'h2' || tag === 'h3') {
        pendingStem = null;
        if (/read the bible account/i.test(text)) {
          expectingBibleAccount = true;
          return;
        }
        expectingBibleAccount = false;
        const matched = sectionOrder.find((s) =>
          text.toLowerCase().includes(s.toLowerCase()),
        );
        if (matched) {
          inQuestionArea = true;
          currentHeading = matched;
        } else {
          currentHeading = text;
        }
        return;
      }

      const segs = extractRichSegments($, el);

      if (expectingBibleAccount) {
        bibleAccount = text;
        bibleAccountSegments = segs;
        expectingBibleAccount = false;
        return;
      }

      // Skip duplicate image labels like "Picture A" or "Picture A: ..." inside question area
      if (inQuestionArea && /^picture\s+[a-z]\b/i.test(text)) {
        return;
      }

      if (!inQuestionArea) {
        if (/^picture\s+[a-z]\b/i.test(text)) return;
        paragraphs.push({
          id: `cbs-p-${paragraphs.length + 1}`,
          numberLabel: `${paragraphs.length + 1}`,
          heading:
            paragraphs.length === 0 && currentHeading
              ? currentHeading
              : undefined,
          text,
          segments: segs,
        });
        narrativeContextBlocks.push(segs);
        return;
      }

      // Handle video duration lines like "David—An Example for Youths (2:35)"
      if (/\(\d+:\d{2}\)\s*$/.test(text)) return;

      // If this is a pure reference article line right after a Learn More question
      // (even if the article title itself contains a question mark), attach its URL to the last question.
      // Never swallow numbered study prompts like "3. Describe young David's life as a shepherd. (w11 9/1 27) B"
      const isNumberedPrompt = /^\d+\.\s/.test(text);
      const isQuotedArticleRef =
        !isNumberedPrompt &&
        questions.length > 0 &&
        /\([a-z]+\d{2}[\s.]\d[^)]*\)\s*$/i.test(text) &&
        (!text.includes('?') || /^[“"']/.test(text));
      if (isQuotedArticleRef) {
        const lastQ = questions[questions.length - 1];
        const extraUrls = collectCitedPubUrls(segs);
        if (extraUrls.length > 0) {
          lastQ.citedUrls = Array.from(new Set([...(lastQ.citedUrls ?? []), ...extraUrls]));
        }
        return;
      }

      // Skip non-question intro sentences inside question sections unless they are numbered Dig Deeper prompts or stem sentences
      if (!text.includes('?') && !isNumberedPrompt) {
        if (/\.\s*\.\s*\.\s*$/.test(text) || /…\s*$/.test(text)) {
          pendingStem = { text: text.replace(/\s*(?:\.\s*\.\s*\.|…)\s*$/, '').trim(), segments: segs };
        }
        return;
      }

      // Clean trailing "A" / "B" / "C" picture letter markers from question text
      const cleanedQText = text.replace(/\s+[A-Z]$/, '').trim();
      const numMatch = cleanedQText.match(/^(\d+)\.\s*(.+)$/);
      let finalQuestion = numMatch ? numMatch[2] : cleanedQText;
      let finalSegs = segs;

      if (pendingStem && /^[a-z]/.test(finalQuestion)) {
        finalQuestion = `${pendingStem.text} ${finalQuestion}`;
        finalSegs = [...pendingStem.segments, { text: ' ' }, ...segs];
      } else {
        pendingStem = null;
      }

      const numberLabel = `${questions.length + 1}`;
      questions.push({
        id: `cbs-q-${questions.length + 1}`,
        numberLabel,
        sectionLabel: currentHeading || 'Discussion',
        question: finalQuestion,
        questionSegments: finalSegs,
        context: paragraphs.map((p) => p.text).join('\n\n').slice(0, 3200),
        contextBlocks: [],
        citedUrls: collectCitedPubUrls(segs),
      });
    });
  }

  const imageNotes: string[] = [];
  const collectImgNote = (img: MeetingImage, ctx: string) => {
    const bits = [img.caption, img.description].filter(Boolean).join(' — ');
    if (bits) imageNotes.push(`[Picture ${ctx}] ${bits}`);
  };
  introImages.forEach((img) => collectImgNote(img, 'intro'));
  paragraphs.forEach((p) => p.images?.forEach((img) => collectImgNote(img, `¶${p.numberLabel || ''}`)));
  boxes.forEach((b) => b.images?.forEach((img) => collectImgNote(img, b.title)));
  questions.forEach((q) => q.images?.forEach((img) => collectImgNote(img, `Q${q.numberLabel}`)));

  const fullTextSnippet = [
    ...paragraphs.map((p) => (p.numberLabel ? `[¶${p.numberLabel}] ${p.text}` : p.text)),
    ...boxes.map((b) => `Box ${b.title}:\n${b.paragraphs.map((p) => p.text).join('\n')}`),
    ...(imageNotes.length > 0 ? [`Pictures:\n${imageNotes.join('\n')}`] : []),
  ]
    .join('\n\n')
    .slice(0, 14000);

  const cbsVideos = extractMeetingVideosFromScope($, bodyRoot, 'cbs-vid', title);

  return {
    assignment: ref.assignment,
    duration: ref.duration,
    title,
    subtitle,
    bibleAccount,
    bibleAccountSegments,
    sourceUrl: finalUrl,
    additionalLinks: ref.additionalLinks,
    paragraphs,
    boxes,
    ...(introImages.length > 0 ? { introImages } : {}),
    questions,
    footnotes,
    ...(cbsVideos.length > 0 ? { videos: cbsVideos } : {}),
    fullTextSnippet,
  };
}

async function fetchWeekOverview(weekOffset: number): Promise<{
  dateRange: string;
  bibleReading: string;
} | null> {
  try {
    const { year, week } = getIsoWeekForOffset(weekOffset);
    const wolUrl = `${WOL_ORIGIN}/en/wol/meetings/r1/lp-e/${year}/${week}`;
    const { html } = await fetchWolHtml(wolUrl);
    const $ = cheerio.load(html);
    let mwbHref: string | null = null;
    $('#dailyText a, .todayItem a, .itemData a').each((_, el) => {
      if (mwbHref) return;
      const abs = toAbsoluteLink($(el).attr('href'));
      const text = cleanText($(el).text());
      if (abs && abs.url.includes('/wol/d/') && /life and ministry|workbook/i.test(text)) {
        mwbHref = abs.url;
      }
    });
    if (!mwbHref) return null;
    const mwbPage = await fetchWolHtml(mwbHref);
    const $m = cheerio.load(mwbPage.html);
    const heads = $m('article h1, article h2')
      .map((_, el) => cleanText($m(el).text()))
      .get()
      .filter(Boolean);
    return {
      dateRange: heads[0] || '',
      bibleReading: heads[1] || '',
    };
  } catch {
    return null;
  }
}

export async function fetchWeeklyMeeting(weekOffset = 0): Promise<WeeklyMeetingData> {
  const safeOffset = Math.max(-4, Math.min(8, Math.trunc(weekOffset)));
  const { year, week } = getIsoWeekForOffset(safeOffset);
  const wolUrl = `${WOL_ORIGIN}/en/wol/meetings/r1/lp-e/${year}/${week}`;

  const [{ html }, nextWeekPreview] = await Promise.all([
    fetchWolHtml(wolUrl),
    fetchWeekOverview(safeOffset + 1),
  ]);
  const $ = cheerio.load(html);

  const links: { text: string; href: string }[] = [];
  $('#dailyText a, .todayItem a, .itemData a').each((_, el) => {
    const resolved = toAbsoluteLink($(el).attr('href'));
    const text = cleanText($(el).text());
    if (resolved && resolved.url.includes('/wol/d/') && text) {
      links.push({ text, href: resolved.url });
    }
  });

  const mwbLink = links.find((l) => /life and ministry|workbook/i.test(l.text)) ?? links[0];
  const wtLink =
    links.find((l) => /watchtower/i.test(l.text) && l.href !== mwbLink?.href) ??
    links[1];

  const [mwbRes, wtRes] = await Promise.all([
    mwbLink ? fetchWolHtml(mwbLink.href).catch(() => null) : Promise.resolve(null),
    wtLink ? fetchWolHtml(wtLink.href).catch(() => null) : Promise.resolve(null),
  ]);

  const rawMidweek =
    mwbRes && mwbLink ? parseMidweekMeeting(mwbRes.html, mwbLink.href) : null;
  const watchtower =
    wtRes && wtLink ? parseWatchtowerStudy(wtRes.html, wtLink.href, wtLink.text) : null;

  let midweek: WeeklyMeetingData['midweek'] = null;
  if (rawMidweek) {
    const withRef = rawMidweek as NonNullable<WeeklyMeetingData['midweek']> & {
      _cbsRef?: CbsAssignmentRef;
    };
    const cbsRef = withRef._cbsRef;
    delete withRef._cbsRef;

    if (cbsRef) {
      try {
        const cbsRes = await fetchWolHtml(cbsRef.primaryUrl);
        withRef.bibleStudy = parseCongregationBibleStudy(
          cbsRes.html,
          cbsRes.finalUrl,
          cbsRef,
        );
      } catch {
        withRef.bibleStudy = null;
      }
    }
    midweek = withRef;
  }

  const dateRange =
    midweek?.title ||
    watchtower?.dateLabel ||
    `Week ${week}, ${year}`;

  return {
    id: `${year}-W${String(week).padStart(2, '0')}`,
    year,
    week,
    dateRange,
    wolUrl,
    fetchedAt: new Date().toISOString(),
    nextWeekPreview,
    midweek,
    watchtower,
  };
}

function extractRefsAndScriptures(
  $: cheerio.CheerioAPI,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  el: any,
): { references: WolReference[]; scriptures: WolReference[] } {
  const references: WolReference[] = [];
  const scriptures: WolReference[] = [];

  $(el)
    .find('a')
    .each((_, a) => {
      const $a = $(a);
      const label = cleanText($a.text());
      const resolved = toAbsoluteLink($a.attr('href'));
      if (!label || !resolved) return;
      if ($a.hasClass('b') || resolved.kind === 'scripture') {
        scriptures.push({ label, url: resolved.url, kind: 'scripture' });
      } else {
        references.push({ label, url: resolved.url, kind: resolved.kind });
      }
    });

  return { references, scriptures };
}

function stripTrailingRefs(text: string, references: WolReference[]): string {
  let out = text;
  const colonIdx = out.lastIndexOf(':');
  if (colonIdx > 10 && references.length > 0) {
    const after = out.slice(colonIdx + 1).trim();
    if (references.some((r) => after.includes(r.label))) {
      out = out.slice(0, colonIdx).trim();
    }
  }
  return out;
}

function parseBeliefsIndex(html: string, idPrefix: string): BeliefEntry[] {
  const $ = cheerio.load(html);
  const entries: BeliefEntry[] = [];
  let currentYear: string | null = null;
  let currentYearNum = 0;

  $('article p, #article p').each((idx, el) => {
    const $el = $(el);
    const cls = $el.attr('class') || '';
    const fullText = cleanText($el.text());
    if (!fullText || cls.includes('st') || cls.includes('sa') || cls.includes('ss')) {
      return;
    }

    const { references, scriptures } = extractRefsAndScriptures($, el);
    const segments = extractRichSegments($, el);

    if (cls.includes('sx')) {
      const yearMatch = fullText.match(/^((?:18|19|20)\d{2}(?:\s*[-–]\s*(?:18|19|20)?\d{2})?)[,:]?\s*(.*)$/);
      if (yearMatch) {
        currentYear = yearMatch[1].replace(/\s+/g, '');
        const firstFour = currentYear.match(/\d{4}/);
        currentYearNum = firstFour ? Number(firstFour[0]) : 0;
        const body = yearMatch[2].trim();
        if (body && (references.length > 0 || body.includes(':'))) {
          entries.push({
            id: `${idPrefix}-${idx}`,
            year: currentYear,
            yearNum: currentYearNum,
            group: 'timeline',
            text: stripTrailingRefs(body, references),
            segments,
            scriptures,
            references,
          });
        }
        return;
      }
    }

    if (cls.includes('sy') && currentYear) {
      entries.push({
        id: `${idPrefix}-${idx}`,
        year: currentYear,
        yearNum: currentYearNum,
        group: 'timeline',
        text: stripTrailingRefs(fullText, references),
        segments,
        scriptures,
        references,
      });
      return;
    }

    if (references.length > 0) {
      entries.push({
        id: `${idPrefix}-${idx}`,
        year: null,
        yearNum: Math.max(0, ...references.map((r) => extractYearFromRefLabel(r.label))),
        group: 'topic',
        text: stripTrailingRefs(fullText, references),
        segments,
        scriptures,
        references,
      });
    }
  });

  return entries;
}

export async function fetchBeliefsClarified(includeArchive = false): Promise<BeliefsResponse> {
  const { html } = await fetchWolHtml(BELIEFS_CLARIFIED_URL);
  let entries = parseBeliefsIndex(html, 'bc');

  if (includeArchive) {
    try {
      const archive = await fetchWolHtml(BELIEFS_CLARIFIED_ARCHIVE_URL);
      const older = parseBeliefsIndex(archive.html, 'bc-old');
      entries = [...entries, ...older];
    } catch {
      // Keep main index if archive unavailable
    }
  }

  const timeline = entries
    .filter((e) => e.group === 'timeline')
    .sort((a, b) => b.yearNum - a.yearNum);
  const topics = entries.filter((e) => e.group === 'topic');
  const combined = [...timeline, ...topics];

  const years = Array.from(
    new Set(timeline.map((e) => e.year).filter((y): y is string => Boolean(y))),
  );

  return {
    sourceUrl: BELIEFS_CLARIFIED_URL,
    archiveIncluded: includeArchive,
    fetchedAt: new Date().toISOString(),
    total: combined.length,
    years,
    entries: combined,
  };
}

export async function fetchQuestionsFromReaders(): Promise<ReaderQuestionsResponse> {
  const { html } = await fetchWolHtml(QUESTIONS_FROM_READERS_URL);
  const $ = cheerio.load(html);

  const entries: ReaderQuestionEntry[] = [];
  let mode: 'topic' | 'scripture' = 'topic';
  let currentGroup = 'General';

  $('article p, #article p').each((idx, el) => {
    const $el = $(el);
    const cls = $el.attr('class') || '';
    const fullText = cleanText($el.text());
    if (!fullText || cls.includes('st') || cls.includes('sa')) return;

    if (cls.includes('ss')) {
      if (/list by scripture/i.test(fullText)) {
        mode = 'scripture';
        currentGroup = 'Scripture';
      }
      return;
    }

    const { references } = extractRefsAndScriptures($, el);
    const segments = extractRichSegments($, el);

    if (cls.includes('su')) {
      if (references.length === 0 && fullText.endsWith(':')) {
        currentGroup = fullText.slice(0, -1).trim();
        return;
      }
      const colonIdx = fullText.indexOf(': ');
      const label = colonIdx > 0 ? fullText.slice(0, colonIdx).trim() : fullText;
      if (references.length === 0) {
        currentGroup = label;
        return;
      }
      currentGroup = label;
      const questionText = stripTrailingRefs(fullText, references);
      entries.push({
        id: `qfr-${idx}`,
        mode,
        groupLabel: mode === 'scripture' ? label.split(' ')[0] : currentGroup,
        question: questionText,
        segments,
        yearNum: Math.max(0, ...references.map((r) => extractYearFromRefLabel(r.label))),
        references,
      });
      return;
    }

    if (cls.includes('sv') && references.length > 0) {
      const questionText = stripTrailingRefs(fullText, references);
      entries.push({
        id: `qfr-${idx}`,
        mode,
        groupLabel: currentGroup,
        question: questionText,
        segments,
        yearNum: Math.max(0, ...references.map((r) => extractYearFromRefLabel(r.label))),
        references,
      });
    }
  });

  const topicCount = entries.filter((e) => e.mode === 'topic').length;
  const scriptureCount = entries.filter((e) => e.mode === 'scripture').length;

  return {
    sourceUrl: QUESTIONS_FROM_READERS_URL,
    fetchedAt: new Date().toISOString(),
    total: entries.length,
    topicCount,
    scriptureCount,
    entries,
  };
}

export async function fetchWolArticleDetail(url: string): Promise<WolArticleDetail> {
  const { html, finalUrl } = await fetchWolHtml(url);
  const $ = cheerio.load(html);

  const title =
    cleanText($('article h1, #article h1').first().text()) ||
    cleanText($('title').text().replace(/—\s*Watchtower ONLINE LIBRARY/i, '')) ||
    'Watchtower Publication';

  const publication =
    cleanText(
      $(
        'article .contextTtl, #article .contextTtl, #publicationNavigation .navTitle, .resultTitle',
      )
        .first()
        .text(),
    ) || 'Watchtower Online Library';

  const footnotes = extractFootnotes($);
  const paragraphs: { text: string; segments: RichSegment[] }[] = [];
  const seen = new Set<string>();

  $('article p, #article p, .resultContent p, .bibleCitation p').each((_, el) => {
    const $el = $(el);
    if (
      $el.hasClass('contextTtl') ||
      $el.hasClass('pubRefs') ||
      $el.closest('.groupFootnote, .footnote').length > 0
    ) {
      return;
    }
    const txt = cleanText($el.text());
    if (txt.length >= 10 && !seen.has(txt)) {
      seen.add(txt);
      paragraphs.push({
        text: txt,
        segments: extractRichSegments($, el),
      });
    }
  });

  return {
    url: finalUrl,
    title,
    publication,
    paragraphs: paragraphs.slice(0, 26),
    footnotes,
  };
}

export interface DailyTextParagraph {
  numberLabel: string;
  text: string;
  segments: RichSegment[];
  question?: string;
  questionSegments?: RichSegment[];
}

export interface DailyTextData {
  dateKey: string;
  dateLabel: string;
  themeScripture: string;
  themeScriptureSegments: RichSegment[];
  commentary: string;
  commentarySegments: RichSegment[];
  sourceRefLabel: string;
  sourceUrl: string | null;
  sourceTitle: string | null;
  sourceContextLabel: string | null;
  citedParagraphNumbers: string[];
  sourceParagraphs: DailyTextParagraph[];
  surroundingContext: string;
  footnotes: WolFootnote[];
  wolUrl: string;
  fetchedAt: string;
}

function parseCitedParagraphNumbers(label: string): string[] {
  const match = label.match(/¶\s*([\d,\s\-–]+)/);
  if (!match) return [];
  const nums = new Set<number>();
  for (const part of match[1].split(',')) {
    const cleaned = part.trim();
    const range = cleaned.match(/^(\d+)\s*[-–]\s*(\d+)$/);
    if (range) {
      const start = Number.parseInt(range[1], 10);
      const end = Number.parseInt(range[2], 10);
      if (Number.isFinite(start) && Number.isFinite(end) && end >= start && end - start <= 12) {
        for (let i = start; i <= end; i += 1) nums.add(i);
      }
    } else if (/^\d+$/.test(cleaned)) {
      nums.add(Number.parseInt(cleaned, 10));
    }
  }
  return Array.from(nums).sort((a, b) => a - b).map(String);
}

function parseDateParts(dateStr?: string): { year: number; month: number; day: number; dateKey: string } {
  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) {
    const [y, m, d] = dateStr.trim().split('-').map((n) => Number.parseInt(n, 10));
    if (y >= 2020 && y <= 2035 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return {
        year: y,
        month: m,
        day: d,
        dateKey: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      };
    }
  }
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth() + 1;
  const d = now.getUTCDate();
  return {
    year: y,
    month: m,
    day: d,
    dateKey: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
  };
}

export async function fetchDailyText(dateStr?: string): Promise<DailyTextData> {
  const { year, month, day, dateKey } = parseDateParts(dateStr);
  const wolUrl = `${WOL_ORIGIN}/en/wol/dt/r1/lp-e/${year}/${month}/${day}`;
  const { html } = await fetchWolHtml(wolUrl);
  const $ = cheerio.load(html);

  const esItem = $('.todayItem.pub-es').first().length > 0
    ? $('.todayItem.pub-es').first()
    : $('.todayItem').first();

  const dateLabel =
    cleanText(esItem.find('h2').first().text()) ||
    new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      timeZone: 'UTC',
    });

  const themeEl = esItem.find('.themeScrp').first();
  const themeScripture = cleanText(themeEl.text());
  const themeScriptureSegments = themeEl.length > 0 ? extractRichSegments($, themeEl[0]) : [];

  const bodyEl = esItem.find('.bodyTxt').first();
  const commentParaEl = bodyEl.find('p').first().length > 0 ? bodyEl.find('p').first() : bodyEl;
  const commentary = cleanText(commentParaEl.text());
  const commentarySegments =
    commentParaEl.length > 0 ? extractRichSegments($, commentParaEl[0]) : [];

  // Extract trailing publication citation link (e.g., "w24.06 30 ¶14-15")
  let sourceRefLabel = '';
  let sourceHref = '';
  commentParaEl.find('a[href*="/wol/pc/"], a[href*="/wol/d/"]').each((_, aEl) => {
    const href = $(aEl).attr('href') || '';
    if (href.includes('/wol/b')) return;
    const txt = cleanText($(aEl).text());
    if (txt) {
      sourceRefLabel = txt;
      sourceHref = href;
    }
  });

  if (!sourceHref) {
    esItem.find('a[href*="/wol/pc/"]').each((_, aEl) => {
      const href = $(aEl).attr('href') || '';
      const txt = cleanText($(aEl).text());
      if (txt && /\d/.test(txt)) {
        sourceRefLabel = txt;
        sourceHref = href;
      }
    });
  }

  const citedParagraphNumbers = parseCitedParagraphNumbers(sourceRefLabel);
  let sourceUrl: string | null = null;
  let sourceTitle: string | null = null;
  let sourceContextLabel: string | null = null;
  const sourceParagraphs: DailyTextParagraph[] = [];
  let surroundingContext = '';
  let footnotes: WolFootnote[] = [];

  if (sourceHref) {
    try {
      const resolvedSrcCandidate = new URL(sourceHref, WOL_ORIGIN).toString();
      if (isAllowedWolUrl(resolvedSrcCandidate)) {
        const { html: srcHtml, finalUrl } = await fetchWolHtml(resolvedSrcCandidate);
        sourceUrl = finalUrl;
        const $s = cheerio.load(srcHtml);
        sourceTitle = cleanText($s('article h1').first().text()) || null;
        sourceContextLabel = cleanText($s('article .contextTtl').first().text()) || null;
        footnotes = extractFootnotes($s);

        const srcTheme = cleanText($s('article .themeScrp').first().text());
        const bodyRoot = $s('article .bodyTxt').first();

        const allParas: {
          num: string;
          heading: string;
          text: string;
          segments: RichSegment[];
          question?: string;
          questionSegments?: RichSegment[];
        }[] = [];

        let currentHeading = '';
        let pendingQuestion: { text: string; segments: RichSegment[]; nums: string[] } | null = null;

        bodyRoot.find('h2, h3, p').each((_, el) => {
          const $el = $s(el);
          if ($el.closest('.boxSupplement, .blockTeach, .groupFootnote, .footnote').length > 0) {
            return;
          }
          const tag = el.tagName.toLowerCase();
          const t = cleanText($el.text());
          if (!t) return;

          if (tag === 'h2' || tag === 'h3') {
            currentHeading = t;
            return;
          }

          if ($el.hasClass('qu')) {
            const qNumMatch = t.match(/^(\d+(?:\s*[-–,]\s*\d+)?)\.\s*(.+)$/);
            const qNums = qNumMatch
              ? parseCitedParagraphNumbers(`¶${qNumMatch[1]}`)
              : [];
            pendingQuestion = {
              text: qNumMatch ? qNumMatch[2] : t,
              segments: extractRichSegments($s, el),
              nums: qNums,
            };
            return;
          }

          const parNumAttr = $el.find('span.parNum').attr('data-pnum')?.trim() || '';
          const parNumMatch = parNumAttr || (t.match(/^(\d+)\s+/)?.[1] ?? '');
          if (!parNumMatch) return;

          const matchesPending =
            pendingQuestion &&
            (pendingQuestion.nums.length === 0 || pendingQuestion.nums.includes(parNumMatch));

          allParas.push({
            num: parNumMatch,
            heading: currentHeading,
            text: t,
            segments: extractRichSegments($s, el),
            ...(matchesPending
              ? {
                  question: pendingQuestion!.text,
                  questionSegments: pendingQuestion!.segments,
                }
              : {}),
          });
        });

        const citedSet = new Set(citedParagraphNumbers);
        const matchedIndices: number[] = [];

        allParas.forEach((p, idx) => {
          if (citedSet.size === 0 ? idx < 2 : citedSet.has(p.num)) {
            matchedIndices.push(idx);
            sourceParagraphs.push({
              numberLabel: p.num,
              text: p.text,
              segments: p.segments,
              ...(p.question ? { question: p.question, questionSegments: p.questionSegments } : {}),
            });
          }
        });

        const ctxLines: string[] = [];
        if (sourceTitle) ctxLines.push(`Source Article: ${sourceTitle}`);
        if (sourceContextLabel) ctxLines.push(`Section: ${sourceContextLabel}`);
        if (srcTheme) ctxLines.push(`Article Theme Scripture: ${srcTheme}`);

        if (matchedIndices.length > 0) {
          const minIdx = Math.max(0, matchedIndices[0] - 2);
          const maxIdx = Math.min(allParas.length - 1, matchedIndices[matchedIndices.length - 1] + 2);
          let lastHeading = '';
          for (let i = minIdx; i <= maxIdx; i += 1) {
            const p = allParas[i];
            if (p.heading && p.heading !== lastHeading) {
              ctxLines.push(`\n## ${p.heading}`);
              lastHeading = p.heading;
            }
            if (p.question) {
              ctxLines.push(`Question ${p.num}: ${p.question}`);
            }
            ctxLines.push(`[¶${p.num}] ${p.text}`);
          }
        } else {
          allParas.slice(0, 5).forEach((p) => {
            ctxLines.push(`[¶${p.num}] ${p.text}`);
          });
        }

        surroundingContext = ctxLines.join('\n').slice(0, 12000);
      }
    } catch {
      // Keep daily text entry even if source article lookup fails
    }
  }

  return {
    dateKey,
    dateLabel,
    themeScripture,
    themeScriptureSegments,
    commentary,
    commentarySegments,
    sourceRefLabel,
    sourceUrl,
    sourceTitle,
    sourceContextLabel,
    citedParagraphNumbers,
    sourceParagraphs,
    surroundingContext,
    footnotes,
    wolUrl,
    fetchedAt: new Date().toISOString(),
  };
}

