import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { platformApi } from '@/api/platform.api';
import { isApiError, userMessage } from '@/api/errors';
import type { PlatformBooking } from '@/api/types';
import Button from '@/components/ui/Button';
import { Notice, TextField } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useUrlFilters } from '@/hooks/useUrlFilters';
import { formatMoment } from '@/lib/bookingRules';
import { statusLabel } from '@/lib/bookingStatus';
import { formatPrice, formatSlotTime } from '@/lib/format';
import { Fact, PageHeader, Section, Tag } from './parts';

/** J14: one booking by its reference, to help a customer who writes or calls. */
export default function BookingLookupPage() {
  useDocumentTitle('Bookings');
  const filters = useUrlFilters();
  const reference = filters.get('reference');
  const [text, setText] = useState(reference);
  // Going back in the browser shows the earlier booking
  useEffect(() => setText(reference), [reference]);

  const query = useQuery({
    queryKey: ['platform-booking', reference],
    queryFn: () => platformApi.getBooking(reference),
    enabled: !!reference,
    staleTime: 0,
  });

  const search = (event: FormEvent) => {
    event.preventDefault();
    const wanted = text.trim();
    if (wanted && wanted === reference) void query.refetch();
    else filters.set({ reference: wanted });
  };

  return (
    <div className="max-w-4xl space-y-8">
      <PageHeader title="Bookings" description="Find one booking to help the customer or the salon." />
      <form role="search" onSubmit={search} className="flex flex-wrap items-start gap-4">
        <div className="w-full sm:w-80">
          <TextField
            label="Booking reference"
            hint="In every email about the booking, like GLM-7K2M9PQX."
            autoComplete="off"
            spellCheck={false}
            maxLength={40}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </div>
        <Button type="submit" className="sm:mt-6" disabled={!text.trim() || query.isFetching}>Find booking</Button>
      </form>

      {query.isLoading && <Spinner label="Looking for the booking" />}
      {query.isError && (
        <Notice>
          {isApiError(query.error) && query.error.code === 'NOT_FOUND'
            ? 'No booking has this reference. Check it with the customer.'
            : userMessage(query.error, 'We could not look for this booking.')}
        </Notice>
      )}
      {query.data && !query.isError && <Booking key={query.data.id} booking={query.data} />}
    </div>
  );
}

function Booking({ booking }: { booking: PlatformBooking }) {
  const { branchTimezone: zone } = booking;
  return (
    <>
      <header>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-display text-3xl">{booking.reference}</h2>
          <Tag strong>{statusLabel(booking.status)}</Tag>
        </div>
        <p className="mt-2 text-ash">
          {booking.bookedBySalon ? 'Made by the salon' : 'Made by the customer'} on {formatMoment(booking.createdAt, zone)}.
        </p>
      </header>
      {booking.complaintId && (
        <Notice tone="info">
          The customer reported a problem with this visit. <Link to={`/platform/complaints/${booking.complaintId}`} className="link-underline font-medium">Open the complaint</Link>
        </Notice>
      )}
      <Visit booking={booking} />
      <Customer booking={booking} />
      <History booking={booking} />
      <p className="text-sm text-ash">All times are the branch's own time ({zone.replaceAll('_', ' ')}).</p>
    </>
  );
}

function Visit({ booking }: { booking: PlatformBooking }) {
  const { branchTimezone: zone } = booking;
  return (
    <Section title="Visit">
      <dl className="grid gap-4 border border-line bg-paper p-5 text-sm sm:grid-cols-2">
        <Fact label="When">{formatMoment(booking.startsAt, zone)} – {formatSlotTime(booking.endsAt, zone)}</Fact>
        <Fact label="Service">{booking.serviceName}, with {booking.staffName}</Fact>
        <Fact label="Salon">
          <Link to={`/platform/salons/${booking.salonBusinessId}`} className="link-underline font-medium">{booking.salonName ?? 'A salon'}</Link>
          <span className="block text-ash">{booking.branchName}</span>
        </Fact>
        <Fact label="Price">
          {formatPrice(booking.price, booking.currencyCode)}
          <span className="block text-ash">Paid at the salon, not through Glamora</span>
        </Fact>
        {booking.status === 'PENDING' && booking.expiresAt && (
          <Fact label="The salon can answer until">{formatMoment(booking.expiresAt, zone)}</Fact>
        )}
      </dl>
    </Section>
  );
}

function Customer({ booking }: { booking: PlatformBooking }) {
  const reveal = useMutation({ mutationFn: () => platformApi.revealBookingContact(booking.reference), gcTime: 0 });
  const contact = reveal.data ?? { email: booking.maskedEmail, phone: booking.maskedPhone };
  return (
    <Section title="Customer">
      <div className="space-y-4 border border-line bg-paper p-5 text-sm">
        <dl className="grid gap-4 sm:grid-cols-3">
          <Fact label="Name">
            {booking.customerUserId
              ? <Link to={`/platform/customers/${booking.customerUserId}`} className="link-underline font-medium">{booking.customerName}</Link>
              : booking.customerName}
          </Fact>
          <Fact label="Email">{contact.email ?? 'None'}</Fact>
          <Fact label="Phone number">{contact.phone ?? 'None'}</Fact>
        </dl>
        {!reveal.data && (
          <div className="flex flex-wrap items-center gap-4">
            <Button variant="outline" disabled={reveal.isPending} onClick={() => reveal.mutate()}>
              {reveal.isPending ? 'Loading…' : 'Show contact details'}
            </Button>
            <p className="text-ash">The activity log keeps a record that you looked.</p>
          </div>
        )}
        {reveal.isError && <Notice>{userMessage(reveal.error, 'We could not show the contact details.')}</Notice>}
      </div>
    </Section>
  );
}

function History({ booking }: { booking: PlatformBooking }) {
  return (
    <Section title="History">
      <ol className="divide-y divide-line border border-line bg-paper text-sm">
        {booking.history.map((change, index) => (
          <li key={`${change.changedAt}-${index}`} className="p-4">
            <p className="font-medium">{statusLabel(change.toStatus)}</p>
            <p className="text-ash">
              {formatMoment(change.changedAt, booking.branchTimezone)} · {change.automatic ? 'by itself' : change.changedByName ?? 'an account that no longer exists'}
            </p>
            {change.reason && <p className="mt-2 whitespace-pre-line border-l-2 border-line pl-3">{change.reason}</p>}
          </li>
        ))}
      </ol>
    </Section>
  );
}
