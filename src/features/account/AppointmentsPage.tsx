import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { bookingsApi } from '@/api/bookings.api';
import type { BookingRecord, BookingStatus } from '@/api/types';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { formatBookingDate, formatPrice, formatSlotTime } from '@/lib/format';
import { Notice } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import Button from '@/components/ui/Button';

const UPCOMING_STATUSES = new Set<BookingStatus>(['PENDING', 'CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS']);

function statusLabel(status: BookingStatus): string {
  switch (status) {
    case 'CONFIRMED': return 'Confirmed';
    case 'PENDING': return 'Pending';
    case 'CHECKED_IN': return 'Checked in';
    case 'IN_PROGRESS': return 'In progress';
    case 'COMPLETED': return 'Completed';
    case 'CANCELLED': return 'Cancelled';
    case 'REJECTED': return 'Rejected';
    case 'EXPIRED': return 'Expired';
    case 'NO_SHOW': return 'No show';
  }
}

function isUpcoming(booking: BookingRecord): boolean {
  if (!UPCOMING_STATUSES.has(booking.status)) return false;
  try {
    return Temporal.Instant.compare(
      Temporal.Instant.from(booking.startsAt),
      Temporal.Now.instant(),
    ) >= 0;
  } catch {
    return true;
  }
}

function Row({ a }: { a: BookingRecord }) {
  const dateLabel = formatBookingDate(a.startsAt, a.branchTimezone);
  const timeLabel = formatSlotTime(a.startsAt, a.branchTimezone);
  return (
    <li>
      <Link to={`/account/appointments/${a.id}`} className="flex flex-wrap items-center justify-between gap-4 border-b border-line py-5 hover:bg-bone sm:px-3">
        <div>
          <p className="font-display text-2xl">{a.serviceName}</p>
          <p className="mt-1 text-sm text-ash">
            {a.salonName} ({a.branchName}) · with {a.staffName}
          </p>
          <p className="mt-1 text-xs text-ash">Ref: {a.reference}</p>
        </div>
        <div className="text-right text-sm">
          <p>{dateLabel}, {timeLabel}</p>
          <p className="mt-1 text-ash">
            {statusLabel(a.status)} · {formatPrice(a.price, a.currencyCode)}
          </p>
        </div>
      </Link>
    </li>
  );
}

export default function AppointmentsPage() {
  useDocumentTitle('My appointments');
  const { data, isLoading, isError } = useQuery({
    queryKey: ['my-bookings'],
    queryFn: () => bookingsApi.listMine(),
  });

  if (isLoading) return <Spinner label="Loading appointments" />;
  if (isError || !data) {
    return <Notice>We could not load your appointments. Please try again.</Notice>;
  }

  const upcoming = data.filter(isUpcoming);
  const past = data.filter((b) => !isUpcoming(b));

  return (
    <div className="max-w-3xl space-y-12">
      <section>
        <h2 className="font-display text-3xl">Upcoming</h2>
        {upcoming.length === 0 ? (
          <div className="mt-4 space-y-4">
            <p className="text-ash">No upcoming appointments.</p>
            <Button to="/salons">Find a salon</Button>
          </div>
        ) : (
          <ul className="mt-4 border-t border-ink">{upcoming.map((a) => <Row key={a.id} a={a} />)}</ul>
        )}
      </section>

      <section>
        <h2 className="font-display text-3xl">Past</h2>
        {past.length === 0 ? (
          <p className="mt-4 text-ash">Nothing yet.</p>
        ) : (
          <ul className="mt-4 border-t border-ink">{past.map((a) => <Row key={a.id} a={a} />)}</ul>
        )}
      </section>
    </div>
  );
}
