import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ApiError, isApiError, userMessage } from '@/api/errors';
import type { AffectedBooking, BookingDecisions } from '@/api/types';
import BookingClashDialog from './BookingClashDialog';

export interface BookingClash {
  /** Stays the same while one change is retried, so the choices made so far are kept. */
  id: string;
  /** What is being saved, e.g. "Opening hours". */
  change: string;
  affected: AffectedBooking[];
  message: string | null;
  saving: boolean;
  decide: (decisions: BookingDecisions) => void;
  abandon: () => void;
}

/**
 * For changes that can leave bookings without a place (hours, time off, closures, services). `guard` sends the
 * change. If the API answers BOOKINGS_AFFECTED, it asks what happens to each booking and sends the change again
 * with the answers. It fails with CHANGE_ABANDONED when the user goes back, so nothing was saved.
 *
 * Render `clashDialog` outside any form.
 */
export function useBookingClash(salonId: string) {
  const queryClient = useQueryClient();
  const [clash, setClash] = useState<BookingClash | null>(null);

  const guard = useCallback(async <T,>(
    change: string,
    send: (decisions?: BookingDecisions) => Promise<T>,
  ): Promise<T> => {
    const id = crypto.randomUUID();
    let affected: AffectedBooking[] = [];
    let decisions: BookingDecisions | undefined;
    try {
      for (;;) {
        let message: string | null = null;
        try {
          return await send(decisions);
        } catch (failure) {
          if (isApiError(failure) && failure.code === 'BOOKINGS_AFFECTED') {
            if (affected.length > 0) message = 'Not saved yet: some bookings still need a decision. This list is up to date.';
            affected = failure.affectedBookings;
          } else if (affected.length === 0) {
            throw failure;
          } else {
            message = userMessage(failure, 'We could not save this change. Please try again.');
          }
        }
        decisions = await new Promise<BookingDecisions>((resolve, reject) => {
          setClash({
            id,
            change,
            affected,
            message,
            saving: false,
            decide: resolve,
            abandon: () => reject(new ApiError(0, 'CHANGE_ABANDONED',
              `${change}: not saved. The bookings that no longer fit still need a decision.`)),
          });
        });
        setClash((current) => current && { ...current, saving: true });
      }
    } finally {
      if (affected.length > 0) {
        setClash(null);
        void queryClient.invalidateQueries({ queryKey: ['salon-bookings', salonId] });
      }
    }
  }, [queryClient, salonId]);

  return {
    guard,
    clashDialog: clash && <BookingClashDialog key={clash.id} salonId={salonId} clash={clash} />,
  };
}
