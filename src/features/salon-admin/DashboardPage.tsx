import { Link } from 'react-router-dom';
import { useQueries, useQuery } from '@tanstack/react-query';
import { branchScheduleApi } from '@/api/branch-schedule.api';
import { catalogueApi } from '@/api/catalogue.api';
import { membersApi } from '@/api/members.api';
import { salonApi } from '@/api/salon.api';
import { staffScheduleApi } from '@/api/staff-schedule.api';
import Button from '@/components/ui/Button';
import Spinner from '@/components/ui/Spinner';
import { Notice } from '@/components/ui/Form';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { cn } from '@/lib/cn';
import type { SalonPermission } from '@/lib/permissions';
import { useActiveSalon } from './ActiveSalon';
import BookingRequests from './BookingRequests';
import OpenComplaints from './OpenComplaints';
import ReviewStatus, { STATUS_TEXT } from './ReviewStatus';

interface Task {
  label: string;
  /** The task is listed only for people who can do it. */
  needs: SalonPermission;
  state: 'done' | 'todo' | 'waiting';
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
    enabled: can('MANAGE_STAFF_SCHEDULES') || can('MANAGE_MEMBERS'),
  });
  const invitations = useQuery({
    queryKey: ['member-invitations', membership.salonBusinessId],
    queryFn: () => membersApi.listInvitations(membership.salonBusinessId),
    enabled: can('MANAGE_MEMBERS'),
  });
  const services = useQuery({
    queryKey: ['services', membership.salonBusinessId, false],
    queryFn: () => catalogueApi.listServices(membership.salonBusinessId),
    enabled: can('MANAGE_CATALOGUE'),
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
  const hasServices = (services.data?.length ?? 0) > 0;
  // An invitation nobody has answered yet counts too: the owner has done their part.
  const hasInvitedSomeone = (invitations.data?.length ?? 0) > 0
    || (members.data ?? []).some((member) => member.role !== 'OWNER' && member.status !== 'REVOKED');
  const hasServiceAssignments = eligibilityQueries.some((query) =>
    query.data?.some((eligibility) => activeStaffIds.has(eligibility.staffUserId))) ?? false;
  const hasBranchOpeningHours = branchScheduleQueries.some((query) =>
    (query.data?.openingHours.length ?? 0) > 0);
  const hasWorkingHours = workingHoursQueries.some((query) =>
    query.data?.some((staff) => staff.ranges.length > 0)) ?? false;

  if (salonLoading || !salon) return <Spinner label="Loading your salon" />;

  const status = STATUS_TEXT[salon.status];
  const allTasks: Task[] = [
    { label: 'Register your salon', needs: 'MANAGE_BUSINESS', state: 'done' },
    { label: 'Approval by Glamora', needs: 'MANAGE_BUSINESS', state: salon.status === 'ACTIVE' ? 'done' : 'waiting', note: salon.status === 'ACTIVE' ? undefined : status.title },
    { label: 'Add a branch', needs: 'MANAGE_BRANCHES', state: branches.data && branches.data.length > 0 ? 'done' : 'todo', to: '/salon/branches' },
    { label: 'Add services', needs: 'MANAGE_CATALOGUE', state: hasServices ? 'done' : 'todo', to: '/salon/services' },
    { label: 'Invite team members', needs: 'MANAGE_MEMBERS', state: hasInvitedSomeone ? 'done' : 'todo', to: '/salon/team' },
    { label: 'Link services to staff', needs: 'MANAGE_STAFF_SCHEDULES', state: hasServiceAssignments ? 'done' : 'todo', to: '/salon/staff#service-links' },
    { label: 'Set branch opening hours', needs: 'MANAGE_STAFF_SCHEDULES', state: hasBranchOpeningHours ? 'done' : 'todo', to: '/salon/schedule' },
    { label: 'Set staff working hours', needs: 'MANAGE_STAFF_SCHEDULES', state: hasWorkingHours ? 'done' : 'todo', to: '/salon/schedule' },
  ];
  const tasks = allTasks.filter((t) => can(t.needs));
  const doneCount = tasks.filter((t) => t.state === 'done').length;

  return (
    <div className="max-w-3xl space-y-10">
      <header>
        <h1 className="font-display text-4xl">{salon.displayName}</h1>
        <p className="mt-2 text-ash">{salon.contactEmail} · {salon.contactPhone}</p>
      </header>

      {/* Once approved, this only points to the checklist */}
      {(tasks.length > 0 || salon.status !== 'ACTIVE') && <ReviewStatus salon={salon} />}
      {can('MANAGE_BOOKINGS') && <BookingRequests salonId={salon.id} />}
      {can('MANAGE_COMPLAINTS') && <OpenComplaints salonId={salon.id} />}
      {can('MANAGE_STAFF_SCHEDULES') && (
        members.isError
        || invitations.isError
        || services.isError
        || eligibilityQueries.some((query) => query.isError)
        || branchScheduleQueries.some((query) => query.isError)
        || workingHoursQueries.some((query) => query.isError)
      ) && (
        <Notice>We could not load all of your setup progress. Please try again.</Notice>
      )}

      {tasks.length > 0 ? (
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
                    <p>{t.label}</p>
                    {t.note && <p className="text-xs text-ash">{t.note}</p>}
                  </div>
                </div>
                {t.state === 'todo' && t.to && <Link to={t.to} className="link-underline shrink-0 text-sm font-medium">Start</Link>}
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Button to="/salon/appointments">Appointments</Button>
          <Button to="/salon/calendar" variant="outline">Calendar</Button>
        </div>
      )}
    </div>
  );
}
