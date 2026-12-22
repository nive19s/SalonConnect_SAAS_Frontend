import { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiAssetUrl } from '@/api/client';
import type { PublicSalonSearchResult } from '@/api/types';
import { ArrowRight, Star } from '@/components/ui/Icons';

function PinIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-3.5 w-3.5 shrink-0">
      <path d="M19 10.2c0 5.2-7 11-7 11s-7-5.8-7-11a7 7 0 1 1 14 0Z" />
      <circle cx="12" cy="10" r="2.2" />
    </svg>
  );
}

export default function SalonCard({ salon }: { salon: PublicSalonSearchResult }) {
  const [isFavorite, setIsFavorite] = useState(false);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const imagePlaceholder = salon.displayName.trim().charAt(0).toUpperCase() || 'S';
  const displayImageUrl = apiAssetUrl(salon.displayImageUrl);
  const showDisplayImage = Boolean(displayImageUrl && displayImageUrl !== failedSrc);
  const branch = salon.branches[0];
  const serviceTags = [...(salon.serviceCategories ?? []), ...(salon.serviceNames ?? [])]
    .map((tag) => tag.trim())
    .filter((tag, index, tags) => tag.length > 0
      && tags.findIndex((candidate) => candidate.toLowerCase() === tag.toLowerCase()) === index)
    .slice(0, 3);
  const rating = salon.rating ?? 0;
  const ratingCount = salon.ratingCount ?? 0;

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-[1.2rem] border border-white/80 bg-white shadow-[0_8px_24px_rgba(74,49,32,0.12)] transition-shadow duration-300 hover:shadow-[0_14px_32px_rgba(74,49,32,0.18)]">
      <div className="relative grid aspect-[1.62] place-items-center overflow-hidden bg-gradient-to-br from-[#f3e5d7] via-[#fdf8f3] to-[#e9d8c8]">
        {showDisplayImage ? (
          <img
            src={displayImageUrl!}
            alt={`${salon.displayName} salon`}
            width={640}
            height={395}
            loading="lazy"
            decoding="async"
            onError={() => setFailedSrc(displayImageUrl)}
            className="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <span aria-hidden="true" className="font-display text-7xl text-[#b8792b]/55">{imagePlaceholder}</span>
        )}
        <button
          type="button"
          aria-label={isFavorite ? `Remove ${salon.displayName} from favorites` : `Add ${salon.displayName} to favorites`}
          aria-pressed={isFavorite}
          onClick={() => setIsFavorite((favorite) => !favorite)}
          className="absolute right-3 top-3 z-10 grid size-11 place-items-center rounded-full bg-white/90 text-[#925a2a] shadow-sm transition-colors hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" fill={isFavorite ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" className="h-5 w-5">
            <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" />
          </svg>
        </button>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <header className="flex items-start justify-between gap-2">
          <h2 className="min-w-0 font-display text-xl leading-tight md:text-2xl">
            <Link to={`/salons/${salon.slug}`} className="link-underline">{salon.displayName}</Link>
          </h2>
          {serviceTags.length > 0 && (
            <ul aria-label={`${salon.displayName} services`} className="flex max-w-[55%] flex-wrap justify-end gap-1">
              {serviceTags.map((tag) => (
                <li key={tag} className="rounded-full bg-[#fff0e2] px-2 py-1 text-[10px] leading-none text-[#925a2a]">
                  {tag}
                </li>
              ))}
            </ul>
          )}
        </header>
        <footer className="mt-3 flex items-center justify-between gap-2 text-xs">
          {branch ? (
            <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-ash">
              <span className="flex min-w-0 items-center gap-1">
                <PinIcon />
                <span className="truncate">{branch.city}</span>
                {salon.branches.length > 1 && <span className="shrink-0">+{salon.branches.length - 1}</span>}
              </span>
              <span aria-hidden="true">·</span>
              <span className="flex shrink-0 items-center gap-1" role="img" aria-label={`Rated ${rating.toFixed(1)} out of 5 from ${ratingCount} reviews`}>
                <Star width={14} height={14} className="text-[#b8792b]" />
                <span>{rating.toFixed(1)} ({ratingCount})</span>
              </span>
            </p>
          ) : (
            <span className="flex items-center gap-1 text-ash" role="img" aria-label={`Rated ${rating.toFixed(1)} out of 5 from ${ratingCount} reviews`}>
              <Star width={14} height={14} className="text-[#b8792b]" />
              <span>{rating.toFixed(1)} ({ratingCount})</span>
            </span>
          )}
          <Link
            to={`/salons/${salon.slug}`}
            className="inline-flex min-h-11 shrink-0 items-center gap-1 font-medium underline decoration-[#b8792b]/50 underline-offset-2 transition-colors hover:text-[#925a2a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            View salon <ArrowRight width={15} height={15} />
          </Link>
        </footer>
      </div>
    </article>
  );
}
