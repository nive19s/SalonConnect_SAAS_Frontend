import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { bookingsApi, type SalonBookingAction, type SalonBookingFilters } from '@/api/bookings.api';
import { userMessage } from '@/api/errors';
import type { BookingRecord, BookingStatus } from '@/api/types';
import { useUrlFilters } from '@/hooks/useUrlFilters';
import { useActiveSalon } from './ActiveSalon';
import BookingActions, { useBookingAction } from './BookingActions';
import MoveBookingForm from './MoveBookingForm';
import WalkInForm from './WalkInForm';
import Button from '@/components/ui/Button';
import { Notice, SelectField, TextField } from '@/components/ui/Form';
import Pager from '@/components/ui/Pager';
import Spinner from '@/components/ui/Spinner';
import { formatMoment } from '@/lib/bookingRules';
import { statusLabel } from '@/lib/bookingStatus';
import { todayInZone } from '@/lib/dates';
import { formatBookingDate, formatPrice, formatSlotTime } from '@/lib/format';

const STATUSES: BookingStatus[] = ['PENDING','CONFIRMED','CHECKED_IN','IN_PROGRESS','COMPLETED','REJECTED','CANCELLED','EXPIRED','NO_SHOW'];

function BookingRow({ booking, salonId, busy, onAction }: {
  booking: BookingRecord;
  salonId: string;
  busy: boolean;
  onAction: (booking: BookingRecord, action: SalonBookingAction, reason?: string) => void;
}) {
  const [moving, setMoving] = useState(false);
  const movable = booking.status === 'PENDING' || booking.status === 'CONFIRMED';
  return (
    <li className="border border-line bg-paper p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs text-ash">{booking.reference} · {statusLabel(booking.status)}</p>
          <h3 className="font-display text-xl">{booking.serviceName}</h3>
          <p className="text-sm text-ash">{booking.customerName} · {booking.customerPhone}</p>
          {booking.status === 'PENDING' && booking.expiresAt && (
            <p className="mt-1 text-sm font-medium">Answer by {formatMoment(booking.expiresAt, booking.branchTimezone)}, or the request ends.</p>
          )}
        </div>
        <div className="text-sm sm:text-right">
          <p>{formatBookingDate(booking.startsAt, booking.branchTimezone)}</p>
          <p className="text-ash">{formatSlotTime(booking.startsAt, booking.branchTimezone)} · {booking.staffName}</p>
          <p className="mt-1">{formatPrice(booking.price, booking.currencyCode)}</p>
        </div>
      </div>
      {booking.notes && <p className="text-sm text-ash">Note: {booking.notes}</p>}
      <BookingActions booking={booking} busy={busy} onAction={(action, reason) => onAction(booking, action, reason)}>
        {movable && (
          <Button variant="outline" className="px-3 py-2 text-sm" aria-expanded={moving} onClick={() => setMoving((open) => !open)}>
            {moving ? 'Close reschedule' : 'Reschedule'}
          </Button>
        )}
      </BookingActions>
      {moving && movable && <MoveBookingForm salonId={salonId} booking={booking} onMoved={() => setMoving(false)} />}
    </li>
  );
}

const APPOINTMENTS_PER_PAGE = 20;

type When = 'upcoming' | 'past' | 'dates';

/** Today's visits stay under "upcoming" all day, so the ones that already started can still be completed. */
function datesFor(when: When, from: string, to: string): Pick<SalonBookingFilters, 'from' | 'to' | 'order'> {
  const today = todayInZone();
  switch (when) {
    case 'upcoming': return { from: today, order: 'SOONEST_FIRST' };
    case 'past': return { to: Temporal.PlainDate.from(today).subtract({ days: 1 }).toString(), order: 'LATEST_FIRST' };
    case 'dates': return { from: from || undefined, to: to || undefined, order: 'SOONEST_FIRST' };
  }
}

export const AppointmentsAdminPage = () => {
  const { membership, salon } = useActiveSalon();
  const salonId = membership.salonBusinessId;
  const filters = useUrlFilters();
  const { page } = filters;
  const status = STATUSES.find((s) => s === filters.get('status')) ?? '';
  const when: When = (['past', 'dates'] as const).find((w) => w === filters.get('when')) ?? 'upcoming';
  const from = when === 'dates' ? filters.get('from') : '';
  const to = when === 'dates' ? filters.get('to') : '';
  const datesInOrder = !from || !to || from <= to;
  const [error, setError] = useState<string | null>(null);
  const [showWalkIn, setShowWalkIn] = useState(false);
  const query = useQuery({
    queryKey: ['salon-bookings', salonId, 'list', status, when, from, to, page],
    queryFn: () => bookingsApi.listForSalon(salonId, {
      ...datesFor(when, from, to), status: status || undefined, page, size: APPOINTMENTS_PER_PAGE,
    }),
    enabled: datesInOrder,
  });
  const items = query.data?.items ?? [];
  const action = useBookingAction(salonId, { onDone: () => setError(null), onFail: setError });
  return (
    <div className="max-w-5xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ash">Salon admin</p>
          <h1 className="font-display text-4xl">Appointments</h1>
          <p className="mt-2 text-ash">Answer requests, keep bookings up to date and move them to another time.</p>
        </div>
        <Button variant="outline" onClick={() => setShowWalkIn(v => !v)}>{showWalkIn ? 'Close walk-in' : 'New walk-in'}</Button>
      </header>
      {error && <Notice>{error}</Notice>}
      {showWalkIn && (
        <div className="card space-y-3 p-4">
          <p className="font-medium">Walk-in / phone booking (Pay at salon)</p>
          <WalkInForm salonId={salonId} salonSlug={salon?.slug ?? ''} onBooked={() => { setError(null); setShowWalkIn(false); }} />
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SelectField label="When" value={when} onChange={(e) => filters.set({ when: e.target.value === 'upcoming' ? '' : e.target.value, from: e.target.value === 'dates' ? todayInZone() : '', to: '' })}>
          <option value="upcoming">Today and later</option>
          <option value="past">Before today</option>
          <option value="dates">Choose dates</option>
        </SelectField>
        <SelectField label="Status" value={status} onChange={(e) => filters.set({ status: e.target.value })}>
          <option value="">All statuses</option>
          {STATUSES.map(s => <option key={s} value={s}>{statusLabel(s)}</option>)}
        </SelectField>
        {when === 'dates' && (
          <>
            <TextField type="date" label="From" value={from} onChange={(e) => filters.set({ from: e.target.value })} />
            <TextField type="date" label="To" value={to} onChange={(e) => filters.set({ to: e.target.value })} />
          </>
        )}
      </div>
      {!datesInOrder && <Notice>Choose a start date that is not after the end date.</Notice>}
      {query.isLoading && <Spinner label="Loading appointments" />}
      {query.isError && <Notice>{userMessage(query.error, 'Could not load appointments.')}</Notice>}
      <ul className="space-y-4">
        {items.map((booking) => (
          <BookingRow
            key={booking.id}
            booking={booking}
            salonId={salonId}
            busy={action.isPending}
            onAction={(b, act, reason) => action.mutate({ booking: b, action: act, reason })}
          />
        ))}
      </ul>
      {query.data && items.length === 0 && <Notice tone="info">{status === 'PENDING' ? 'No requests are waiting for an answer.' : 'No appointments found.'}</Notice>}
      {query.data && <Pager page={page} totalPages={query.data.totalPages} busy={query.isFetching} onPage={filters.setPage} />}
    </div>
  );
};


