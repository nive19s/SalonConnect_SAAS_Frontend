import { useState } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingsApi } from '@/api/bookings.api';
import { isApiError, userMessage } from '@/api/errors';
import { staffScheduleApi } from '@/api/staff-schedule.api';
import type { BookingRecord, PageResponse, StaffTimeOff, TeamStaffWorkingHours } from '@/api/types';
import Button from '@/components/ui/Button';
import { Notice, SelectField, TextField } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import { maxAvailabilityDate, todayInZone } from '@/lib/dates';
import { formatBookingDate, formatSlotTime } from '@/lib/format';
import { covers, formatPeriod, toPeriod, validateTimeOff, type Period, type TimeOffDraft } from '@/lib/timeOff';

const DAYS_SHOWN_AHEAD = 2 * 366;

interface Person {
  staffId: string;
  userId: string;
  name: string;
  editable: boolean;
}

interface Props {
  salonId: string;
  /** Days and times are entered and shown on this branch's clock. */
  timeZone: string;
  team: TeamStaffWorkingHours[];
  /** Nothing is loaded until the tab is opened. */
  active: boolean;
}

const nameOf = (member: TeamStaffWorkingHours) => member.fullName?.trim() || 'Staff member';

export default function TimeOffPanel({ salonId, timeZone, team, active }: Props) {
  const queryClient = useQueryClient();
  const today = todayInZone(timeZone);
  const [chosenStaffId, setChosenStaffId] = useState('');
  const [firstDay, setFirstDay] = useState(today);
  const [lastDay, setLastDay] = useState(today);
  const [partOfDay, setPartOfDay] = useState(false);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [clash, setClash] = useState<{ name: string; bookings: PageResponse<BookingRecord> } | null>(null);

  const profilesQuery = useQuery({
    queryKey: ['staff-profiles', salonId],
    queryFn: () => staffScheduleApi.listActiveProfiles(salonId),
    enabled: active,
  });
  const profileIds = new Map((profilesQuery.data ?? []).map((profile) => [profile.userId, profile.id]));
  const people: Person[] = team.flatMap((member) => {
    const staffId = profileIds.get(member.staffUserId);
    return staffId ? [{ staffId, userId: member.staffUserId, name: nameOf(member), editable: member.editable }] : [];
  });
  const editable = people.filter((person) => person.editable);
  const locked = team.filter((member) => !member.editable);
  // Someone only gets a profile, and can only be booked, once their working hours are saved.
  const withoutHours = team.filter((member) => member.editable && !profileIds.has(member.staffUserId));

  const timeOff = useQueries({
    queries: people.map(({ staffId }) => ({
      queryKey: ['staff-time-off', salonId, staffId],
      queryFn: () => {
        const now = Temporal.Now.instant();
        return staffScheduleApi.listTimeOff(
          salonId, staffId, now.toString(), now.add({ hours: 24 * DAYS_SHOWN_AHEAD }).toString(),
        );
      },
      enabled: active,
    })),
    combine: (results) => ({
      loading: results.some((result) => result.isLoading),
      failed: results.some((result) => result.isError),
      byPerson: results.map((result) => result.data ?? []),
    }),
  });
  const entries = people
    .flatMap((person, index) => (timeOff.byPerson[index] ?? []).map((entry) => ({ person, entry })))
    .sort((a, b) => Temporal.Instant.compare(a.entry.startsAt, b.entry.startsAt)
      || a.person.name.localeCompare(b.person.name));

  const person = editable.find(({ staffId }) => staffId === chosenStaffId)
    ?? (editable.length === 1 ? editable[0] : undefined);

  const clearMessages = () => {
    setError(null);
    setNotice(null);
    setClash(null);
  };

  const add = useMutation({
    mutationFn: ({ person: who, period, reason: why }: { person: Person; period: Period; reason: string }) =>
      staffScheduleApi.addTimeOff(salonId, who.staffId, { ...period, reason: why.trim() || undefined }),
    onSuccess: (saved, { person: who }) => {
      setNotice(`Saved: ${who.name} is off ${formatPeriod(saved, timeZone)}. Customers can't book them then.`);
      setReason('');
    },
    onError: async (failure, { person: who, period }) => {
      setError(userMessage(failure, 'We could not save this time off.'));
      if (!isApiError(failure) || failure.code !== 'BUSINESS_RULE_VIOLATION') return;
      // Visits that are already over don't stand in the way, so don't list them.
      const now = Temporal.Now.instant();
      const from = Temporal.Instant.compare(period.startsAt, now) > 0 ? period.startsAt : now.toString();
      const bookings = await bookingsApi
        .affected(salonId, { staffUserId: who.userId, from, to: period.endsAt, size: 20 })
        .catch(() => null);
      if (bookings?.totalItems) {
        setError(null);
        setClash({ name: who.name, bookings });
      }
    },
    onSettled: (_saved, _failure, { person: who }) =>
      queryClient.invalidateQueries({ queryKey: ['staff-time-off', salonId, who.staffId] }),
  });

  const remove = useMutation({
    mutationFn: ({ person: who, entry }: { person: Person; entry: StaffTimeOff }) =>
      staffScheduleApi.deleteTimeOff(salonId, who.staffId, entry.id),
    onSuccess: (_result, { person: who, entry }) =>
      setNotice(`Removed: ${who.name} can be booked again ${formatPeriod(entry, timeZone)}.`),
    onError: (failure) => setError(userMessage(failure, 'We could not remove this time off.')),
    onSettled: (_result, _failure, { person: who }) =>
      queryClient.invalidateQueries({ queryKey: ['staff-time-off', salonId, who.staffId] }),
  });

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    clearMessages();
    if (!person) {
      setError('Choose who is off.');
      return;
    }
    const draft: TimeOffDraft = { firstDay, lastDay, hours: partOfDay ? { start, end } : null };
    const problem = validateTimeOff(draft, timeZone);
    if (problem) {
      setError(problem);
      return;
    }
    const period = toPeriod(draft, timeZone);
    const existing = entries.find((other) => other.person.staffId === person.staffId && covers(other.entry, period));
    if (existing) {
      setError(`${person.name} is already off then (${formatPeriod(existing.entry, timeZone)}).`);
      return;
    }
    add.mutate({ person, period, reason });
  };

  if (team.length === 0) {
    return <Notice tone="info">No active Staff members have access to this branch.</Notice>;
  }
  if (profilesQuery.isError || timeOff.failed) {
    return <Notice>We could not load time off. Please try again.</Notice>;
  }
  if (!profilesQuery.data || timeOff.loading) return <Spinner label="Loading time off" />;

  const busy = add.isPending || remove.isPending;

  return (
    <section aria-labelledby="time-off-heading" className="space-y-6 bg-paper p-5">
      <div>
        <h2 id="time-off-heading" className="font-display text-2xl">Time off</h2>
        <p className="mt-1 text-sm text-ash">
          Block sick days, holidays and training. Nobody can be booked while they are off, at any branch they work at.
        </p>
      </div>

      {error && <Notice>{error}</Notice>}
      {notice && <Notice tone="info">{notice}</Notice>}
      {clash && (
        <Notice>
          <p className="font-medium">
            Not saved: {clash.name} has {clash.bookings.totalItems === 1 ? 'a booking' : `${clash.bookings.totalItems} bookings`} in that time.
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {clash.bookings.items.map((booking) => (
              <li key={booking.id}>
                {formatBookingDate(booking.startsAt, booking.branchTimezone)}, {formatSlotTime(booking.startsAt, booking.branchTimezone)}
                {' · '}{booking.serviceName} for {booking.customerName} ({booking.reference})
              </li>
            ))}
          </ul>
          {clash.bookings.totalItems > clash.bookings.items.length && (
            <p className="mt-1">and {clash.bookings.totalItems - clash.bookings.items.length} more</p>
          )}
          <p className="mt-3">Move or cancel {clash.bookings.totalItems === 1 ? 'it' : 'them'} first, then save the time off again.</p>
          <Button to="/salon/appointments" target="_blank" variant="outline" className="mt-3">
            Open Appointments in a new tab
          </Button>
        </Notice>
      )}

      {editable.length > 0 && (
        <form onSubmit={submit} aria-label="Add time off">
          <fieldset disabled={busy} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label="Who is off?"
                name="timeOffStaff"
                required
                value={person?.staffId ?? ''}
                onChange={(event) => setChosenStaffId(event.target.value)}
              >
                {editable.length > 1 && <option value="">Choose a person</option>}
                {editable.map(({ staffId, name }) => <option key={staffId} value={staffId}>{name}</option>)}
              </SelectField>
              <TextField
                label="Reason (optional)"
                name="timeOffReason"
                maxLength={200}
                placeholder="e.g. Holiday"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                hint="Only they and those who manage all their branches can see this."
              />
            </div>

            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={partOfDay} onChange={(event) => setPartOfDay(event.target.checked)} />
              Only part of one day
            </label>

            <div className={partOfDay ? 'grid gap-4 sm:grid-cols-3' : 'grid gap-4 sm:grid-cols-2'}>
              <TextField
                label={partOfDay ? 'Day' : 'First day off'}
                name="timeOffFirstDay"
                type="date"
                required
                min={today}
                max={maxAvailabilityDate(timeZone)}
                value={firstDay}
                onChange={(event) => {
                  setFirstDay(event.target.value);
                  if (lastDay < event.target.value) setLastDay(event.target.value);
                }}
              />
              {partOfDay ? (
                <>
                  <TextField label="From" name="timeOffStart" type="time" required value={start} onChange={(event) => setStart(event.target.value)} />
                  <TextField label="Until" name="timeOffEnd" type="time" required value={end} onChange={(event) => setEnd(event.target.value)} />
                </>
              ) : (
                <TextField
                  label="Last day off"
                  name="timeOffLastDay"
                  type="date"
                  required
                  min={firstDay || today}
                  value={lastDay}
                  onChange={(event) => setLastDay(event.target.value)}
                />
              )}
            </div>

            <Button type="submit">{add.isPending ? 'Saving…' : 'Add time off'}</Button>
          </fieldset>
        </form>
      )}

      {locked.length > 0 && (
        <p className="text-sm text-ash">
          {locked.map(nameOf).join(', ')}: also works at branches you don&apos;t manage, so an owner must change their time off.
        </p>
      )}
      {withoutHours.length > 0 && (
        <p className="text-sm text-ash">
          {withoutHours.map(nameOf).join(', ')}: set their working hours first. Until then they can&apos;t be booked.
        </p>
      )}

      <div>
        <h3 className="text-sm font-medium">Now and coming up</h3>
        {entries.length === 0 ? (
          <p className="mt-2 text-sm text-ash">Nobody has time off planned.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line border-t border-line">
            {entries.map(({ person: who, entry }) => (
              <li key={entry.id} className="flex flex-wrap items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="font-medium">
                    {who.name}
                    {Temporal.Instant.compare(entry.startsAt, Temporal.Now.instant()) <= 0 && (
                      <span className="ml-2 border border-line px-2 py-0.5 text-xs font-normal">Off now</span>
                    )}
                  </p>
                  <p className="text-sm">{formatPeriod(entry, timeZone)}</p>
                  {entry.reason && <p className="break-words text-sm text-ash">{entry.reason}</p>}
                </div>
                {who.editable && (
                  <Button
                    variant="outline"
                    disabled={busy}
                    aria-label={`Remove ${who.name}'s time off, ${formatPeriod(entry, timeZone)}`}
                    onClick={() => {
                      if (!window.confirm(`Remove this time off? Customers will be able to book ${who.name} again.`)) return;
                      clearMessages();
                      remove.mutate({ person: who, entry });
                    }}
                  >
                    Remove
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
