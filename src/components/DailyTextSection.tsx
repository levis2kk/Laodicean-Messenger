import {
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Loader2,
  MessageSquareQuote,
  Mic,
  RefreshCw,
} from 'lucide-react';
import type {
  DailyTextConductorOutline,
  DailyTextData,
  WolFootnote,
} from '../types';
import { LinkedText, RichText } from './RichText';

interface DailyTextTopCardProps {
  dailyText: DailyTextData | null;
  loading: boolean;
  error: string | null;
  isToday: boolean;
  onShiftDay: (delta: number) => void;
  onGoToday: () => void;
  onOpenConductor: () => void;
  onOpenWolUrl: (url: string, title?: string) => void;
  onOpenLookup: (query: string) => void;
  onOpenFootnote: (
    footnoteId: string,
    footnotes: WolFootnote[],
    href?: string,
    marker?: string,
  ) => void;
}

export function DailyTextTopCard({
  dailyText,
  loading,
  error,
  isToday,
  onShiftDay,
  onGoToday,
  onOpenConductor,
  onOpenWolUrl,
  onOpenLookup,
  onOpenFootnote,
}: DailyTextTopCardProps) {
  const handleFn = (fnId: string, href?: string, marker?: string) => {
    onOpenFootnote(fnId, dailyText?.footnotes ?? [], href, marker);
  };

  return (
    <section
      aria-label="Examining the Scriptures Daily"
      className="rounded-2xl border border-[#BEE7E1] bg-gradient-to-br from-[#EAF8F6] via-[#F7FCFB] to-white p-5 sm:p-6 shadow-sm dark:border-[#1C4744] dark:from-[#0F2726] dark:via-[#122024] dark:to-[#151B24]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-[#0F766E] dark:text-[#4FD1C5]">
            Examining the Scriptures Daily
          </p>
          <h2 className="mt-0.5 font-editorial text-lg sm:text-xl font-semibold text-[#14171A] dark:text-[#F0F3F6] break-words">
            {dailyText?.dateLabel || (loading ? 'Loading today’s text…' : 'Daily Text')}
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => onShiftDay(-1)}
            aria-label="Previous day"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#C6E4DF] bg-white text-[#0F766E] transition-colors hover:bg-[#E1F4F1] dark:border-[#1E4743] dark:bg-[#132426] dark:text-[#6EE2D7] dark:hover:bg-[#193235]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          {!isToday && (
            <button
              type="button"
              onClick={onGoToday}
              className="min-h-[40px] rounded-xl border border-[#C6E4DF] bg-white px-3 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#E1F4F1] dark:border-[#1E4743] dark:bg-[#132426] dark:text-[#6EE2D7]"
            >
              Today
            </button>
          )}
          <button
            type="button"
            onClick={() => onShiftDay(1)}
            aria-label="Next day"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#C6E4DF] bg-white text-[#0F766E] transition-colors hover:bg-[#E1F4F1] dark:border-[#1E4743] dark:bg-[#132426] dark:text-[#6EE2D7] dark:hover:bg-[#193235]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {loading && !dailyText && (
        <div className="mt-4 space-y-2.5">
          <div className="h-5 w-3/4 animate-pulse rounded bg-[#D5ECE8] dark:bg-[#1A3535]" />
          <div className="h-4 w-full animate-pulse rounded bg-[#E4F2F0] dark:bg-[#172B2D]" />
          <div className="h-4 w-5/6 animate-pulse rounded bg-[#E4F2F0] dark:bg-[#172B2D]" />
        </div>
      )}

      {!loading && error && !dailyText && (
        <p className="mt-3 text-sm text-[#BE123C] dark:text-[#FB7185]">{error}</p>
      )}

      {dailyText && (
        <>
          <blockquote className="mt-3.5 rounded-xl bg-white/85 px-4 py-3 font-editorial text-[16px] font-medium italic leading-relaxed text-[#14171A] ring-1 ring-[#D2ECE8] dark:bg-[#0D1E20]/80 dark:text-[#F0F3F6] dark:ring-[#1E4442]">
            <RichText
              segments={dailyText.themeScriptureSegments}
              fallbackText={dailyText.themeScripture}
              onOpenWolUrl={onOpenWolUrl}
              onOpenLookup={onOpenLookup}
              onOpenFootnote={handleFn}
            />
          </blockquote>

          <p className="mt-3.5 text-[15px] leading-[1.7] text-[#2D3748] dark:text-[#D5DCE3]">
            <RichText
              segments={dailyText.commentarySegments}
              fallbackText={dailyText.commentary}
              onOpenWolUrl={onOpenWolUrl}
              onOpenLookup={onOpenLookup}
              onOpenFootnote={handleFn}
            />
          </p>

          <div className="mt-4 flex flex-col gap-2.5 border-t border-[#D6EDE9] pt-3.5 sm:flex-row sm:flex-wrap sm:items-center dark:border-[#1E4240]">
            <button
              type="button"
              onClick={onOpenConductor}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#B45309] px-4 text-xs sm:w-auto sm:text-sm font-semibold text-white transition-colors hover:bg-[#92400E] active:scale-[0.99] dark:bg-[#C96B16] dark:hover:bg-[#B45309]"
            >
              <Mic className="h-4 w-4 shrink-0" />
              <span>Conductor&apos;s Outline (5 min)</span>
            </button>

            {dailyText.sourceUrl && (
              <button
                type="button"
                onClick={() =>
                  onOpenWolUrl(
                    dailyText.sourceUrl!,
                    dailyText.sourceTitle || dailyText.sourceRefLabel,
                  )
                }
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#C6E4DF] bg-white px-3.5 text-xs sm:w-auto sm:text-sm font-medium text-[#0F766E] transition-colors hover:bg-[#E7F6F3] dark:border-[#1E4743] dark:bg-[#132426] dark:text-[#6EE2D7] dark:hover:bg-[#1A3336]"
              >
                <span className="truncate">
                  Source: {dailyText.sourceRefLabel || 'Read article'}
                </span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-75" />
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}

interface DailyTextConductorTabProps {
  dailyText: DailyTextData | null;
  loading: boolean;
  error: string | null;
  outline: DailyTextConductorOutline | null;
  outlineLoading: boolean;
  outlineError: string | null;
  onGenerateOutline: (forceRefresh: boolean) => void;
  onOpenWolUrl: (url: string, title?: string) => void;
  onOpenLookup: (query: string) => void;
  onOpenFootnote: (
    footnoteId: string,
    footnotes: WolFootnote[],
    href?: string,
    marker?: string,
  ) => void;
}

export function DailyTextConductorTab({
  dailyText,
  loading,
  error,
  outline,
  outlineLoading,
  outlineError,
  onGenerateOutline,
  onOpenWolUrl,
  onOpenLookup,
  onOpenFootnote,
}: DailyTextConductorTabProps) {
  if (loading && !dailyText) {
    return (
      <div className="space-y-4">
        <div className="h-36 animate-pulse rounded-2xl bg-[#F4E6CE] dark:bg-[#2A1E11]" />
        <div className="h-28 animate-pulse rounded-2xl bg-[#ECEEE9] dark:bg-[#1A2029]" />
      </div>
    );
  }

  if ((error && !dailyText) || !dailyText) {
    return (
      <div className="rounded-2xl border border-[#F2C7CE] bg-[#FEF2F4] p-6 text-center text-sm text-[#BE123C] dark:border-[#4D232B] dark:bg-[#281519] dark:text-[#FB7185]">
        {error || 'Unable to load today’s Examining the Scriptures Daily.'}
      </div>
    );
  }

  const handleFn = (fnId: string, href?: string, marker?: string) => {
    onOpenFootnote(fnId, dailyText.footnotes, href, marker);
  };

  const sourceQuestions = dailyText.sourceParagraphs.filter((p) => p.question);

  return (
    <div className="min-w-0 space-y-5">
      {/* Conductor Header — Warm Amber identity */}
      <section className="overflow-hidden rounded-2xl border border-[#F5DAB0] bg-gradient-to-br from-[#FEF6E8] via-[#FFFCF7] to-white p-4 sm:p-6 dark:border-[#4A341A] dark:from-[#2A1E11] dark:via-[#1E1914] dark:to-[#151B24]">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#6B7280] dark:text-[#A3AEB9]">
          <span className="font-semibold text-[#B45309] dark:text-[#F6AD55]">
            Daily Text Conductor
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#92400E] dark:text-[#F6AD55]">
            <Clock className="h-3.5 w-3.5 shrink-0" />5 min.
          </span>
          <span aria-hidden="true">·</span>
          <span>{dailyText.dateLabel}</span>
          {dailyText.sourceRefLabel && (
            <>
              <span aria-hidden="true">·</span>
              <span>{dailyText.sourceRefLabel}</span>
            </>
          )}
        </div>

        <h2 className="mt-2 font-editorial text-xl sm:text-2xl font-semibold text-[#14171A] dark:text-[#F0F3F6] break-words">
          {dailyText.sourceTitle || 'Conductor’s Outline'}
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-[#52606D] dark:text-[#A3AEB9]">
          A 5-minute summarized comment drawn directly from the source Watchtower
          article, concluding with the original study question(s) from the
          paragraph(s) cited for today&apos;s text.
        </p>

        <div className="mt-4 flex flex-col gap-2.5 border-t border-[#F3DFBE] pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3 dark:border-[#422F18]">
          <button
            type="button"
            onClick={() => onGenerateOutline(Boolean(outline))}
            disabled={outlineLoading}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#B45309] px-4 py-2.5 text-center text-sm font-semibold text-white transition-colors hover:bg-[#92400E] active:scale-[0.99] disabled:opacity-65 sm:w-auto sm:px-5 dark:bg-[#C96B16] dark:hover:bg-[#B45309]"
          >
            {outlineLoading ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4 shrink-0" strokeWidth={1.9} />
            )}
            <span>
              {outlineLoading
                ? 'Preparing 5-min outline…'
                : outline
                  ? 'Regenerate Outline'
                  : 'Generate 5-Min Conductor Outline'}
            </span>
          </button>

          {dailyText.sourceUrl && (
            <button
              type="button"
              onClick={() =>
                onOpenWolUrl(
                  dailyText.sourceUrl!,
                  dailyText.sourceTitle || dailyText.sourceRefLabel,
                )
              }
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#EACFA3] bg-white px-4 py-2 text-sm font-medium text-[#92400E] transition-colors hover:bg-[#FEF6E8] sm:w-auto dark:border-[#4A341A] dark:bg-[#1E1914] dark:text-[#F6AD55] dark:hover:bg-[#2B2014]"
            >
              <span>Read Full Source Article</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            </button>
          )}
        </div>

        {outlineLoading && (
          <div
            role="status"
            aria-live="polite"
            className="mt-4 flex items-center gap-3 rounded-xl border border-[#F5DAB0] bg-[#FFF8EB] px-4 py-3 text-sm text-[#92400E] dark:border-[#4A341A] dark:bg-[#2A1F12] dark:text-[#F8C67D]"
          >
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            <span>
              Drafting your 5-minute outline from the source article paragraphs…
              This usually takes 10–20 seconds.
            </span>
          </div>
        )}

        {outlineError && (
          <div className="mt-4 rounded-xl border border-[#F2C7CE] bg-[#FEF2F4] px-4 py-3 text-sm text-[#BE123C] dark:border-[#4D232B] dark:bg-[#281519] dark:text-[#FB7185]">
            {outlineError}
          </div>
        )}
      </section>

      {/* Generated 5-Minute Outline */}
      {outline && (
        <section className="space-y-4">
          {/* Opening */}
          <article className="rounded-2xl border border-[#BEE7E1] bg-[#EAF8F6] p-5 dark:border-[#1C4744] dark:bg-[#0F2726]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#0F766E] dark:text-[#4FD1C5]">
                Opening
              </span>
              <span className="font-mono text-xs text-[#0F766E] tabular-nums dark:text-[#6EE2D7]">
                {outline.opening.timing}
              </span>
            </div>
            <p className="mt-1 text-xs italic text-[#426663] dark:text-[#98C3BF]">
              Cue: {outline.opening.cue}
            </p>
            <p className="mt-2.5 text-[15px] leading-[1.7] text-[#14171A] dark:text-[#E6F1F0]">
              <LinkedText
                text={outline.opening.spokenText}
                onOpenLookup={onOpenLookup}
              />
            </p>
          </article>

          {/* 5-Minute Summarized Comment Points */}
          <div className="overflow-hidden rounded-2xl border border-[#E2E5DE] bg-white p-4 sm:p-6 dark:border-[#242E3B] dark:bg-[#151B24]">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#ECEEE9] pb-2.5 dark:border-[#242E3B]">
              <h3 className="min-w-0 font-editorial text-lg sm:text-xl font-semibold text-[#14171A] dark:text-[#F0F3F6] break-words">
                Summarized Comment from Source Material
              </h3>
              <span className="shrink-0 font-mono text-xs font-medium text-[#B45309] tabular-nums dark:text-[#F6AD55]">
                {outline.totalDuration}
              </span>
            </div>

            <div className="mt-4 space-y-5">
              {outline.summaryPoints.map((pt, idx) => (
                <div
                  key={`${pt.heading}-${idx}`}
                  className="border-b border-[#EFF1EC] pb-4 last:border-b-0 last:pb-0 dark:border-[#232C38]"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h4 className="text-[15px] font-semibold text-[#14171A] dark:text-[#F0F3F6]">
                      <span className="mr-1.5 font-mono text-xs text-[#B45309] dark:text-[#F6AD55]">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      {pt.heading}
                    </h4>
                    <span className="font-mono text-xs text-[#B45309] tabular-nums dark:text-[#F6AD55]">
                      {pt.timing}
                    </span>
                  </div>
                  <p className="mt-2 text-[15px] leading-[1.72] text-[#2D3748] dark:text-[#D5DCE3]">
                    <LinkedText text={pt.comment} onOpenLookup={onOpenLookup} />
                  </p>
                  {pt.scriptureRefs && (
                    <p className="mt-2 text-xs text-[#52606D] dark:text-[#9AA5B1]">
                      <span className="font-semibold text-[#0F766E] dark:text-[#4FD1C5]">
                        Key scriptures:{' '}
                      </span>
                      <LinkedText
                        text={pt.scriptureRefs}
                        onOpenLookup={onOpenLookup}
                      />
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Concluding Source Paragraph Questions */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#DCE0D8] pb-2 dark:border-[#242E3B]">
              <h3 className="flex min-w-0 items-start gap-2 font-editorial text-lg sm:text-xl font-semibold text-[#14171A] dark:text-[#F0F3F6] break-words">
                <MessageSquareQuote className="mt-0.5 h-5 w-5 shrink-0 text-[#B45309] dark:text-[#F6AD55]" />
                <span>Concluding Questions (from Source Paragraphs)</span>
              </h3>
              <span className="shrink-0 text-xs text-[#6B7280] tabular-nums dark:text-[#9AA5B1]">
                {outline.concludingQuestions.length} total
              </span>
            </div>

            {outline.concludingQuestions.map((cq, idx) => (
              <article
                key={`${cq.numberLabel}-${idx}`}
                className="overflow-hidden rounded-2xl border border-[#E2E5DE] bg-white p-4 sm:p-5 dark:border-[#242E3B] dark:bg-[#151B24]"
              >
                <p className="text-xs font-semibold text-[#B45309] dark:text-[#F6AD55] tabular-nums">
                  {(() => {
                    const num = cq.numberLabel.replace(/\D+/g, '');
                    return num ? `Paragraph ${num} Question` : cq.numberLabel;
                  })()}
                  {cq.scriptureRef && (
                    <>
                      <span className="mx-1.5 text-[#9CA3AF]">·</span>
                      <LinkedText
                        text={cq.scriptureRef}
                        onOpenLookup={onOpenLookup}
                        className="font-normal text-[#0F766E] dark:text-[#4FD1C5]"
                      />
                    </>
                  )}
                </p>
                <h4 className="mt-1.5 text-[15px] font-semibold leading-snug text-[#14171A] dark:text-[#F0F3F6]">
                  {cq.question}
                </h4>

                <div className="mt-3.5 space-y-3 border-t border-[#ECEEE9] pt-3.5 dark:border-[#242E3B]">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0F766E] dark:text-[#4FD1C5]">
                      Main Answer
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-[#2D3748] dark:text-[#D5DCE3]">
                      <LinkedText
                        text={cq.expectedAnswer}
                        onOpenLookup={onOpenLookup}
                      />
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#F5DAB0] bg-[#FEF8EC] p-3.5 dark:border-[#4A341A] dark:bg-[#261C10]">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B45309] dark:text-[#F6AD55]">
                      Scripture &amp; Application Insight
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-[#374151] dark:text-[#E2D9CE]">
                      <LinkedText
                        text={cq.followUpInsight}
                        onOpenLookup={onOpenLookup}
                      />
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {/* Closing Thought */}
          {outline.closingThought && (
            <article className="rounded-2xl border border-[#CFE0F8] bg-[#EDF3FC] p-5 dark:border-[#243C5E] dark:bg-[#132136]">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#2557A7] dark:text-[#6DA3F5]">
                Closing Thought
              </p>
              <p className="mt-1.5 text-[15px] leading-relaxed text-[#14171A] dark:text-[#E6ECF2]">
                <LinkedText
                  text={outline.closingThought}
                  onOpenLookup={onOpenLookup}
                />
              </p>
            </article>
          )}
        </section>
      )}

      {/* Exact Source Paragraphs & Questions */}
      {dailyText.sourceParagraphs.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-[#E2E5DE] bg-white p-4 sm:p-6 dark:border-[#242E3B] dark:bg-[#151B24]">
          <div className="border-b border-[#ECEEE9] pb-2.5 dark:border-[#242E3B]">
            <h3 className="font-editorial text-lg sm:text-xl font-semibold text-[#14171A] dark:text-[#F0F3F6] break-words">
              Source Paragraphs &amp; Original Questions
            </h3>
            <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#9AA5B1]">
              {dailyText.sourceContextLabel
                ? `${dailyText.sourceContextLabel} · `
                : ''}
              {dailyText.sourceRefLabel}
              {sourceQuestions.length > 0
                ? ` · ${sourceQuestions.length} paragraph ${sourceQuestions.length === 1 ? 'question' : 'questions'}`
                : ''}
            </p>
          </div>

          <div className="mt-4 space-y-4">
            {dailyText.sourceParagraphs.map((p) => (
              <div
                key={p.numberLabel}
                className="space-y-1.5 border-b border-[#EFF1EC] pb-4 last:border-b-0 last:pb-0 dark:border-[#232C38]"
              >
                {p.question && (
                  <p className="text-sm font-semibold text-[#0F766E] dark:text-[#4FD1C5]">
                    <span className="mr-1.5 font-mono text-xs text-[#B45309] dark:text-[#F6AD55]">
                      Q{p.numberLabel}.
                    </span>
                    <RichText
                      segments={p.questionSegments}
                      fallbackText={p.question}
                      onOpenWolUrl={onOpenWolUrl}
                      onOpenLookup={onOpenLookup}
                      onOpenFootnote={handleFn}
                    />
                  </p>
                )}
                <p className="text-[15px] leading-[1.72] text-[#2D3748] dark:text-[#D5DCE3]">
                  <span className="mr-1.5 font-mono text-xs font-semibold text-[#0F766E] dark:text-[#4FD1C5]">
                    ¶{p.numberLabel}
                  </span>
                  <RichText
                    segments={p.segments}
                    fallbackText={p.text}
                    onOpenWolUrl={onOpenWolUrl}
                    onOpenLookup={onOpenLookup}
                    onOpenFootnote={handleFn}
                  />
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
