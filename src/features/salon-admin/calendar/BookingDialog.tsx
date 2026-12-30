import { useState } from 'react';
import type { SalonBookingAction } from '@/api/bookings.api';
import type { BookingRecord, CalendarBooking } from '@/api/types';
import Button from '@/components/ui/Button';
import Dialog from '@/components/ui/Dialog';
import { Notice } from '@/components/ui/Form';
import { formatMoment } from '@/lib/bookingRules';
import { statusLabel } from '@/lib/bookingStatus';
import { formatDuration, formatPrice, formatSlotTime } from '@/lib/format';
import BookingActions from '../BookingActions';
import MoveBookingForm from '../MoveBookingForm';
import { canMove } from './calendarModel';

/** One booking on the calendar: who it is for, what the front desk can do next, and moving it without dragging. */
export default function BookingDialog({ item, salonId, canChange, busy, error, onAction, onMoved, onClose }: {
  item: CalendarBooking;
  salonId: string;
  canChange: boolean;
  busy: boolean;
  error: string | null;
  onAction: (action: SalonBookingAction, reason?: string) => void;
  onMoved: (moved: BookingRecord) => void;
  onClose: () => void;
}) {
  const [moving, setMoving] = useState(false);
  const { booking } = item;
  const zone = booking.branchTimezone;

  return (
    <Dialog title={booking.customerName} eyebrow={`${booking.reference} · ${statusLabel(booking.status)}`} busy={busy} onClose={onClose}>
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[7rem_1fr]">
        <dt className="text-ash">When</dt>
        <dd>{formatMoment(booking.startsAt, zone)}–{formatSlotTime(booking.endsAt, zone)}</dd>
        <dt className="text-ash">Service</dt>
        <dd className="break-words">
          {booking.serviceName} with {booking.staffName}, {formatDuration(booking.durationMinutes)}, {formatPrice(booking.price, booking.currencyCode)}
        </dd>
        <dt className="text-ash">Contact</dt>
        <dd className="break-words">
          <a className="underline underline-offset-4" href={`tel:${booking.customerPhone}`}>{booking.customerPhone}</a>
          {booking.customerEmail && <> · {booking.customerEmail}</>}
        </dd>
        {booking.notes && (
          <>
            <dt className="text-ash">Note</dt>
            <dd className="break-words">{booking.notes}</dd>
          </>
        )}
      </dl>
      {booking.status === 'PENDING' && booking.expiresAt && (
        <p className="text-sm font-medium">Answer by {formatMoment(booking.expiresAt, zone)}, or the request ends.</p>
      )}
      {error && <Notice>{error}</Notice>}
      {canChange && (
        <BookingActions booking={booking} busy={busy} onAction={onAction}>
          {canMove(booking) && (
            <Button variant="outline" className="px-3 py-2 text-sm" disabled={busy} aria-expanded={moving} onClick={() => setMoving((open) => !open)}>
              {moving ? 'Close move' : 'Move'}
            </Button>
          )}
        </BookingActions>
      )}
      {moving && canMove(booking) && <MoveBookingForm salonId={salonId} booking={booking} onMoved={onMoved} />}
    </Dialog>
  );
}
