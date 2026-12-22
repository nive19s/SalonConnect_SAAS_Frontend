import { useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { reviewsApi } from '@/api/reviews.api';
import { userMessage } from '@/api/errors';
import Button from '@/components/ui/Button';
import { Notice, TextField } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import UserAvatar from '@/components/ui/UserAvatar';
import { Star } from '@/components/ui/Icons';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useActiveSalon } from './ActiveSalon';

export default function ReviewsPage() {
  useDocumentTitle('Reviews');
  const { membership, salon } = useActiveSalon();
  const salonId = membership.salonBusinessId;
  const [page, setPage] = useState(0);
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState<{ id: string; text: string; isError: boolean } | null>(null);

  const query = useQuery({
    queryKey: ['salon-reviews', salonId, page],
    queryFn: () => reviewsApi.listForSalon(salonId, page, 20),
  });

  const report = useMutation({
    mutationFn: ({ reviewId, text }: { reviewId: string; text: string }) =>
      reviewsApi.reportReview(reviewId, text),
    onSuccess: (_res, vars) => {
      setReportingId(null);
      setReason('');
      setFeedback({ id: vars.reviewId, text: 'Reported to platform moderation.', isError: false });
    },
    onError: (err, vars) => {
      setFeedback({ id: vars.reviewId, text: userMessage(err, 'Could not report this review.'), isError: true });
    },
  });

  const items = query.data?.items ?? [];

  return (
    <div className="max-w-4xl space-y-8">
      <header>
        <h1 className="font-display text-4xl">Reviews</h1>
        <p className="mt-2 text-ash">
          Verified customer ratings for {salon?.displayName ?? 'your salon'}.
        </p>
      </header>

      {query.isLoading && <Spinner label="Loading reviews" />}
      {query.isError && <Notice>{userMessage(query.error, 'Could not load salon reviews.')}</Notice>}
      {!query.isLoading && !query.isError && items.length === 0 && (
        <Notice tone="info">No customer reviews have been submitted yet.</Notice>
      )}

      <ul className="space-y-4">
        {items.map((review) => (
          <li key={review.id} className="space-y-3 border border-line bg-paper p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <UserAvatar
                  fullName={review.customerName}
                  avatarUrl={review.customerAvatarUrl}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="truncate font-medium">{review.customerName}</p>
                  <p className="mt-1 text-xs text-ash">
                    {review.serviceName} · {review.branchName} · with {review.staffName}
                  </p>
                </div>
              </div>
              <div className="text-right text-xs text-ash">
                <p className="flex items-center justify-end gap-1 text-sm font-medium text-ink">
                  <Star width={14} height={14} className="text-[#b8792b]" />
                  <span>{review.salonRating} / 5</span>
                  {review.staffRating !== null && (
                    <span className="text-xs font-normal text-ash">· Staff {review.staffRating} / 5</span>
                  )}
                </p>
                <p className="mt-1">
                  {review.status} · {new Date(review.createdAt).toLocaleDateString()}
                </p>
              </div>
            </div>

            <p className="text-sm leading-relaxed">{review.comment}</p>

            {review.status === 'PUBLISHED' && (
              <div className="space-y-2 border-t border-line pt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  onClick={() => {
                    setReportingId((cur) => cur === review.id ? null : review.id);
                    setReason('');
                  }}
                >
                  {reportingId === review.id ? 'Cancel' : 'Report review'}
                </Button>

                {reportingId === review.id && (
                  <form
                    onSubmit={(event: FormEvent<HTMLFormElement>) => {
                      event.preventDefault();
                      if (!reason.trim()) return;
                      report.mutate({ reviewId: review.id, text: reason.trim() });
                    }}
                    className="flex flex-wrap items-end gap-3 pt-2"
                  >
                    <div className="min-w-64 flex-1">
                      <TextField
                        label="Reason for moderation"
                        maxLength={500}
                        required
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                      />
                    </div>
                    <Button type="submit" disabled={report.isPending || !reason.trim()}>
                      {report.isPending ? 'Submitting…' : 'Submit report'}
                    </Button>
                  </form>
                )}

                {feedback?.id === review.id && (
                  <Notice tone={feedback.isError ? 'error' : 'info'}>{feedback.text}</Notice>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>

      {query.data && query.data.totalPages > 1 && (
        <div className="flex items-center justify-between">
          <Button variant="outline" disabled={page === 0 || query.isFetching} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <span className="text-sm text-ash">
            Page {query.data.page + 1} of {query.data.totalPages}
          </span>
          <Button
            variant="outline"
            disabled={page + 1 >= query.data.totalPages || query.isFetching}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
