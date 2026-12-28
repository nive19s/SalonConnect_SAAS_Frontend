import type { PublicBookingRules } from '@/api/types';
import { formatBookingDate, formatSlotTime } from './format';

const plural = (count: number, unit: string) => `${count} ${unit}${count === 1 ? '' : 's'}`;

/** "30 minutes", "24 hours", "3 days", "1 hour 30 minutes". */
export function formatLead(minutes: number): string {
  if (minutes >= 2 * 1440 && minutes % 1440 === 0) return plural(minutes / 1440, 'day');
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && plural(hours, 'hour'), rest && plural(rest, 'minute')].filter(Boolean).join(' ');
}

export const changeRule = (rules: PublicBookingRules): string =>
  rules.changeCutoffMinutes === 0
    ? 'You can cancel or move online until your visit starts.'
    : `You can cancel or move online until ${formatLead(rules.changeCutoffMinutes)} before your visit.`;

export const confirmRule = (rules: PublicBookingRules): string | null =>
  rules.confirmedByHand
    ? `The salon confirms each booking. If they don't answer within ${formatLead(rules.answerWithinMinutes)}, your request ends.`
    : null;

/** "Sat 2 Jan 2027, 10:00" in the branch's time zone. */
export const formatMoment = (instant: string, timeZone: string): string =>
  `${formatBookingDate(instant, timeZone)}, ${formatSlotTime(instant, timeZone)}`;
