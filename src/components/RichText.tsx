import type { RichSegment } from '../types';

export interface ReferenceClickHandler {
  onOpenWolUrl: (url: string, title?: string) => void;
  onOpenLookup: (query: string) => void;
  onOpenFootnote?: (footnoteId: string, href?: string, marker?: string) => void;
}

// Matches common Bible book names/abbreviations + chapter:verse(s) as well as publication citations (e.g. w26.05 15, w10 5/15 21, rr 173 ¶6, th study 5)
const BIBLE_BOOKS = [
  '1\\s*Chronicles|2\\s*Chronicles|1\\s*Corinthians|2\\s*Corinthians|1\\s*Thessalonians|2\\s*Thessalonians|1\\s*Timothy|2\\s*Timothy|1\\s*Peter|2\\s*Peter|1\\s*John|2\\s*John|3\\s*John|1\\s*Samuel|2\\s*Samuel|1\\s*Kings|2\\s*Kings',
  'Song of Solomon|Deuteronomy|Ecclesiastes|Lamentations|Philippians|Colossians|Thessalonians|Revelation|Ephesians|Galatians|Hebrews|Matthew|Nehemiah|Habakkuk|Zephaniah|Zechariah|Malachi|Proverbs|Jeremiah|Ezekiel|Genesis|Exodus|Leviticus|Numbers|Joshua|Judges|Samuel|Esther|Psalms?|Isaiah|Daniel|Obadiah|Nahum|Haggai|Philemon|Corinthians|Chronicles|Timothy',
  'Hosea|Joel|Amos|Jonah|Micah|Mark|Luke|John|Acts|Romans|Titus|James|Peter|Jude|Ruth|Ezra|Job',
  '1\\s*(?:Sa|Ki|Ch|Co|Th|Ti|Pe|Jo|Jn)|2\\s*(?:Sa|Ki|Ch|Co|Th|Ti|Pe|Jo|Jn)|3\\s*(?:Jo|Jn)',
  'Ge|Gen|Ex|Exod|Le|Lev|Nu|Num|De|Deut|Jos|Josh|Jg|Judg|Ru|Ezr|Ne|Neh|Es|Est|Ps|Psa|Pr|Prov|Ec|Eccl|Ca|Isa|Jer|La|Lam|Eze|Ezek|Da|Dan|Ho|Hos|Joe|Am|Ob|Jon|Mic|Na|Hab|Zep|Zeph|Hag|Zec|Zech|Mal|Mt|Matt|Mr|Mk|Lu|Lk|Joh|Jn|Ac|Ro|Rom|Ga|Gal|Eph|Php|Phil|Col|Tit|Phm|Heb|Jas|Re|Rev',
].join('|');

const REFERENCE_REGEX = new RegExp(
  [
    // Publication citations: w26.05 15, w25.08 31 ¶1-2, w10 5/15 21, wp21.1 8, g23.1 4, rr 173 ¶6, kr 50, jv 139
    `\\b(?:(?:w|wp|g|yb|km)\\d{2}(?:\\.\\d{1,2}|\\s+\\d{1,2}/\\d{1,2})\\s+\\d+(?:[-–]\\d+)?(?:\\s*¶\\s*\\d+(?:[-–,]\\s*\\d+)*)?)`,
    `\\b(?:(?:rr|kr|jv|lmd|th|cl|lff)\\s+(?:lesson\\s+\\d+(?:\\s+point\\s+\\d+)?|study\\s+\\d+|\\d+(?:[-–]\\d+)?(?:\\s*¶\\s*\\d+(?:[-–,]\\s*\\d+)*)?))`,
    // Scripture citations: Acts 17:10, 11 | 1Th 5:3 | Ex. 29:38-42; 30:7, 8 | Psalm 91
    `\\b(?:${BIBLE_BOOKS})\\.?\\s+\\d+(?::\\d+(?:[-–]\\d+)?(?:,\\s*\\d+(?:[-–]\\d+)?)*)?`,
  ].join('|'),
  'g',
);

interface LinkedTextProps {
  text: string;
  onOpenLookup: (query: string) => void;
  className?: string;
}

export function LinkedText({ text, onOpenLookup, className }: LinkedTextProps) {
  if (!text) return null;
  const parts: Array<{ text: string; isRef: boolean }> = [];
  let lastIndex = 0;
  REFERENCE_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = REFERENCE_REGEX.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ text: text.slice(lastIndex, match.index), isRef: false });
    }
    const token = match[0];
    // Avoid turning standalone words like "Job 1" inside weird prose only if clearly valid; accept all matches with digits
    parts.push({ text: token, isRef: /\d/.test(token) });
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push({ text: text.slice(lastIndex), isRef: false });
  }

  if (parts.length === 0) return <span className={className}>{text}</span>;

  return (
    <span className={className}>
      {parts.map((part, idx) =>
        part.isRef ? (
          <button
            key={idx}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenLookup(part.text);
            }}
            className="inline font-medium text-[#0F766E] underline decoration-[#0F766E]/40 underline-offset-2 transition-colors hover:decoration-[#0F766E] focus-visible:outline-2 focus-visible:outline-[#0F766E] dark:text-[#4FD1C5] dark:decoration-[#4FD1C5]/40 dark:hover:decoration-[#4FD1C5]"
          >
            {part.text}
          </button>
        ) : (
          <span key={idx}>{part.text}</span>
        ),
      )}
    </span>
  );
}

interface RichTextProps extends ReferenceClickHandler {
  segments?: RichSegment[];
  fallbackText?: string;
  className?: string;
}

export function RichText({
  segments,
  fallbackText = '',
  onOpenWolUrl,
  onOpenLookup,
  onOpenFootnote,
  className,
}: RichTextProps) {
  if (!segments || segments.length === 0) {
    return (
      <LinkedText
        text={fallbackText}
        onOpenLookup={onOpenLookup}
        className={className}
      />
    );
  }

  return (
    <span className={className}>
      {segments.map((seg, idx) => {
        if (!seg.href) {
          return (
            <LinkedText
              key={idx}
              text={seg.text}
              onOpenLookup={onOpenLookup}
            />
          );
        }

        if (seg.kind === 'footnote') {
          return (
            <button
              key={idx}
              type="button"
              aria-label={`Read footnote ${seg.text}`}
              onClick={(e) => {
                e.stopPropagation();
                if (onOpenFootnote && seg.footnoteId) {
                  onOpenFootnote(seg.footnoteId, seg.href, seg.text);
                } else if (seg.href) {
                  onOpenWolUrl(seg.href, `Footnote ${seg.text}`);
                }
              }}
              className="mx-0.5 inline-flex min-h-[20px] min-w-[20px] -translate-y-0.5 items-center justify-center rounded px-1 align-baseline text-[11px] font-semibold text-[#0F766E] bg-[#EAF8F6] transition-colors hover:bg-[#D1EFEA] dark:bg-[#13292B] dark:text-[#6EE2D7] dark:hover:bg-[#1A393B]"
            >
              {seg.text}
            </button>
          );
        }

        if (seg.kind === 'external') {
          return (
            <a
              key={idx}
              href={seg.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline font-medium text-[#2557A7] underline decoration-[#2557A7]/40 underline-offset-2 transition-colors hover:decoration-[#2557A7] dark:text-[#6DA3F5] dark:decoration-[#6DA3F5]/40 dark:hover:decoration-[#6DA3F5]"
            >
              {seg.text}
            </a>
          );
        }

        return (
          <button
            key={idx}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenWolUrl(seg.href!, seg.text);
            }}
            className={`inline font-medium underline underline-offset-2 transition-colors focus-visible:outline-2 focus-visible:outline-[#0F766E] ${
              seg.kind === 'scripture'
                ? 'text-[#0F766E] decoration-[#0F766E]/40 hover:decoration-[#0F766E] dark:text-[#4FD1C5] dark:decoration-[#4FD1C5]/40 dark:hover:decoration-[#4FD1C5]'
                : 'text-[#2557A7] decoration-[#2557A7]/40 hover:decoration-[#2557A7] dark:text-[#6DA3F5] dark:decoration-[#6DA3F5]/40 dark:hover:decoration-[#6DA3F5]'
            }`}
          >
            {seg.text}
          </button>
        );
      })}
    </span>
  );
}
