import { Check, Copy, Loader2, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { ChairmanAiScript, WeeklyMeetingData } from '../types';
import { readCachedJson, writeCachedJson } from '../utils/clientCache';
import { LinkedText, RichText } from './RichText';

interface ChairmanSectionProps {
  meeting: WeeklyMeetingData;
  weekOffset: number;
  onOpenWolUrl: (url: string, title?: string) => void;
  onOpenLookup: (query: string) => void;
}

function titleCase(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/(^|[\s–-])([a-z])/g, (_, sep: string, ch: string) => sep + ch.toUpperCase());
}

export function ChairmanSection({
  meeting,
  weekOffset,
  onOpenWolUrl,
  onOpenLookup,
}: ChairmanSectionProps) {
  const [aiScript, setAiScript] = useState<ChairmanAiScript | null>(
    () => readCachedJson<ChairmanAiScript>(`chairman:${meeting.id}`, 1000 * 60 * 60 * 24 * 14)?.data ?? null,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const cached = readCachedJson<ChairmanAiScript>(
      `chairman:${meeting.id}`,
      1000 * 60 * 60 * 24 * 14,
    );
    setAiScript(cached?.data ?? null);
    setError(null);
  }, [meeting.id]);

  const m = meeting.midweek;

  const defaultOpening = useMemo(() => {
    if (!m) return '';
    return `Good evening, brothers and sisters, and a warm welcome to our Life and Ministry Meeting for the week of ${titleCase(m.title)}. This week our Bible reading is ${titleCase(m.bibleReading)}. Let us open our meeting with ${m.openingSong ? m.openingSong.split('|')[0].trim() : 'our opening song'}, followed by prayer.`;
  }, [m]);

  const defaultConclusion = useMemo(() => {
    if (!m) return '';
    const nextLine = meeting.nextWeekPreview?.bibleReading
      ? ` Next week, our meeting will cover ${titleCase(meeting.nextWeekPreview.bibleReading)} (${titleCase(meeting.nextWeekPreview.dateRange)}).`
      : '';
    return `Thank you all for your thoughtful comments and preparation this evening. We encourage everyone to apply the practical lessons we considered from ${titleCase(m.bibleReading)} in our ministry and daily life this week.${nextLine} Let us now conclude with ${m.closingSong ? m.closingSong.replace(/^Concluding Comments\s*\([^)]*\)\s*\|\s*/i, '').trim() : 'our closing song and prayer'}.`;
  }, [m, meeting.nextWeekPreview]);

  if (!m) {
    return (
      <div className="rounded-2xl border border-[#E4E4DF] bg-white p-6 text-sm text-[#52606D] dark:border-[#252D37] dark:bg-[#161B22] dark:text-[#9CA3AF]">
        Midweek meeting schedule is not published yet for this week.
      </div>
    );
  }

  const handleGenerateScript = async (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/meetings/ai-chairman', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ weekOffset, forceRefresh }),
      });
      const data = (await res.json()) as ChairmanAiScript & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Unable to generate chairman script.');
      }
      setAiScript(data);
      writeCachedJson(`chairman:${meeting.id}`, data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to generate chairman script.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopyScript = async () => {
    const lines: string[] = [];
    lines.push(`CHAIRMAN'S SCRIPT — ${titleCase(m.title)} (${titleCase(m.bibleReading)})`);
    lines.push('');
    lines.push('OPENING COMMENTS (1 min.)');
    lines.push(aiScript?.opening || defaultOpening);
    lines.push('');

    if (aiScript && aiScript.sections.length > 0) {
      for (const sec of aiScript.sections) {
        lines.push(sec.title.toUpperCase());
        lines.push(sec.intro);
        for (const item of sec.items) {
          lines.push(`- ${item.label} (${item.timing})`);
          lines.push(`  ${item.spokenText}`);
          if (item.cue) lines.push(`  [Reminder: ${item.cue}]`);
        }
        lines.push('');
      }
    } else {
      for (const sec of m.sections) {
        lines.push(sec.title.toUpperCase());
        for (const item of sec.items) {
          lines.push(`- ${item.heading}${item.duration ? ` (${item.duration})` : ''}`);
          if (item.points[0]) lines.push(`  ${item.points[0]}`);
        }
        lines.push('');
      }
    }

    lines.push('CONCLUDING COMMENTS (3 min.)');
    lines.push(aiScript?.conclusion || defaultConclusion);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-5">
      {/* Actions Card */}
      <section className="rounded-2xl border border-[#E4E4DF] bg-white p-5 sm:p-6 dark:border-[#252D37] dark:bg-[#161B22]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h3 className="font-editorial text-xl font-semibold text-[#14171A] dark:text-[#F0F3F6]">
              Meeting Chairman&apos;s Guide
            </h3>
            <p className="mt-1 text-sm text-[#52606D] dark:text-[#9CA3AF]">
              Opening comments, smooth introductions, timing cues, and
              concluding remarks tailored for {titleCase(m.bibleReading)}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleGenerateScript(Boolean(aiScript))}
              disabled={loading}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0D625B] disabled:opacity-60 whitespace-nowrap dark:bg-[#148E84] dark:hover:bg-[#0F766E]"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={2} />
              )}
              <span>
                {loading
                  ? 'Writing script…'
                  : aiScript
                    ? 'Regenerate Script'
                    : 'Tailor Script with AI'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleCopyScript}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#C6E4DF] px-3.5 py-2 text-xs font-medium text-[#0F766E] transition-colors hover:bg-[#EAF8F6] dark:border-[#1E4743] dark:text-[#6EE2D7] dark:hover:bg-[#13292B] whitespace-nowrap"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#4FD1C5]" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copied ? 'Copied' : 'Copy Script'}</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-[#F2C7CE] bg-[#FEF2F4] px-4 py-3 text-sm text-[#BE123C] dark:border-[#4D232B] dark:bg-[#281519] dark:text-[#FB7185]">
            {error}
          </div>
        )}
      </section>

      {/* Opening Comments */}
      <section className="rounded-2xl border border-[#BEE7E1] bg-[#EAF8F6] p-5 sm:p-6 dark:border-[#1C4744] dark:bg-[#0F2726]">
        <div className="flex items-baseline justify-between gap-4">
          <h4 className="font-editorial text-lg font-semibold text-[#14171A] dark:text-[#F0F3F6]">
            Opening Comments
          </h4>
          <span className="text-xs font-mono text-[#0F766E] tabular-nums dark:text-[#4FD1C5]">
            1 min.
          </span>
        </div>
        <p className="mt-2.5 text-[15px] leading-relaxed text-[#24292F] dark:text-[#D5DBE1]">
          <LinkedText
            text={aiScript?.opening || defaultOpening}
            onOpenLookup={onOpenLookup}
          />
        </p>
        {m.openingSong && (
          <p className="mt-3 text-xs text-[#52606D] dark:text-[#9CA3AF]">
            Schedule note: {m.openingSong}
          </p>
        )}
      </section>

      {/* Section Introductions & Transitions */}
      {aiScript && aiScript.sections.length > 0 ? (
        <div className="space-y-4">
          {aiScript.sections.map((sec) => (
            <section
              key={sec.title}
              className="rounded-2xl border border-[#E4E4DF] bg-white p-5 sm:p-6 dark:border-[#252D37] dark:bg-[#161B22]"
            >
              <h4 className="text-sm font-semibold text-[#0F766E] dark:text-[#4FD1C5]">
                {sec.title}
              </h4>
              <p className="mt-2 text-sm leading-relaxed text-[#374151] dark:text-[#D1D5DB]">
                <LinkedText text={sec.intro} onOpenLookup={onOpenLookup} />
              </p>

              <div className="mt-4 divide-y divide-[#ECECE7] dark:divide-[#252D37]">
                {sec.items.map((item, idx) => (
                  <div key={idx} className="py-3.5 first:pt-2 last:pb-0">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-sm font-semibold text-[#14171A] dark:text-[#F0F3F6]">
                        {item.label}
                      </p>
                      <span className="text-xs font-mono text-[#6B7280] tabular-nums whitespace-nowrap dark:text-[#9CA3AF]">
                        {item.timing}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#24292F] dark:text-[#D5DBE1]">
                      <LinkedText
                        text={item.spokenText}
                        onOpenLookup={onOpenLookup}
                      />
                    </p>
                    {item.cue && (
                      <p className="mt-1.5 text-xs text-[#52606D] dark:text-[#9CA3AF]">
                        <span className="font-semibold text-[#14171A] dark:text-[#E5E7EB]">
                          Chairman cue:
                        </span>{' '}
                        <LinkedText
                          text={item.cue}
                          onOpenLookup={onOpenLookup}
                        />
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {m.sections.map((section) => {
            const isMinistry = /field ministry/i.test(section.title);
            const isLiving = /living as christians/i.test(section.title);
            return (
              <section
                key={section.title}
                className="rounded-2xl border border-[#E4E4DF] bg-white p-5 sm:p-6 dark:border-[#252D37] dark:bg-[#161B22]"
              >
                <h4 className="text-sm font-semibold text-[#0F766E] dark:text-[#4FD1C5]">
                  {section.title}
                </h4>
                <p className="mt-1.5 text-sm leading-relaxed text-[#52606D] dark:text-[#9CA3AF]">
                  {isMinistry
                    ? 'After introducing each student part, briefly offer warm commendation and any helpful counsel from the study point assigned.'
                    : isLiving
                      ? `${m.middleSong ? `Begin this section with ${m.middleSong}. ` : ''}Transition smoothly into each discussion, video, and the Congregation Bible Study.`
                      : 'Invite the speaker warmly and keep transitions concise so every brother and sister has full time for their part.'}
                </p>

                <div className="mt-4 divide-y divide-[#ECECE7] dark:divide-[#252D37]">
                  {section.items.map((item) => (
                    <div
                      key={item.heading}
                      className="py-3.5 first:pt-2 last:pb-0"
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="text-sm font-semibold text-[#14171A] dark:text-[#F0F3F6]">
                          {item.heading}
                        </p>
                        {item.duration && (
                          <span className="text-xs font-mono text-[#6B7280] tabular-nums whitespace-nowrap dark:text-[#9CA3AF]">
                            {item.duration}
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#24292F] dark:text-[#D5DBE1]">
                        &ldquo;Next, we invite [Name] to present{' '}
                        {item.heading.replace(/^\d+\.\s*/, '')}.&rdquo;
                      </p>
                      {item.pointSegments && item.pointSegments[0] && (
                        <p className="mt-1.5 text-xs leading-relaxed text-[#52606D] dark:text-[#9CA3AF]">
                          <RichText
                            segments={item.pointSegments[0]}
                            fallbackText={item.points[0]}
                            onOpenWolUrl={onOpenWolUrl}
                            onOpenLookup={onOpenLookup}
                          />
                        </p>
                      )}
                      {isMinistry && (
                        <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                          Chairman cue: Commend briefly after the assignment and
                          connect to the next student part.
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Concluding Comments */}
      <section className="rounded-2xl border border-[#F5DAB0] bg-[#FEF6E8] p-5 sm:p-6 dark:border-[#4A341A] dark:bg-[#2A1E11]">
        <div className="flex items-baseline justify-between gap-4">
          <h4 className="font-editorial text-lg font-semibold text-[#14171A] dark:text-[#F0F3F6]">
            Concluding Comments
          </h4>
          <span className="text-xs font-mono text-[#B45309] tabular-nums dark:text-[#F6AD55]">
            3 min.
          </span>
        </div>
        <p className="mt-2.5 text-[15px] leading-relaxed text-[#24292F] dark:text-[#D5DBE1]">
          <LinkedText
            text={aiScript?.conclusion || defaultConclusion}
            onOpenLookup={onOpenLookup}
          />
        </p>
        {meeting.nextWeekPreview?.bibleReading && (
          <p className="mt-3 text-xs text-[#52606D] dark:text-[#9CA3AF]">
            Next week preview: {titleCase(meeting.nextWeekPreview.dateRange)} —{' '}
            <LinkedText
              text={titleCase(meeting.nextWeekPreview.bibleReading)}
              onOpenLookup={onOpenLookup}
            />
          </p>
        )}
      </section>
    </div>
  );
}
