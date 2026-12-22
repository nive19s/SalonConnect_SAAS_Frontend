import { useState } from 'react';
import { apiAssetUrl } from '@/api/client';
import { cn } from '@/lib/cn';
import { initials } from '@/lib/identity';

interface Props {
  fullName: string;
  avatarUrl?: string | null;
  previewUrl?: string | null;
  size?: 'sm' | 'lg';
  decorative?: boolean;
  className?: string;
}

const SIZE_CLASSES = {
  sm: { box: 'size-10 text-xs', px: 40 },
  lg: { box: 'size-20 text-xl sm:size-24 sm:text-2xl', px: 96 },
} as const;

/** Displays the user's uploaded avatar with an automatic initials fallback. */
export default function UserAvatar({
  fullName,
  avatarUrl,
  previewUrl,
  size = 'sm',
  decorative = true,
  className,
}: Props) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = previewUrl ?? apiAssetUrl(avatarUrl);
  const showImage = Boolean(src && src !== failedSrc);
  const { box, px } = SIZE_CLASSES[size];

  return (
    <span
      aria-hidden={decorative ? 'true' : undefined}
      className={cn(
        'relative grid shrink-0 place-items-center overflow-hidden rounded-full border border-line bg-ink font-semibold text-paper',
        box,
        className,
      )}
    >
      {showImage ? (
        <img
          src={src!}
          alt={decorative ? '' : `Profile picture for ${fullName}`}
          width={px}
          height={px}
          decoding="async"
          onError={() => setFailedSrc(src)}
          className="size-full object-cover"
        />
      ) : (
        <span>{initials(fullName)}</span>
      )}
    </span>
  );
}
