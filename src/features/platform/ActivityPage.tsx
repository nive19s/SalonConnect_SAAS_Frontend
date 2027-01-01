import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { platformApi } from '@/api/platform.api';
import { userMessage } from '@/api/errors';
import type { Activity, ComplaintOutcome, TeamRole } from '@/api/types';
import { Notice, SelectField, TextField } from '@/components/ui/Form';
import Pager from '@/components/ui/Pager';
import Spinner from '@/components/ui/Spinner';
import { OUTCOME_LABELS } from '@/features/complaints/labels';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useUrlFilters } from '@/hooks/useUrlFilters';
import { cn } from '@/lib/cn';
import { TEAM_ROLE_NAMES } from '@/lib/identity';
import { activityLabel } from './activityLabels';
import { formatOwnMoment, PageHeader, Tag } from './parts';
import SalonPicker from './SalonPicker';

/** The moment a day starts, where the reader is. */
const startOf = (day: Temporal.PlainDate): string => day.toZonedDateTime(Temporal.Now.timeZoneId()).toInstant().toString();

export default function ActivityPage() {
  useDocumentTitle('Activity log');
  const filters = useUrlFilters();
  const everyone = filters.get('who') === 'everyone';
  const deniedOnly = filters.get('show') === 'refused';
  const salonBusinessId = filters.get('salon');
  const from = filters.get('from');
  const to = filters.get('to');
  const { page } = filters;
  const datesInOrder = !from || !to || from <= to;

  const log = useQuery({
    queryKey: ['platform-activity', everyone, deniedOnly, salonBusinessId, from, to, page],
    queryFn: () => platformApi.activity({
      everyone,
      deniedOnly,
      salonBusinessId,
      from: from && startOf(Temporal.PlainDate.from(from)),
      to: to && startOf(Temporal.PlainDate.from(to).add({ days: 1 })),
      page,
    }),
    enabled: datesInOrder,
    placeholderData: keepPreviousData,
    staleTime: 0,
  });

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader title="Activity log" description="Who did what and when, newest first." />
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField label="Who" value={everyone ? 'everyone' : ''} onChange={(event) => filters.set({ who: event.target.value })}>
          <option value="">Glamora</option>
          <option value="everyone">Everyone, with salons and customers</option>
        </SelectField>
        <SelectField label="Show" value={deniedOnly ? 'refused' : ''} onChange={(event) => filters.set({ show: event.target.value })}>
          <option value="">Everything</option>
          <option value="refused">Only what was refused</option>
        </SelectField>
        <SalonPicker salonId={salonBusinessId} onPick={(salon) => filters.set({ salon })} />
        <TextField type="date" label="From" value={from} onChange={(event) => filters.set({ from: event.target.value })} />
        <TextField type="date" label="To" value={to} onChange={(event) => filters.set({ to: event.target.value })} />
      </div>

      {!datesInOrder && <Notice>Choose a start date that is not after the end date.</Notice>}
      {log.isLoading && <Spinner label="Loading the activity log" />}
      {log.isError && <Notice>{userMessage(log.error, 'We could not load the activity log.')}</Notice>}
      {datesInOrder && !log.isError && log.data && (
        <>
          {log.data.items.length === 0 ? <Notice tone="info">Nothing matches this.</Notice> : (
            <ol className={cn('divide-y divide-line border border-line bg-paper text-sm transition-opacity', log.isPlaceholderData && 'opacity-50')}>
              {log.data.items.map((activity) => <Row key={activity.id} activity={activity} />)}
            </ol>
          )}
          <Pager page={page} totalPages={log.data.totalPages} busy={log.isFetching} onPage={filters.setPage} />
        </>
      )}
    </div>
  );
}

const WRITTEN_TO: Record<string, string> = { BOTH: 'the customer and the salon', CUSTOMER: 'only the customer', SALON: 'only the salon' };

/** Leaves out ids, which mean nothing to the reader; the audit log itself still has them. Names things as we do elsewhere. */
const readable = (details: string | null): string => (details ?? '')
  .replace(/\b\w+=[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/g, '')
  .replace(/^(role|requiredRole)=([A-Z_,]+)$/, (_all, key: string, roles: string) =>
    `${key === 'role' ? 'Role' : 'Only for'}: ${roles.split(',').map((role) => TEAM_ROLE_NAMES[role as TeamRole] ?? role).join(', ')}`)
  .replace(/^outcome=([A-Z_]+)$/, (_all, outcome: string) => OUTCOME_LABELS[outcome as ComplaintOutcome] ?? outcome)
  .replace(/^to=(BOTH|CUSTOMER|SALON)$/, (_all, to: string) => `To ${WRITTEN_TO[to]}`)
  .replace(/^handler=null$/, 'Nobody handles it now')
  .trim();

/** Glamora's own team has no customer page. */
const isAboutTeam = (action: string): boolean => action === 'platform_role.grant' || action.startsWith('platform.team.');

function Row({ activity }: { activity: Activity }) {
  const { targetId, targetName, salonBusinessId, salonName } = activity;
  const isComplaint = activity.targetType === 'Complaint';
  const reference = isComplaint || activity.targetType === 'Booking' ? /\bref=(\S+)$/.exec(activity.details ?? '')?.[1] : undefined;
  const details = readable(reference ? (activity.details ?? '').replace(/;?\s*ref=\S+$/, '') : activity.details);
  const who = activity.actorName ?? (activity.actorUserId ? 'An account that no longer exists' : 'Glamora (automatic)');
  return (
    <li className="grid gap-x-6 gap-y-1 p-4 sm:grid-cols-[12rem_1fr]">
      <time dateTime={activity.occurredAt} className="text-ash">{formatOwnMoment(activity.occurredAt)}</time>
      <div className="min-w-0 space-y-1">
        <p>
          <span className="font-medium">{who}</span>{' '}
          {activity.denied ? <><Tag strong>Refused</Tag> tried this: {activityLabel(activity.action)}</> : activityLabel(activity.action)}
        </p>
        {(targetName || salonBusinessId || reference) && (
          <p className="flex flex-wrap gap-x-4">
            {reference && (
              <Link to={isComplaint ? `/platform/complaints/${targetId}` : `/platform/bookings?reference=${encodeURIComponent(reference)}`} className="link-underline">{reference}</Link>
            )}
            {isAboutTeam(activity.action) ? <span>{targetName}</span> : targetName && targetId !== activity.actorUserId && (
              <Link to={`/platform/customers/${targetId}`} className="link-underline">{targetName}</Link>
            )}
            {salonBusinessId && <Link to={`/platform/salons/${salonBusinessId}`} className="link-underline">{salonName ?? 'A salon'}</Link>}
          </p>
        )}
        {details && <p className="break-words text-xs text-ash">{details}</p>}
      </div>
    </li>
  );
}
