import { GoogleGenAI } from '@google/genai';
import type { DailyTextData, WeeklyMeetingData } from './wol.ts';

export interface MeetingQuestionAnswer {
  numberLabel: string;
  question: string;
  answer: string;
  auxiliaryAnswer: string;
  auxiliarySource: string;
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

export interface CitedExcerpt {
  title: string;
  publication: string;
  url: string;
  text: string;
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

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const MODEL_ID = 'gemini-helium';

const guideCache = new Map<string, MeetingAiGuide>();
const chairmanCache = new Map<string, ChairmanAiScript>();
const entrySummaryCache = new Map<string, WolEntrySummary>();
const entrySummaryInFlight = new Map<string, Promise<WolEntrySummary>>();
const dailyTextOutlineCache = new Map<string, DailyTextConductorOutline>();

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

function requireApiKey(): void {
  if (!process.env.GEMINI_API_KEY?.trim()) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your API key in Settings > Secrets.',
    );
  }
}

const MATURE_STUDY_SYSTEM_INSTRUCTION = [
  'You are a spiritually mature, seasoned Bible student and congregation meeting preparation assistant with decades of faithful experience among Jehovah’s Witnesses.',
  'Your tone is warm, humble, dignified, and deeply thoughtful—never shallow, robotic, or generic, and never mere one-liners.',
  'Write every answer the way a longtime, experienced brother or sister who truly meditates on God’s Word would answer: connecting the paragraph’s core point to Jehovah’s personality and qualities, heart motivation, Bible context, and realistic everyday application in family life, congregation unity, ministry, personal integrity, and endurance under trial.',
  'For EVERY SINGLE question in order, provide TWO rich, distinct, well-developed answers:',
  '1) "answer" (Main Answer): 4 to 6 thoughtful, substantive sentences (roughly 90–150 words). Directly answer the question from the assigned paragraphs, but also draw out the deeper "why," spiritual principle, and practical takeaway instead of simply parroting sentences verbatim.',
  '2) "auxiliaryAnswer" (Second Answer — Scripture, Footnote, Experience, or Box Insight): 3 to 5 rich, complementary sentences (roughly 75–125 words). NEVER merely repeat the main answer. Base it specifically on a cited or quoted scripture (explaining its context, phrasing, or cross-reference lesson), a footnote detail, a real-life experience/historical example mentioned in the material, a study box, or one of the provided cited reference excerpts.',
  'Include a clear "auxiliarySource" label naming what grounded the second answer (e.g., "1 Samuel 17:45–47", "Footnote a", "w21.03 3 ¶6", "Experience in paragraph 6", "Box 26-A").',
  'Include a "commentTip" that reads like a natural, mature, spiritually upbuilding 1–2 sentence spoken comment (~25–35 seconds aloud) someone can warmly offer at the Kingdom Hall.',
  'Always write out full Bible book names with chapter and verse (e.g., 1 Samuel 17:45–47, Ezekiel 36:11, Acts 17:11, Matthew 24:14) so every reference is clear and clickable.',
  'Faithfully reflect official Watchtower Bible teaching and stay grounded in the provided text and cited excerpts; never invent facts or speculate beyond what the Scriptures and publications support.',
].join('\n');

export async function generateMeetingAiGuide(
  meeting: WeeklyMeetingData,
  part: 'watchtower' | 'midweek' | 'cbs',
  forceRefresh = false,
  citedExcerpts: CitedExcerpt[] = [],
): Promise<MeetingAiGuide> {
  requireApiKey();
  const cacheKey = `v3:${meeting.id}:${part}`;
  if (!forceRefresh && guideCache.has(cacheKey)) {
    return guideCache.get(cacheKey)!;
  }

  let contextTitle = '';
  let sourceContent = '';
  let questionList: {
    numberLabel: string;
    sectionLabel?: string;
    question: string;
    context: string;
  }[] = [];

  if (part === 'watchtower' && meeting.watchtower) {
    contextTitle = meeting.watchtower.title;
    questionList = meeting.watchtower.studyQuestions;
    sourceContent = [
      `Date: ${meeting.watchtower.dateLabel}`,
      `Theme Scripture: ${meeting.watchtower.themeScripture}`,
      `Focus: ${meeting.watchtower.focus}`,
      `Study Paragraphs & Questions:`,
      ...questionList.map((q) => {
        const wtQ = meeting.watchtower?.studyQuestions.find(
          (item) => item.numberLabel === q.numberLabel,
        );
        const imgNotes =
          wtQ?.images?.map((img) =>
            [img.caption, img.description].filter(Boolean).join(' — '),
          ) ?? [];
        return `[Q${q.numberLabel}] ${q.question}\nParagraphs:\n${q.context}${
          imgNotes.length > 0 ? `\nPictures:\n${imgNotes.join('\n')}` : ''
        }`;
      }),
      meeting.watchtower.footnotes.length > 0
        ? `Footnotes:\n${meeting.watchtower.footnotes.map((fn) => fn.text).join('\n')}`
        : '',
      meeting.watchtower.reviewQuestions.length > 0
        ? `Review Questions:\n${meeting.watchtower.reviewQuestions.join('\n')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n')
      .slice(0, 26000);
  } else if (part === 'cbs' && meeting.midweek?.bibleStudy) {
    const cbs = meeting.midweek.bibleStudy;
    contextTitle = `${cbs.title} (${cbs.assignment})`;
    questionList = cbs.questions;
    sourceContent = [
      `Assignment: ${cbs.assignment} (${cbs.duration})`,
      cbs.subtitle ? `Section/Subtitle: ${cbs.subtitle}` : '',
      cbs.bibleAccount ? `Bible Account: ${cbs.bibleAccount}` : '',
      `Study Portion Paragraphs:\n${cbs.fullTextSnippet}`,
      cbs.footnotes.length > 0
        ? `Footnotes:\n${cbs.footnotes.map((fn) => fn.text).join('\n')}`
        : '',
      citedExcerpts.length > 0
        ? `Cited Reference Excerpts from wol.jw.org:\n${citedExcerpts
            .map(
              (ex, i) =>
                `[Ref ${i + 1}: ${ex.title}${ex.publication ? ` — ${ex.publication}` : ''}]\n${ex.text.slice(0, 1500)}`,
            )
            .join('\n\n')}`
        : '',
      `Questions to Answer (EVERY single one in exact order):`,
      ...questionList.map(
        (q) =>
          `[Q${q.numberLabel}]${q.sectionLabel ? ` (${q.sectionLabel})` : ''} ${q.question}`,
      ),
    ]
      .filter(Boolean)
      .join('\n\n')
      .slice(0, 28000);
  } else if (part === 'midweek' && meeting.midweek) {
    contextTitle = `${meeting.midweek.title} (${meeting.midweek.bibleReading})`;
    questionList = meeting.midweek.questions;
    sourceContent = [
      `Week: ${meeting.midweek.title}`,
      `Bible Reading: ${meeting.midweek.bibleReading}`,
      ...meeting.midweek.sections.map(
        (s) =>
          `## ${s.title}\n${s.items
            .map(
              (item) =>
                `### ${item.heading} ${item.duration ? `(${item.duration})` : ''}\n${item.points.join('\n')}\nQuestions: ${item.questions.join(' | ')}`,
            )
            .join('\n\n')}`,
      ),
      `Prompts to Answer (EVERY single one in exact order):`,
      ...questionList.map((q) => `[Q${q.numberLabel}] ${q.question}`),
    ]
      .join('\n\n')
      .slice(0, 24000);
  } else {
    throw new Error(`No ${part} meeting material was found for this week.`);
  }

  const partLabel =
    part === 'watchtower'
      ? 'Watchtower Study'
      : part === 'cbs'
        ? 'Congregation Bible Study'
        : 'Midweek Life and Ministry Meeting';

  const interaction = await ai.interactions.create({
    model: MODEL_ID,
    store: false,
    generation_config: { thinking_level: 'medium' },
    system_instruction: MATURE_STUDY_SYSTEM_INSTRUCTION,
    input: [
      `Prepare a rich, mature, deeply researched dual-answer Q&A study guide for this ${partLabel}: "${contextTitle}".`,
      `Answer EVERY single question listed below in exact order (${questionList.length} questions). Do NOT skip any question and do NOT merge separate questions.`,
      'Return JSON with:',
      '- overview: A thoughtful 3–4 sentence overview capturing the spiritual theme, what this portion reveals about Jehovah, and why it matters for faithful endurance today.',
      '- researchHighlights: 4 to 6 substantial historical, scriptural, linguistic, or practical background insights (each 2–3 sentences, not terse bullets).',
      '- answers: Array containing EVERY question in order, matching numberLabel exactly, with:',
      '  • numberLabel (exact label from [Q...])',
      '  • question',
      '  • answer (Main Answer: rich, mature 4–6 sentences weaving the paragraph point, Jehovah’s perspective, heart motivation, and real Christian application)',
      '  • auxiliaryAnswer (Second Answer: distinct 3–5 sentences grounded specifically in a cited/quoted scripture, footnote, study box, real experience, or cited publication excerpt — never just rewording the main answer)',
      '  • auxiliarySource (short exact label naming the verse, footnote, box, experience, or publication reference behind auxiliaryAnswer)',
      '  • scriptureRef (key full Bible scripture references, e.g., "1 Samuel 17:45–47; Psalm 27:1", or empty string if none)',
      '  • commentTip (a polished, natural, mature 1–2 sentence spoken comment ready to share at the Kingdom Hall)',
      '',
      sourceContent,
    ].join('\n'),
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          overview: { type: 'string' },
          researchHighlights: {
            type: 'array',
            items: { type: 'string' },
          },
          answers: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                numberLabel: { type: 'string' },
                question: { type: 'string' },
                answer: { type: 'string' },
                auxiliaryAnswer: { type: 'string' },
                auxiliarySource: { type: 'string' },
                scriptureRef: { type: 'string' },
                commentTip: { type: 'string' },
              },
              required: [
                'numberLabel',
                'question',
                'answer',
                'auxiliaryAnswer',
                'auxiliarySource',
                'scriptureRef',
                'commentTip',
              ],
            },
          },
        },
        required: ['overview', 'researchHighlights', 'answers'],
      },
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('The AI service returned an empty response. Please try again.');
  }

  let parsed: {
    overview?: string;
    researchHighlights?: string[];
    answers?: MeetingQuestionAnswer[];
  };
  try {
    parsed = JSON.parse(rawText) as typeof parsed;
  } catch {
    throw new Error('Could not parse the AI research guide response.');
  }

  const guide: MeetingAiGuide = {
    meetingId: meeting.id,
    part,
    title: contextTitle,
    overview: parsed.overview || '',
    researchHighlights: Array.isArray(parsed.researchHighlights)
      ? parsed.researchHighlights.slice(0, 8)
      : [],
    answers: Array.isArray(parsed.answers) ? parsed.answers : [],
    generatedAt: new Date().toISOString(),
  };

  guideCache.set(cacheKey, guide);
  return guide;
}

export async function generateChairmanScript(
  meeting: WeeklyMeetingData,
  forceRefresh = false,
): Promise<ChairmanAiScript> {
  requireApiKey();
  if (!meeting.midweek) {
    throw new Error('No midweek meeting schedule found for this week.');
  }
  const cacheKey = meeting.id;
  if (!forceRefresh && chairmanCache.has(cacheKey)) {
    return chairmanCache.get(cacheKey)!;
  }

  const m = meeting.midweek;
  const scheduleText = [
    `Week: ${m.title}`,
    `Bible Reading: ${m.bibleReading}`,
    `Opening Song: ${m.openingSong}`,
    `Middle Song: ${m.middleSong}`,
    `Closing Song: ${m.closingSong}`,
    meeting.nextWeekPreview?.bibleReading
      ? `Next Week: ${meeting.nextWeekPreview.dateRange} — ${meeting.nextWeekPreview.bibleReading}`
      : '',
    ...m.sections.map(
      (s) =>
        `## ${s.title}\n${s.items
          .map(
            (item) =>
              `- ${item.heading} (${item.duration || 'timed'}): ${item.points.slice(0, 3).join(' ')}`,
          )
          .join('\n')}`,
    ),
  ]
    .filter(Boolean)
    .join('\n\n')
    .slice(0, 14000);

  const interaction = await ai.interactions.create({
    model: MODEL_ID,
    store: false,
    generation_config: { thinking_level: 'medium' },
    system_instruction:
      'You are a spiritually mature, seasoned Life and Ministry Meeting chairman assistant with many years of experience as an elder among Jehovah’s Witnesses. Write warm, dignified, natural, ready-to-read chairman introductions, smooth transitions, meaningful commendation/counsel reminders, and encouraging concluding comments following S-38 guidelines (Opening Comments 1 min., brief upbeat transitions that build anticipation for how each part helps us love Jehovah and others, Concluding Comments 3 min. weaving together real spiritual gems from the evening plus next week’s preview). Avoid hollow clichés; use natural warmth and specific tie-ins to the week’s reading and themes. Use placeholders like [Name] for speakers and students.',
    input: [
      'Write a complete spoken-word Chairman’s Script tailored to this week’s midweek meeting schedule:',
      '',
      scheduleText,
    ].join('\n'),
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          opening: {
            type: 'string',
            description: 'Warm 1-minute opening welcome, theme highlight, and transition to the first part.',
          },
          sections: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                intro: { type: 'string' },
                items: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      label: { type: 'string' },
                      timing: { type: 'string' },
                      spokenText: { type: 'string' },
                      cue: { type: 'string' },
                    },
                    required: ['label', 'timing', 'spokenText', 'cue'],
                  },
                },
              },
              required: ['title', 'intro', 'items'],
            },
          },
          conclusion: {
            type: 'string',
            description: '3-minute concluding comments recapping practical lessons, previewing next week, announcing closing song & prayer.',
          },
        },
        required: ['opening', 'sections', 'conclusion'],
      },
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('The AI service returned an empty chairman script.');
  }

  let parsed: {
    opening?: string;
    sections?: ChairmanAiScript['sections'];
    conclusion?: string;
  };
  try {
    parsed = JSON.parse(rawText) as typeof parsed;
  } catch {
    throw new Error('Could not parse the AI chairman script response.');
  }

  const script: ChairmanAiScript = {
    meetingId: meeting.id,
    opening: parsed.opening || '',
    sections: Array.isArray(parsed.sections) ? parsed.sections : [],
    conclusion: parsed.conclusion || '',
    generatedAt: new Date().toISOString(),
  };

  chairmanCache.set(cacheKey, script);
  return script;
}

export async function askMeetingResearchQuestion(
  meeting: WeeklyMeetingData,
  part: 'watchtower' | 'midweek' | 'cbs',
  userQuestion: string,
): Promise<string> {
  requireApiKey();
  const cleanQuestion = userQuestion.trim().slice(0, 600);
  if (!cleanQuestion) {
    throw new Error('Please enter a research question.');
  }

  const contextText =
    part === 'watchtower' && meeting.watchtower
      ? `Watchtower Study: ${meeting.watchtower.title}\nTheme: ${meeting.watchtower.themeScripture}\n${meeting.watchtower.fullTextSnippet}`
      : part === 'cbs' && meeting.midweek?.bibleStudy
        ? `Congregation Bible Study: ${meeting.midweek.bibleStudy.title} (${meeting.midweek.bibleStudy.assignment})\n${meeting.midweek.bibleStudy.bibleAccount ? `Bible Account: ${meeting.midweek.bibleStudy.bibleAccount}\n` : ''}${meeting.midweek.bibleStudy.fullTextSnippet}\n${meeting.midweek.bibleStudy.footnotes.map((f) => f.text).join('\n')}`
        : meeting.midweek
          ? `Midweek Meeting: ${meeting.midweek.title}\nBible Reading: ${meeting.midweek.bibleReading}\n${meeting.midweek.sections.map((s) => `${s.title}: ${s.items.map((i) => `${i.heading} ${i.points.join(' ')}`).join(' ')}`).join('\n')}`
          : `Weekly Meeting: ${meeting.dateRange}`;

  const interaction = await ai.interactions.create({
    model: MODEL_ID,
    store: false,
    generation_config: { thinking_level: 'medium' },
    system_instruction:
      'You are a spiritually mature, seasoned Bible student with decades of experience among Jehovah’s Witnesses. Answer warmly, thoughtfully, and with genuine scriptural depth in 2 to 3 well-developed paragraphs using plain text—never shallow one-liners. Connect Bible principles to Jehovah’s qualities, heart motivation, and realistic everyday Christian application, citing full Bible book names with chapter and verse (e.g., 1 Samuel 17:45–47, Acts 17:11).',
    input: `Meeting Material:\n${contextText.slice(0, 14000)}\n\nResearch Question:\n${cleanQuestion}`,
  });

  const answer = interaction.output_text?.trim();
  if (!answer) {
    throw new Error('No answer was returned. Please try again.');
  }
  return answer;
}

export async function summarizeWolEntry(params: {
  id: string;
  kind: 'belief' | 'question';
  label: string;
  urls: string[];
  articleExcerpts: {
    title: string;
    publication: string;
    url: string;
    text: string;
  }[];
  forceRefresh?: boolean;
}): Promise<WolEntrySummary> {
  requireApiKey();
  const { id, kind, label, urls, articleExcerpts, forceRefresh = false } = params;
  const cacheKey = `${kind}:${urls.slice(0, 2).join('|')}`;

  if (!forceRefresh && entrySummaryCache.has(cacheKey)) {
    const cached = entrySummaryCache.get(cacheKey)!;
    return { ...cached, id };
  }

  if (!forceRefresh && entrySummaryInFlight.has(cacheKey)) {
    const pending = await entrySummaryInFlight.get(cacheKey)!;
    return { ...pending, id };
  }

  const primary = articleExcerpts[0];
  if (!primary || !primary.text.trim()) {
    throw new Error('No article text was found on wol.jw.org for this entry.');
  }

  const combinedSource = articleExcerpts
    .map(
      (a, idx) =>
        `[Source ${idx + 1}: ${a.title}${a.publication ? ` (${a.publication})` : ''}]\n${a.text}`,
    )
    .join('\n\n')
    .slice(0, 14000);

  const task = (async () => {
    const isBelief = kind === 'belief';
    const interaction = await ai.interactions.create({
      model: MODEL_ID,
      store: false,
      generation_config: { thinking_level: 'minimal' },
      system_instruction: isBelief
        ? 'You are a careful, faithful Bible research summarizer. Using ONLY the provided official Watchtower Online Library excerpt(s), summarize the clarified belief or updated understanding clearly, accurately, and neutrally. Never invent details not supported by the excerpt. Always write out full scripture names and chapters/verses (e.g., 1 Thessalonians 5:3, Psalm 91:1, 2, Matthew 24:14) so citations are unambiguous.'
        : 'You are a careful, faithful Bible research summarizer. Using ONLY the provided official Watchtower Online Library "Questions From Readers" excerpt(s), write a direct, clear, accurate summary of the answer to the reader’s question. Never invent details not supported by the excerpt. Always write out full scripture names and chapters/verses (e.g., Matthew 24:14, Revelation 17:16, 17) so citations are unambiguous.',
      input: [
        isBelief
          ? `Beliefs Clarified Entry: "${label}"`
          : `Questions From Readers Entry: "${label}"`,
        '',
        'Provide JSON with:',
        isBelief
          ? '- summary: A crisp 2 to 4 sentence summary of the clarified understanding based strictly on the source text below.'
          : '- summary: A crisp 2 to 4 sentence direct summary of the article’s answer based strictly on the source text below.',
        isBelief
          ? '- keyChangeOrTakeaway: 1 concise sentence noting how this clarifies or adjusts a previous view, or a core takeaway if no previous view is mentioned in the excerpt.'
          : '- keyChangeOrTakeaway: 1 concise sentence giving the bottom-line takeaway from the answer.',
        '- keyScriptures: Up to 5 key Bible verses cited in the excerpt (full book names like "Matthew 24:14"). Empty array if none.',
        '',
        'Source Excerpt:',
        combinedSource,
      ].join('\n'),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            keyChangeOrTakeaway: { type: 'string' },
            keyScriptures: {
              type: 'array',
              items: { type: 'string' },
            },
          },
          required: ['summary', 'keyChangeOrTakeaway', 'keyScriptures'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new Error('The AI service returned an empty summary.');
    }

    let parsed: {
      summary?: string;
      keyChangeOrTakeaway?: string;
      keyScriptures?: string[];
    };
    try {
      parsed = JSON.parse(rawText) as typeof parsed;
    } catch {
      throw new Error('Could not parse the AI summary response.');
    }

    const result: WolEntrySummary = {
      id,
      kind,
      summary: (parsed.summary || '').trim(),
      keyChangeOrTakeaway: (parsed.keyChangeOrTakeaway || '').trim(),
      keyScriptures: Array.isArray(parsed.keyScriptures)
        ? parsed.keyScriptures
            .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
            .slice(0, 5)
        : [],
      sourceTitle: primary.title,
      sourceUrl: primary.url,
      generatedAt: new Date().toISOString(),
    };

    entrySummaryCache.set(cacheKey, result);
    return result;
  })();

  entrySummaryInFlight.set(cacheKey, task);
  try {
    return await task;
  } finally {
    entrySummaryInFlight.delete(cacheKey);
  }
}

export async function generateDailyTextConductorOutline(
  dailyText: DailyTextData,
  forceRefresh = false,
): Promise<DailyTextConductorOutline> {
  requireApiKey();
  const cacheKey = `v1:${dailyText.dateKey}`;
  if (!forceRefresh && dailyTextOutlineCache.has(cacheKey)) {
    return dailyTextOutlineCache.get(cacheKey)!;
  }

  const questionEntries = dailyText.sourceParagraphs
    .filter((p) => p.question)
    .map((p) => `[¶${p.numberLabel} Question] ${p.question}\nParagraph text: ${p.text}`);

  const sourceBlock = [
    `Date: ${dailyText.dateLabel}`,
    `Theme Scripture: ${dailyText.themeScripture}`,
    `Daily Text Commentary: ${dailyText.commentary}`,
    `Source Reference: ${dailyText.sourceRefLabel}`,
    dailyText.sourceTitle ? `Source Article Title: ${dailyText.sourceTitle}` : '',
    dailyText.sourceContextLabel ? `Source Section: ${dailyText.sourceContextLabel}` : '',
    dailyText.surroundingContext
      ? `Source Material (cited paragraphs & surrounding context):\n${dailyText.surroundingContext}`
      : '',
    questionEntries.length > 0
      ? `EXACT Questions from the cited source paragraphs (MUST include ALL of these verbatim in concludingQuestions):\n${questionEntries.join('\n\n')}`
      : '',
    dailyText.footnotes.length > 0
      ? `Source Footnotes:\n${dailyText.footnotes.map((f) => f.text).join('\n')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n')
    .slice(0, 22000);

  const interaction = await ai.interactions.create({
    model: MODEL_ID,
    store: false,
    generation_config: { thinking_level: 'medium' },
    system_instruction: [
      'You are an experienced, warm, spiritually mature elder preparing a 5-minute conductor’s outline for Examining the Scriptures Daily (morning worship / field service group).',
      'Your outline should feel dignified, well-paced, practical, and deeply rooted in the actual source article material—never shallow or generic.',
      'Timing MUST add up to approximately 5 minutes total:',
      '- opening (~0:30): warm greeting, read the day’s theme scripture, and briefly note the source article context.',
      '- summaryPoints (~3:00 total across 3 concise, rich points): synthesize the core spiritual reasoning from the source article paragraphs, cited scriptures, surrounding context, and footnotes into natural spoken comments—drawing out Jehovah’s perspective, heart motivation, and realistic everyday application.',
      '- concludingQuestions (~1:30 total): conclude by asking the EXACT question(s) from the paragraph(s) from which the day’s text was taken! Preserve the verbatim wording of every provided paragraph question. For each question, include a rich, mature expectedAnswer (3–4 sentences) and a distinct followUpInsight (2–3 sentences grounded in a scripture, footnote, or real-life application). If no paragraph question was provided in the source text, create 2 thoughtful discussion questions directly from the day’s text and cited paragraphs.',
      '- closingThought: a warm, encouraging 1–2 sentence closing takeaway.',
      'Always write full Bible book names with chapter and verse (e.g., Matthew 5:37, Proverbs 17:17, Isaiah 26:3, 4) so references are clear and clickable.',
      'Stay strictly faithful to the provided source material and official Watchtower teaching; never invent facts.',
    ].join('\n'),
    input: [
      `Prepare a 5-minute conductor’s outline for Examining the Scriptures Daily on ${dailyText.dateLabel}.`,
      sourceBlock,
    ].join('\n\n'),
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          totalDuration: { type: 'string' },
          opening: {
            type: 'object',
            properties: {
              timing: { type: 'string' },
              spokenText: { type: 'string' },
              cue: { type: 'string' },
            },
            required: ['timing', 'spokenText', 'cue'],
          },
          summaryPoints: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                heading: { type: 'string' },
                timing: { type: 'string' },
                comment: { type: 'string' },
                scriptureRefs: { type: 'string' },
              },
              required: ['heading', 'timing', 'comment', 'scriptureRefs'],
            },
          },
          concludingQuestions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                numberLabel: { type: 'string' },
                question: { type: 'string' },
                expectedAnswer: { type: 'string' },
                followUpInsight: { type: 'string' },
                scriptureRef: { type: 'string' },
              },
              required: [
                'numberLabel',
                'question',
                'expectedAnswer',
                'followUpInsight',
                'scriptureRef',
              ],
            },
          },
          closingThought: { type: 'string' },
        },
        required: [
          'title',
          'totalDuration',
          'opening',
          'summaryPoints',
          'concludingQuestions',
          'closingThought',
        ],
      },
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('The AI service returned an empty conductor outline.');
  }

  let parsed: Omit<DailyTextConductorOutline, 'dateKey' | 'generatedAt'>;
  try {
    parsed = JSON.parse(rawText) as typeof parsed;
  } catch {
    throw new Error('Could not parse the AI conductor outline response.');
  }

  const result: DailyTextConductorOutline = {
    dateKey: dailyText.dateKey,
    title: parsed.title || dailyText.sourceTitle || `Daily Text — ${dailyText.dateLabel}`,
    totalDuration: parsed.totalDuration || '5 min.',
    opening: {
      timing: parsed.opening?.timing || '0:00–0:30',
      spokenText: parsed.opening?.spokenText || '',
      cue: parsed.opening?.cue || 'Read the day’s text aloud',
    },
    summaryPoints: Array.isArray(parsed.summaryPoints) ? parsed.summaryPoints : [],
    concludingQuestions: Array.isArray(parsed.concludingQuestions)
      ? parsed.concludingQuestions
      : [],
    closingThought: parsed.closingThought || '',
    generatedAt: new Date().toISOString(),
  };

  dailyTextOutlineCache.set(cacheKey, result);
  return result;
}


