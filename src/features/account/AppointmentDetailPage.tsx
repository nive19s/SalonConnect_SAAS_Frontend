import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingsApi } from '@/api/bookings.api';
import { userMessage } from '@/api/errors';
import type { BookingStatus } from '@/api/types';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { formatBookingDate, formatDuration, formatPrice, formatSlotTime } from '@/lib/format';
import Button from '@/components/ui/Button';
import { Notice } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import { AvailabilitySlotPicker } from '@/features/booking/components/AvailabilitySlotPicker';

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

export default function AppointmentDetailPage() {
  useDocumentTitle('Appointment');
  const { bookingId = '' } = useParams();
  const queryClient = useQueryClient();
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);
  const [showReschedule, setShowReschedule] = useState(false);
  const [rescheduleStartsAt, setRescheduleStartsAt] = useState<string | null>(null);

  const { data: a, isLoading, isError } = useQuery({
    queryKey: ['my-booking', bookingId],
    queryFn: () => bookingsApi.getMine(bookingId),
    enabled: !!bookingId,
  });

  const cancel = useMutation({
    mutationFn: () => bookingsApi.cancelMine(bookingId),
    onSuccess: async () => {
      setCancelError(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-booking', bookingId] }),
        queryClient.invalidateQueries({ queryKey: ['my-bookings'] }),
        queryClient.invalidateQueries({ queryKey: ['marketplace', 'availability'] }),
      ]);
    },
    onError: (reason) => setCancelError(userMessage(reason, 'We could not cancel this appointment.')),
  });

  const reschedule = useMutation({
    mutationFn: () => bookingsApi.rescheduleMine(bookingId, {
      staffUserId: undefined,
      startsAt: rescheduleStartsAt!,
    }),
    onSuccess: async () => {
      setRescheduleError(null);
      setShowReschedule(false);
      setRescheduleStartsAt(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-booking', bookingId] }),
        queryClient.invalidateQueries({ queryKey: ['my-bookings'] }),
        queryClient.invalidateQueries({ queryKey: ['marketplace', 'availability'] }),
      ]);
    },
    onError: (reason) => setRescheduleError(userMessage(reason, 'We could not reschedule this appointment.')),
  });

  if (isLoading) return <Spinner label="Loading appointment" />;
  if (isError || !a) {
    return (
      <div>
        <p className="text-ash">We could not find that appointment.</p>
        <Button to="/account/appointments" className="mt-6">Back to appointments</Button>
      </div>
    );
  }

  const dateLabel = formatBookingDate(a.startsAt, a.branchTimezone);
  const timeLabel = formatSlotTime(a.startsAt, a.branchTimezone);
  const canCancel = (a.status === 'CONFIRMED' || a.status === 'PENDING')
    && Temporal.Instant.compare(Temporal.Instant.from(a.startsAt), Temporal.Now.instant()) > 0;
  const canReschedule = (a.status === 'CONFIRMED' || a.status === 'PENDING')
    && Temporal.Instant.compare(Temporal.Instant.from(a.startsAt), Temporal.Now.instant()) > 0;

  const rows: [string, string][] = [
    ['Reference', a.reference],
    ['Status', statusLabel(a.status)],
    ['Salon', `${a.salonName} — ${a.branchName}`],
    ['Service', `${a.serviceName} (${formatDuration(a.durationMinutes)})`],
    ['Stylist', a.staffName],
    ['When', `${dateLabel}, ${timeLabel} (${a.branchTimezone})`],
    ['Payment', `${formatPrice(a.price, a.currencyCode)} · Pay at the salon`],
    ['Customer', `${a.customerName} · ${a.customerPhone}`],
    ...(a.notes ? [['Additional note', a.notes] as [string, string]] : []),
  ];

  return (
    <div className="max-w-2xl space-y-8">
      <Link to="/account/appointments" className="link-underline text-sm">Back to appointments</Link>
      <h2 className="font-display text-4xl">{a.serviceName}</h2>
      {cancelError && <Notice>{cancelError}</Notice>}

      <dl className="divide-y divide-line border-y border-line">
        {rows.map(([k, v]) => (
          <div key={k} className="grid gap-1 py-4 sm:grid-cols-[10rem_1fr]">
            <dt className="text-sm text-ash">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap gap-3">
        <Button to={`/salons/${a.salonSlug}/book?branch=${encodeURIComponent(a.branchId)}&service=${encodeURIComponent(a.serviceId)}`}>
          Book again
        </Button>
        {canCancel && (
          <Button
            variant="outline"
            disabled={cancel.isPending}
            onClick={() => {
              if (window.confirm('Cancel this appointment?')) cancel.mutate();
            }}
          >
            {cancel.isPending ? 'Cancelling…' : 'Cancel appointment'}
          </Button>
        )}
        {canReschedule && (
          <Button
            variant="outline"
            disabled={reschedule.isPending || showReschedule}
            onClick={() => setShowReschedule(true)}
          >
            {reschedule.isPending ? 'Rescheduling…' : 'Reschedule appointment'}
          </Button>
        )}
      </div>

      {showReschedule && (
        <section className="border-t border-line pt-6 space-y-4" aria-labelledby="reschedule-heading">
          <h3 id="reschedule-heading" className="font-display text-2xl">Reschedule appointment</h3>
          {rescheduleError && <Notice>{rescheduleError}</Notice>}
          <p className="text-sm text-ash">Keep the same salon, branch and service. Pick a new available time slot.</p>
          <AvailabilitySlotPicker
            salonSlug={a.salonSlug}
            branchId={a.branchId}
            serviceId={a.serviceId}
            staffUserId={a.staffUserId || undefined}
            value={rescheduleStartsAt ?? a.startsAt}
            onChange={setRescheduleStartsAt}
            disabled={reschedule.isPending}
            label="Choose new date & time"
          />
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={() => setShowReschedule(false)}>Cancel</Button>
            <Button
              disabled={reschedule.isPending || !rescheduleStartsAt}
              onClick={() => {
                if (window.confirm('Reschedule this appointment to the selected time?')) reschedule.mutate();
              }}
            >
              {reschedule.isPending ? 'Rescheduling…' : 'Confirm reschedule'}
            </Button>
          </div>
        </section>
      )}

      {a.history.length > 0 && (
        <section aria-labelledby="status-history-heading" className="space-y-3 pt-4">
          <h3 id="status-history-heading" className="font-display text-2xl">Status history</h3>
          <ul className="divide-y divide-line border-y border-line text-sm">
            {a.history.map((entry, idx) => (
              <li key={`${entry.changedAt}-${idx}`} className="flex flex-wrap justify-between gap-2 py-3">
                <span>
                  <strong>{statusLabel(entry.toStatus)}</strong>
                  {entry.reason && <span className="text-ash"> — {entry.reason}</span>}
                </span>
                <span className="text-ash">{new Date(entry.changedAt).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
