export type NewsCategory =
  | 'Legal & Rights'
  | 'Governing Body'
  | 'Disaster Relief'
  | 'Ministry & Events'
  | 'Newsroom';

export type PollIntervalMinutes = 5 | 15 | 30 | 60;

export type AppTab =
  | 'latest'
  | 'meeting'
  | 'bible-qa'
  | 'research'
  | 'alerts';

export type ThemePreference = 'system' | 'light' | 'dark';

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

export interface NewsApiResponse {
  feedSource: string;
  lastCheckedAt: string | null;
  lastError: string | null;
  pollIntervalMinutes: PollIntervalMinutes;
  subscriberCount: number;
  articles: NewsArticle[];
  alertHistory: AlertLogEntry[];
}

export const ALL_NEWS_CATEGORIES: NewsCategory[] = [
  'Legal & Rights',
  'Governing Body',
  'Disaster Relief',
  'Ministry & Events',
  'Newsroom',
];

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

export interface MeetingQuestionAnswer {
  numberLabel: string;
  question: string;
  answer: string;
  auxiliaryAnswer?: string;
  auxiliarySource?: string;
  scriptureRef: string;
  commentTip: string;
}

export interface MeetingAiGuide {
  meetingId: string;
  part: 'watchtower' | 'midweek' | 'cbs';
  title: string;
  overview: string;
  researchHighlights: string[];
  answers: MeetingQuestionAnswer[];
  generatedAt: string;
}

export interface ChairmanScriptItem {
  label: string;
  timing: string;
  spokenText: string;
  cue: string;
}

export interface ChairmanAiScript {
  meetingId: string;
  opening: string;
  sections: {
    title: string;
    intro: string;
    items: ChairmanScriptItem[];
  }[];
  conclusion: string;
  generatedAt: string;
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

export interface WolEntrySummary {
  id: string;
  kind: 'belief' | 'question';
  summary: string;
  keyChangeOrTakeaway: string;
  keyScriptures: string[];
  sourceTitle: string;
  sourceUrl: string;
  generatedAt: string;
}

export interface BibleQuestionCategory {
  slug: string;
  label: string;
  url: string;
}

export interface BibleQuestionItem {
  id: string;
  title: string;
  url: string;
  categorySlug: string;
  categoryLabel: string;
  summary?: string;
  imageUrl: string | null;
}

export interface BibleQuestionsResponse {
  sourceUrl: string;
  fetchedAt: string;
  activeCategory: string;
  categories: BibleQuestionCategory[];
  items: BibleQuestionItem[];
}

export interface BibleQuestionDetail {
  url: string;
  title: string;
  categoryLabel: string | null;
  imageUrl: string | null;
  blocks: {
    kind: 'heading' | 'paragraph' | 'list-item';
    text: string;
    segments: RichSegment[];
  }[];
  footnotes: WolFootnote[];
  videos: MeetingVideo[];
}

export interface FeaturedVideoItem {
  id: string;
  lank: string;
  title: string;
  category: string;
  group: 'featured' | 'homepage' | 'latest';
  duration: string;
  publishedAt: string | null;
  description: string;
  imageUrl: string | null;
  jwUrl: string;
  hasTranscript: boolean;
  subtitleUrl: string | null;
}

export interface FeaturedVideosResponse {
  fetchedAt: string;
  featured: FeaturedVideoItem[];
  latest: FeaturedVideoItem[];
  categories: { key: string; name: string }[];
}

export interface VideoTranscriptLine {
  timestamp: string;
  text: string;
}

export interface VideoTranscriptResponse {
  title: string;
  lank: string | null;
  duration: string | null;
  description: string;
  jwUrl: string;
  thumbnailUrl: string | null;
  subtitleUrl: string;
  lines: VideoTranscriptLine[];
  fullText: string;
  fetchedAt: string;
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

export interface DailyTextConductorOutline {
  dateKey: string;
  title: string;
  totalDuration: string;
  opening: {
    timing: string;
    spokenText: string;
    cue: string;
  };
  summaryPoints: {
    heading: string;
    timing: string;
    comment: string;
    scriptureRefs: string;
  }[];
  concludingQuestions: {
    numberLabel: string;
    question: string;
    expectedAnswer: string;
    followUpInsight: string;
    scriptureRef: string;
  }[];
  closingThought: string;
  generatedAt: string;
}


