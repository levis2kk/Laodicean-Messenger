import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Loader2,
  RefreshCw,
  Send,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  MeetingAiGuide,
  MeetingQuestion,
  WeeklyMeetingData,
  WolFootnote,
} from '../types';
import { MeetingFigure } from './MeetingFigure';
import { MeetingVideoList } from './MeetingVideoList';
import { LinkedText, RichText } from './RichText';
import type { TranscriptTarget } from './VideoTranscriptModal';

interface CongregationBibleStudySectionProps {
  meeting: WeeklyMeetingData;
  weekOffset: number;
  guide: MeetingAiGuide | null;
  aiLoading: boolean;
  aiError: string | null;
  onGenerateGuide: (forceRefresh: boolean) => void;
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

export function CongregationBibleStudySection({
  meeting,
  weekOffset,
  guide,
  aiLoading,
  aiError,
  onGenerateGuide,
  onOpenWolUrl,
  onOpenLookup,
  onOpenFootnote,
  onOpenTranscript,
}: CongregationBibleStudySectionProps) {
  const cbs = meeting.midweek?.bibleStudy ?? null;
  const [paragraphsOpen, setParagraphsOpen] = useState(true);
  const [expandedContextIds, setExpandedContextIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [customQuery, setCustomQuery] = useState('');
  const [asking, setAsking] = useState(false);
  const [qaThread, setQaThread] = useState<
    { question: string; answer: string }[]
  >([]);
  const [askError, setAskError] = useState<string | null>(null);

  const groupedQuestions = useMemo(() => {
    if (!cbs) return [];
    const groups: { label: string; items: { q: MeetingQuestion; flatIdx: number }[] }[] = [];
    cbs.questions.forEach((q, flatIdx) => {
      const label = q.sectionLabel || 'Study Questions';
      const last = groups[groups.length - 1];
      if (last && last.label === label) {
        last.items.push({ q, flatIdx });
      } else {
        groups.push({ label, items: [{ q, flatIdx }] });
      }
    });
    return groups;
  }, [cbs]);

  if (!cbs) {
    return (
      <section className="rounded-2xl border border-[#E4E4DF] bg-white p-6 dark:border-[#252D37] dark:bg-[#161B22]">
        <h3 className="font-editorial text-xl font-semibold text-[#14171A] dark:text-[#F0F3F6]">
          Congregation Bible Study
        </h3>
        <p className="mt-2 text-sm text-[#52606D] dark:text-[#9CA3AF]">
          The Congregation Bible Study portion could not be loaded automatically
          for this week. You can still view the assignment inside the Full
          Meeting Outline tab.
        </p>
      </section>
    );
  }

  const handleCbsFootnote = (fnId: string, href?: string, marker?: string) => {
    onOpenFootnote(fnId, cbs.footnotes, href, marker);
  };

  const toggleContext = (id: string) => {
    setExpandedContextIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAskFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customQuery.trim();
    if (!trimmed || asking) return;
    setAsking(true);
    setAskError(null);
    try {
      const res = await fetch('/api/meetings/ai-ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ weekOffset, part: 'cbs', question: trimmed }),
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

  return (
    <div className="space-y-5">
      {/* Header Card */}
      <section className="rounded-2xl border border-[#E4E4DF] bg-white p-5 sm:p-6 dark:border-[#252D37] dark:bg-[#161B22]">
        <p className="text-xs text-[#52606D] dark:text-[#9CA3AF]">
          <span className="font-semibold text-[#0F766E] dark:text-[#4FD1C5]">
            Congregation Bible Study
          </span>
          <span className="mx-1.5" aria-hidden="true">
            ·
          </span>
          <span className="tabular-nums">{cbs.duration}</span>
          <span className="mx-1.5" aria-hidden="true">
            ·
          </span>
          <span>{cbs.assignment}</span>
          <span className="mx-1.5" aria-hidden="true">
            ·
          </span>
          <span className="tabular-nums">{cbs.questions.length} questions</span>
        </p>

        <h2 className="mt-2 font-editorial text-2xl font-semibold text-[#14171A] dark:text-[#F0F3F6]">
          {cbs.title}
        </h2>
        {cbs.subtitle && (
          <p className="mt-1 text-xs font-medium uppercase tracking-wider text-[#6B7280] dark:text-[#9CA3AF]">
            {cbs.subtitle}
          </p>
        )}

        {cbs.bibleAccount && (
          <p className="mt-2.5 text-sm text-[#374151] dark:text-[#D1D5DB]">
            <span className="font-semibold text-[#14171A] dark:text-[#F0F3F6]">
              Bible account:{' '}
            </span>
            <RichText
              segments={cbs.bibleAccountSegments}
              fallbackText={cbs.bibleAccount}
              onOpenWolUrl={onOpenWolUrl}
              onOpenLookup={onOpenLookup}
              onOpenFootnote={handleCbsFootnote}
            />
          </p>
        )}

        {cbs.additionalLinks.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#52606D] dark:text-[#9CA3AF]">
            <span>Also assigned:</span>
            {cbs.additionalLinks.map((lnk) => (
              <button
                key={lnk.url}
                type="button"
                onClick={() => onOpenWolUrl(lnk.url, lnk.label)}
                className="font-medium text-[#0F766E] underline decoration-[#0F766E]/40 underline-offset-2 hover:decoration-[#0F766E] dark:text-[#4FD1C5]"
              >
                {lnk.label}
              </button>
            ))}
          </div>
        )}

        {cbs.videos && cbs.videos.length > 0 && (
          <MeetingVideoList
            videos={cbs.videos}
            label="Study Videos"
            onOpenTranscript={onOpenTranscript}
          />
        )}

        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[#ECECE7] pt-4 dark:border-[#252D37]">
          <button
            type="button"
            onClick={() => onGenerateGuide(Boolean(guide))}
            disabled={aiLoading || cbs.questions.length === 0}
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
                : guide
                  ? 'Regenerate AI Answers'
                  : 'Answer All Questions with AI'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenWolUrl(cbs.sourceUrl, cbs.title)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#C6E4DF] px-4 py-2 text-sm font-medium text-[#0F766E] transition-colors hover:bg-[#EAF8F6] dark:border-[#1E4743] dark:text-[#6EE2D7] dark:hover:bg-[#13292B] whitespace-nowrap"
          >
            <span>Read Full Lesson</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </div>

        {aiError && (
          <div className="mt-4 rounded-xl bg-[#FDF2F2] px-4 py-3 text-sm text-[#9B1C1C] dark:bg-[#2C1618] dark:text-[#F8A5A5]">
            {aiError}
          </div>
        )}
      </section>

      {/* Assigned Study Portion Paragraphs */}
      {(cbs.paragraphs.length > 0 || (cbs.introImages?.length ?? 0) > 0) && (
        <section className="rounded-2xl border border-[#E4E4DF] bg-white p-5 sm:p-6 dark:border-[#252D37] dark:bg-[#161B22]">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="font-editorial text-xl font-semibold text-[#14171A] dark:text-[#F0F3F6]">
                Study Portion Paragraphs
              </h3>
              <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
                {cbs.paragraphs.length}{' '}
                {cbs.paragraphs.length === 1 ? 'paragraph' : 'paragraphs'} in
                this week&apos;s portion
              </p>
            </div>
            <button
              type="button"
              onClick={() => setParagraphsOpen((v) => !v)}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-[#52606D] hover:bg-[#F3F4F2] hover:text-[#14171A] dark:text-[#9CA3AF] dark:hover:bg-[#1E252E] dark:hover:text-[#F0F3F6]"
            >
              {paragraphsOpen ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span>Hide</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span>Show</span>
                </>
              )}
            </button>
          </div>

          {paragraphsOpen && (
            <div className="mt-4 space-y-4 border-t border-[#ECECE7] pt-4 dark:border-[#252D37]">
              {cbs.introImages?.map((img) => (
                <MeetingFigure
                  key={img.id}
                  image={img}
                  onOpenLookup={onOpenLookup}
                />
              ))}

              {cbs.paragraphs.map((p) => (
                <div key={p.id} className="space-y-1.5">
                  {p.heading && (
                    <h4 className="pt-1 text-xs font-semibold uppercase tracking-wider text-[#0F766E] dark:text-[#4FD1C5]">
                      {p.heading}
                    </h4>
                  )}
                  <p className="text-[15px] leading-[1.7] text-[#24292F] dark:text-[#D5DBE1]">
                    {p.numberLabel && (
                      <span className="mr-2 font-mono text-xs font-semibold text-[#0F766E] tabular-nums dark:text-[#4FD1C5]">
                        ¶{p.numberLabel}
                      </span>
                    )}
                    <RichText
                      segments={p.segments}
                      fallbackText={
                        p.numberLabel
                          ? p.text.replace(new RegExp(`^${p.numberLabel}\\s+`), '')
                          : p.text
                      }
                      onOpenWolUrl={onOpenWolUrl}
                      onOpenLookup={onOpenLookup}
                      onOpenFootnote={handleCbsFootnote}
                    />
                  </p>
                  {p.images?.map((img) => (
                    <MeetingFigure
                      key={img.id}
                      image={img}
                      onOpenLookup={onOpenLookup}
                    />
                  ))}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Assigned Study Boxes */}
      {cbs.boxes.length > 0 && (
        <div className="space-y-4">
          {cbs.boxes.map((box) => {
            const boxImgsBefore =
              box.images?.filter((img) => (img.afterIndex ?? -1) < 0) ?? [];
            const boxImgsAfterAll =
              box.images?.filter(
                (img) => (img.afterIndex ?? -1) >= box.paragraphs.length,
              ) ?? [];
            return (
              <section
                key={box.title}
                className="rounded-2xl border border-[#C6E4DF] bg-[#F2FBF9] p-5 sm:p-6 dark:border-[#1E4743] dark:bg-[#102424]"
              >
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#0F766E] dark:text-[#4FD1C5]">
                  {box.title}
                </h3>
                <div className="mt-3 space-y-2.5 text-sm leading-relaxed text-[#2C3A47] dark:text-[#CFD9E3]">
                  {boxImgsBefore.map((img) => (
                    <MeetingFigure
                      key={img.id}
                      image={img}
                      onOpenLookup={onOpenLookup}
                    />
                  ))}
                  {box.paragraphs.map((bp, idx) => {
                    const inlineImgs =
                      box.images?.filter((img) => img.afterIndex === idx) ?? [];
                    return (
                      <div key={idx}>
                        <p>
                          <RichText
                            segments={bp.segments}
                            fallbackText={bp.text}
                            onOpenWolUrl={onOpenWolUrl}
                            onOpenLookup={onOpenLookup}
                            onOpenFootnote={handleCbsFootnote}
                          />
                        </p>
                        {inlineImgs.map((img) => (
                          <MeetingFigure
                            key={img.id}
                            image={img}
                            onOpenLookup={onOpenLookup}
                          />
                        ))}
                      </div>
                    );
                  })}
                  {boxImgsAfterAll.map((img) => (
                    <MeetingFigure
                      key={img.id}
                      image={img}
                      onOpenLookup={onOpenLookup}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* AI Research Summary */}
      {guide && (
        <section className="rounded-2xl border border-[#BEE7E1] bg-[#EAF8F6] p-5 sm:p-6 dark:border-[#1C4744] dark:bg-[#0F2726]">
          <h3 className="font-editorial text-lg font-semibold text-[#14171A] dark:text-[#F0F3F6]">
            Research Summary &amp; Gems
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-[#254542] dark:text-[#CDE3E1]">
            <LinkedText text={guide.overview} onOpenLookup={onOpenLookup} />
          </p>
          {guide.researchHighlights.length > 0 && (
            <ul className="mt-4 space-y-3 border-t border-[#C9EAE5] pt-4 text-sm leading-relaxed text-[#254542] dark:border-[#1E4442] dark:text-[#CDE3E1]">
              {guide.researchHighlights.map((point, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="mt-0.5 font-mono text-xs font-semibold text-[#0F766E] dark:text-[#4FD1C5] tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <LinkedText text={point} onOpenLookup={onOpenLookup} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* All Study Questions & Dual Mature AI Answers */}
      <section className="space-y-5">
        <div className="flex items-baseline justify-between gap-4 border-b border-[#DCDCD7] pb-2 dark:border-[#252D37]">
          <h3 className="font-editorial text-xl font-semibold text-[#14171A] dark:text-[#F0F3F6]">
            Questions &amp; Mature AI Answers
          </h3>
          <span className="text-xs text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
            {cbs.questions.length} total
          </span>
        </div>

        {groupedQuestions.map((group) => (
          <div key={group.label} className="space-y-3">
            {groupedQuestions.length > 1 && (
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#0F766E] dark:text-[#4FD1C5]">
                {group.label}
              </h4>
            )}

            {group.items.map(({ q, flatIdx }) => {
              const matchedAnswer =
                guide?.answers.find((a) => a.numberLabel === q.numberLabel) ??
                guide?.answers[flatIdx];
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
                  <h5 className="mt-1.5 text-[15px] font-semibold leading-snug text-[#14171A] dark:text-[#F0F3F6]">
                    <RichText
                      segments={q.questionSegments}
                      fallbackText={q.question}
                      onOpenWolUrl={onOpenWolUrl}
                      onOpenLookup={onOpenLookup}
                      onOpenFootnote={handleCbsFootnote}
                    />
                  </h5>

                  {q.images && q.images.length > 0 && (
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

                  {q.contextBlocks && q.contextBlocks.length > 0 && (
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
                            ? 'Hide linked paragraph'
                            : 'Show linked paragraph'}
                        </span>
                      </button>
                      {isExpanded && (
                        <div className="mt-2 space-y-2 text-xs leading-relaxed text-[#4B5563] dark:text-[#B8C0CA]">
                          {q.contextBlocks.map((block, bIdx) => (
                            <p key={bIdx}>
                              <RichText
                                segments={block}
                                onOpenWolUrl={onOpenWolUrl}
                                onOpenLookup={onOpenLookup}
                                onOpenFootnote={handleCbsFootnote}
                              />
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        ))}
      </section>

      {/* Footnotes */}
      {cbs.footnotes.length > 0 && (
        <section className="rounded-2xl border border-[#E4E4DF] bg-white p-5 sm:p-6 dark:border-[#252D37] dark:bg-[#161B22]">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#52606D] dark:text-[#9CA3AF]">
            Study Footnotes
          </h3>
          <div className="mt-3 space-y-3 text-sm leading-relaxed text-[#4B5563] dark:text-[#B8C0CA]">
            {cbs.footnotes.map((fn) => (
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

      {/* Custom Follow-Up AI Research Prompt */}
      <section className="rounded-2xl border border-[#E4E4DF] bg-white p-5 sm:p-6 dark:border-[#252D37] dark:bg-[#161B22]">
        <h3 className="font-editorial text-lg font-semibold text-[#14171A] dark:text-[#F0F3F6]">
          Ask About This Bible Study
        </h3>
        <p className="mt-1 text-sm text-[#52606D] dark:text-[#9CA3AF]">
          Dig deeper into background context, scripture cross-references, or
          practical application for this week&apos;s study portion.
        </p>
        <form onSubmit={handleAskFollowUp} className="mt-4 flex gap-2">
          <input
            type="text"
            value={customQuery}
            onChange={(e) => setCustomQuery(e.target.value)}
            placeholder="e.g., How can I apply this account to modern challenges?"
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
                <p className="mt-2 whitespace-pre-line text-[14.5px] leading-[1.68] text-[#374151] dark:text-[#D1D5DB]">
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
    </div>
  );
}
