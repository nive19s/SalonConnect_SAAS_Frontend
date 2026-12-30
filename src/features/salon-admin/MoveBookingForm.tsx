import { useCallback, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { bookingsApi } from '@/api/bookings.api';
import { userMessage } from '@/api/errors';
import type { BookingRecord } from '@/api/types';
import Button from '@/components/ui/Button';
import { Notice, SelectField } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import { AvailabilitySlotPicker } from '@/features/booking/components/AvailabilitySlotPicker';
import { todayInZone } from '@/lib/dates';
import { useBranchTeam } from './useBranchTeam';

/** Another person or time for a booking. The branch and service stay the same. */
export default function MoveBookingForm({ salonId, booking, without, suggestOther = false, disabled = false, hint, onMoved }: {
  salonId: string;
  booking: BookingRecord;
  /** The account id of someone who can't take it. */
  without?: string;
  /** Start with someone other than the person who has it now. */
  suggestOther?: boolean;
  disabled?: boolean;
  hint?: string;
  onMoved: (booking: BookingRecord) => void;
}) {
  const queryClient = useQueryClient();
  const [chosenPerson, setChosenPerson] = useState<string | null>(null);
  const [startsAt, setStartsAt] = useState<string | null>(null);

  const day = Temporal.Instant.from(booking.startsAt).toZonedDateTimeISO(booking.branchTimezone).toPlainDate().toString();
  const today = todayInZone(booking.branchTimezone);
  const firstDay = day < today ? today : day;

  const team = useBranchTeam(salonId, booking.branchId, firstDay);
  const people = team.people.filter((person) => person.services.includes(booking.serviceId) && person.staffUserId !== without);
  const suggested = people.find((person) => (person.staffUserId === booking.staffUserId) !== suggestOther) ?? people[0];
  const personId = chosenPerson ?? suggested?.staffUserId;

  const loadTimes = useCallback(
    (date: string) => bookingsApi.getFreeTimes(salonId, booking.id, date, personId),
    [salonId, booking.id, personId],
  );
  const move = useMutation({
    mutationFn: (command: { staffUserId: string; startsAt: string }) => bookingsApi.reschedule(salonId, booking.id, {
      branchId: booking.branchId,
      serviceId: booking.serviceId,
      ...command,
    }),
    onSuccess: onMoved,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['salon-bookings', salonId] }),
  });

  if (team.isLoading) return <Spinner label="Loading who can do this" />;
  if (team.isError) return <Notice>We could not load who can do this. Please try again.</Notice>;
  if (!personId) return <p className="text-sm">Nobody {without ? 'else ' : ''}does {booking.serviceName} here. Keep it or cancel it instead.</p>;

  return (
    <div className="space-y-4 border border-line p-4">
      <SelectField
        label="With"
        name={`move-person-${booking.id}`}
        value={personId}
        disabled={disabled || move.isPending}
        onChange={(event) => {
          setChosenPerson(event.target.value);
          setStartsAt(null);
        }}
      >
        {people.map((person) => <option key={person.staffUserId} value={person.staffUserId}>{person.name}</option>)}
      </SelectField>
      <AvailabilitySlotPicker
        salonSlug={booking.salonSlug}
        branchId={booking.branchId}
        serviceId={booking.serviceId}
        staffUserId={personId}
        initialDate={firstDay}
        loadTimes={loadTimes}
        value={startsAt}
        onChange={setStartsAt}
        disabled={disabled || move.isPending}
        label="New date and time"
        hint={hint}
      />
      {move.isError && <Notice>{userMessage(move.error, 'We could not move this booking.')}</Notice>}
      <Button
        disabled={disabled || !startsAt || move.isPending}
        onClick={() => startsAt && move.mutate({ staffUserId: personId, startsAt })}
      >
        {move.isPending ? 'Moving…' : 'Move booking'}
      </Button>
    </div>
  );
}
