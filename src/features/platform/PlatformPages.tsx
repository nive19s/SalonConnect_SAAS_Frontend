import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { platformApi } from '@/api/platform.api';
import { bookingsApi } from '@/api/bookings.api';
import { reviewsApi } from '@/api/reviews.api';
import { userMessage } from '@/api/errors';
import type { ReviewStatus, SalonBusiness, SalonBusinessStatus } from '@/api/types';
import Button from '@/components/ui/Button';
import { Notice, SelectField, TextAreaField } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import PortalLayout from '@/components/portal/PortalLayout';
import ComingSoon from '@/components/portal/ComingSoon';
import UserAvatar from '@/components/ui/UserAvatar';
import { Star } from '@/components/ui/Icons';

const REVIEW_STATUSES: SalonBusinessStatus[] = [
  'PENDING_APPROVAL', 'CHANGES_REQUESTED', 'ACTIVE', 'REJECTED', 'SUSPENDED', 'DEACTIVATED',
];

type ReviewAction = 'approve' | 'requestChanges' | 'reject' | 'suspend' | 'reinstate';

const ACTIONS: Record<ReviewAction, string> = {
  approve: 'Approve',
  requestChanges: 'Request changes',
  reject: 'Reject',
  suspend: 'Suspend',
  reinstate: 'Reinstate',
};

function decide({ id: salonId, version }: SalonBusiness, action: ReviewAction, reason: string): Promise<SalonBusiness> {
  switch (action) {
    case 'approve': return platformApi.approve(salonId, reason, version);
    case 'requestChanges': return platformApi.requestChanges(salonId, reason);
    case 'reject': return platformApi.reject(salonId, reason);
    case 'suspend': return platformApi.suspend(salonId, reason);
    case 'reinstate': return platformApi.reinstate(salonId, reason);
  }
}

export const PlatformLayout = () => (
  <PortalLayout
    title="Platform admin"
    nav={[
      { label: 'Overview', to: '/platform', end: true },
      { label: 'Salons', to: '/platform/salons' },
      { label: 'Reviews', to: '/platform/reviews' },
      { label: 'Customers', to: '/platform/customers' },
      { label: 'Reports', to: '/platform/reports' },
    ]}
  />
);

export const PlatformOverview = () => (
  <ComingSoon title="Overview" description="Platform-wide booking and reporting tools are not available yet." needs="booking and reporting APIs" planned={['Booking volume', 'Open complaints', 'Revenue reports']} />
);
export function PlatformSalons() {
  const [status, setStatus] = useState<SalonBusinessStatus>('PENDING_APPROVAL');
  const [page, setPage] = useState(0);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const salonsQuery = useQuery({
    queryKey: ['platform-salons', status, page],
    queryFn: () => platformApi.listSalons(status, page, 20),
  });
  const review = useMutation({
    mutationFn: async ({ salon, action, reason }: { salon: SalonBusiness; action: ReviewAction; reason: string }) => {
      if (action === 'suspend') {
        const from = new Date();
        const to = new Date();
        to.setDate(to.getDate() + 90);
        const affected = await bookingsApi.affected(salon.id, { from: from.toISOString(), to: to.toISOString(), size: 10 });
        if (affected.totalItems > 0) {
          const names = affected.items.map((b) => `${b.reference} (${b.customerName}, ${b.branchName})`).join('; ');
          throw new Error(`This salon has ${affected.totalItems} upcoming booking(s) in the next 90 days. Reschedule/cancel them before suspending. Examples: ${names}`);
        }
      }
      return decide(salon, action, reason);
    },
    onSuccess: async (_salon, variables) => {
      setReasons((values) => ({ ...values, [variables.salon.id]: '' }));
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ['platform-salons'] });
    },
    onError: (reason) => setError(reason instanceof Error ? reason.message : userMessage(reason, 'We could not update this salon review status.')),
  });

  const actionsFor = (salon: SalonBusiness): ReviewAction[] => {
    if (salon.status === 'PENDING_APPROVAL') return ['approve', 'requestChanges', 'reject'];
    if (salon.status === 'CHANGES_REQUESTED') return ['approve', 'reject'];
    if (salon.status === 'ACTIVE') return ['suspend'];
    if (salon.status === 'SUSPENDED') return ['reinstate'];
    return [];
  };

  return (
    <div className="max-w-4xl space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl">Salon review</h1>
          <p className="mt-2 text-ash">Review applications and manage salon status.</p>
        </div>
        <SelectField label="Status" value={status} onChange={(event) => {
          const selected = REVIEW_STATUSES.find((item) => item === event.target.value);
          if (selected) { setStatus(selected); setPage(0); }
        }}>
          {REVIEW_STATUSES.map((item) => <option key={item} value={item}>{item.replaceAll('_', ' ')}</option>)}
        </SelectField>
      </header>

      {error && <Notice>{error}</Notice>}
      {salonsQuery.isLoading && <Spinner label="Loading salon reviews" />}
      {salonsQuery.isError && <Notice>We could not load salon reviews. Please try again.</Notice>}
      {salonsQuery.data?.items.length === 0 && <Notice tone="info">No salons currently have this status.</Notice>}

      <ul className="space-y-5">
        {salonsQuery.data?.items.map((salon) => {
          const actions = actionsFor(salon);
          const reason = reasons[salon.id] ?? '';
          return (
            <li key={salon.id} className="space-y-5 border border-line bg-paper p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl">{salon.displayName}</h2>
                  <p className="mt-1 text-sm text-ash">{salon.legalName} · {salon.status}</p>
                </div>
                <span className="text-xs text-ash">{salon.countryCode} · {salon.defaultCurrency}</span>
              </div>
              {salon.description && <p className="text-sm">{salon.description}</p>}
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div><dt className="text-ash">Contact email</dt><dd>{salon.contactEmail}</dd></div>
                <div><dt className="text-ash">Contact phone</dt><dd>{salon.contactPhone}</dd></div>
                <div><dt className="text-ash">Salon ID</dt><dd className="break-all">{salon.id}</dd></div>
                <div><dt className="text-ash">Slug</dt><dd>{salon.slug}</dd></div>
              </dl>
              {actions.length > 0 && (
                <div className="space-y-4 border-t border-line pt-4">
                  <TextAreaField
                    label="Decision reason (required)"
                    maxLength={1000}
                    value={reason}
                    onChange={(event) => setReasons((values) => ({ ...values, [salon.id]: event.target.value }))}
                  />
                  <div className="flex flex-wrap gap-3">
                    {actions.map((action) => (
                      <Button
                        key={action}
                        variant={action === 'approve' || action === 'reinstate' ? 'primary' : 'outline'}
                        disabled={!reason.trim() || review.isPending}
                        onClick={() => review.mutate({ salon, action, reason: reason.trim() })}
                      >
                        {review.isPending ? 'Saving…' : ACTIONS[action]}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {salonsQuery.data && salonsQuery.data.totalPages > 1 && (
        <div className="flex items-center justify-between">
          <Button variant="outline" disabled={page === 0 || salonsQuery.isFetching} onClick={() => setPage((value) => value - 1)}>Previous</Button>
          <span className="text-sm text-ash">Page {salonsQuery.data.page + 1} of {salonsQuery.data.totalPages}</span>
          <Button variant="outline" disabled={page + 1 >= salonsQuery.data.totalPages || salonsQuery.isFetching} onClick={() => setPage((value) => value + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
}
export const PlatformCustomers = () => (
  <ComingSoon title="Customers" description="Find customers and help with account issues." needs="the platform module" planned={['Search customers', 'Suspend or reactivate accounts']} />
);
export const PlatformReports = () => (
  <ComingSoon title="Reports" description="Platform-wide numbers." needs="the reports module" planned={['Bookings and revenue', 'Salon sign-ups and approvals']} />
);

type ReviewFilter = 'REPORTED' | 'ALL' | 'PUBLISHED' | 'HIDDEN';

export function PlatformReviews() {
  const [filter, setFilter] = useState<ReviewFilter>('REPORTED');
  const [page, setPage] = useState(0);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const statusParam: ReviewStatus | undefined = filter === 'PUBLISHED' || filter === 'HIDDEN' ? filter : undefined;
  const reportedOnly = filter === 'REPORTED';

  const reviewsQuery = useQuery({
    queryKey: ['platform-reviews', filter, page],
    queryFn: () => reviewsApi.listForPlatform({ status: statusParam, reportedOnly, page, size: 20 }),
  });

  const moderate = useMutation({
    mutationFn: ({ id, action, reason }: { id: string; action: 'hide' | 'restore'; reason: string }) =>
      action === 'hide' ? reviewsApi.hideReview(id, reason) : reviewsApi.restoreReview(id, reason),
    onSuccess: async (_res, vars) => {
      setReasons((prev) => ({ ...prev, [vars.id]: '' }));
      setError(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['platform-reviews'] }),
        queryClient.invalidateQueries({ queryKey: ['marketplace'] }),
      ]);
    },
    onError: (reason) => setError(userMessage(reason, 'Could not update review moderation status.')),
  });

  const dismiss = useMutation({
    mutationFn: ({ reportId, reason }: { reportId: string; reason: string }) =>
      reviewsApi.dismissReport(reportId, reason),
    onSuccess: async () => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ['platform-reviews'] });
    },
    onError: (reason) => setError(userMessage(reason, 'Could not dismiss review report.')),
  });

  return (
    <div className="max-w-4xl space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl">Review moderation</h1>
          <p className="mt-2 text-ash">Inspect reported reviews and hide or restore public listings.</p>
        </div>
        <SelectField
          label="Filter"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value as ReviewFilter);
            setPage(0);
          }}
        >
          <option value="REPORTED">Open reports</option>
          <option value="ALL">All reviews</option>
          <option value="PUBLISHED">Published</option>
          <option value="HIDDEN">Hidden</option>
        </SelectField>
      </header>

      {error && <Notice>{error}</Notice>}
      {reviewsQuery.isLoading && <Spinner label="Loading reviews" />}
      {reviewsQuery.isError && <Notice>{userMessage(reviewsQuery.error, 'Could not load reviews.')}</Notice>}
      {!reviewsQuery.isLoading && (reviewsQuery.data?.items.length ?? 0) === 0 && (
        <Notice tone="info">No reviews match this filter.</Notice>
      )}

      <ul className="space-y-5">
        {reviewsQuery.data?.items.map((item) => {
          const reason = reasons[item.id] ?? '';
          const openReports = item.reports.filter((rep) => rep.status === 'OPEN');
          return (
            <li key={item.id} className="space-y-4 border border-line bg-paper p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <UserAvatar
                    fullName={item.customerName}
                    avatarUrl={item.customerAvatarUrl}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <h2 className="font-display text-2xl">{item.serviceName}</h2>
                    <p className="mt-1 text-xs text-ash">
                      {item.customerName} · {item.branchName} · with {item.staffName}
                    </p>
                  </div>
                </div>
                <div className="text-right text-xs text-ash">
                  <p className="flex items-center justify-end gap-1 text-sm font-medium text-ink">
                    <Star width={14} height={14} className="text-[#b8792b]" />
                    <span>{item.rating} / 5</span>
                    {item.staffRating !== null && <span>· Staff {item.staffRating} / 5</span>}
                  </p>
                  <p className="mt-1">
                    {item.status} · {item.openReportCount} open {item.openReportCount === 1 ? 'report' : 'reports'}
                  </p>
                </div>
              </div>

              <p className="text-sm leading-relaxed">{item.comment}</p>
              {item.moderationReason && (
                <p className="text-xs text-ash">Last moderation note: {item.moderationReason}</p>
              )}

              {openReports.length > 0 && (
                <div className="space-y-2 border-t border-line pt-3">
                  <p className="text-xs font-medium text-ash">Open reports</p>
                  <ul className="space-y-2 text-sm">
                    {openReports.map((rep) => (
                      <li key={rep.id} className="flex flex-wrap items-center justify-between gap-2 bg-bone px-3 py-2">
                        <span>{rep.reason}</span>
                        <Button
                          size="md"
                          variant="outline"
                          disabled={dismiss.isPending}
                          onClick={() => dismiss.mutate({
                            reportId: rep.id,
                            reason: reason.trim() || 'Dismissed after moderation review.',
                          })}
                        >
                          Dismiss report
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="space-y-3 border-t border-line pt-4">
                <TextAreaField
                  label="Moderation reason (required to hide or restore)"
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReasons((prev) => ({ ...prev, [item.id]: e.target.value }))}
                />
                <div className="flex flex-wrap gap-3">
                  {item.status === 'PUBLISHED' ? (
                    <Button
                      variant="outline"
                      disabled={!reason.trim() || moderate.isPending}
                      onClick={() => moderate.mutate({ id: item.id, action: 'hide', reason: reason.trim() })}
                    >
                      {moderate.isPending ? 'Saving…' : 'Hide review'}
                    </Button>
                  ) : (
                    <Button
                      disabled={!reason.trim() || moderate.isPending}
                      onClick={() => moderate.mutate({ id: item.id, action: 'restore', reason: reason.trim() })}
                    >
                      {moderate.isPending ? 'Saving…' : 'Restore review'}
                    </Button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {reviewsQuery.data && reviewsQuery.data.totalPages > 1 && (
        <div className="flex items-center justify-between">
          <Button variant="outline" disabled={page === 0 || reviewsQuery.isFetching} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <span className="text-sm text-ash">
            Page {reviewsQuery.data.page + 1} of {reviewsQuery.data.totalPages}
          </span>
          <Button
            variant="outline"
            disabled={page + 1 >= reviewsQuery.data.totalPages || reviewsQuery.isFetching}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}

