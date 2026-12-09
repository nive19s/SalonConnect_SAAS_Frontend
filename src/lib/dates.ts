/** Matches backend Availability.MAX_DAYS_AHEAD. */
export const MAX_AVAILABILITY_DAYS_AHEAD = 366;

/** Current calendar date (YYYY-MM-DD) in `timeZone` (or visitor's zone when omitted). */
export function todayInZone(timeZone?: string): string {
  return (timeZone ? Temporal.Now.plainDateISO(timeZone) : Temporal.Now.plainDateISO()).toString();
}

/** Latest selectable calendar date (YYYY-MM-DD) for public availability. */
export function maxAvailabilityDate(timeZone?: string): string {
  const today = timeZone ? Temporal.Now.plainDateISO(timeZone) : Temporal.Now.plainDateISO();
  return today.add({ days: MAX_AVAILABILITY_DAYS_AHEAD }).toString();
}

/** Next `count` calendar days starting today, as ISO date strings. */
export function nextDays(count = 14, timeZone?: string): string[] {
  const today = timeZone
    ? Temporal.Now.plainDateISO(timeZone)
    : Temporal.Now.plainDateISO();
  return Array.from({ length: count }, (_, i) => today.add({ days: i }).toString());
}

/** Validates an ISO date string against [today, today + MAX_AVAILABILITY_DAYS_AHEAD] in `timeZone`. */
export function validateAvailabilityDate(iso: string, timeZone?: string): string | null {
  if (!iso) return 'Choose a date to see available times.';
  let selected: Temporal.PlainDate;
  try {
    selected = Temporal.PlainDate.from(iso);
  } catch {
    return 'Enter a valid date.';
  }
  const today = timeZone ? Temporal.Now.plainDateISO(timeZone) : Temporal.Now.plainDateISO();
  if (Temporal.PlainDate.compare(selected, today) < 0) {
    return 'Choose today or a future date.';
  }
  const maxDate = today.add({ days: MAX_AVAILABILITY_DAYS_AHEAD });
  if (Temporal.PlainDate.compare(selected, maxDate) > 0) {
    return `Choose a date within the next ${MAX_AVAILABILITY_DAYS_AHEAD} days.`;
  }
  return null;
}

/** Returns "Today", "Tomorrow", or null for an ISO date string in `timeZone`. */
export function relativeDayLabel(iso: string, timeZone?: string): 'Today' | 'Tomorrow' | null {
  try {
    const target = Temporal.PlainDate.from(iso);
    const today = timeZone ? Temporal.Now.plainDateISO(timeZone) : Temporal.Now.plainDateISO();
    if (target.equals(today)) return 'Today';
    if (target.equals(today.add({ days: 1 }))) return 'Tomorrow';
    return null;
  } catch {
    return null;
  }
}
