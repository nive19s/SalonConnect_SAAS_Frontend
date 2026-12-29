import { useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { apiAssetUrl } from '@/api/client';
import { userMessage } from '@/api/errors';
import { marketplaceApi } from '@/api/marketplace.api';
import { reviewsApi } from '@/api/reviews.api';
import type { PublicService } from '@/api/types';
import { useAuth } from '@/features/auth/AuthProvider';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import Container from '@/components/ui/Container';
import Button from '@/components/ui/Button';
import { Notice, TextField } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import UserAvatar from '@/components/ui/UserAvatar';
import { Star } from '@/components/ui/Icons';
import { changeRule, confirmRule } from '@/lib/bookingRules';
import { formatDuration, formatPrice } from '@/lib/format';

interface SalonPhotoProps {
  imageUrl?: string | null;
  alt: string;
  label: string;
  priority?: boolean;
}

function SalonPhoto({ imageUrl, alt, label, priority = false }: SalonPhotoProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const resolvedUrl = apiAssetUrl(imageUrl);
  const initial = label.trim().charAt(0).toUpperCase() || 'S';

  if (resolvedUrl && resolvedUrl !== failedSrc) {
    return (
      <img
        src={resolvedUrl}
        alt={alt}
        width={1200}
        height={800}
        loading={priority ? undefined : 'lazy'}
        fetchPriority={priority ? 'high' : undefined}
        onError={() => setFailedSrc(resolvedUrl)}
        className="absolute inset-0 h-full w-full object-cover"
      />
    );
  }

  return (
    <div
      role="img"
      aria-label={`${label} photo placeholder`}
      className="absolute inset-0 grid place-items-center bg-gradient-to-br from-[#f3e5d7] via-[#fdf8f3] to-[#e9d8c8]"
    >
      <span aria-hidden="true" className="font-display text-[clamp(4rem,12vw,9rem)] leading-none text-[#b8792b]/50">
        {initial}
      </span>
    </div>
  );
}

function SalonBadgePhoto({ imageUrl, alt, label }: { imageUrl?: string | null; alt: string; label: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const resolvedUrl = apiAssetUrl(imageUrl);
  const initial = label.trim().charAt(0).toUpperCase() || 'S';

  return (
    <div className="relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-2xl border border-[#e7d8c5] bg-gradient-to-br from-[#f3e5d7] via-[#fdf8f3] to-[#e9d8c8] sm:size-20">
      {resolvedUrl && resolvedUrl !== failedSrc ? (
        <img
          src={resolvedUrl}
          alt={alt}
          width={80}
          height={80}
          decoding="async"
          onError={() => setFailedSrc(resolvedUrl)}
          className="size-full object-cover"
        />
      ) : (
        <span aria-hidden="true" className="font-display text-3xl text-[#b8792b]/65">{initial}</span>
      )}
    </div>
  );
}

export default function SalonDetail() {
  const { salonId = '' } = useParams();
  const { status: authStatus } = useAuth();
  const [reportingReviewId, setReportingReviewId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [reportMessage, setReportMessage] = useState<{ reviewId: string; text: string; isError: boolean } | null>(null);

  const report = useMutation({
    mutationFn: ({ reviewId, reason }: { reviewId: string; reason: string }) =>
      reviewsApi.reportReview(reviewId, reason),
    onSuccess: (_data, variables) => {
      setReportingReviewId(null);
      setReportReason('');
      setReportMessage({ reviewId: variables.reviewId, text: 'Report submitted for moderation review.', isError: false });
    },
    onError: (reason, variables) => {
      setReportMessage({ reviewId: variables.reviewId, text: userMessage(reason, 'Could not submit report.'), isError: true });
    },
  });

  const salon = useQuery({
    queryKey: ['marketplace', 'salon', salonId],
    queryFn: ({ signal }) => marketplaceApi.getSalon(salonId, signal),
    enabled: !!salonId,
  });

  useDocumentTitle(salon.data?.displayName);

  if (salon.isLoading) return <Container><Spinner label="Loading salon" /></Container>;
  if (salon.isError || !salon.data) {
    return (
      <Container className="py-24">
        <h1 className="font-display text-display">{salon.isError ? 'Salon details unavailable' : 'Salon not found'}</h1>
        <p className="mt-4 text-ash">
          {salon.isError ? 'We could not load this salon. Check your connection and try again.' : 'This salon is not currently listed.'}
        </p>
        <Button to="/salons" className="mt-8">Browse salons</Button>
      </Container>
    );
  }

  const s = salon.data;
  const reviews = s.reviews ?? [];
  const rating = s.rating ?? 0;
  const reviewCount = s.ratingCount ?? reviews.length;
  const categories = Array.from(new Map(
    s.branches.flatMap((branch) => branch.services)
      .map((service) => service.category?.trim() ?? '')
      .filter((category): category is string => category.length > 0)
      .map((category) => [category.toLowerCase(), category] as const),
  ).values());

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#fcf8f5]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-56 -top-72 h-[38rem] w-[38rem] rounded-full border border-[#d49a4a]/60 md:-right-40 md:-top-80"
      />
      <Container className="relative py-6 md:py-10">
        <Link to="/salons" className="link-underline text-sm">Back to all salons</Link>

        <header className="mt-5 overflow-hidden rounded-[1.75rem] border border-[#f0e2d7] bg-white/95 shadow-[0_12px_36px_rgba(74,49,32,0.10)]">
          <div className="relative aspect-[2.6/1] min-h-[12rem] w-full max-h-[24rem] overflow-hidden bg-gradient-to-br from-[#f3e5d7] via-[#fdf8f3] to-[#e9d8c8]">
            <SalonPhoto
              imageUrl={s.coverImageUrl}
              alt={`${s.displayName} cover banner`}
              label={s.displayName}
              priority
            />
          </div>

          <div className="flex flex-col gap-6 border-t border-[#f0e2d7] p-6 md:flex-row md:items-end md:justify-between md:p-8">
            <div className="flex min-w-0 items-start gap-4 sm:gap-5">
              <SalonBadgePhoto
                imageUrl={s.displayImageUrl}
                alt={`${s.displayName} display photo`}
                label={s.displayName}
              />
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1.5 rounded-full border border-[#e7d8c5] bg-[#fcf8f5] px-3 py-1 text-[11px] font-semibold tracking-wider text-[#925a2a]">
                  <span aria-hidden="true" className="text-[#b8792b]">✦</span>
                  SALON PROFILE
                </p>
                <h1 className="mt-2.5 break-words font-display text-[clamp(2.25rem,5vw,3.75rem)] leading-[1.02] tracking-[-0.04em] text-ink">
                  {s.displayName}
                </h1>
                {s.description && (
                  <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-ash md:text-base">
                    {s.description}
                  </p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-3">
              <span
                role="img"
                aria-label={`Rated ${rating.toFixed(1)} out of 5 from ${reviewCount} ${reviewCount === 1 ? 'review' : 'reviews'}`}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#e7d8c5] bg-[#fcf8f5] px-4 text-sm font-semibold text-ink"
              >
                <Star width={16} height={16} className="text-[#b8792b]" />
                <span>{rating.toFixed(1)}</span>
                <span className="font-normal text-ash">
                  · {reviewCount} {reviewCount === 1 ? 'review' : 'reviews'}
                </span>
              </span>
              <a
                href="#services"
                className="inline-flex min-h-11 items-center rounded-full bg-[#211a16] px-5 text-sm font-medium text-white transition-colors hover:bg-[#754a28] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                Explore services
              </a>
            </div>
          </div>
        </header>

        <section id="services" aria-labelledby="services-heading" className="mt-12 scroll-mt-24 md:mt-16">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#925a2a]">Find your treatment</p>
              <h2 id="services-heading" className="mt-2 font-display text-3xl md:text-4xl">Services & categories</h2>
            </div>
            {categories.length > 0 && (
              <ul aria-label="Service categories" className="flex flex-wrap gap-2">
                {categories.map((category) => (
                  <li key={category} className="rounded-full border border-[#e7d8c5] bg-white/70 px-3 py-1.5 text-xs text-[#754a28]">
                    {category}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {s.branches.length === 0 ? (
            <p className="mt-6 rounded-2xl border border-[#f0e2d7] bg-white p-6 text-sm text-ash">
              This salon has no published branches yet.
            </p>
          ) : (
            <ul id="branches" className="mt-7 space-y-6">
              {s.branches.map((branch) => (
                <li key={branch.id}>
                  <article className="rounded-[1.5rem] border border-[#f0e2d7] bg-white/90 p-5 shadow-[0_8px_24px_rgba(74,49,32,0.06)] md:p-7">
                    <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[#f0e2d7] pb-5">
                      <div>
                        <h3 className="font-display text-2xl md:text-3xl">{branch.name}</h3>
                        <address className="mt-2 not-italic text-sm leading-relaxed text-ash">
                          {[branch.addressLine1, branch.addressLine2, branch.city, branch.postalCode]
                            .filter(Boolean).join(', ')}
                        </address>
                        <p className="mt-1 text-xs text-ash">{branch.timezone}</p>
                      </div>
                      {branch.contactPhone && (
                        <a
                          href={`tel:${branch.contactPhone}`}
                          className="inline-flex min-h-11 items-center rounded-full border border-[#c9ad93] px-4 text-sm font-medium text-[#754a28] transition-colors hover:bg-[#fcf8f5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                        >
                          Call salon
                        </a>
                      )}
                    </header>

                    {branch.bookingRules && (
                      <p className="mt-5 text-sm text-ash">
                        {confirmRule(branch.bookingRules)} {changeRule(branch.bookingRules)}
                      </p>
                    )}

                    <h4 className="mb-4 mt-6 text-sm font-semibold">Available services</h4>
                    {branch.services.length === 0 ? (
                      <p className="rounded-xl bg-[#fcf8f5] p-4 text-sm text-ash">No services are listed for this branch yet.</p>
                    ) : (
                      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                        {branch.services.map((service) => (
                          <li key={service.id}>
                            <ServiceCard salonSlug={s.slug} branchId={branch.id} service={service} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </article>
                </li>
              ))}
            </ul>
          )}
          {categories.length === 0 && (
            <p className="mt-4 text-sm text-ash">Service categories will appear here as the salon adds them.</p>
          )}
        </section>

        <section id="reviews" aria-labelledby="reviews-heading" className="mt-12 scroll-mt-24 md:mt-16">
          <div className="mb-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#925a2a]">Guest experiences</p>
            <h2 id="reviews-heading" className="mt-2 font-display text-3xl md:text-4xl">Customer reviews</h2>
          </div>
          <div className="grid gap-6 rounded-[1.5rem] border border-[#f0e2d7] bg-white/90 p-5 shadow-[0_8px_24px_rgba(74,49,32,0.06)] md:grid-cols-[minmax(12rem,0.7fr)_2fr] md:p-7">
            <div className="flex flex-col justify-center border-b border-[#f0e2d7] pb-5 md:border-b-0 md:border-r md:pb-0 md:pr-7">
              <p className="font-display text-6xl leading-none">{rating.toFixed(1)}</p>
              <p className="mt-3 flex items-center gap-2 text-sm text-ash">
                <Star width={16} height={16} className="text-[#b8792b]" />
                <span>out of 5</span>
              </p>
              <p className="mt-2 text-sm text-ash">
                {reviewCount} verified {reviewCount === 1 ? 'review' : 'reviews'}
              </p>
              <p className="mt-1 text-xs text-ash">
                {reviewCount === 0
                  ? 'No ratings yet'
                  : 'Average of published reviews from completed bookings.'}
              </p>
            </div>
            {reviews.length > 0 ? (
              <ul className="divide-y divide-[#f0e2d7]">
                {reviews.map((review) => {
                  const date = new Date(review.createdAt);
                  const formattedDate = Number.isNaN(date.getTime())
                    ? null
                    : new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(date);
                  const meta = [review.serviceName, review.branchName, review.staffName ? `with ${review.staffName}` : null]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <li key={review.id} className="py-5 first:pt-0 last:pb-0">
                      <article>
                        <header className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <UserAvatar
                              fullName={review.customerName}
                              avatarUrl={review.customerAvatarUrl}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <h3 className="truncate font-medium">{review.customerName}</h3>
                              {meta && <p className="mt-0.5 text-xs text-ash">{meta}</p>}
                            </div>
                          </div>
                          {formattedDate && <time dateTime={review.createdAt} className="text-xs text-ash">{formattedDate}</time>}
                        </header>
                        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm font-medium">
                          <span className="flex items-center gap-1.5">
                            <Star width={14} height={14} className="text-[#b8792b]" />
                            {review.rating.toFixed(1)} / 5
                          </span>
                          {review.staffRating != null && (
                            <span className="text-xs font-normal text-ash">
                              Stylist rating: {review.staffRating.toFixed(1)} / 5
                            </span>
                          )}
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-ash">{review.comment}</p>
                        {authStatus === 'authenticated' && (
                          <div className="mt-3 space-y-2">
                            <button
                              type="button"
                              onClick={() => {
                                setReportingReviewId((cur) => cur === review.id ? null : review.id);
                                setReportReason('');
                              }}
                              className="text-xs text-ash underline underline-offset-2 hover:text-ink"
                            >
                              {reportingReviewId === review.id ? 'Cancel report' : 'Report review'}
                            </button>
                            {reportingReviewId === review.id && (
                              <form
                                onSubmit={(event: FormEvent<HTMLFormElement>) => {
                                  event.preventDefault();
                                  if (!reportReason.trim()) return;
                                  report.mutate({ reviewId: review.id, reason: reportReason.trim() });
                                }}
                                className="flex flex-wrap items-end gap-3 pt-1"
                              >
                                <div className="min-w-60 flex-1">
                                  <TextField
                                    label="Reason for report"
                                    maxLength={500}
                                    required
                                    value={reportReason}
                                    onChange={(e) => setReportReason(e.target.value)}
                                  />
                                </div>
                                <Button type="submit" size="md" variant="outline" disabled={report.isPending || !reportReason.trim()}>
                                  {report.isPending ? 'Sending…' : 'Send report'}
                                </Button>
                              </form>
                            )}
                            {reportMessage?.reviewId === review.id && (
                              <Notice tone={reportMessage.isError ? 'error' : 'info'}>{reportMessage.text}</Notice>
                            )}
                          </div>
                        )}
                      </article>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="flex min-h-32 flex-col justify-center">
                <h3 className="font-display text-xl">
                  {reviewCount === 0 ? 'No customer reviews yet' : 'Written reviews are not available yet'}
                </h3>
                <p className="mt-2 max-w-prose text-sm leading-relaxed text-ash">
                  Customer feedback will appear here when it is available.
                </p>
              </div>
            )}
          </div>
        </section>
      </Container>
    </div>
  );
}

function ServiceCard({ salonSlug, branchId, service }: { salonSlug: string; branchId: string; service: PublicService }) {
  return (
    <article className="h-full overflow-hidden rounded-[1.2rem] border border-[#f0e2d7] bg-[#fffdfa] transition-shadow hover:shadow-[0_10px_24px_rgba(74,49,32,0.1)]">
      <div className="relative aspect-[1.7] bg-gradient-to-br from-[#f3e5d7] via-[#fdf8f3] to-[#e9d8c8]">
        <SalonPhoto
          imageUrl={service.imageUrl}
          alt={`${service.name} service`}
          label={service.name}
        />
        {service.category && (
          <span className="absolute bottom-3 left-3 rounded-full bg-white/90 px-3 py-1.5 text-xs font-medium text-[#754a28] shadow-sm">
            {service.category}
          </span>
        )}
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <h5 className="min-w-0 break-words font-display text-xl leading-tight">{service.name}</h5>
          <p className="shrink-0 text-sm font-semibold text-[#754a28]">
            {formatPrice(service.price, service.currencyCode)}
          </p>
        </div>
        {service.description && <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-ash">{service.description}</p>}
        <p className="mt-3 text-xs text-ash">{formatDuration(service.durationMinutes)}</p>
        <Link
          to={`/salons/${salonSlug}/book?branch=${encodeURIComponent(branchId)}&service=${encodeURIComponent(service.id)}`}
          className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-full bg-[#211a16] px-4 text-sm font-medium text-white transition-colors hover:bg-[#754a28] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          Book now
        </Link>
      </div>
    </article>
  );
}
