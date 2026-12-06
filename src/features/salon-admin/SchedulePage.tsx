import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { salonApi } from '@/api/salon.api';
import { staffScheduleApi } from '@/api/staff-schedule.api';
import type { TeamStaffWorkingHours, WeekDay, WorkingTimeRange } from '@/api/types';
import { userMessage } from '@/api/errors';
import Button from '@/components/ui/Button';
import { Notice, SelectField, TextField } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useActiveSalon } from './ActiveSalon';

const WEEKDAYS: { value: WeekDay; label: string }[] = [
  { value: 'MONDAY', label: 'Monday' },
  { value: 'TUESDAY', label: 'Tuesday' },
  { value: 'WEDNESDAY', label: 'Wednesday' },
  { value: 'THURSDAY', label: 'Thursday' },
  { value: 'FRIDAY', label: 'Friday' },
  { value: 'SATURDAY', label: 'Saturday' },
  { value: 'SUNDAY', label: 'Sunday' },
];

interface SaveSchedule {
  branchId: string;
  staffUserId: string;
  fullName: string;
  ranges: WorkingTimeRange[];
}

function sortedRanges(ranges: WorkingTimeRange[]): WorkingTimeRange[] {
  const dayOrder = new Map(WEEKDAYS.map(({ value }, index) => [value, index]));
  return [...ranges].sort((left, right) =>
    (dayOrder.get(left.dayOfWeek) ?? 0) - (dayOrder.get(right.dayOfWeek) ?? 0)
    || left.start.localeCompare(right.start));
}

function sameRanges(left: WorkingTimeRange[], right: WorkingTimeRange[]): boolean {
  const sortedLeft = sortedRanges(left);
  const sortedRight = sortedRanges(right);
  return sortedLeft.length === sortedRight.length
    && sortedLeft.every((range, index) => {
      const other = sortedRight[index];
      return range.dayOfWeek === other.dayOfWeek
        && range.start === other.start
        && range.end === other.end;
    });
}

function toggleRange(
  ranges: WorkingTimeRange[],
  index: number,
  field: 'start' | 'end',
  value: string,
): WorkingTimeRange[] {
  return ranges.map((range, rangeIndex) => rangeIndex === index
    ? { ...range, [field]: value }
    : range);
}

export default function SchedulePage() {
  useDocumentTitle('Schedule');
  const { membership } = useActiveSalon();
  const salonId = membership.salonBusinessId;
  const queryClient = useQueryClient();
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [drafts, setDrafts] = useState<Record<string, WorkingTimeRange[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const branchesQuery = useQuery({
    queryKey: ['branches', salonId],
    queryFn: () => salonApi.listBranches(salonId),
  });
  const manageableBranchIds = membership.role === 'MANAGER' && membership.branchIds.length > 0
    ? membership.branchIds
    : null;
  const branches = (branchesQuery.data ?? []).filter((branch) => branch.status === 'ACTIVE'
    && (!manageableBranchIds || manageableBranchIds.includes(branch.id)));
  const branchId = branches.some((branch) => branch.id === selectedBranchId)
    ? selectedBranchId
    : branches[0]?.id ?? '';
  const selectedBranch = branches.find((branch) => branch.id === branchId);
  const schedulesQuery = useQuery({
    queryKey: ['team-working-hours', salonId, branchId],
    queryFn: () => staffScheduleApi.listTeamWorkingHours(salonId, branchId),
    enabled: !!branchId,
  });
  const schedules = schedulesQuery.data ?? [];

  useEffect(() => {
    setDrafts({});
    setError(null);
    setNotice(null);
  }, [salonId, branchId]);

  const saveSchedule = useMutation({
    mutationFn: (command: SaveSchedule) => staffScheduleApi.saveTeamWorkingHours(
      salonId,
      command.staffUserId,
      command.branchId,
      { ranges: sortedRanges(command.ranges) },
    ),
    onSuccess: (_saved, command) => {
      setDrafts((current) => {
        const next = { ...current };
        delete next[command.staffUserId];
        return next;
      });
      setError(null);
      setNotice(`${command.fullName}'s weekly hours were saved.`);
    },
    onError: (reason) => {
      setNotice(null);
      setError(userMessage(reason, 'We could not save these working hours.'));
    },
    onSettled: async (_saved, _reason, command) => {
      await queryClient.invalidateQueries({
        queryKey: ['team-working-hours', salonId, command.branchId],
      });
    },
  });

  const saveStaffSchedule = (
    event: React.FormEvent<HTMLFormElement>,
    staff: TeamStaffWorkingHours,
    ranges: WorkingTimeRange[],
  ) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    saveSchedule.mutate({
      branchId,
      staffUserId: staff.staffUserId,
      fullName: staff.fullName?.trim() || 'Staff member',
      ranges,
    });
  };

  const loading = branchesQuery.isLoading || (!!branchId && schedulesQuery.isLoading);
  const queryFailed = branchesQuery.isError || (!!branchId && schedulesQuery.isError);

  return (
    <div className="max-w-5xl space-y-8">
      <header>
        <h1 className="font-display text-4xl">Schedule</h1>
        <p className="mt-2 text-ash">
          Set each Staff member’s recurring weekly working hours by branch. Times use the branch’s local timezone.
        </p>
      </header>

      {error && <Notice>{error}</Notice>}
      {notice && <Notice tone="info">{notice}</Notice>}
      {queryFailed && <Notice>We could not load working hours. Please try again.</Notice>}
      {loading && <Spinner label="Loading staff working hours" />}

      {!loading && !queryFailed && (
        branches.length === 0 ? (
          <Notice tone="info">There are no active branches available to schedule.</Notice>
        ) : (
          <>
            <div className="max-w-md">
              <SelectField
                label="Branch"
                name="branchId"
                value={branchId}
                disabled={saveSchedule.isPending}
                onChange={(event) => setSelectedBranchId(event.target.value)}
              >
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>{branch.name}</option>
                ))}
              </SelectField>
              {selectedBranch && (
                <p className="mt-2 text-sm text-ash">
                  Branch timezone: {selectedBranch.timezone}. Add multiple shifts for breaks; overlapping and overnight shifts are not allowed.
                </p>
              )}
            </div>

            {schedules.length === 0 ? (
              <Notice tone="info">
                No active Staff members have access to this branch.{' '}
                <Link className="link-underline font-medium" to="/salon/team">Invite staff from Team</Link>.
              </Notice>
            ) : (
              <ul className="divide-y divide-line bg-paper">
                {schedules.map((staff) => {
                  const selectedRanges = drafts[staff.staffUserId] ?? staff.ranges;
                  const hasChanges = !sameRanges(selectedRanges, staff.ranges);
                  const headingId = `working-hours-${staff.staffUserId}`;
                  const staffName = staff.fullName?.trim() || 'Staff member';

                  return (
                    <li key={staff.staffUserId} className="space-y-5 p-5">
                      <div>
                        <h2 id={headingId} className="font-display text-2xl">
                          {staffName}
                        </h2>
                        {staff.staffTitle && <p className="mt-1 text-sm text-ash">{staff.staffTitle}</p>}
                      </div>

                      {!staff.editable && (
                        <Notice tone="info">
                          This staff member’s schedule includes branches outside your access. Ask an owner to manage their hours.
                        </Notice>
                      )}

                      <form
                        aria-labelledby={headingId}
                        onSubmit={(event) => saveStaffSchedule(event, staff, selectedRanges)}
                        className="space-y-5"
                      >
                        <fieldset disabled={!staff.editable || saveSchedule.isPending} className="space-y-4">
                          <legend className="text-sm font-medium">Weekly hours</legend>
                          <div className="grid gap-4 md:grid-cols-2">
                            {WEEKDAYS.map((day) => {
                              const dayRanges = selectedRanges
                                .map((range, index) => ({ range, index }))
                                .filter(({ range }) => range.dayOfWeek === day.value);

                              return (
                                <fieldset key={day.value} className="space-y-3 border border-line p-4">
                                  <legend className="px-1 text-sm font-medium">{day.label}</legend>
                                  {dayRanges.length === 0 && (
                                    <p className="text-sm text-ash">Closed</p>
                                  )}
                                  {dayRanges.map(({ range, index }, shiftIndex) => (
                                    <div key={`${day.value}-${index}`} className="flex items-end gap-3">
                                      <div className="grid flex-1 gap-3 sm:grid-cols-2">
                                        <TextField
                                          label={`${day.label} shift ${shiftIndex + 1} starts`}
                                          name={`${day.value}-start-${shiftIndex}`}
                                          type="time"
                                          required
                                          value={range.start}
                                          onChange={(event) => {
                                            setError(null);
                                            setDrafts((current) => ({
                                              ...current,
                                              [staff.staffUserId]: toggleRange(
                                                selectedRanges, index, 'start', event.target.value,
                                              ),
                                            }));
                                          }}
                                        />
                                        <TextField
                                          label={`${day.label} shift ${shiftIndex + 1} ends`}
                                          name={`${day.value}-end-${shiftIndex}`}
                                          type="time"
                                          min={range.start || undefined}
                                          required
                                          value={range.end}
                                          onChange={(event) => {
                                            setError(null);
                                            setDrafts((current) => ({
                                              ...current,
                                              [staff.staffUserId]: toggleRange(
                                                selectedRanges, index, 'end', event.target.value,
                                              ),
                                            }));
                                          }}
                                        />
                                      </div>
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="md"
                                        aria-label={`Remove ${day.label} shift ${shiftIndex + 1}`}
                                        onClick={() => {
                                          setError(null);
                                          setDrafts((current) => ({
                                            ...current,
                                            [staff.staffUserId]: selectedRanges.filter(
                                              (_range, rangeIndex) => rangeIndex !== index,
                                            ),
                                          }));
                                        }}
                                      >
                                        Remove
                                      </Button>
                                    </div>
                                  ))}
                                  <Button
                                    type="button"
                                    variant="outline"
                                    aria-label={`Add shift for ${day.label}`}
                                    onClick={() => {
                                      setError(null);
                                      setDrafts((current) => ({
                                        ...current,
                                        [staff.staffUserId]: [
                                          ...selectedRanges,
                                          { dayOfWeek: day.value, start: '', end: '' },
                                        ],
                                      }));
                                    }}
                                  >
                                    Add shift
                                  </Button>
                                </fieldset>
                              );
                            })}
                          </div>
                        </fieldset>

                        <Button
                          type="submit"
                          disabled={!staff.editable || !hasChanges || saveSchedule.isPending}
                          aria-label={`Save working hours for ${staffName}`}
                        >
                          {saveSchedule.isPending ? 'Saving…' : 'Save working hours'}
                        </Button>
                      </form>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )
      )}
    </div>
  );
}
