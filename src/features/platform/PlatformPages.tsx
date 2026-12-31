import { useState } from 'react';
import { Link, matchPath, Outlet, useLocation } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { reviewsApi } from '@/api/reviews.api';
import { userMessage } from '@/api/errors';
import type { ReviewStatus, TeamRole } from '@/api/types';
import Button from '@/components/ui/Button';
import { Notice, SelectField, TextAreaField } from '@/components/ui/Form';
import Pager from '@/components/ui/Pager';
import Spinner from '@/components/ui/Spinner';
import PortalLayout, { type PortalNavItem } from '@/components/portal/PortalLayout';
import UserAvatar from '@/components/ui/UserAvatar';
import { Star } from '@/components/ui/Icons';
import { useAuth } from '@/features/auth/AuthProvider';
import { teamRole, userRoleLabel } from '@/lib/identity';

/** The menu, and who can open each page. An admin can open them all. The API checks this too. */
const NAV: (PortalNavItem & { also: TeamRole[] })[] = [
  { label: 'Overview', to: '/platform', end: true, also: ['PLATFORM_SUPPORT', 'PLATFORM_FINANCE'] },
  { label: 'Salons', to: '/platform/salons', also: ['PLATFORM_SUPPORT', 'PLATFORM_FINANCE'] },
  { label: 'Reviews', to: '/platform/reviews', also: ['PLATFORM_SUPPORT'] },
  { label: 'Complaints', to: '/platform/complaints', also: ['PLATFORM_SUPPORT'] },
  { label: 'Bookings', to: '/platform/bookings', also: ['PLATFORM_SUPPORT'] },
  { label: 'Customers', to: '/platform/customers', also: ['PLATFORM_SUPPORT'] },
  { label: 'Reports', to: '/platform/reports', also: ['PLATFORM_FINANCE'] },
  { label: 'Activity log', to: '/platform/activity', also: [] },
  { label: 'Team', to: '/platform/team', also: [] },
];

export function PlatformLayout() {
  const { me } = useAuth();
  const { pathname } = useLocation();
  const role = teamRole(me);
  if (!me || !role) return null;

  const canOpen = (page: (typeof NAV)[number]) => role === 'PLATFORM_ADMIN' || page.also.includes(role);
  const page = NAV.find((item) => matchPath({ path: item.to, end: item.end ?? false }, pathname));
  return (
    <PortalLayout title={userRoleLabel(me, null)} nav={NAV.filter(canOpen)}>
      {page && !canOpen(page) ? <NoAccess /> : <Outlet />}
    </PortalLayout>
  );
}

function NoAccess() {
  return (
    <div className="max-w-md">
      <h1 className="font-display text-4xl">No access</h1>
      <p className="mt-3 text-ash">Your role on the Glamora team does not include this page. Ask an admin if you need it.</p>
      <Button to="/platform" className="mt-6">Back to the overview</Button>
    </div>
  );
}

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
        queryClient.invalidateQueries({ queryKey: ['platform-overview'] }),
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
                      <Link to={`/platform/salons/${item.salonBusinessId}`} className="link-underline font-medium text-ink">{item.salonName ?? 'Salon'}</Link>
                      {' '}· {item.branchName} · {item.customerName}, with {item.staffName}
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

      {reviewsQuery.data && <Pager page={page} totalPages={reviewsQuery.data.totalPages} busy={reviewsQuery.isFetching} onPage={setPage} />}
    </div>
  );
}

