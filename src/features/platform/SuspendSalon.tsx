import { useQuery } from '@tanstack/react-query';
import { platformApi } from '@/api/platform.api';
import { userMessage } from '@/api/errors';
import type { UpcomingBookings } from '@/api/types';
import Button from '@/components/ui/Button';
import { Notice } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import { formatBookingDate } from '@/lib/format';

/** Second step of suspending a salon: what happens to the bookings it already has (J13). */
export default function SuspendSalon({ salon, hasReason, saving, onConfirm, onBack }: {
  salon: { id: string; displayName: string };
  hasReason: boolean;
  saving: boolean;
  onConfirm: () => void;
  onBack: () => void;
}) {
  const query = useQuery({
    queryKey: ['platform-salons', 'upcoming-bookings', salon.id],
    queryFn: () => platformApi.upcomingBookings(salon.id),
    staleTime: 0,
    gcTime: 0,
  });
  // Never decide on a number from an earlier look.
  const upcoming = query.isFetching ? undefined : query.data;

  return (
    <section aria-label={`Suspend ${salon.displayName}`} className="space-y-4 border border-ink p-4">
      <h3 className="font-display text-xl">Suspend {salon.displayName}?</h3>
      {query.isFetching && <Spinner label="Checking upcoming bookings" />}
      {query.isError && !query.isFetching && (
        <Notice>
          {userMessage(query.error, 'We could not check the upcoming bookings.')}{' '}
          <button type="button" className="link-underline" onClick={() => void query.refetch()}>Try again</button>
        </Notice>
      )}
      {upcoming && (
        <div className="space-y-2 text-sm">
          <p className="font-medium">{affected(upcoming)}</p>
          <p>Customers can no longer find this salon, and it gets no new bookings. The owner gets an email with your reason.</p>
          {upcoming.bookings > 0 && (
            <p>
              Bookings it already has stay in place, and the customers get no message about the suspension.
              {upcoming.requests > 0 && ' Requests can no longer be confirmed: they end when their time to answer is over.'}
            </p>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        <Button disabled={!upcoming || !hasReason || saving} onClick={onConfirm}>{saving ? 'Saving…' : 'Suspend salon'}</Button>
        <Button variant="outline" disabled={saving} onClick={onBack}>Go back</Button>
      </div>
    </section>
  );
}

function affected({ bookings, requests, firstAt, lastAt }: UpcomingBookings): string {
  if (!bookings || !firstAt || !lastAt) return 'This salon has no upcoming bookings.';
  const zone = Temporal.Now.timeZoneId();
  const [first, last] = [formatBookingDate(firstAt, zone), formatBookingDate(lastAt, zone)];
  const waiting = requests > 0 ? `, ${requests} of them still waiting for an answer` : '';
  return bookings === 1
    ? `This salon has 1 upcoming booking, on ${first}${requests ? '. It is still waiting for an answer' : ''}.`
    : `This salon has ${bookings} upcoming bookings${waiting}. ${first === last ? `They are all on ${first}` : `They are between ${first} and ${last}`}.`;
}
