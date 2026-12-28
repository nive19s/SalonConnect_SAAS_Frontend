import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { bookingsApi } from '@/api/bookings.api';
import Button from '@/components/ui/Button';
import { formatMoment } from '@/lib/bookingRules';

export const REQUESTS_LINK = '/salon/appointments?status=PENDING';
const SHOWN = 5;

/** Requests waiting for the salon's answer, the ones that end first on top (J7). Nothing when there are none. */
export default function BookingRequests({ salonId }: { salonId: string }) {
  const { data } = useQuery({
    queryKey: ['salon-bookings', salonId, 'requests'],
    queryFn: () => bookingsApi.listForSalon(salonId, { status: 'PENDING', size: 100 }),
    refetchInterval: 60_000,
  });
  if (!data?.totalItems) return null;
  const first = [...data.items]
    .sort((a, b) => (a.expiresAt ?? a.startsAt).localeCompare(b.expiresAt ?? b.startsAt))
    .slice(0, SHOWN);

  return (
    <section aria-labelledby="booking-requests" className="border border-ink bg-paper p-5">
      <h2 id="booking-requests" className="font-display text-2xl">
        {data.totalItems === 1 ? '1 booking request is' : `${data.totalItems} booking requests are`} waiting for your answer
      </h2>
      <ul className="mt-3 divide-y divide-line">
        {first.map((booking) => (
          <li key={booking.id} className="py-3">
            <p className="font-medium">
              {booking.serviceName} with {booking.staffName}, {formatMoment(booking.startsAt, booking.branchTimezone)}
            </p>
            <p className="text-sm text-ash">
              {booking.customerName} · {booking.branchName}
              {booking.expiresAt && ` · answer by ${formatMoment(booking.expiresAt, booking.branchTimezone)}`}
            </p>
          </li>
        ))}
      </ul>
      {data.totalItems > first.length && (
        <p className="text-sm text-ash">
          and <Link to={REQUESTS_LINK} className="link-underline">{data.totalItems - first.length} more</Link>
        </p>
      )}
      <Button to={REQUESTS_LINK} className="mt-4">Answer requests</Button>
    </section>
  );
}
