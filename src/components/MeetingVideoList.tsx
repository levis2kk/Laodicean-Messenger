import { Clock, ExternalLink, FileText, Play } from 'lucide-react';
import type { MeetingVideo } from '../types';
import { NewsImage } from './NewsImage';
import type { TranscriptTarget } from './VideoTranscriptModal';

interface MeetingVideoListProps {
  videos: MeetingVideo[];
  label?: string;
  onOpenTranscript: (target: TranscriptTarget) => void;
}

export function MeetingVideoList({
  videos,
  label = 'Videos',
  onOpenTranscript,
}: MeetingVideoListProps) {
  if (!videos || videos.length === 0) return null;

  return (
    <div className="mt-3 space-y-2 rounded-xl border border-[#DCD2F6] bg-[#F2EFFC] p-3 dark:border-[#362A5B] dark:bg-[#1D1732]">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5B46A8] dark:text-[#A995F5]">
        {label}
      </p>
      <div className="space-y-2">
        {videos.map((vid) => (
          <div
            key={vid.id}
            className="flex flex-col gap-2.5 rounded-lg border border-[#E5DFFA] bg-white p-2.5 sm:flex-row sm:items-center dark:border-[#2E2549] dark:bg-[#151B24]"
          >
            {vid.thumbnailUrl && (
              <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-md bg-[#EAE6F7] dark:bg-[#211B36]">
                <NewsImage
                  imageUrl={vid.thumbnailUrl}
                  alt={vid.title}
                  className="h-full w-full"
                />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-snug text-[#14171A] dark:text-[#F0F3F6]">
                {vid.title}
              </p>
              {vid.duration && (
                <p className="mt-0.5 inline-flex items-center gap-1 font-mono text-[11px] text-[#68717A] dark:text-[#9AA5B1]">
                  <Clock className="h-3 w-3" />
                  {vid.duration}
                </p>
              )}
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onOpenTranscript({
                    lank: vid.lank,
                    url: vid.url,
                    title: vid.title,
                    duration: vid.duration,
                    thumbnailUrl: vid.thumbnailUrl,
                  })
                }
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#5B46A8] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#49378A] dark:bg-[#6E56C4] dark:hover:bg-[#5B46A8]"
              >
                <FileText className="h-3.5 w-3.5" />
                Transcript
              </button>
              <a
                href={vid.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#D7CEF2] bg-white px-2.5 text-xs font-medium text-[#5B46A8] transition-colors hover:bg-[#F2EFFC] dark:border-[#362A5B] dark:bg-[#1E1833] dark:text-[#C0B2FA] dark:hover:bg-[#282043]"
              >
                <Play className="h-3 w-3" />
                Watch
                <ExternalLink className="h-3 w-3 opacity-60" />
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
