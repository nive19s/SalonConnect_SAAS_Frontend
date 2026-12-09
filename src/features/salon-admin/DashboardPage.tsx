import { Link } from 'react-router-dom';
import { useQueries, useQuery } from '@tanstack/react-query';
import { branchScheduleApi } from '@/api/branch-schedule.api';
import { catalogueApi } from '@/api/catalogue.api';
import { membersApi } from '@/api/members.api';
import { salonApi } from '@/api/salon.api';
import { staffScheduleApi } from '@/api/staff-schedule.api';
import type { SalonBusinessStatus } from '@/api/types';
import Spinner from '@/components/ui/Spinner';
import { Notice } from '@/components/ui/Form';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { cn } from '@/lib/cn';
import { useActiveSalon } from './ActiveSalon';

const STATUS_TEXT: Record<SalonBusinessStatus, { title: string; body: string }> = {
  PENDING_APPROVAL: { title: 'Waiting for approval', body: 'Glamora is reviewing your salon. You can keep setting up while you wait. Your salon will appear in search once it is approved.' },
  CHANGES_REQUESTED: { title: 'Changes requested', body: 'Glamora asked for changes before approving your salon. Update your details and we will review them again.' },
  ACTIVE: { title: 'Approved', body: 'Your salon is approved. Finish the setup checklist so customers can book.' },
  REJECTED: { title: 'Not approved', body: 'Glamora could not approve this salon. Please contact support for the reason.' },
  SUSPENDED: { title: 'Suspended', body: 'This salon is suspended and is not visible to customers. Please contact support.' },
  DEACTIVATED: { title: 'Deactivated', body: 'This salon is deactivated.' },
};

interface Task {
  label: string;
  state: 'done' | 'todo' | 'locked' | 'waiting';
  to?: string;
  note?: string;
}

export default function DashboardPage() {
  useDocumentTitle('Salon dashboard');
  const { salon, salonLoading, membership, can } = useActiveSalon();
  const branches = useQuery({
    queryKey: ['branches', membership.salonBusinessId],
    queryFn: () => salonApi.listBranches(membership.salonBusinessId),
  });
  const members = useQuery({
    queryKey: ['members', membership.salonBusinessId],
    queryFn: () => membersApi.listMembers(membership.salonBusinessId),
    enabled: can('MANAGE_STAFF_SCHEDULES'),
  });
  const manageableBranches = (branches.data ?? []).filter((branch) =>
    branch.status === 'ACTIVE'
    && (membership.role !== 'MANAGER'
      || membership.branchIds.length === 0
      || membership.branchIds.includes(branch.id)));
  const eligibilityQueries = useQueries({
    queries: can('MANAGE_STAFF_SCHEDULES')
      ? manageableBranches.map((branch) => ({
        queryKey: ['staff-service-eligibilities', membership.salonBusinessId, branch.id],
        queryFn: () => catalogueApi.listStaffServiceEligibilities(membership.salonBusinessId, branch.id),
      }))
      : [],
  });
  const branchScheduleQueries = useQueries({
    queries: can('MANAGE_STAFF_SCHEDULES')
      ? manageableBranches.map((branch) => ({
        queryKey: ['branch-schedule', membership.salonBusinessId, branch.id],
        queryFn: () => branchScheduleApi.getSchedule(membership.salonBusinessId, branch.id),
      }))
      : [],
  });
  const workingHoursQueries = useQueries({
    queries: can('MANAGE_STAFF_SCHEDULES')
      ? manageableBranches.map((branch) => ({
        queryKey: ['team-working-hours', membership.salonBusinessId, branch.id],
        queryFn: () => staffScheduleApi.listTeamWorkingHours(membership.salonBusinessId, branch.id),
      }))
      : [],
  });
  const activeStaffIds = new Set((members.data ?? [])
    .filter((member) => member.role === 'STAFF' && member.status === 'ACTIVE')
    .map((member) => member.userId));
  const hasServiceAssignments = eligibilityQueries.some((query) =>
    query.data?.some((eligibility) => activeStaffIds.has(eligibility.staffUserId))) ?? false;
  const hasBranchOpeningHours = branchScheduleQueries.some((query) =>
    (query.data?.openingHours.length ?? 0) > 0);
  const hasWorkingHours = workingHoursQueries.some((query) =>
    query.data?.some((staff) => staff.ranges.length > 0)) ?? false;

  if (salonLoading || !salon) return <Spinner label="Loading your salon" />;

  const status = STATUS_TEXT[salon.status];
  const tasks: Task[] = [
    { label: 'Register your salon', state: 'done' },
    { label: 'Approval by Glamora', state: salon.status === 'ACTIVE' ? 'done' : 'waiting', note: salon.status === 'ACTIVE' ? undefined : status.title },
    { label: 'Add a branch', state: branches.data && branches.data.length > 0 ? 'done' : 'todo', to: '/salon/branches' },
    { label: 'Add services', state: 'todo', to: '/salon/services' },
    { label: 'Invite team members', state: 'todo', to: '/salon/team' },
    {
      label: 'Link services to staff',
      state: !can('MANAGE_STAFF_SCHEDULES') ? 'locked' : hasServiceAssignments ? 'done' : 'todo',
      to: can('MANAGE_STAFF_SCHEDULES') ? '/salon/staff#service-links' : undefined,
      note: can('MANAGE_STAFF_SCHEDULES') ? undefined : 'An owner or manager must assign services.',
    },
    {
      label: 'Set branch opening hours',
      state: !can('MANAGE_STAFF_SCHEDULES') ? 'locked' : hasBranchOpeningHours ? 'done' : 'todo',
      to: can('MANAGE_STAFF_SCHEDULES') ? '/salon/schedule' : undefined,
      note: can('MANAGE_STAFF_SCHEDULES') ? undefined : 'An owner or manager must set opening hours.',
    },
    {
      label: 'Set staff working hours',
      state: !can('MANAGE_STAFF_SCHEDULES') ? 'locked' : hasWorkingHours ? 'done' : 'todo',
      to: can('MANAGE_STAFF_SCHEDULES') ? '/salon/schedule' : undefined,
      note: can('MANAGE_STAFF_SCHEDULES') ? undefined : 'An owner or manager must set working hours.',
    },
  ];
  const doneCount = tasks.filter((t) => t.state === 'done').length;

  return (
    <div className="max-w-3xl space-y-10">
      <header>
        <h1 className="font-display text-4xl">{salon.displayName}</h1>
        <p className="mt-2 text-ash">{salon.contactEmail} · {salon.contactPhone}</p>
      </header>

      <Notice tone="info"><strong>{status.title}.</strong> {status.body}</Notice>
      {can('MANAGE_STAFF_SCHEDULES') && (
        members.isError
        || eligibilityQueries.some((query) => query.isError)
        || branchScheduleQueries.some((query) => query.isError)
        || workingHoursQueries.some((query) => query.isError)
      ) && (
        <Notice>We could not load staff setup progress. Please try again.</Notice>
      )}

      <section aria-labelledby="checklist">
        <div className="flex items-baseline justify-between">
          <h2 id="checklist" className="font-display text-2xl">Setup checklist</h2>
          <p className="text-sm text-ash">{doneCount} of {tasks.length} done</p>
        </div>
        <div className="mt-3 h-1 bg-line"><div className="h-full bg-ink transition-all" style={{ width: `${(doneCount / tasks.length) * 100}%` }} /></div>
        <ul className="mt-4 bg-paper">
          {tasks.map((t) => (
            <li key={t.label} className="flex items-center justify-between gap-4 border-b border-line px-4 py-4 last:border-0">
              <div className="flex items-center gap-3">
                <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs', t.state === 'done' ? 'border-ink bg-ink text-paper' : 'border-line text-ash')} aria-hidden>
                  {t.state === 'done' ? '✓' : ''}
                </span>
                <div>
                  <p className={cn(t.state === 'locked' && 'text-ash')}>{t.label}</p>
                  {t.note && <p className="text-xs text-ash">{t.note}</p>}
                </div>
              </div>
              {t.state === 'todo' && t.to && <Link to={t.to} className="link-underline shrink-0 text-sm font-medium">Start</Link>}
              {t.state === 'locked' && <span className="shrink-0 text-xs text-ash">Soon</span>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
