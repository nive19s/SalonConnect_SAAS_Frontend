import { formatDayWithYear } from './format';

export interface TimeOffDraft {
  firstDay: string;
  lastDay: string;
  /** Set for part of `firstDay`, null for whole days. */
  hours: { start: string; end: string } | null;
}

export interface Period {
  startsAt: string;
  endsAt: string;
}

/** Matches backend StaffManagement.MAX_TIME_OFF. */
const MAX_TIME_OFF_DAYS = 366;

const at = (day: string, time: string, timeZone: string) =>
  Temporal.PlainDate.from(day).toZonedDateTime({ timeZone, plainTime: Temporal.PlainTime.from(time) });

const withOffset = (moment: Temporal.ZonedDateTime) => moment.toString({ timeZoneName: 'never' });

/** What is wrong with the draft, in words for the person filling it in, or null. */
export function validateTimeOff({ firstDay, lastDay, hours }: TimeOffDraft, timeZone: string): string | null {
  if (hours) {
    if (!firstDay || !hours.start || !hours.end) return 'Choose the day and both times.';
    if (hours.end <= hours.start) return 'The end time must be after the start time.';
    if (Temporal.ZonedDateTime.compare(at(firstDay, hours.end, timeZone), Temporal.Now.zonedDateTimeISO(timeZone)) <= 0) {
      return 'That time has already passed.';
    }
    return null;
  }
  if (!firstDay || !lastDay) return 'Choose the first and last day.';
  const first = Temporal.PlainDate.from(firstDay);
  const last = Temporal.PlainDate.from(lastDay);
  if (Temporal.PlainDate.compare(last, first) < 0) return 'The last day must be the same as the first day or later.';
  if (Temporal.PlainDate.compare(last, Temporal.Now.plainDateISO(timeZone)) < 0) return 'Those days have already passed.';
  if (first.until(last).days + 1 > MAX_TIME_OFF_DAYS) return `Time off can be at most ${MAX_TIME_OFF_DAYS} days at once.`;
  return null;
}

/** The exact moments a valid draft covers, on the clock of `timeZone`. The last day is included. */
export function toPeriod({ firstDay, lastDay, hours }: TimeOffDraft, timeZone: string): Period {
  if (hours) {
    return {
      startsAt: withOffset(at(firstDay, hours.start, timeZone)),
      endsAt: withOffset(at(firstDay, hours.end, timeZone)),
    };
  }
  return {
    startsAt: withOffset(Temporal.PlainDate.from(firstDay).toZonedDateTime(timeZone)),
    endsAt: withOffset(Temporal.PlainDate.from(lastDay).add({ days: 1 }).toZonedDateTime(timeZone)),
  };
}

export const covers = (outer: Period, inner: Period) =>
  Temporal.Instant.compare(outer.startsAt, inner.startsAt) <= 0
  && Temporal.Instant.compare(outer.endsAt, inner.endsAt) >= 0;

/** "Thu, 24 Dec 2026, all day", "Thu, 24 Dec 2026 – Sat, 26 Dec 2026" or "Thu, 24 Dec 2026, 14:00–17:00". */
export function formatPeriod({ startsAt, endsAt }: Period, timeZone: string): string {
  const start = Temporal.Instant.from(startsAt).toZonedDateTimeISO(timeZone);
  const end = Temporal.Instant.from(endsAt).toZonedDateTimeISO(timeZone);
  const day = (moment: Temporal.ZonedDateTime) => formatDayWithYear(moment.toPlainDate().toString());
  const time = (moment: Temporal.ZonedDateTime) => moment.toPlainTime().toString({ smallestUnit: 'minute' });

  if (start.equals(start.startOfDay()) && end.equals(end.startOfDay())) {
    const last = end.subtract({ days: 1 });
    return day(start) === day(last) ? `${day(start)}, all day` : `${day(start)} – ${day(last)}`;
  }
  return day(start) === day(end)
    ? `${day(start)}, ${time(start)}–${time(end)}`
    : `${day(start)}, ${time(start)} – ${day(end)}, ${time(end)}`;
}
