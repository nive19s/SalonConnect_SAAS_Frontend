import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingsApi } from '@/api/bookings.api';
import { newIdempotencyKey } from '@/api/client';
import { userMessage } from '@/api/errors';
import { complaintsApi } from '@/api/complaints.api';
import { reviewsApi } from '@/api/reviews.api';
import { marketplaceApi } from '@/api/marketplace.api';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { formatMoment } from '@/lib/bookingRules';
import { statusLabel } from '@/lib/bookingStatus';
import { formatBookingDate, formatDuration, formatPrice, formatSlotTime } from '@/lib/format';
import Button from '@/components/ui/Button';
import { Notice, TextAreaField } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import StarRatingInput from '@/components/ui/StarRatingInput';
import UserAvatar from '@/components/ui/UserAvatar';
import { Star } from '@/components/ui/Icons';
import { useAuth } from '@/features/auth/AuthProvider';
import { StatusTag } from '@/features/complaints/CaseParts';
import { AvailabilitySlotPicker } from '@/features/booking/components/AvailabilitySlotPicker';

export default function AppointmentDetailPage() {
  useDocumentTitle('Appointment');
  const { bookingId = '' } = useParams();
  const { me } = useAuth();
  const queryClient = useQueryClient();
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);
  const [showReschedule, setShowReschedule] = useState(false);
  const [rescheduleStartsAt, setRescheduleStartsAt] = useState<string | null>(null);
  const [salonRating, setSalonRating] = useState<number | null>(null);
  const [staffRating, setStaffRating] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewIdempotencyKey, setReviewIdempotencyKey] = useState(() => newIdempotencyKey());

  const { data: a, isLoading, isError } = useQuery({
    queryKey: ['my-booking', bookingId],
    queryFn: () => bookingsApi.getMine(bookingId),
    enabled: !!bookingId,
  });

  const reviewQuery = useQuery({
    queryKey: ['my-booking-review', bookingId],
    queryFn: () => reviewsApi.getBookingReviewState(bookingId),
    enabled: !!bookingId && a?.status === 'COMPLETED',
  });

  const isUpcoming = (a?.status === 'CONFIRMED' || a?.status === 'PENDING')
    && Temporal.Instant.compare(a.startsAt, Temporal.Now.instant()) > 0;
  const problemQuery = useQuery({
    queryKey: ['booking-complaint', bookingId],
    queryFn: () => complaintsApi.ofBooking(bookingId),
    enabled: !!a && !isUpcoming,
  });
  // The cutoff is for confirmed bookings; a request can always be taken back.
  const tooLate = isUpcoming && a.status === 'CONFIRMED' && !!a.changeableUntil
    && Temporal.Instant.compare(a.changeableUntil, Temporal.Now.instant()) < 0;
  const salonQuery = useQuery({
    queryKey: ['marketplace', 'salon', a?.salonSlug],
    queryFn: ({ signal }) => marketplaceApi.getSalon(a!.salonSlug, signal),
    enabled: tooLate,
  });
  const salonPhone = salonQuery.data?.branches.find((branch) => branch.id === a?.branchId)?.contactPhone;

  const submitReview = useMutation({
    mutationFn: () => reviewsApi.submitBookingReview(
      bookingId,
      {
        salonRating: salonRating!,
        ...(staffRating ? { staffRating } : {}),
        comment: comment.trim(),
      },
      reviewIdempotencyKey,
    ),
    onSuccess: async () => {
      setReviewError(null);
      setSalonRating(null);
      setStaffRating(null);
      setComment('');
      setReviewIdempotencyKey(newIdempotencyKey());
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-booking-review', bookingId] }),
        queryClient.invalidateQueries({ queryKey: ['marketplace'] }),
      ]);
    },
    onError: (reason) => setReviewError(userMessage(reason, 'We could not submit your review.')),
  });

  const cancel = useMutation({
    mutationFn: () => bookingsApi.cancelMine(bookingId),
    onSuccess: async () => {
      setCancelError(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-booking', bookingId] }),
        queryClient.invalidateQueries({ queryKey: ['my-bookings'] }),
        queryClient.invalidateQueries({ queryKey: ['marketplace', 'availability'] }),
      ]);
    },
    onError: (reason) => setCancelError(userMessage(reason, 'We could not cancel this appointment.')),
  });

  const reschedule = useMutation({
    mutationFn: () => bookingsApi.rescheduleMine(bookingId, {
      staffUserId: undefined,
      startsAt: rescheduleStartsAt!,
    }),
    onSuccess: async () => {
      setRescheduleError(null);
      setShowReschedule(false);
      setRescheduleStartsAt(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-booking', bookingId] }),
        queryClient.invalidateQueries({ queryKey: ['my-bookings'] }),
        queryClient.invalidateQueries({ queryKey: ['marketplace', 'availability'] }),
      ]);
    },
    onError: (reason) => setRescheduleError(userMessage(reason, 'We could not reschedule this appointment.')),
  });

  if (isLoading) return <Spinner label="Loading appointment" />;
  if (isError || !a) {
    return (
      <div>
        <p className="text-ash">We could not find that appointment.</p>
        <Button to="/account/appointments" className="mt-6">Back to appointments</Button>
      </div>
    );
  }

  const dateLabel = formatBookingDate(a.startsAt, a.branchTimezone);
  const timeLabel = formatSlotTime(a.startsAt, a.branchTimezone);
  const isRequest = a.status === 'PENDING';

  const rows: [string, string][] = [
    ['Reference', a.reference],
    ['Status', statusLabel(a.status)],
    ['Salon', `${a.salonName} — ${a.branchName}`],
    ['Service', `${a.serviceName} (${formatDuration(a.durationMinutes)})`],
    ['Stylist', a.staffName],
    ['When', `${dateLabel}, ${timeLabel} (${a.branchTimezone})`],
    ['Payment', `${formatPrice(a.price, a.currencyCode)} · Pay at the salon`],
    ['Customer', `${a.customerName} · ${a.customerPhone}`],
    ...(a.notes ? [['Additional note', a.notes] as [string, string]] : []),
  ];

  return (
    <div className="max-w-2xl space-y-8">
      <Link to="/account/appointments" className="link-underline text-sm">Back to appointments</Link>
      <h2 className="font-display text-4xl">{a.serviceName}</h2>
      {cancelError && <Notice>{cancelError}</Notice>}
      {isRequest && isUpcoming && (
        <Notice tone="info">
          Waiting for {a.salonName} to confirm. We&apos;ll email you their answer.
          {a.expiresAt && ` If they don't answer by ${formatMoment(a.expiresAt, a.branchTimezone)}, the request ends.`}
        </Notice>
      )}
      {a.status === 'EXPIRED' && (
        <Notice tone="info">{a.salonName} didn&apos;t answer in time, so this request has ended. You can pick another time.</Notice>
      )}

      <dl className="divide-y divide-line border-y border-line">
        {rows.map(([k, v]) => (
          <div key={k} className="grid gap-1 py-4 sm:grid-cols-[10rem_1fr]">
            <dt className="text-sm text-ash">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap gap-3">
        <Button to={`/salons/${a.salonSlug}/book?branch=${encodeURIComponent(a.branchId)}&service=${encodeURIComponent(a.serviceId)}`}>
          Book again
        </Button>
        {isUpcoming && (
          <Button
            variant="outline"
            disabled={cancel.isPending || tooLate}
            onClick={() => {
              if (window.confirm(isRequest ? 'Cancel this request?' : 'Cancel this appointment?')) cancel.mutate();
            }}
          >
            {cancel.isPending ? 'Cancelling…' : isRequest ? 'Cancel request' : 'Cancel appointment'}
          </Button>
        )}
        {isUpcoming && (
          <Button
            variant="outline"
            disabled={reschedule.isPending || showReschedule || tooLate}
            onClick={() => setShowReschedule(true)}
          >
            {reschedule.isPending ? 'Rescheduling…' : 'Reschedule appointment'}
          </Button>
        )}
      </div>

      {tooLate && a.changeableUntil && (
        <p className="text-sm">
          It is too late to cancel or move this online: that was possible until {formatMoment(a.changeableUntil, a.branchTimezone)}.
          {' '}Please contact the salon{salonPhone && (
            <> on <a href={`tel:${salonPhone}`} className="link-underline font-medium">{salonPhone}</a></>
          )}.
        </p>
      )}
      {isUpcoming && !isRequest && !tooLate && a.changeableUntil && a.changeableUntil !== a.startsAt && (
        <p className="text-sm text-ash">
          You can cancel or move this online until {formatMoment(a.changeableUntil, a.branchTimezone)}.
        </p>
      )}

      {showReschedule && !tooLate && (
        <section className="border-t border-line pt-6 space-y-4" aria-labelledby="reschedule-heading">
          <h3 id="reschedule-heading" className="font-display text-2xl">Reschedule appointment</h3>
          {rescheduleError && <Notice>{rescheduleError}</Notice>}
          <p className="text-sm text-ash">Keep the same salon, branch and service. Pick a new available time slot.</p>
          <AvailabilitySlotPicker
            salonSlug={a.salonSlug}
            branchId={a.branchId}
            serviceId={a.serviceId}
            staffUserId={a.staffUserId || undefined}
            value={rescheduleStartsAt ?? a.startsAt}
            onChange={setRescheduleStartsAt}
            disabled={reschedule.isPending}
            label="Choose new date & time"
          />
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={() => setShowReschedule(false)}>Cancel</Button>
            <Button
              disabled={reschedule.isPending || !rescheduleStartsAt}
              onClick={() => {
                if (window.confirm('Reschedule this appointment to the selected time?')) reschedule.mutate();
              }}
            >
              {reschedule.isPending ? 'Rescheduling…' : 'Confirm reschedule'}
            </Button>
          </div>
        </section>
      )}

      {a.status === 'COMPLETED' && (
        <section aria-labelledby="review-section-heading" className="space-y-4 border-t border-line pt-6">
          <h3 id="review-section-heading" className="font-display text-2xl">Rate &amp; review your visit</h3>
          {reviewQuery.isLoading && <Spinner label="Checking review status" />}
          {reviewQuery.isError && <Notice>{userMessage(reviewQuery.error, 'Could not load review details.')}</Notice>}
          {reviewQuery.data?.review ? (
            <div className="space-y-3 border border-line bg-paper p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <div className="flex min-w-0 items-center gap-3">
                  <UserAvatar
                    fullName={reviewQuery.data.review.customerName}
                    avatarUrl={reviewQuery.data.review.customerAvatarUrl ?? me?.avatarUrl}
                    size="sm"
                  />
                  <div>
                    <p className="font-medium">{reviewQuery.data.review.customerName}</p>
                    <p className="flex items-center gap-2 text-xs text-ash">
                      <Star width={14} height={14} className="text-[#b8792b]" />
                      <span>Salon: {reviewQuery.data.review.salonRating} / 5</span>
                      {reviewQuery.data.review.staffRating !== null && (
                        <span>· {a.staffName}: {reviewQuery.data.review.staffRating} / 5</span>
                      )}
                    </p>
                  </div>
                </div>
                <span className="text-xs text-ash">
                  {new Date(reviewQuery.data.review.createdAt).toLocaleDateString()}
                </span>
              </div>
              <p className="text-sm leading-relaxed">{reviewQuery.data.review.comment}</p>
              {reviewQuery.data.review.status === 'HIDDEN' && (
                <Notice tone="info">This review has been hidden by platform moderation.</Notice>
              )}
            </div>
          ) : reviewQuery.data?.eligible ? (
            <form
              onSubmit={(event: FormEvent<HTMLFormElement>) => {
                event.preventDefault();
                setReviewError(null);
                if (!salonRating) {
                  setReviewError('Choose a star rating for the salon.');
                  return;
                }
                if (!comment.trim()) {
                  setReviewError('Write a short comment about your visit.');
                  return;
                }
                submitReview.mutate();
              }}
              className="space-y-5 border border-line bg-paper p-5"
            >
              {reviewError && <Notice>{reviewError}</Notice>}
              <StarRatingInput
                label={`How was ${a.salonName} (${a.branchName})?`}
                value={salonRating}
                onChange={setSalonRating}
                required
                disabled={submitReview.isPending}
              />
              <StarRatingInput
                label={`How was ${a.staffName}? (optional)`}
                value={staffRating}
                onChange={setStaffRating}
                optional
                disabled={submitReview.isPending}
              />
              <TextAreaField
                label="Your review"
                name="comment"
                maxLength={1500}
                required
                hint="Share what went well or what could be better (up to 1500 characters)."
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                disabled={submitReview.isPending}
              />
              <Button type="submit" disabled={submitReview.isPending}>
                {submitReview.isPending ? 'Submitting…' : 'Submit review'}
              </Button>
            </form>
          ) : reviewQuery.data?.ineligibleReason ? (
            <Notice tone="info">{reviewQuery.data.ineligibleReason}</Notice>
          ) : null}
        </section>
      )}

      {(problemQuery.data?.complaint || problemQuery.data?.canReport) && (
        <section aria-labelledby="problem-heading" className="space-y-4 border-t border-line pt-6">
          <h3 id="problem-heading" className="font-display text-2xl">
            {problemQuery.data.complaint ? 'The problem you reported' : 'Did something go wrong?'}
          </h3>
          {problemQuery.data.complaint ? <StatusTag status={problemQuery.data.complaint.status} reader="CUSTOMER" /> : (
            <p className="text-sm text-ash">
              Tell {a.salonName} and Glamora about it. You can do this until {formatMoment(problemQuery.data.reportUntil, a.branchTimezone)}.
            </p>
          )}
          <div>
            <Button variant="outline" to={`/account/appointments/${a.id}/problem`}>
              {problemQuery.data.complaint ? 'Open your report' : 'Report a problem'}
            </Button>
          </div>
        </section>
      )}

      {a.history.length > 0 && (
        <section aria-labelledby="status-history-heading" className="space-y-3 pt-4">
          <h3 id="status-history-heading" className="font-display text-2xl">Status history</h3>
          <ul className="divide-y divide-line border-y border-line text-sm">
            {a.history.map((entry, idx) => (
              <li key={`${entry.changedAt}-${idx}`} className="flex flex-wrap justify-between gap-2 py-3">
                <span>
                  <strong>{statusLabel(entry.toStatus)}</strong>
                  {entry.reason && <span className="text-ash"> — {entry.reason}</span>}
                </span>
                <span className="text-ash">{new Date(entry.changedAt).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
