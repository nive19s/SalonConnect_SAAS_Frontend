import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { platformApi } from '@/api/platform.api';
import { userMessage } from '@/api/errors';
import { Notice } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import { useAuth } from '@/features/auth/AuthProvider';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { teamRole } from '@/lib/identity';
import { SALON_STATUSES, salonStatusLabel } from '@/lib/salonStatus';
import { countOf, formatCount, PageHeader, Section, Stat, StatGrid } from './parts';

export default function OverviewPage() {
  useDocumentTitle('Platform overview');
  const query = useQuery({
    queryKey: ['platform-overview'],
    queryFn: platformApi.overview,
    staleTime: 0,
    refetchInterval: 60_000,
  });
  const overview = query.data;
  // Only what this person can do something about: an admin decides on salons, support also handles complaints and checks reviews.
  const role = teamRole(useAuth().me);
  const salonsWaiting = role === 'PLATFORM_ADMIN' ? overview?.salons.PENDING_APPROVAL ?? 0 : 0;
  const complaintsWaiting = overview?.complaintsToHandle ?? 0;
  const reviewsWaiting = overview?.reviewsToCheck ?? 0;

  return (
    <div className="max-w-4xl space-y-10">
      <PageHeader
        title="Overview"
        description={role === 'PLATFORM_FINANCE' ? 'How Glamora is doing.' : 'What needs your attention, and how Glamora is doing.'}
      />
      {query.isLoading && <Spinner label="Loading the overview" />}
      {query.isError && <Notice>{userMessage(query.error, 'We could not load the overview.')}</Notice>}
      {overview && (
        <>
          {role !== 'PLATFORM_FINANCE' && (
            <Section title="Needs your attention">
              <ul className="divide-y divide-line border border-ink bg-paper">
                <Todo count={salonsWaiting} to="/platform/salons?status=PENDING_APPROVAL"
                  text={`${countOf(salonsWaiting, 'salon is', 'salons are')} waiting for approval`} />
                <Todo count={complaintsWaiting} to="/platform/complaints?status=WITH_SUPPORT"
                  text={`${countOf(complaintsWaiting, 'complaint is', 'complaints are')} waiting for Glamora`} />
                <Todo count={reviewsWaiting} to="/platform/reviews"
                  text={`${countOf(reviewsWaiting, 'review was', 'reviews were')} reported and nobody has checked yet`} />
                {!salonsWaiting && !complaintsWaiting && !reviewsWaiting && <li className="p-4 text-ash">Nothing is waiting for you.</li>}
              </ul>
            </Section>
          )}

          <Section title="Bookings">
            <StatGrid>
              <Stat label="Visits today" value={overview.bookings.today} />
              <Stat label="Visits still to come" value={overview.bookings.upcoming} />
              <Stat label="Newly booked" value={overview.bookings.createdRecently} note={`In the last ${overview.recentDays} days`} />
            </StatGrid>
          </Section>

          <Section title="Customers">
            <StatGrid>
              <Stat label="Customers" value={overview.customers.all} />
              <Stat label="New customers" value={overview.customers.joinedRecently} note={`In the last ${overview.recentDays} days`} />
              <Stat label="Blocked accounts" value={overview.customers.blocked} />
            </StatGrid>
          </Section>

          <Section title="Salons">
            <StatGrid>
              <Stat label="Approved salons" value={overview.salons.ACTIVE} />
              <Stat label="Branches customers can find" value={overview.publicBranches} />
              <Stat label="People who take bookings" value={overview.salonStaff} />
            </StatGrid>
            <ul className="divide-y divide-line border border-line bg-paper text-sm">
              {SALON_STATUSES.map((status) => (
                <li key={status}>
                  <Link to={`/platform/salons?status=${status}`} className="flex justify-between gap-4 px-4 py-3 hover:bg-bone">
                    <span>{salonStatusLabel(status)}</span>
                    <span className="tabular-nums">{formatCount(overview.salons[status])}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        </>
      )}
    </div>
  );
}

function Todo({ count, text, to }: { count: number; text: string; to: string }) {
  if (!count) return null;
  return (
    <li>
      <Link to={to} className="flex items-center justify-between gap-4 p-4 font-medium hover:bg-bone">
        {text}<span aria-hidden>→</span>
      </Link>
    </li>
  );
}
