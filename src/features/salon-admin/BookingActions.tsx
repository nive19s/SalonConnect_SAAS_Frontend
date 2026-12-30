import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { bookingsApi, type SalonBookingAction } from '@/api/bookings.api';
import { isApiError, userMessage } from '@/api/errors';
import type { BookingRecord } from '@/api/types';
import Button from '@/components/ui/Button';
import { TextField } from '@/components/ui/Form';

/** What the front desk can do next, in this order. Mirrors BookingStatus.java. */
const ACTIONS: { action: SalonBookingAction; label: string; from: BookingRecord['status'][] }[] = [
  { action: 'confirm', label: 'Confirm', from: ['PENDING'] },
  { action: 'check-in', label: 'Check in', from: ['CONFIRMED'] },
  { action: 'start', label: 'Start', from: ['CHECKED_IN'] },
  { action: 'complete', label: 'Complete', from: ['IN_PROGRESS'] },
  { action: 'no-show', label: 'No show', from: ['CONFIRMED'] },
  { action: 'reject', label: 'Reject', from: ['PENDING'] },
  { action: 'cancel', label: 'Cancel', from: ['CONFIRMED', 'CHECKED_IN'] },
];

function allowed(booking: BookingRecord) {
  const started = Temporal.Instant.compare(booking.startsAt, Temporal.Now.instant()) <= 0;
  return ACTIONS.filter(({ action, from }) =>
    // A no-show can't be undone, so it waits until the visit should have started
    from.includes(booking.status) && (action !== 'no-show' || started));
}

/** Changes a booking's status and refreshes every list of bookings, also when someone else was first. */
export function useBookingAction(salonId: string, { onDone, onFail }: {
  onDone: (booking: BookingRecord) => void;
  onFail: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ booking, action, reason }: { booking: BookingRecord; action: SalonBookingAction; reason?: string }) =>
      bookingsApi.action(salonId, booking.id, action, reason),
    onSuccess: onDone,
    onError: (error) => onFail(isApiError(error) && (error.code === 'INVALID_STATE_TRANSITION' || error.code === 'CONCURRENT_MODIFICATION')
      ? 'Someone else already handled this booking, or its time to answer has passed. What you see is up to date now.'
      : userMessage(error, 'Could not update this booking.')),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['salon-bookings', salonId] }),
  });
}

export default function BookingActions({ booking, busy, onAction, children }: {
  booking: BookingRecord;
  busy: boolean;
  onAction: (action: SalonBookingAction, reason?: string) => void;
  /** More buttons in the same row. */
  children?: React.ReactNode;
}) {
  // Rejecting and cancelling can't be undone and the customer hears about it, so they take a second step.
  const [ending, setEnding] = useState<'reject' | 'cancel' | null>(null);
  const [reason, setReason] = useState('');
  const actions = allowed(booking);

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {actions.map(({ action, label }) => (
          <Button
            key={action}
            variant={action === 'cancel' || action === 'reject' || action === 'no-show' ? 'outline' : 'primary'}
            className="px-3 py-2 text-sm"
            disabled={busy}
            onClick={() => (action === 'reject' || action === 'cancel' ? setEnding(action) : onAction(action))}
          >
            {label}
          </Button>
        ))}
        {children}
      </div>
      {ending && actions.some(({ action }) => action === ending) && (
        <form
          className="space-y-3 border-t border-line pt-3"
          onSubmit={(event) => {
            event.preventDefault();
            onAction(ending, reason.trim() || undefined);
            setEnding(null);
          }}
        >
          <TextField label={`Reason for ${booking.customerName} (optional)`} value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" className="px-3 py-2 text-sm" disabled={busy}>{ending === 'reject' ? 'Reject request' : 'Cancel booking'}</Button>
            <Button variant="outline" className="px-3 py-2 text-sm" onClick={() => setEnding(null)}>Go back</Button>
          </div>
        </form>
      )}
    </>
  );
}
