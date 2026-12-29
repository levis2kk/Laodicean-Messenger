import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Loader2,
  RefreshCw,
  Send,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  DailyTextConductorOutline,
  DailyTextData,
  MeetingAiGuide,
  WeeklyMeetingData,
  WolFootnote,
} from '../types';
import {
  fetchJsonCached,
  getLocalDateKey,
  readCachedJson,
  writeCachedJson,
} from '../utils/clientCache';
import { ChairmanSection } from './ChairmanSection';
import { CongregationBibleStudySection } from './CongregationBibleStudySection';
import {
  DailyTextConductorTab,
  DailyTextTopCard,
} from './DailyTextSection';
import { MeetingFigure } from './MeetingFigure';
import { MeetingVideoList } from './MeetingVideoList';
import { LinkedText, RichText } from './RichText';
import type { TranscriptTarget } from './VideoTranscriptModal';

interface WeeklyMeetingViewProps {
  onOpenWolUrl: (url: string, title?: string) => void;
  onOpenLookup: (query: string) => void;
  onOpenFootnote: (
    footnoteId: string,
    footnotes: WolFootnote[],
    href?: string,
    marker?: string,
  ) => void;
  onOpenTranscript: (target: TranscriptTarget) => void;
}

type MeetingPart = 'watchtower' | 'midweek' | 'conductor';
type MidweekSubTab = 'chairman' | 'cbs' | 'questions';

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map((n) => Number.parseInt(n, 10));
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return getLocalDateKey(dt);
}

export function WeeklyMeetingView({
  onOpenWolUrl,
  onOpenLookup,
  onOpenFootnote,
  onOpenTranscript,
}: WeeklyMeetingViewProps) {
  const [weekOffset, setWeekOffset] = useState(0);
  const [part, setPart] = useState<MeetingPart>('watchtower');
  const [midweekSubTab, setMidweekSubTab] = useState<MidweekSubTab>('chairman');
  const [meeting, setMeeting] = useState<WeeklyMeetingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [dailyDateKey, setDailyDateKey] = useState<string>(() => getLocalDateKey());
  const [dailyText, setDailyText] = useState<DailyTextData | null>(null);
  const [dailyLoading, setDailyLoading] = useState(true);
  const [dailyError, setDailyError] = useState<string | null>(null);
  const [conductorOutlines, setConductorOutlines] = useState<
    Record<string, DailyTextConductorOutline>
  >({});
  const [conductorLoading, setConductorLoading] = useState(false);
  const [conductorError, setConductorError] = useState<string | null>(null);
  const conductorSectionRef = useRef<HTMLDivElement | null>(null);

  const [aiGuides, setAiGuides] = useState<Record<string, MeetingAiGuide>>({});
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [expandedContextIds, setExpandedContextIds] = useState<Set<string>>(
    () => new Set(),
  );

  const [customQuery, setCustomQuery] = useState('');
  const [asking, setAsking] = useState(false);
  const [qaThread, setQaThread] = useState<
    { question: string; answer: string }[]
  >([]);
  const [askError, setAskError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const url = `/api/meetings?weekOffset=${weekOffset}`;
    const cached = readCachedJson<WeeklyMeetingData>(url, 1000 * 60 * 60 * 3);
    if (cached) {
      setMeeting(cached.data);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setLoadError(null);
    setAiError(null);
    setQaThread([]);

    if (cached?.fresh) {
      return () => {
        cancelled = true;
      };
    }

    fetchJsonCached<WeeklyMeetingData>(url, { ttlMs: 1000 * 60 * 60 * 3 })
      .then((data) => {
        if (!cancelled) setMeeting(data);
      })
      .catch((err) => {
        if (!cancelled && !cached) {
          setLoadError(
            err instanceof Error
              ? err.message
              : 'Unable to load weekly meeting schedule.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [weekOffset]);

  const activeGuidePart: 'watchtower' | 'midweek' | 'cbs' =
    part === 'watchtower'
      ? 'watchtower'
      : midweekSubTab === 'cbs'
        ? 'cbs'
        : 'midweek';

  const guideKey = meeting ? `${meeting.id}:${activeGuidePart}` : '';
  const cachedGuide = guideKey
    ? readCachedJson<MeetingAiGuide>(
        `ai-guide:${guideKey}`,
        1000 * 60 * 60 * 24 * 14,
      )?.data ?? null
    : null;
  const activeGuide = guideKey ? aiGuides[guideKey] ?? cachedGuide : null;

  const generateGuide = useCallback(
    async (forceRefresh = false) => {
      if (!meeting) return;
      setAiLoading(true);
      setAiError(null);
      try {
        const res = await fetch('/api/meetings/ai-guide', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            weekOffset,
            part: activeGuidePart,
            forceRefresh,
          }),
        });
        const data = (await res.json()) as MeetingAiGuide & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Unable to generate AI research guide.');
        }
        const key = `${meeting.id}:${activeGuidePart}`;
        writeCachedJson(`ai-guide:${key}`, data);
        setAiGuides((prev) => ({
          ...prev,
          [key]: data,
        }));
      } catch (err) {
        setAiError(
          err instanceof Error
            ? err.message
            : 'Unable to generate AI research guide.',
        );
      } finally {
        setAiLoading(false);
      }
    },
    [meeting, weekOffset, activeGuidePart],
  );

  const handleAskFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customQuery.trim();
    if (!trimmed || !meeting || asking) return;
    setAsking(true);
    setAskError(null);
    try {
      const res = await fetch('/api/meetings/ai-ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ weekOffset, part, question: trimmed }),
      });
      const data = (await res.json()) as {
        question?: string;
        answer?: string;
        error?: string;
      };
      if (!res.ok || !data.answer) {
        throw new Error(data.error || 'Unable to answer your question.');
      }
      setQaThread((prev) => [
        { question: trimmed, answer: data.answer! },
        ...prev,
      ]);
      setCustomQuery('');
    } catch (err) {
      setAskError(
        err instanceof Error ? err.message : 'Unable to answer your question.',
      );
    } finally {
      setAsking(false);
    }
  };

  const toggleContext = (id: string) => {
    setExpandedContextIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const activeQuestions =
    part === 'watchtower'
      ? meeting?.watchtower?.studyQuestions ?? []
      : meeting?.midweek?.questions ?? [];

  const wtFootnotes = meeting?.watchtower?.footnotes ?? [];

  const handleWtFootnote = (fnId: string, href?: string, marker?: string) => {
    onOpenFootnote(fnId, wtFootnotes, href, marker);
  };

  useEffect(() => {
    let cancelled = false;
    const url = `/api/daily-text?date=${encodeURIComponent(dailyDateKey)}`;
    const cached = readCachedJson<DailyTextData>(url, 1000 * 60 * 60 * 6);
    if (cached) {
      setDailyText(cached.data);
      setDailyLoading(false);
    } else {
      setDailyLoading(true);
    }
    setDailyError(null);
    setConductorError(null);

    const cachedOutline = readCachedJson<DailyTextConductorOutline>(
      `conductor:${dailyDateKey}`,
      1000 * 60 * 60 * 24 * 14,
    )?.data;
    if (cachedOutline) {
      setConductorOutlines((prev) =>
        prev[cachedOutline.dateKey] ? prev : { ...prev, [cachedOutline.dateKey]: cachedOutline },
      );
    }

    if (cached?.fresh) {
      return () => {
        cancelled = true;
      };
    }

    fetchJsonCached<DailyTextData>(url, { ttlMs: 1000 * 60 * 60 * 6 })
      .then((json) => {
        if (!cancelled) setDailyText(json);
      })
      .catch((err) => {
        if (!cancelled && !cached) {
          setDailyError(
            err instanceof Error
              ? err.message
              : 'Unable to load Examining the Scriptures Daily.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setDailyLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [dailyDateKey]);

  const generateConductorOutline = useCallback(
    async (forceRefresh: boolean) => {
      setConductorLoading(true);
      setConductorError(null);
      try {
        const res = await fetch('/api/daily-text/conductor', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ date: dailyDateKey, forceRefresh }),
        });
        const json = (await res.json()) as DailyTextConductorOutline & {
          error?: string;
        };
        if (!res.ok || !json.opening) {
          throw new Error(json.error || 'Unable to generate conductor outline.');
        }
        writeCachedJson(`conductor:${json.dateKey}`, json);
        setConductorOutlines((prev) => ({ ...prev, [json.dateKey]: json }));
      } catch (err) {
        setConductorError(
          err instanceof Error
            ? err.message
            : 'Unable to generate conductor outline.',
        );
      } finally {
        setConductorLoading(false);
      }
    },
    [dailyDateKey],
  );

  const todayKey = getLocalDateKey();

  const formatMeetingTitleCase = (raw: string) => {
    if (!raw) return '';
    return raw
      .toLowerCase()
      .replace(/(^|[\s–-])([a-z])/g, (_, sep: string, ch: string) => sep + ch.toUpperCase());
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-8">
      {/* Examining the Scriptures Daily — pinned at top of Meeting tab */}
      <DailyTextTopCard
        dailyText={dailyText}
        loading={dailyLoading}
        error={dailyError}
        isToday={dailyDateKey === todayKey}
        onShiftDay={(delta) => setDailyDateKey((prev) => shiftDateKey(prev, delta))}
        onGoToday={() => setDailyDateKey(todayKey)}
        onOpenConductor={() => {
          setPart('conductor');
          setAiError(null);
          setQaThread([]);
          requestAnimationFrame(() => {
            conductorSectionRef.current?.scrollIntoView({
              behavior: 'smooth',
              block: 'start',
            });
          });
          if (
            dailyText &&
            !conductorOutlines[dailyText.dateKey] &&
            !conductorLoading
          ) {
            void generateConductorOutline(false);
          }
        }}
        onOpenWolUrl={onOpenWolUrl}
        onOpenLookup={onOpenLookup}
        onOpenFootnote={onOpenFootnote}
      />

      {/* Header & Week Switcher */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold tracking-tight text-[#14171A] sm:text-3xl dark:text-[#F0F3F6]">
            Weekly Meeting
          </h1>
          <p className="mt-1 text-sm text-[#52606D] dark:text-[#9CA3AF]">
            {meeting
              ? formatMeetingTitleCase(meeting.dateRange)
              : 'Live schedule, chairman’s guide, and AI-answered questions.'}
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-[#DCDCD7] bg-white p-1 dark:border-[#252D37] dark:bg-[#161B22] self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setWeekOffset((w) => Math.max(-4, w - 1))}
            aria-label="Previous week"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#374151] hover:bg-[#F3F4F2] dark:text-[#D1D5DB] dark:hover:bg-[#1F2730]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setWeekOffset(0)}
            className="min-h-[40px] rounded-lg px-3 text-xs font-medium text-[#14171A] hover:bg-[#F3F4F2] whitespace-nowrap dark:text-[#F0F3F6] dark:hover:bg-[#1F2730]"
          >
            {weekOffset === 0
              ? 'This Week'
              : weekOffset > 0
                ? `+${weekOffset} wk`
                : `${weekOffset} wk`}
          </button>
          <button
            type="button"
            onClick={() => setWeekOffset((w) => Math.min(8, w + 1))}
            aria-label="Next week"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#374151] hover:bg-[#F3F4F2] dark:text-[#D1D5DB] dark:hover:bg-[#1F2730]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Part Switcher: Watchtower Study | Midweek Meeting | Daily Text Conductor */}
      <div
        className="grid grid-cols-3 gap-1 rounded-xl border border-[#C6E4DF] bg-[#EAF8F6] p-1 dark:border-[#1C4744] dark:bg-[#0F2726]"
        role="tablist"
        aria-label="Meeting section"
      >
        <button
          type="button"
          role="tab"
          aria-selected={part === 'watchtower'}
          onClick={() => {
            setPart('watchtower');
            setAiError(null);
            setQaThread([]);
          }}
          className={`min-h-[42px] min-w-0 rounded-lg px-1.5 sm:px-3 text-[12px] sm:text-sm font-semibold transition-colors ${
            part === 'watchtower'
              ? 'bg-[#0F766E] text-white shadow-sm dark:bg-[#148E84]'
              : 'text-[#0E5852] hover:bg-white/60 dark:text-[#98D9D3] dark:hover:bg-[#183836]'
          }`}
        >
          <span className="truncate sm:hidden">Watchtower</span>
          <span className="hidden sm:inline">Watchtower Study</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={part === 'midweek'}
          onClick={() => {
            setPart('midweek');
            setAiError(null);
            setQaThread([]);
          }}
          className={`min-h-[42px] min-w-0 rounded-lg px-1.5 sm:px-3 text-[12px] sm:text-sm font-semibold transition-colors ${
            part === 'midweek'
              ? 'bg-[#0F766E] text-white shadow-sm dark:bg-[#148E84]'
              : 'text-[#0E5852] hover:bg-white/60 dark:text-[#98D9D3] dark:hover:bg-[#183836]'
          }`}
        >
          <span className="truncate sm:hidden">Midweek</span>
          <span className="hidden sm:inline">Midweek Meeting</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={part === 'conductor'}
          onClick={() => {
            setPart('conductor');
            setAiError(null);
            setQaThread([]);
          }}
          className={`min-h-[42px] min-w-0 rounded-lg px-1.5 sm:px-3 text-[12px] sm:text-sm font-semibold transition-colors ${
            part === 'conductor'
              ? 'bg-[#B45309] text-white shadow-sm dark:bg-[#C96B16]'
              : 'text-[#92400E] hover:bg-white/60 dark:text-[#F6C88F] dark:hover:bg-[#2B2014]'
          }`}
        >
          <span className="truncate sm:hidden">Conductor</span>
          <span className="hidden sm:inline">Daily Text Conductor</span>
        </button>
      </div>

      {/* Midweek Sub-Tabs: Chairman's Guide | Bible Study | Outline & Q&A */}
      {!loading && meeting && part === 'midweek' && (
        <div
          className="grid w-full grid-cols-3 gap-1 rounded-xl border border-[#DCDCD7] bg-white p-1 sm:inline-grid sm:w-auto dark:border-[#242E3B] dark:bg-[#151B24]"
          role="tablist"
          aria-label="Midweek meeting mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={midweekSubTab === 'chairman'}
            onClick={() => {
              setMidweekSubTab('chairman');
              setAiError(null);
            }}
            className={`min-h-[38px] rounded-lg px-2.5 sm:px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
              midweekSubTab === 'chairman'
                ? 'bg-[#0F766E] text-white dark:bg-[#148E84]'
                : 'text-[#52606D] hover:text-[#14171A] dark:text-[#9CA3AF] dark:hover:text-[#F0F3F6]'
            }`}
          >
            <span className="sm:hidden">Chairman</span>
            <span className="hidden sm:inline">Chairman&apos;s Guide</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={midweekSubTab === 'cbs'}
            onClick={() => {
              setMidweekSubTab('cbs');
              setAiError(null);
            }}
            className={`min-h-[38px] rounded-lg px-2.5 sm:px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
              midweekSubTab === 'cbs'
                ? 'bg-[#0F766E] text-white dark:bg-[#148E84]'
                : 'text-[#52606D] hover:text-[#14171A] dark:text-[#9CA3AF] dark:hover:text-[#F0F3F6]'
            }`}
          >
            Bible Study
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={midweekSubTab === 'questions'}
            onClick={() => {
              setMidweekSubTab('questions');
              setAiError(null);
            }}
            className={`min-h-[38px] rounded-lg px-2.5 sm:px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
              midweekSubTab === 'questions'
                ? 'bg-[#0F766E] text-white dark:bg-[#148E84]'
                : 'text-[#52606D] hover:text-[#14171A] dark:text-[#9CA3AF] dark:hover:text-[#F0F3F6]'
            }`}
          >
            <span className="sm:hidden">Outline</span>
            <span className="hidden sm:inline">Outline &amp; AI Q&amp;A</span>
          </button>
        </div>
      )}

      {part !== 'conductor' && loading && (
        <div className="space-y-4">
          <div className="h-36 animate-pulse rounded-2xl bg-[#E8E9E4] dark:bg-[#1A2029]" />
          <div className="h-28 animate-pulse rounded-2xl bg-[#E8E9E4] dark:bg-[#1A2029]" />
          <div className="h-28 animate-pulse rounded-2xl bg-[#E8E9E4] dark:bg-[#1A2029]" />
        </div>
      )}

      {part !== 'conductor' && !loading && loadError && (
        <div className="rounded-2xl border border-[#E4E4DF] bg-white p-6 text-center dark:border-[#252D37] dark:bg-[#161B22]">
          <p className="text-sm text-[#9B1C1C] dark:text-[#F8A5A5]">{loadError}</p>
        </div>
      )}

      {/* DAILY TEXT CONDUCTOR TAB */}
      <div ref={conductorSectionRef} className="scroll-mt-20">
        {part === 'conductor' && (
          <DailyTextConductorTab
            dailyText={dailyText}
            loading={dailyLoading}
            error={dailyError}
            outline={
              dailyText ? conductorOutlines[dailyText.dateKey] ?? null : null
            }
            outlineLoading={conductorLoading}
            outlineError={conductorError}
            onGenerateOutline={generateConductorOutline}
            onOpenWolUrl={onOpenWolUrl}
            onOpenLookup={onOpenLookup}
            onOpenFootnote={onOpenFootnote}
          />
        )}
      </div>

      {/* MIDWEEK CHAIRMAN SECTION */}
      {!loading && meeting && part === 'midweek' && midweekSubTab === 'chairman' && (
        <ChairmanSection
          meeting={meeting}
          weekOffset={weekOffset}
          onOpenWolUrl={onOpenWolUrl}
          onOpenLookup={onOpenLookup}
        />
      )}

      {/* MIDWEEK CONGREGATION BIBLE STUDY SECTION */}
      {!loading && meeting && part === 'midweek' && midweekSubTab === 'cbs' && (
        <CongregationBibleStudySection
          meeting={meeting}
          weekOffset={weekOffset}
          guide={
            aiGuides[`${meeting.id}:cbs`] ??
            readCachedJson<MeetingAiGuide>(
              `ai-guide:${meeting.id}:cbs`,
              1000 * 60 * 60 * 24 * 14,
            )?.data ??
            null
          }
          aiLoading={aiLoading}
          aiError={aiError}
          onGenerateGuide={generateGuide}
          onOpenWolUrl={onOpenWolUrl}
          onOpenLookup={onOpenLookup}
          onOpenFootnote={onOpenFootnote}
          onOpenTranscript={onOpenTranscript}
        />
      )}

      {/* WATCHTOWER OR MIDWEEK STUDY Q&A & OUTLINE */}
      {!loading &&
        meeting &&
        (part === 'watchtower' || (part === 'midweek' && midweekSubTab === 'questions')) && (
          <>
            <section className="rounded-2xl border border-[#E4E4DF] bg-white p-5 sm:p-6 dark:border-[#252D37] dark:bg-[#161B22]">
              {part === 'watchtower' && meeting.watchtower ? (
                <div>
                  <p className="text-xs text-[#52606D] dark:text-[#9CA3AF]">
                    <span className="font-medium text-[#0F766E] dark:text-[#4FD1C5]">
                      Watchtower Study
                    </span>
                    {meeting.watchtower.song && (
                      <>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span>{meeting.watchtower.song}</span>
                      </>
                    )}
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span className="tabular-nums">
                      {meeting.watchtower.studyQuestions.length} questions
                    </span>
                  </p>
                  <h2 className="mt-2 font-editorial text-2xl font-semibold text-[#14171A] dark:text-[#F0F3F6]">
                    {meeting.watchtower.title}
                  </h2>
                  {meeting.watchtower.themeScripture && (
                    <p className="mt-2 text-sm italic leading-relaxed text-[#4B5563] dark:text-[#B8C0CA]">
                      <RichText
                        segments={meeting.watchtower.themeScriptureSegments}
                        fallbackText={meeting.watchtower.themeScripture}
                        onOpenWolUrl={onOpenWolUrl}
                        onOpenLookup={onOpenLookup}
                        onOpenFootnote={handleWtFootnote}
                      />
                    </p>
                  )}
                  {meeting.watchtower.focus && (
                    <p className="mt-2 text-sm leading-relaxed text-[#374151] dark:text-[#D1D5DB]">
                      <LinkedText
                        text={meeting.watchtower.focus}
                        onOpenLookup={onOpenLookup}
                      />
                    </p>
                  )}
                </div>
              ) : part === 'midweek' && meeting.midweek ? (
                <div>
                  <p className="text-xs text-[#52606D] dark:text-[#9CA3AF]">
                    <span className="font-medium text-[#0F766E] dark:text-[#4FD1C5]">
                      Life and Ministry
                    </span>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span className="tabular-nums">
                      {meeting.midweek.questions.length} study prompts
                    </span>
                  </p>
                  <h2 className="mt-2 font-editorial text-2xl font-semibold text-[#14171A] dark:text-[#F0F3F6]">
                    <LinkedText
                      text={
                        formatMeetingTitleCase(meeting.midweek.bibleReading) ||
                        'Weekly Bible Reading'
                      }
                      onOpenLookup={onOpenLookup}
                    />
                  </h2>
                  {(meeting.midweek.openingSong || meeting.midweek.closingSong) && (
                    <p className="mt-2 text-sm text-[#52606D] dark:text-[#9CA3AF]">
                      {meeting.midweek.openingSong}
                      {meeting.midweek.closingSong && (
                        <>
                          <span className="mx-2" aria-hidden="true">
                            ·
                          </span>
                          {meeting.midweek.closingSong}
                        </>
                      )}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-sm text-[#52606D] dark:text-[#9CA3AF]">
                  This meeting part is not published yet for the selected week.
                </p>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[#ECECE7] pt-4 dark:border-[#252D37]">
                <button
                  type="button"
                  onClick={() => generateGuide(Boolean(activeGuide))}
                  disabled={aiLoading || activeQuestions.length === 0}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0D625B] disabled:opacity-60 whitespace-nowrap dark:bg-[#148E84] dark:hover:bg-[#0F766E]"
                >
                  {aiLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" strokeWidth={1.9} />
                  )}
                  <span>
                    {aiLoading
                      ? 'Researching & answering…'
                      : activeGuide
                        ? 'Regenerate AI Guide'
                        : 'Answer All Questions with AI'}
                  </span>
                </button>

                {(part === 'watchtower'
                  ? meeting.watchtower?.sourceUrl
                  : meeting.midweek?.sourceUrl) && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenWolUrl(
                        part === 'watchtower'
                          ? meeting.watchtower!.sourceUrl
                          : meeting.midweek!.sourceUrl,
                        part === 'watchtower'
                          ? meeting.watchtower!.title
                          : meeting.midweek!.title,
                      )
                    }
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#C6E4DF] px-4 py-2 text-sm font-medium text-[#0F766E] transition-colors hover:bg-[#EAF8F6] dark:border-[#1E4743] dark:text-[#6EE2D7] dark:hover:bg-[#13292B] whitespace-nowrap"
                  >
                    <span>Read Full Article</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {aiError && (
                <div className="mt-4 rounded-xl border border-[#F2C7CE] bg-[#FEF2F4] px-4 py-3 text-sm text-[#BE123C] dark:border-[#4D232B] dark:bg-[#281519] dark:text-[#FB7185]">
                  {aiError}
                </div>
              )}
            </section>

            {/* AI Research Overview & Highlights */}
            {activeGuide && (
              <section className="rounded-2xl border border-[#BEE7E1] bg-[#EAF8F6] p-5 sm:p-6 dark:border-[#1C4744] dark:bg-[#0F2726]">
                <h3 className="font-editorial text-lg font-semibold text-[#14171A] dark:text-[#F0F3F6]">
                  Research Summary
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#254542] dark:text-[#CDE3E1]">
                  <LinkedText
                    text={activeGuide.overview}
                    onOpenLookup={onOpenLookup}
                  />
                </p>
                {activeGuide.researchHighlights.length > 0 && (
                  <ul className="mt-4 space-y-2 border-t border-[#C9EAE5] pt-4 text-sm leading-relaxed text-[#254542] dark:border-[#1E4442] dark:text-[#CDE3E1]">
                    {activeGuide.researchHighlights.map((point, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span className="mt-0.5 font-mono text-xs font-semibold text-[#0F766E] dark:text-[#4FD1C5] tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <LinkedText
                          text={point}
                          onOpenLookup={onOpenLookup}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {/* Watchtower Videos (if any) */}
            {part === 'watchtower' &&
              meeting.watchtower?.videos &&
              meeting.watchtower.videos.length > 0 && (
                <section>
                  <MeetingVideoList
                    videos={meeting.watchtower.videos}
                    label="Watchtower Videos"
                    onOpenTranscript={onOpenTranscript}
                  />
                </section>
              )}

            {/* Study Questions & AI Answers */}
            <section className="space-y-3">
              <div className="flex items-baseline justify-between gap-4 border-b border-[#DCDCD7] pb-2 dark:border-[#252D37]">
                <h3 className="font-editorial text-xl font-semibold text-[#14171A] dark:text-[#F0F3F6]">
                  Study Questions &amp; Answers
                </h3>
                <span className="text-xs text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
                  {activeQuestions.length} total
                </span>
              </div>

              <div className="space-y-3">
                {activeQuestions.map((q, idx) => {
                  const matchedAnswer =
                    activeGuide?.answers.find(
                      (a) => a.numberLabel === q.numberLabel,
                    ) ?? activeGuide?.answers[idx];
                  const isExpanded = expandedContextIds.has(q.id);

                  return (
                    <article
                      key={q.id}
                      className="rounded-2xl border border-[#E4E4DF] bg-white p-5 dark:border-[#252D37] dark:bg-[#161B22]"
                    >
                      <p className="text-xs font-medium text-[#0F766E] dark:text-[#4FD1C5] tabular-nums">
                        Question {q.numberLabel}
                        {matchedAnswer?.scriptureRef && (
                          <>
                            <span
                              className="mx-1.5 text-[#9CA3AF]"
                              aria-hidden="true"
                            >
                              ·
                            </span>
                            <LinkedText
                              text={matchedAnswer.scriptureRef}
                              onOpenLookup={onOpenLookup}
                              className="font-normal"
                            />
                          </>
                        )}
                      </p>
                      <h4 className="mt-1.5 text-[15px] font-semibold leading-snug text-[#14171A] dark:text-[#F0F3F6]">
                        <RichText
                          segments={q.questionSegments}
                          fallbackText={q.question}
                          onOpenWolUrl={onOpenWolUrl}
                          onOpenLookup={onOpenLookup}
                          onOpenFootnote={handleWtFootnote}
                        />
                      </h4>

                      {/* Always keep study pictures visible even when paragraph text is collapsed */}
                      {!isExpanded && q.images && q.images.length > 0 && (
                        <div className="mt-3 space-y-2">
                          {q.images.map((img) => (
                            <MeetingFigure
                              key={img.id}
                              image={img}
                              onOpenLookup={onOpenLookup}
                            />
                          ))}
                        </div>
                      )}

                      {matchedAnswer && (
                        <div className="mt-4 space-y-3.5 border-t border-[#ECECE7] pt-4 dark:border-[#252D37]">
                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0F766E] dark:text-[#4FD1C5]">
                              Main Answer
                            </p>
                            <p className="mt-1.5 text-[14.5px] leading-[1.68] text-[#24292F] dark:text-[#D5DBE1]">
                              <LinkedText
                                text={matchedAnswer.answer}
                                onOpenLookup={onOpenLookup}
                              />
                            </p>
                          </div>

                          {matchedAnswer.auxiliaryAnswer && (
                            <div className="rounded-xl border border-[#F5DAB0] bg-[#FEF8EC] px-4 py-3.5 dark:border-[#4A341A] dark:bg-[#261C10]">
                              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#B45309] dark:text-[#F6AD55]">
                                  Scripture, Footnote &amp; Experience Insight
                                </span>
                                {matchedAnswer.auxiliarySource && (
                                  <span className="text-[11px] text-[#7A5A32] dark:text-[#D5B58B]">
                                    <LinkedText
                                      text={matchedAnswer.auxiliarySource}
                                      onOpenLookup={onOpenLookup}
                                    />
                                  </span>
                                )}
                              </div>
                              <p className="mt-1.5 text-[14.5px] leading-[1.68] text-[#2D3748] dark:text-[#E6DDD1]">
                                <LinkedText
                                  text={matchedAnswer.auxiliaryAnswer}
                                  onOpenLookup={onOpenLookup}
                                />
                              </p>
                            </div>
                          )}

                          {matchedAnswer.commentTip && (
                            <p className="text-xs leading-relaxed text-[#52606D] dark:text-[#9CA3AF]">
                              <span className="font-semibold text-[#14171A] dark:text-[#E5E7EB]">
                                30-Second Spoken Comment:
                              </span>{' '}
                              <LinkedText
                                text={matchedAnswer.commentTip}
                                onOpenLookup={onOpenLookup}
                              />
                            </p>
                          )}
                        </div>
                      )}

                      {q.context && (
                        <div className="mt-3">
                          <button
                            type="button"
                            onClick={() => toggleContext(q.id)}
                            className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-[#52606D] hover:text-[#0F766E] dark:text-[#9CA3AF] dark:hover:text-[#4FD1C5]"
                          >
                            {isExpanded ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                            <span>
                              {isExpanded
                                ? 'Hide source paragraph'
                                : 'Show source paragraph & references'}
                            </span>
                          </button>
                          {isExpanded && (
                            <div className="mt-2 space-y-2.5 text-[13.5px] leading-[1.65] text-[#4B5563] dark:text-[#B8C0CA]">
                              {q.contextBlocks && q.contextBlocks.length > 0 ? (
                                <>
                                  {q.images
                                    ?.filter((img) => (img.afterIndex ?? -1) < 0)
                                    .map((img) => (
                                      <MeetingFigure
                                        key={img.id}
                                        image={img}
                                        onOpenLookup={onOpenLookup}
                                      />
                                    ))}
                                  {q.contextBlocks.map((block, bIdx) => (
                                    <div key={bIdx}>
                                      <p>
                                        <RichText
                                          segments={block}
                                          onOpenWolUrl={onOpenWolUrl}
                                          onOpenLookup={onOpenLookup}
                                          onOpenFootnote={handleWtFootnote}
                                        />
                                      </p>
                                      {q.images
                                        ?.filter((img) => img.afterIndex === bIdx)
                                        .map((img) => (
                                          <MeetingFigure
                                            key={img.id}
                                            image={img}
                                            onOpenLookup={onOpenLookup}
                                          />
                                        ))}
                                    </div>
                                  ))}
                                  {q.images
                                    ?.filter(
                                      (img) =>
                                        (img.afterIndex ?? -1) >=
                                        q.contextBlocks.length,
                                    )
                                    .map((img) => (
                                      <MeetingFigure
                                        key={img.id}
                                        image={img}
                                        onOpenLookup={onOpenLookup}
                                      />
                                    ))}
                                </>
                              ) : (
                                <>
                                  <p>
                                    <LinkedText
                                      text={q.context}
                                      onOpenLookup={onOpenLookup}
                                    />
                                  </p>
                                  {q.images?.map((img) => (
                                    <MeetingFigure
                                      key={img.id}
                                      image={img}
                                      onOpenLookup={onOpenLookup}
                                    />
                                  ))}
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>

            {/* Watchtower Footnotes */}
            {part === 'watchtower' && wtFootnotes.length > 0 && (
              <section className="rounded-2xl border border-[#E4E4DF] bg-white p-5 sm:p-6 dark:border-[#252D37] dark:bg-[#161B22]">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#52606D] dark:text-[#9CA3AF]">
                  Study Footnotes
                </h3>
                <div className="mt-3 space-y-3 text-sm leading-relaxed text-[#4B5563] dark:text-[#B8C0CA]">
                  {wtFootnotes.map((fn) => (
                    <p key={fn.id}>
                      <RichText
                        segments={fn.segments}
                        fallbackText={fn.text}
                        onOpenWolUrl={onOpenWolUrl}
                        onOpenLookup={onOpenLookup}
                      />
                    </p>
                  ))}
                </div>
              </section>
            )}

            {/* Midweek Full Program Outline with Clickable References */}
            {part === 'midweek' && meeting.midweek && (
              <section className="space-y-4">
                <h3 className="border-b border-[#DCDCD7] pb-2 font-editorial text-xl font-semibold text-[#14171A] dark:border-[#252D37] dark:text-[#F0F3F6]">
                  Full Meeting Outline
                </h3>
                {meeting.midweek.sections.map((section) => (
                  <div
                    key={section.title}
                    className="rounded-2xl border border-[#E4E4DF] bg-white p-5 dark:border-[#252D37] dark:bg-[#161B22]"
                  >
                    <h4 className="text-sm font-semibold text-[#0F766E] dark:text-[#4FD1C5]">
                      {section.title}
                    </h4>
                    {section.images && section.images.length > 0 && (
                      <div className="mt-2.5 space-y-2">
                        {section.images.map((img) => (
                          <MeetingFigure
                            key={img.id}
                            image={img}
                            onOpenLookup={onOpenLookup}
                          />
                        ))}
                      </div>
                    )}
                    <div className="mt-3 divide-y divide-[#ECECE7] dark:divide-[#252D37]">
                      {section.items.map((item) => {
                        const visiblePoints = item.pointSegments.slice(0, 6);
                        const itemImgsBefore =
                          item.images?.filter(
                            (img) => (img.afterIndex ?? -1) < 0,
                          ) ?? [];
                        const itemImgsAfterAll =
                          item.images?.filter(
                            (img) =>
                              (img.afterIndex ?? -1) >= visiblePoints.length,
                          ) ?? [];
                        return (
                        <div
                          key={item.heading}
                          className="py-3 first:pt-0 last:pb-0"
                        >
                          <p className="text-sm font-semibold text-[#14171A] dark:text-[#F0F3F6]">
                            {item.heading}
                            {item.duration && (
                              <span className="ml-2 text-xs font-normal text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
                                {item.duration}
                              </span>
                            )}
                          </p>
                          {itemImgsBefore.map((img) => (
                            <MeetingFigure
                              key={img.id}
                              image={img}
                              onOpenLookup={onOpenLookup}
                            />
                          ))}
                          {visiblePoints.length > 0 && (
                            <ul className="mt-1.5 space-y-1.5 text-xs leading-relaxed text-[#4B5563] dark:text-[#B8C0CA]">
                              {visiblePoints.map((segs, idx) => (
                                <li key={idx}>
                                  <RichText
                                    segments={segs}
                                    fallbackText={item.points[idx]}
                                    onOpenWolUrl={onOpenWolUrl}
                                    onOpenLookup={onOpenLookup}
                                  />
                                  {item.images
                                    ?.filter((img) => img.afterIndex === idx)
                                    .map((img) => (
                                      <MeetingFigure
                                        key={img.id}
                                        image={img}
                                        onOpenLookup={onOpenLookup}
                                      />
                                    ))}
                                </li>
                              ))}
                            </ul>
                          )}
                          {itemImgsAfterAll.map((img) => (
                            <MeetingFigure
                              key={img.id}
                              image={img}
                              onOpenLookup={onOpenLookup}
                            />
                          ))}
                          {item.videos && item.videos.length > 0 && (
                            <MeetingVideoList
                              videos={item.videos}
                              label="Meeting Video"
                              onOpenTranscript={onOpenTranscript}
                            />
                          )}
                          {/congregation bible study/i.test(item.heading) &&
                            meeting.midweek?.bibleStudy && (
                              <button
                                type="button"
                                onClick={() => setMidweekSubTab('cbs')}
                                className="mt-2.5 inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#EAF8F6] px-3 text-xs font-medium text-[#0F766E] transition-colors hover:bg-[#D1EFEA] dark:bg-[#13292B] dark:text-[#6EE2D7] dark:hover:bg-[#1A393B]"
                              >
                                <span>
                                  Open study paragraphs &amp; AI answers (
                                  {meeting.midweek.bibleStudy.questions.length}{' '}
                                  questions)
                                </span>
                                <ChevronRight className="h-3.5 w-3.5" />
                              </button>
                            )}
                        </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </section>
            )}

            {/* Custom Follow-Up AI Research Prompt */}
            <section className="rounded-2xl border border-[#E4E4DF] bg-white p-5 sm:p-6 dark:border-[#252D37] dark:bg-[#161B22]">
              <h3 className="font-editorial text-lg font-semibold text-[#14171A] dark:text-[#F0F3F6]">
                Ask a Research Question
              </h3>
              <p className="mt-1 text-sm text-[#52606D] dark:text-[#9CA3AF]">
                Ask for background context, scripture cross-references, or help
                shaping a comment on this week&apos;s meeting.
              </p>
              <form onSubmit={handleAskFollowUp} className="mt-4 flex gap-2">
                <input
                  type="text"
                  value={customQuery}
                  onChange={(e) => setCustomQuery(e.target.value)}
                  placeholder="e.g., How can I apply Acts 17:11 in a brief comment?"
                  className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[#DCDCD7] bg-[#FBFBF9] px-3.5 text-sm text-[#14171A] placeholder:text-[#7B8794] focus:border-[#0F766E] focus:outline-none dark:border-[#2B333E] dark:bg-[#0F141B] dark:text-[#F0F3F6] dark:focus:border-[#4FD1C5]"
                />
                <button
                  type="submit"
                  disabled={asking || !customQuery.trim()}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-medium text-white transition-colors hover:bg-[#0D625B] disabled:opacity-50 dark:bg-[#148E84] dark:hover:bg-[#0F766E]"
                >
                  {asking ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" strokeWidth={1.8} />
                  )}
                  <span className="hidden sm:inline">Ask</span>
                </button>
              </form>

              {askError && (
                <p className="mt-3 text-sm text-[#9B1C1C] dark:text-[#F8A5A5]">
                  {askError}
                </p>
              )}

              {qaThread.length > 0 && (
                <div className="mt-5 divide-y divide-[#ECECE7] dark:divide-[#252D37]">
                  {qaThread.map((item, idx) => (
                    <div key={idx} className="py-4 first:pt-2 last:pb-0">
                      <p className="text-sm font-semibold text-[#14171A] dark:text-[#F0F3F6]">
                        <LinkedText
                          text={item.question}
                          onOpenLookup={onOpenLookup}
                        />
                      </p>
                      <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#374151] dark:text-[#D1D5DB]">
                        <LinkedText
                          text={item.answer}
                          onOpenLookup={onOpenLookup}
                        />
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
    </div>
  );
}
