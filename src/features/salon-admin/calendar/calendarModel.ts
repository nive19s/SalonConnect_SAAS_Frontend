import type { BookingRecord, CalendarBooking, CalendarDay, CalendarPerson, CalendarTime, SalonCalendar } from '@/api/types';

const DAY = 24 * 60;

/** Minutes since midnight at the branch, end not included. */
export interface Span {
  start: number;
  end: number;
}

export interface Visit extends Span {
  item: CalendarBooking;
  /** The visit plus the gaps around it; null once it is over. */
  held: Span | null;
  /** Visits at the same time are shown side by side. That only happens when one of them is over. */
  lane: number;
  lanes: number;
}

/** One person on one day. */
export interface Column {
  key: string;
  day: CalendarDay;
  person: CalendarPerson;
  open: Span[];
  working: Span[];
  /** Open and working: where customers can book, apart from what is taken. */
  bookable: Span[];
  breaks: Span[];
  away: (Span & { why: 'timeOff' | 'elsewhere' })[];
  visits: Visit[];
}

/** Can be negative or more than a day, when the instant is on another date. */
export function minuteOn(date: string, instant: string, timeZone: string): number {
  const local = Temporal.Instant.from(instant).toZonedDateTimeISO(timeZone);
  const days = Temporal.PlainDate.from(date).until(local.toPlainDate(), { largestUnit: 'day' }).days;
  return days * DAY + local.hour * 60 + local.minute;
}

export const instantAt = (date: string, minute: number, timeZone: string): string =>
  Temporal.PlainDate.from(date)
    .toZonedDateTime({ timeZone, plainTime: Temporal.PlainTime.from({ hour: Math.floor(minute / 60), minute: minute % 60 }) })
    .toInstant()
    .toString();

export const clock = (minute: number): string =>
  `${String(Math.floor(minute / 60) % 24).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;
const contains = (outer: Span, inner: Span) => outer.start <= inner.start && inner.end <= outer.end;

function spansOn(date: string, times: CalendarTime[], timeZone: string): Span[] {
  return times
    .map(({ startsAt, endsAt }) => ({
      start: Math.max(minuteOn(date, startsAt, timeZone), 0),
      end: Math.min(minuteOn(date, endsAt, timeZone), DAY),
    }))
    .filter(({ start, end }) => end > start);
}

/** Puts visits that overlap next to each other. */
function placeSideBySide(visits: Omit<Visit, 'lane' | 'lanes'>[]): Visit[] {
  const placed: Visit[] = [];
  let group: Visit[] = [];
  let groupEnd = -1;
  const closeGroup = () => {
    const lanes = Math.max(0, ...group.map(({ lane }) => lane)) + 1;
    group.forEach((visit) => { visit.lanes = lanes; });
    group = [];
  };
  for (const visit of [...visits].sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (visit.start >= groupEnd) closeGroup();
    const taken = new Set(group.filter((other) => overlaps(other, visit)).map(({ lane }) => lane));
    let lane = 0;
    while (taken.has(lane)) lane += 1;
    const next = { ...visit, lane, lanes: 1 };
    group.push(next);
    placed.push(next);
    groupEnd = Math.max(groupEnd, visit.end);
  }
  closeGroup();
  return placed;
}

export function buildColumn(calendar: SalonCalendar, day: CalendarDay, person: CalendarPerson): Column {
  const { timezone } = calendar;
  const on = (times: CalendarTime[]) => spansOn(day.date, times, timezone);
  const open = on(day.open);
  const working = on(person.working);
  const visits = calendar.bookings
    .filter(({ booking }) => booking.staffUserId === person.staffUserId)
    .flatMap((item) => {
      const start = minuteOn(day.date, item.booking.startsAt, timezone);
      if (start < 0 || start >= DAY) return [];
      return [{
        item,
        start,
        end: Math.min(minuteOn(day.date, item.booking.endsAt, timezone), DAY),
        held: item.held && (on([item.held])[0] ?? null),
      }];
    });
  return {
    key: `${person.staffUserId}|${day.date}`,
    day,
    person,
    open,
    working,
    bookable: open.flatMap((a) => working
      .filter((b) => overlaps(a, b))
      .map((b) => ({ start: Math.max(a.start, b.start), end: Math.min(a.end, b.end) }))),
    breaks: working.slice(1).map((next, index) => ({ start: working[index].end, end: next.start })),
    away: [
      ...on(person.timeOff).map((span) => ({ ...span, why: 'timeOff' as const })),
      ...on(person.elsewhere).map((span) => ({ ...span, why: 'elsewhere' as const })),
    ],
    visits: placeSideBySide(visits),
  };
}

/** The hours to show, whole hours, so that nothing falls outside. */
export function hoursToShow(columns: Column[]): Span {
  const all = columns.flatMap(({ open, working, visits }) => [
    ...open, ...working, ...visits, ...visits.flatMap(({ held }) => (held ? [held] : [])),
  ]);
  if (all.length === 0) return { start: 9 * 60, end: 18 * 60 };
  return {
    start: Math.floor(Math.min(...all.map(({ start }) => start)) / 60) * 60,
    end: Math.ceil(Math.max(...all.map(({ end }) => end)) / 60) * 60,
  };
}

/** Whether a walk-in could start here. How long it can take depends on the service. */
export function isFree(column: Column, minute: number, now: number): boolean {
  const start = { start: minute, end: minute + 1 };
  return minute >= now
    && column.bookable.some((span) => contains(span, start))
    && !column.away.some((span) => overlaps(span, start))
    && !column.visits.some(({ held }) => held && overlaps(held, start));
}

export const canMove = ({ status }: BookingRecord): boolean => status === 'PENDING' || status === 'CONFIRMED';

/**
 * Why a booking can't go somewhere, in words for the front desk, or null. The same rules as the server, which decides
 * in the end: someone else may just have taken the time.
 */
export function whyNot(column: Column, { item, start: from, end: until, held }: Visit, start: number, now: number): string | null {
  const { booking } = item;
  const { name } = column.person;
  const visit = { start, end: start + booking.durationMinutes };
  const taken = held
    ? { start: visit.start - (from - held.start), end: visit.end + (held.end - until) }
    : visit;
  if (start < now) return 'That time has passed.';
  if (!column.person.onTeam) return `${name} no longer works at this branch.`;
  if (!column.person.services.includes(booking.serviceId)) return `${name} doesn't do ${booking.serviceName} here.`;
  if (column.open.length === 0) return 'The salon is closed on that day.';
  if (!column.open.some((span) => contains(span, visit))) return `The salon isn't open for all of that time.`;
  if (column.away.some((span) => span.why === 'timeOff' && overlaps(span, taken))) return `${name} is off then.`;
  if (!column.working.some((span) => contains(span, taken))) return `${name} isn't working for all of that time.`;
  if (column.away.some((span) => overlaps(span, taken))) return `${name} is booked at another branch then.`;
  const other = column.visits.find((v) => v.item.booking.id !== booking.id && v.held && overlaps(v.held, taken));
  if (other) return `${name} has another booking at ${clock(other.start)}.`;
  return null;
}
