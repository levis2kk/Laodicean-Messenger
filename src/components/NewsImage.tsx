import { Newspaper } from 'lucide-react';
import { useMemo, useState } from 'react';
import { buildImageProxyUrl } from '../utils/format';

interface NewsImageProps {
  imageUrl: string | null;
  thumbnailUrl?: string | null;
  alt: string;
  region?: string;
  className?: string;
  preferThumbnail?: boolean;
}

export function NewsImage({
  imageUrl,
  thumbnailUrl = null,
  alt,
  region,
  className = '',
  preferThumbnail = false,
}: NewsImageProps) {
  const candidates = useMemo(() => {
    const rawList = preferThumbnail
      ? [thumbnailUrl, imageUrl]
      : [imageUrl, thumbnailUrl];
    const proxied = rawList
      .map((u) => buildImageProxyUrl(u))
      .filter((u): u is string => Boolean(u));
    return Array.from(new Set(proxied));
  }, [imageUrl, thumbnailUrl, preferThumbnail]);

  const [attempt, setAttempt] = useState(0);

  const src = candidates[attempt] ?? null;

  if (!src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#EAF1FC] text-[#2557A7] dark:bg-[#162238] dark:text-[#6DA3F5] ${className}`}
        aria-label={alt}
      >
        <Newspaper className="h-6 w-6 opacity-75" strokeWidth={1.6} />
        {region && !preferThumbnail && (
          <span className="mt-2 text-xs font-medium tracking-wide opacity-80">
            {region}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={preferThumbnail ? 'lazy' : 'eager'}
      referrerPolicy="no-referrer"
      onError={() => setAttempt((prev) => prev + 1)}
      className={`object-cover bg-[#E8EEF4] dark:bg-[#1C2530] ${className}`}
    />
  );
}
