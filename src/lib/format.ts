const lkr = new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR', maximumFractionDigits: 0 });
export const formatPrice = (value: number, currency = 'LKR') => {
  if (currency === 'LKR') return lkr.format(value);
  return new Intl.NumberFormat('en-LK', { style: 'currency', currency }).format(value);
};

export const formatDuration = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ');
};

export const formatDay = (iso: string) => Temporal.PlainDate.from(iso).toLocaleString('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});

export const formatDayWithYear = (iso: string) => Temporal.PlainDate.from(iso).toLocaleString('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/** Formats an instant's calendar date in the branch's IANA time zone. */
export const formatBookingDate = (startsAt: string, timeZone: string): string => {
  try {
    return Temporal.Instant.from(startsAt)
      .toZonedDateTimeISO(timeZone)
      .toPlainDate()
      .toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return startsAt;
  }
};

/** Formats an instant in the branch's IANA time zone using Temporal.ZonedDateTime. */
export const formatSlotTime = (startsAt: string, timeZone: string, fallbackLocalTime?: string): string => {
  try {
    return Temporal.Instant.from(startsAt)
      .toZonedDateTimeISO(timeZone)
      .toLocaleString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  } catch {
    return fallbackLocalTime ?? startsAt;
  }
};

/**
 * When the visitor's browser time zone differs from the branch's IANA zone,
 * returns the equivalent local time string so cross-timezone guests avoid confusion.
 */
export const formatVisitorTimeNote = (startsAt: string, branchTimeZone: string): string | null => {
  try {
    const visitorZone = Temporal.Now.timeZoneId();
    if (!visitorZone || visitorZone === branchTimeZone) return null;
    const branchZoned = Temporal.Instant.from(startsAt).toZonedDateTimeISO(branchTimeZone);
    const visitorZoned = branchZoned.withTimeZone(visitorZone);
    const formatted = visitorZoned.toLocaleString('en-GB', {
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    return `${formatted} in your timezone (${visitorZone})`;
  } catch {
    return null;
  }
};
