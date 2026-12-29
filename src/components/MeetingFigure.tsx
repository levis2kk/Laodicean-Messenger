import { Maximize2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { MeetingImage } from '../types';
import { buildImageProxyUrl } from '../utils/format';
import { LinkedText } from './RichText';

interface MeetingFigureProps {
  image: MeetingImage;
  onOpenLookup: (query: string) => void;
  className?: string;
}

export function MeetingFigure({
  image,
  onOpenLookup,
  className = '',
}: MeetingFigureProps) {
  const candidates = useMemo(() => {
    const urls = [image.url, image.smallUrl ?? null]
      .map((u) => buildImageProxyUrl(u))
      .filter((u): u is string => Boolean(u));
    return Array.from(new Set(urls));
  }, [image.url, image.smallUrl]);

  const [attempt, setAttempt] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);

  useEffect(() => {
    if (!zoomOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomOpen]);

  const src = candidates[attempt] ?? null;
  if (!src) return null;

  const altText = image.description || image.caption || 'Meeting illustration';
  const showDescription = Boolean(image.description && image.description.trim());
  const showCaption = Boolean(image.caption && image.caption.trim());
  const showCredit = Boolean(image.credit && image.credit.trim());

  return (
    <>
      <figure
        className={`my-3.5 overflow-hidden rounded-xl border border-[#E4E4DF] bg-[#FBFBF9] dark:border-[#252D37] dark:bg-[#11161D] ${className}`}
      >
        <div className="relative bg-[#F1F2EE] dark:bg-[#0D1117]">
          <button
            type="button"
            onClick={() => setZoomOpen(true)}
            aria-label={`Enlarge image: ${altText}`}
            className="group block w-full text-left focus-visible:outline-2 focus-visible:outline-[#0F766E]"
          >
            <img
              src={src}
              alt={altText}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setAttempt((prev) => prev + 1)}
              className="mx-auto block max-h-[460px] w-full object-contain"
            />
            <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-lg bg-[#14171A]/75 px-2.5 py-1 text-[11px] font-medium text-white opacity-90 backdrop-blur-xs transition-opacity group-hover:opacity-100">
              <Maximize2 className="h-3 w-3" />
              <span>View larger</span>
            </span>
          </button>
        </div>

        {(showCaption || showDescription || showCredit) && (
          <figcaption className="space-y-1.5 border-t border-[#E4E4DF] px-4 py-3 text-left dark:border-[#252D37]">
            {showCaption && (
              <p className="text-[13.5px] font-medium leading-snug text-[#14171A] dark:text-[#F0F3F6]">
                <LinkedText
                  text={image.caption!}
                  onOpenLookup={onOpenLookup}
                />
              </p>
            )}
            {showDescription && (
              <p className="text-xs leading-relaxed text-[#4B5563] dark:text-[#B8C0CA]">
                <span className="font-semibold text-[#374151] dark:text-[#D1D5DB]">
                  Picture description:{' '}
                </span>
                <LinkedText
                  text={image.description!}
                  onOpenLookup={onOpenLookup}
                />
              </p>
            )}
            {showCredit && (
              <p className="text-[11px] leading-snug text-[#6B7280] dark:text-[#8B949E]">
                {image.credit}
              </p>
            )}
          </figcaption>
        )}
      </figure>

      {zoomOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={altText}
          onClick={() => setZoomOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-xs animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-[#11161D] text-[#F0F3F6] shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setZoomOpen(false)}
              aria-label="Close enlarged picture"
              className="sticky top-3 z-10 ml-auto mr-3 mt-3 flex h-10 w-10 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="-mt-10 px-3 pt-3 pb-4 sm:px-5 sm:pb-5">
              <img
                src={src}
                alt={altText}
                referrerPolicy="no-referrer"
                className="mx-auto block max-h-[70vh] w-auto rounded-lg object-contain"
              />
              {(showCaption || showDescription || showCredit) && (
                <div className="mt-4 space-y-1.5 border-t border-white/10 pt-3">
                  {showCaption && (
                    <p className="text-sm font-medium leading-snug text-white">
                      {image.caption}
                    </p>
                  )}
                  {showDescription && (
                    <p className="text-xs leading-relaxed text-[#CBD5E1]">
                      <span className="font-semibold text-white">
                        Picture description:{' '}
                      </span>
                      {image.description}
                    </p>
                  )}
                  {showCredit && (
                    <p className="text-[11px] text-[#94A3B8]">{image.credit}</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
