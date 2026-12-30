import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { bookingsApi } from '@/api/bookings.api';
import { userMessage } from '@/api/errors';
import { salonApi } from '@/api/salon.api';
import type { BookingRecord, CalendarBooking } from '@/api/types';
import Button from '@/components/ui/Button';
import Dialog from '@/components/ui/Dialog';
import { Notice, SelectField } from '@/components/ui/Form';
import { Close } from '@/components/ui/Icons';
import Spinner from '@/components/ui/Spinner';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useUrlFilters } from '@/hooks/useUrlFilters';
import { formatMoment } from '@/lib/bookingRules';
import { cn } from '@/lib/cn';
import { relativeDayLabel, todayInZone } from '@/lib/dates';
import { formatDay, formatDayWithYear, formatDuration, formatPrice } from '@/lib/format';
import { useActiveSalon } from '../ActiveSalon';
import { useBookingAction } from '../BookingActions';
import WalkInForm, { type WalkInStart } from '../WalkInForm';
import BookingDialog from './BookingDialog';
import CalendarGrid from './CalendarGrid';
import { buildColumn, clock, instantAt, type Column } from './calendarModel';
import type { DropTarget } from './useVisitDrag';

const REFRESH_MS = 60_000;

function parseDay(value: string): string | null {
  try {
    return Temporal.PlainDate.from(value).toString();
  } catch {
    return null;
  }
}

/** The current time, moved on every half minute. */
function useNow(): string {
  const [now, setNow] = useState(() => Temporal.Now.instant().toString());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Temporal.Now.instant().toString()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

const tellThem = ({ booking, reachableByEmail }: CalendarBooking) =>
  (reachableByEmail
    ? `${booking.customerName} gets an email about it.`
    : `There is no email address, so call ${booking.customerPhone} to tell them.`);

/** What changed besides the time: a moved booking takes the service's current length and price. */
function sideEffects(before: BookingRecord, after: BookingRecord): string {
  return [
    before.durationMinutes !== after.durationMinutes && ` It now takes ${formatDuration(after.durationMinutes)}.`,
    before.price !== after.price && ` The price is now ${formatPrice(after.price, after.currencyCode)}.`,
  ].filter(Boolean).join('');
}

export default function CalendarPage() {
  useDocumentTitle('Calendar');
  const { membership, salon, can, salonPath } = useActiveSalon();
  const salonId = membership.salonBusinessId;
  const queryClient = useQueryClient();
  const filters = useUrlFilters();
  const now = useNow();
  const [openId, setOpenId] = useState<string | null>(null);
  const [walkIn, setWalkIn] = useState<WalkInStart | null>(null);
  const [move, setMove] = useState<DropTarget | null>(null);
  const [message, setMessage] = useState<{ tone: 'error' | 'info'; text: string } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const branchesQuery = useQuery({ queryKey: ['branches', salonId], queryFn: () => salonApi.listBranches(salonId) });
  const branches = (branchesQuery.data ?? []).filter(({ id, status }) =>
    status === 'ACTIVE' && (membership.branchIds.length === 0 || membership.branchIds.includes(id)));
  const branch = branches.find(({ id }) => id === filters.get('branch')) ?? branches[0];
  const branchId = branch?.id ?? '';

  const today = todayInZone(branch?.timezone);
  const date = parseDay(filters.get('date')) ?? today;
  const week = filters.get('view') === 'week';
  const day = Temporal.PlainDate.from(date);
  const from = week ? day.subtract({ days: day.dayOfWeek - 1 }).toString() : date;
  const to = week ? Temporal.PlainDate.from(from).add({ days: 6 }).toString() : date;

  const query = useQuery({
    queryKey: ['salon-bookings', salonId, 'calendar', branchId, from, to],
    queryFn: () => bookingsApi.getCalendar(salonId, branchId, from, to),
    enabled: !!branchId,
    staleTime: 0,
    refetchInterval: REFRESH_MS,
  });
  const calendar = query.data;
  const person = calendar?.people.find(({ staffUserId }) => staffUserId === filters.get('person')) ?? calendar?.people[0];
  const columns = useMemo(() => {
    if (!calendar || !person) return [];
    return week
      ? calendar.days.map((one) => buildColumn(calendar, one, person))
      : calendar.people.map((one) => buildColumn(calendar, calendar.days[0], one));
  }, [calendar, person, week]);

  const opened = calendar?.bookings.find(({ booking }) => booking.id === openId);
  const canChange = can('MANAGE_BOOKINGS');

  const say = (text: string) => setMessage({ tone: 'info', text });
  const goTo = (changes: Record<string, string | undefined>) => {
    setMessage(null);
    filters.set(changes);
  };
  const step = (direction: 1 | -1) =>
    goTo({ date: day.add({ days: direction * (week ? 7 : 1) }).toString() });

  const action = useBookingAction(salonId, {
    onDone: (booking) => {
      setActionError(null);
      if (booking.status !== 'CANCELLED' && booking.status !== 'REJECTED') return;
      setOpenId(null);
      say(`${booking.customerName}'s ${booking.status === 'REJECTED' ? 'request is rejected' : 'booking is cancelled'}, and the time is free again.`);
    },
    onFail: setActionError,
  });

  const moved = (before: CalendarBooking, after: BookingRecord) => {
    setOpenId(null);
    say(`Moved: ${after.customerName} is now booked on ${formatMoment(after.startsAt, after.branchTimezone)} with ${after.staffName}.${sideEffects(before.booking, after)} ${tellThem(before)}`);
  };
  const reschedule = useMutation({
    mutationFn: ({ visit, column, start }: DropTarget) => bookingsApi.reschedule(salonId, visit.item.booking.id, {
      branchId: visit.item.booking.branchId,
      serviceId: visit.item.booking.serviceId,
      staffUserId: column.person.staffUserId,
      startsAt: instantAt(column.day.date, start, visit.item.booking.branchTimezone),
    }),
    onSuccess: (after, { visit }) => moved(visit.item, after),
    onError: (error, { visit }) => setMessage({
      tone: 'error',
      text: `${visit.item.booking.customerName} was not moved. ${userMessage(error, 'Please try again.')}`,
    }),
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: ['salon-bookings', salonId] });
      setMove(null); // after the reload, so the booking doesn't jump back for a moment
    },
  });

  const open = (id: string) => {
    setMessage(null);
    setActionError(null);
    setOpenId(id);
  };
  const add = (column?: Column, minute?: number) => {
    setMessage(null);
    const startDate = column?.day.date ?? (date < today ? today : date);
    setWalkIn({
      branchId,
      date: startDate,
      staffUserId: column?.person.staffUserId ?? (week && person?.onTeam ? person.staffUserId : undefined),
      startsAt: column && minute !== undefined && calendar ? instantAt(startDate, minute, calendar.timezone) : undefined,
    });
  };

  const oneDay = calendar?.days[0];
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ash">Salon admin</p>
          <h1 className="font-display text-4xl">Calendar</h1>
        </div>
        {canChange && branch && <Button onClick={() => add()}>New walk-in</Button>}
      </header>

      {branchesQuery.isError && <Notice>{userMessage(branchesQuery.error, 'Could not load your branches.')}</Notice>}
      {branchesQuery.data && !branch && <Notice tone="info">There is no active branch to show yet.</Notice>}

      {branch && (
        <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
          <div className="flex items-center gap-2">
            <Button variant="outline" className="px-4" aria-label={week ? 'Previous week' : 'Previous day'} onClick={() => step(-1)}>‹</Button>
            <Button variant="outline" className="px-4" disabled={date === today} onClick={() => goTo({ date: undefined })}>Today</Button>
            <Button variant="outline" className="px-4" aria-label={week ? 'Next week' : 'Next day'} onClick={() => step(1)}>›</Button>
          </div>
          <label className="text-sm font-medium">
            Date
            <input
              type="date"
              className="field block w-40"
              value={date}
              onChange={(event) => { const picked = parseDay(event.target.value); if (picked) goTo({ date: picked }); }}
            />
          </label>
          <div role="group" aria-label="Show" className="flex">
            {(['day', 'week'] as const).map((view) => (
              <button
                key={view}
                type="button"
                aria-pressed={week === (view === 'week')}
                className={cn('h-11 border border-ink px-5 text-sm font-medium', view === 'week' && 'border-l-0', week === (view === 'week') ? 'bg-ink text-paper' : 'bg-paper')}
                onClick={() => goTo({ view: view === 'week' ? 'week' : undefined })}
              >
                {view === 'day' ? 'Day' : 'Week'}
              </button>
            ))}
          </div>
          {branches.length > 1 && (
            <div className="w-48">
              <SelectField label="Branch" value={branchId} onChange={(event) => goTo({ branch: event.target.value, person: undefined })}>
                {branches.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </SelectField>
            </div>
          )}
          {week && person && (
            <div className="w-48">
              <SelectField label="Person" value={person.staffUserId} onChange={(event) => goTo({ person: event.target.value })}>
                {calendar?.people.map(({ staffUserId, name }) => <option key={staffUserId} value={staffUserId}>{name}</option>)}
              </SelectField>
            </div>
          )}
        </div>
      )}

      {branch && (
        <h2 className="font-display text-2xl" aria-live="polite">
          {week ? `${formatDay(from)} – ${formatDayWithYear(to)}` : [relativeDayLabel(date, branch.timezone), formatDayWithYear(date)].filter(Boolean).join(', ')}
        </h2>
      )}
      {query.isLoading && <Spinner label="Loading calendar" />}
      {query.isError && <Notice>{userMessage(query.error, 'Could not load the calendar.')}{calendar && ' What you see may be out of date.'}</Notice>}
      {!week && oneDay && columns.length > 0 && (oneDay.special || oneDay.open.length === 0) && (
        <Notice tone="info">
          {oneDay.open.length === 0
            ? 'The salon is closed on this day'
            : `Different opening hours on this day: ${columns[0].open.map(({ start, end }) => `${clock(start)}–${clock(end)}`).join(' and ')}`}
          {oneDay.note ? ` (${oneDay.note}).` : '.'}
        </Notice>
      )}
      {calendar && calendar.people.length === 0 && (
        <Notice tone="info">
          Nobody works at this branch yet.{' '}
          {can('MANAGE_MEMBERS') && <Link className="underline underline-offset-4" to={salonPath('/salon/team')}>Invite your team</Link>}
        </Notice>
      )}

      {calendar && columns.length > 0 && (
        <>
          <CalendarGrid
            columns={columns}
            slotMinutes={calendar.slotIntervalMinutes}
            timeZone={calendar.timezone}
            now={now}
            canChange={canChange}
            proposed={move}
            header={(column) => (
              <ColumnHeader
                column={column}
                week={week}
                scheduleLink={can('MANAGE_STAFF_SCHEDULES') ? salonPath('/salon/schedule') : undefined}
                onSwitch={() => goTo(week
                  ? { view: undefined, date: column.day.date }
                  : { view: 'week', person: column.person.staffUserId })}
              />
            )}
            onOpen={({ booking }) => open(booking.id)}
            onAdd={add}
            onMove={(target) => { setMessage(null); setMove(target); }}
            onRefuse={({ visit }, reason) => setMessage({ tone: 'error', text: `${visit.item.booking.customerName} was not moved. ${reason}` })}
          />
          <p className="text-xs text-ash">
            {canChange && 'Click a free time to add a walk-in. Drag a booking to move it (on a touch screen, hold it first), or open it and choose Move. '}
            White is free; striped and grey can&apos;t be booked. A dashed booking needs your answer, a black one is in progress.
          </p>
        </>
      )}

      {/* Always in view: the reader may be anywhere on the calendar */}
      {message && (
        <div className="fixed inset-x-4 bottom-4 z-40 mx-auto flex max-w-xl items-start gap-2 border border-ink bg-paper py-1 pl-4 pr-1 shadow-lg">
          <p role={message.tone === 'error' ? 'alert' : 'status'} className="min-w-0 flex-1 break-words py-2.5 text-sm">{message.text}</p>
          <button type="button" aria-label="Dismiss message" className="grid size-11 shrink-0 place-items-center" onClick={() => setMessage(null)}><Close /></button>
        </div>
      )}

      {opened && (
        <BookingDialog
          item={opened}
          salonId={salonId}
          canChange={canChange}
          busy={action.isPending}
          error={actionError}
          onAction={(next, reason) => action.mutate({ booking: opened.booking, action: next, reason })}
          onMoved={(after) => moved(opened, after)}
          onClose={() => setOpenId(null)}
        />
      )}
      {walkIn && (
        <Dialog title="New walk-in" eyebrow={branch?.name} onClose={() => setWalkIn(null)}>
          <WalkInForm
            salonId={salonId}
            salonSlug={salon?.slug ?? ''}
            start={walkIn}
            onBooked={(booking) => {
              setWalkIn(null);
              say(`Booked: ${booking.customerName}, ${booking.serviceName} with ${booking.staffName}, ${formatMoment(booking.startsAt, booking.branchTimezone)} (${booking.reference}).`);
            }}
          />
        </Dialog>
      )}
      {move && (
        <Dialog title="Move this booking?" eyebrow={`${move.visit.item.booking.customerName}, ${move.visit.item.booking.serviceName}`} busy={reschedule.isPending} onClose={() => setMove(null)}>
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[4rem_1fr]">
            <dt className="text-ash">From</dt>
            <dd>{formatMoment(move.visit.item.booking.startsAt, move.visit.item.booking.branchTimezone)} with {move.visit.item.booking.staffName}</dd>
            <dt className="text-ash">To</dt>
            <dd className="font-medium">{formatDayWithYear(move.column.day.date)}, {clock(move.start)} with {move.column.person.name}</dd>
          </dl>
          <p className="text-sm">{tellThem(move.visit.item)}</p>
          <div className="flex flex-wrap gap-3">
            <Button disabled={reschedule.isPending} onClick={() => reschedule.mutate(move)}>{reschedule.isPending ? 'Moving…' : 'Move booking'}</Button>
            <Button variant="outline" disabled={reschedule.isPending} onClick={() => setMove(null)}>Leave it</Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function ColumnHeader({ column, week, scheduleLink, onSwitch }: {
  column: Column;
  week: boolean;
  scheduleLink?: string;
  onSwitch: () => void;
}) {
  const { person, day, open, working } = column;
  const name = week ? formatDay(day.date) : person.name;
  const state = !person.onTeam ? 'No longer works here'
    : !person.hoursSet ? 'No working hours set'
      : week && open.length === 0 ? `Closed${day.note ? `: ${day.note}` : ''}`
        : working.length === 0 ? 'Not working'
          : working.map(({ start, end }) => `${clock(start)}–${clock(end)}`).join(', ');
  return (
    <>
      <button type="button" className="block max-w-full truncate text-left text-sm font-medium underline-offset-4 hover:underline" title={week ? `Show ${name} for everyone` : `Show ${name}'s week`} onClick={onSwitch}>
        {name}
      </button>
      {!person.hoursSet && person.onTeam && scheduleLink && !week
        ? <Link className="block truncate text-xs text-ash underline underline-offset-2" to={scheduleLink}>{state}</Link>
        : <p className="text-xs text-ash">{state}</p>}
    </>
  );
}
