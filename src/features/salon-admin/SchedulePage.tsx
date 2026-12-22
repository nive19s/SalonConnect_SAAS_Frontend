import { useEffect, useId, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { branchScheduleApi } from '@/api/branch-schedule.api';
import { bookingsApi } from '@/api/bookings.api';
import { salonApi } from '@/api/salon.api';
import { staffScheduleApi } from '@/api/staff-schedule.api';
import type {
  DayTimeRange,
  TeamStaffWorkingHours,
  WeekDay,
  WorkingTimeRange,
} from '@/api/types';
import { userMessage } from '@/api/errors';
import Button from '@/components/ui/Button';
import { Notice, SelectField, TextField } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { maxAvailabilityDate, todayInZone, validateAvailabilityDate } from '@/lib/dates';
import { formatDayWithYear } from '@/lib/format';
import { cn } from '@/lib/cn';
import { useActiveSalon } from './ActiveSalon';
import TimeOffPanel from './TimeOffPanel';

const WEEKDAYS: { value: WeekDay; label: string }[] = [
  { value: 'MONDAY', label: 'Monday' },
  { value: 'TUESDAY', label: 'Tuesday' },
  { value: 'WEDNESDAY', label: 'Wednesday' },
  { value: 'THURSDAY', label: 'Thursday' },
  { value: 'FRIDAY', label: 'Friday' },
  { value: 'SATURDAY', label: 'Saturday' },
  { value: 'SUNDAY', label: 'Sunday' },
];

const SLOT_INTERVALS = [5, 10, 15, 20, 30, 60] as const;

type ScheduleTab = 'branch' | 'staff' | 'timeOff' | 'special';

interface SaveBranchSchedule {
  branchId: string;
  slotIntervalMinutes: number;
  openingHours: WorkingTimeRange[];
  version: number | null;
}

interface SaveStaffSchedule {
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

function updateRange(
  ranges: WorkingTimeRange[],
  index: number,
  field: 'start' | 'end',
  value: string,
): WorkingTimeRange[] {
  return ranges.map((range, rangeIndex) => (rangeIndex === index
    ? { ...range, [field]: value }
    : range));
}

function copyMondayToAllDays(ranges: WorkingTimeRange[]): WorkingTimeRange[] {
  const mondayRanges = ranges.filter((r) => r.dayOfWeek === 'MONDAY' && r.start && r.end);
  if (mondayRanges.length === 0) return ranges;
  return WEEKDAYS.flatMap(({ value }) =>
    mondayRanges.map((r) => ({ dayOfWeek: value, start: r.start, end: r.end })),
  );
}

function validateWeeklyRanges(ranges: WorkingTimeRange[], label: string): string | null {
  const byDay = new Map<WeekDay, { start: Temporal.PlainTime; end: Temporal.PlainTime; dayLabel: string }[]>();
  const dayLabels = new Map(WEEKDAYS.map((d) => [d.value, d.label]));

  for (const range of ranges) {
    const dayLabel = dayLabels.get(range.dayOfWeek) ?? range.dayOfWeek;
    if (!range.start || !range.end) {
      return `Complete every ${label} start and end time on ${dayLabel}, or remove the empty row.`;
    }
    const start = Temporal.PlainTime.from(range.start);
    const end = Temporal.PlainTime.from(range.end);
    if (Temporal.PlainTime.compare(end, start) <= 0) {
      return `${dayLabel}: end time (${range.end}) must be after start time (${range.start}).`;
    }
    const list = byDay.get(range.dayOfWeek) ?? [];
    list.push({ start, end, dayLabel });
    byDay.set(range.dayOfWeek, list);
  }

  for (const entries of byDay.values()) {
    entries.sort((a, b) => Temporal.PlainTime.compare(a.start, b.start));
    for (let i = 1; i < entries.length; i += 1) {
      if (Temporal.PlainTime.compare(entries[i].start, entries[i - 1].end) < 0) {
        return `${entries[i].dayLabel}: shifts cannot overlap.`;
      }
    }
  }
  return null;
}

function hasHoursOutsideBranch(
  staffRanges: WorkingTimeRange[],
  branchOpeningHours: WorkingTimeRange[],
): boolean {
  if (staffRanges.length === 0 || branchOpeningHours.length === 0) return false;
  return staffRanges.some((sr) => {
    if (!sr.start || !sr.end) return false;
    const sStart = Temporal.PlainTime.from(sr.start);
    const sEnd = Temporal.PlainTime.from(sr.end);
    const openOnDay = branchOpeningHours.filter((bh) => bh.dayOfWeek === sr.dayOfWeek && bh.start && bh.end);
    if (openOnDay.length === 0) return true;
    return !openOnDay.some((bh) =>
      Temporal.PlainTime.compare(sStart, Temporal.PlainTime.from(bh.start)) >= 0
      && Temporal.PlainTime.compare(sEnd, Temporal.PlainTime.from(bh.end)) <= 0);
  });
}

function summarizeDayRanges(dayRanges: { range: WorkingTimeRange }[], emptyLabel: string): string {
  if (dayRanges.length === 0) return emptyLabel;
  return dayRanges
    .map(({ range }) => (range.start && range.end ? `${range.start}–${range.end}` : 'Incomplete'))
    .join(', ');
}

function WeeklyRangesEditor({
  legend,
  emptyDayLabel,
  itemNoun,
  ranges,
  onChange,
}: {
  legend: string;
  emptyDayLabel: string;
  itemNoun: string;
  ranges: WorkingTimeRange[];
  onChange: (next: WorkingTimeRange[]) => void;
}) {
  // Monday starts open so users can review/set it and use "Copy Monday to all days" in one tap.
  const [openDays, setOpenDays] = useState<Record<WeekDay, boolean>>({
    MONDAY: true,
    TUESDAY: false,
    WEDNESDAY: false,
    THURSDAY: false,
    FRIDAY: false,
    SATURDAY: false,
    SUNDAY: false,
  });

  const hasCompleteMonday = ranges.some((r) => r.dayOfWeek === 'MONDAY' && r.start && r.end);
  const allOpen = WEEKDAYS.every((d) => openDays[d.value]);

  const toggleAllDays = () => {
    const nextState = !allOpen;
    setOpenDays({
      MONDAY: nextState,
      TUESDAY: nextState,
      WEDNESDAY: nextState,
      THURSDAY: nextState,
      FRIDAY: nextState,
      SATURDAY: nextState,
      SUNDAY: nextState,
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">{legend}</span>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            aria-expanded={allOpen}
            onClick={toggleAllDays}
          >
            {allOpen ? 'Collapse all days' : 'Expand all days'}
          </Button>
          {hasCompleteMonday && (
            <Button
              type="button"
              variant="outline"
              onClick={() => onChange(copyMondayToAllDays(ranges))}
            >
              Copy Monday to all days
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {WEEKDAYS.map((day) => {
          const dayRanges = ranges
            .map((range, index) => ({ range, index }))
            .filter(({ range }) => range.dayOfWeek === day.value);
          const isOpen = openDays[day.value];
          const summaryText = summarizeDayRanges(dayRanges, emptyDayLabel);

          return (
            <details
              key={day.value}
              open={isOpen}
              onToggle={(event) => {
                const nextOpen = event.currentTarget.open;
                setOpenDays((prev) => (prev[day.value] === nextOpen ? prev : { ...prev, [day.value]: nextOpen }));
              }}
              className="border border-line bg-paper"
            >
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 text-sm select-none hover:bg-bone/60">
                <span className="flex items-center gap-2 font-medium">
                  <span
                    aria-hidden="true"
                    className={cn('inline-block text-xs transition-transform', isOpen && 'rotate-90')}
                  >
                    ▸
                  </span>
                  <span>{day.label}</span>
                </span>
                <span className={cn('text-right text-xs', dayRanges.length === 0 ? 'text-ash' : 'text-ink')}>
                  {summaryText}
                </span>
              </summary>

              <div className="space-y-3 border-t border-line p-4">
                {dayRanges.length === 0 && (
                  <p className="text-sm text-ash">{emptyDayLabel}</p>
                )}
                {dayRanges.map(({ range, index }, shiftIndex) => (
                  <div key={`${day.value}-${index}`} className="flex flex-wrap items-end gap-3">
                    <div className="grid min-w-0 flex-1 grid-cols-2 gap-3">
                      <TextField
                        label={`${day.label} ${itemNoun} ${shiftIndex + 1} starts`}
                        name={`${day.value}-start-${shiftIndex}`}
                        type="time"
                        required
                        value={range.start}
                        onChange={(event) => onChange(updateRange(ranges, index, 'start', event.target.value))}
                      />
                      <TextField
                        label={`${day.label} ${itemNoun} ${shiftIndex + 1} ends`}
                        name={`${day.value}-end-${shiftIndex}`}
                        type="time"
                        min={range.start || undefined}
                        required
                        value={range.end}
                        onChange={(event) => onChange(updateRange(ranges, index, 'end', event.target.value))}
                      />
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="md"
                      aria-label={`Remove ${day.label} ${itemNoun} ${shiftIndex + 1}`}
                      onClick={() => onChange(ranges.filter((_range, rangeIndex) => rangeIndex !== index))}
                    >
                      Remove
                    </Button>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  aria-label={`Add ${itemNoun} for ${day.label}`}
                  onClick={() => {
                    setOpenDays((prev) => ({ ...prev, [day.value]: true }));
                    onChange([...ranges, { dayOfWeek: day.value, start: '', end: '' }]);
                  }}
                >
                  Add {itemNoun}
                </Button>
              </div>
            </details>
          );
        })}
      </div>
    </div>
  );
}

export default function SchedulePage() {
  useDocumentTitle('Schedule');
  const { membership } = useActiveSalon();
  const salonId = membership.salonBusinessId;
  const queryClient = useQueryClient();
  const tabBaseId = useId();
  const tabRefs = useRef<Partial<Record<ScheduleTab, HTMLButtonElement | null>>>({});
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedBranchId = searchParams.get('branch') ?? '';
  const [selectedBranchId, setSelectedBranchId] = useState(requestedBranchId);
  const [activeTab, setActiveTab] = useState<ScheduleTab>('branch');
  const [selectedStaffFilter, setSelectedStaffFilter] = useState<string>('ALL');
  const [branchHoursDraft, setBranchHoursDraft] = useState<WorkingTimeRange[] | null>(null);
  const [slotIntervalDraft, setSlotIntervalDraft] = useState<number | null>(null);
  const [staffDrafts, setStaffDrafts] = useState<Record<string, WorkingTimeRange[]>>({});
  const [specialDate, setSpecialDate] = useState('');
  const [specialClosed, setSpecialClosed] = useState(true);
  const [specialHours, setSpecialHours] = useState<DayTimeRange[]>([{ start: '09:00', end: '17:00' }]);
  const [specialNote, setSpecialNote] = useState('');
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
  const selectedBranchLabel = selectedBranch
    ? `${selectedBranch.name}${selectedBranch.city ? ` (${selectedBranch.city})` : ''}`
    : 'this branch';

  const selectBranch = (nextBranchId: string) => {
    setSelectedBranchId(nextBranchId);
    setSearchParams(nextBranchId ? { branch: nextBranchId } : {}, { replace: true });
  };

  const branchScheduleQuery = useQuery({
    queryKey: ['branch-schedule', salonId, branchId],
    queryFn: () => branchScheduleApi.getSchedule(salonId, branchId),
    enabled: !!branchId,
  });
  const schedulesQuery = useQuery({
    queryKey: ['team-working-hours', salonId, branchId],
    queryFn: () => staffScheduleApi.listTeamWorkingHours(salonId, branchId),
    enabled: !!branchId,
  });

  const minSpecialDate = selectedBranch ? todayInZone(selectedBranch.timezone) : undefined;
  const maxSpecialDate = selectedBranch ? maxAvailabilityDate(selectedBranch.timezone) : undefined;
  const specialDaysQuery = useQuery({
    queryKey: ['branch-special-days', salonId, branchId, minSpecialDate, maxSpecialDate],
    queryFn: () => branchScheduleApi.listSpecialDays(salonId, branchId, minSpecialDate!, maxSpecialDate!),
    enabled: !!branchId && !!minSpecialDate && !!maxSpecialDate,
  });

  const branchSchedule = branchScheduleQuery.data;
  const schedules = schedulesQuery.data ?? [];
  const specialDays = specialDaysQuery.data ?? [];

  useEffect(() => {
    setBranchHoursDraft(null);
    setSlotIntervalDraft(null);
    setStaffDrafts({});
    setSelectedStaffFilter('ALL');
    setSpecialDate(selectedBranch ? todayInZone(selectedBranch.timezone) : '');
    setSpecialClosed(true);
    setSpecialHours([{ start: '09:00', end: '17:00' }]);
    setSpecialNote('');
    setError(null);
    setNotice(null);
  }, [salonId, branchId, selectedBranch?.timezone]);

  const saveBranchSchedule = useMutation({
    mutationFn: (command: SaveBranchSchedule) => branchScheduleApi.saveSchedule(salonId, command.branchId, {
      slotIntervalMinutes: command.slotIntervalMinutes,
      openingHours: sortedRanges(command.openingHours),
      version: command.version,
    }),
    onSuccess: (saved) => {
      setBranchHoursDraft(null);
      setSlotIntervalDraft(null);
      setError(null);
      setNotice(
        saved.openingHours.length > 0
          ? `Opening hours for ${selectedBranchLabel} were saved. Customers can now book times within these hours.`
          : `Opening hours for ${selectedBranchLabel} were cleared. This branch will show no bookable times until opening hours are added.`,
      );
    },
    onError: (reason) => {
      setNotice(null);
      setError(userMessage(reason, 'We could not save branch opening hours.'));
    },
    onSettled: async (_saved, _reason, command) => {
      await queryClient.invalidateQueries({
        queryKey: ['branch-schedule', salonId, command.branchId],
      });
    },
  });

  const saveStaffScheduleMutation = useMutation({
    mutationFn: (command: SaveStaffSchedule) => staffScheduleApi.saveTeamWorkingHours(
      salonId,
      command.staffUserId,
      command.branchId,
      { ranges: sortedRanges(command.ranges) },
    ),
    onSuccess: (_saved, command) => {
      setStaffDrafts((current) => {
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
      // Saving someone's first hours creates their profile, which time off needs.
      await queryClient.invalidateQueries({ queryKey: ['staff-profiles', salonId] });
    },
  });

  const saveSpecialDayMutation = useMutation({
    mutationFn: ({ date, closed, hours, note }: { date: string; closed: boolean; hours: DayTimeRange[]; note?: string }) =>
      branchScheduleApi.setSpecialDay(salonId, branchId, date, {
        closed,
        hours: closed ? [] : hours,
        note: note?.trim() || undefined,
      }),
    onSuccess: async (saved) => {
      setError(null);
      setSpecialNote('');
      setNotice(`Special hours for ${formatDayWithYear(saved.date)} were saved.`);
      await queryClient.invalidateQueries({ queryKey: ['branch-special-days', salonId, branchId] });
    },
    onError: (reason) => {
      setNotice(null);
      setError(userMessage(reason, 'We could not save this special day.'));
    },
  });

  const deleteSpecialDayMutation = useMutation({
    mutationFn: (date: string) => branchScheduleApi.deleteSpecialDay(salonId, branchId, date),
    onSuccess: async (_res, date) => {
      setError(null);
      setNotice(`${formatDayWithYear(date)} reverted to regular weekly hours.`);
      await queryClient.invalidateQueries({ queryKey: ['branch-special-days', salonId, branchId] });
    },
    onError: (reason) => {
      setNotice(null);
      setError(userMessage(reason, 'We could not remove this special day.'));
    },
  });

  const handleSaveBranchSchedule = async (
    event: React.FormEvent<HTMLFormElement>,
    openingHours: WorkingTimeRange[],
    slotIntervalMinutes: number,
  ) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const validation = validateWeeklyRanges(openingHours, 'opening');
    if (validation) {
      setError(validation);
      return;
    }
    // Phase 1 safety check: changing opening hours can invalidate upcoming bookings.
    try {
      const from = new Date();
      const to = new Date();
      to.setDate(to.getDate() + 30);
      const affected = await bookingsApi.affected(salonId, { branchId, from: from.toISOString(), to: to.toISOString(), size: 10 });
      const count = affected.totalItems;
      if (count > 0) {
        const names = affected.items.map((b) => `${b.reference} (${b.customerName}, ${new Date(b.startsAt).toLocaleString()})`).join('; ');
        setError(`This branch has ${count} upcoming booking(s) in the next 30 days. Reschedule/cancel them before changing opening hours. Examples: ${names}`);
        return;
      }
    } catch (reason) {
      setError(userMessage(reason, 'Could not check affected bookings. Please try again.'));
      return;
    }
    saveBranchSchedule.mutate({
      branchId,
      slotIntervalMinutes,
      openingHours,
      version: branchSchedule?.version ?? null,
    });
  };

  const handleSaveStaffSchedule = (
    event: React.FormEvent<HTMLFormElement>,
    staff: TeamStaffWorkingHours,
    ranges: WorkingTimeRange[],
  ) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const validation = validateWeeklyRanges(ranges, 'shift');
    if (validation) {
      setError(`${staff.fullName?.trim() || 'Staff member'} — ${validation}`);
      return;
    }
    saveStaffScheduleMutation.mutate({
      branchId,
      staffUserId: staff.staffUserId,
      fullName: staff.fullName?.trim() || 'Staff member',
      ranges,
    });
  };

  const handleSaveSpecialDay = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const dateError = validateAvailabilityDate(specialDate, selectedBranch?.timezone);
    if (dateError) {
      setError(dateError);
      return;
    }
    if (!specialClosed) {
      if (specialHours.length === 0) {
        setError('Add at least one opening hour range, or mark the day as closed.');
        return;
      }
      for (const h of specialHours) {
        if (!h.start || !h.end) {
          setError('Complete every start and end time for the special day.');
          return;
        }
        if (Temporal.PlainTime.compare(Temporal.PlainTime.from(h.end), Temporal.PlainTime.from(h.start)) <= 0) {
          setError('Special day end time must be after start time.');
          return;
        }
      }
    }
    // Phase 1 safety check: warn if existing bookings are affected by this day change.
    try {
      const from = new Date(`${specialDate}T00:00:00`);
      const to = new Date(`${specialDate}T23:59:59`);
      const affected = await bookingsApi.affected(salonId, { branchId, from: from.toISOString(), to: to.toISOString(), size: 10 });
      const count = affected.totalItems;
      if (count > 0) {
        const names = affected.items.map((b) => `${b.reference} (${b.customerName})`).join('; ');
        setError(`This change affects ${count} existing booking(s) on that day. Reschedule/cancel them first. Examples: ${names}`);
        return;
      }
    } catch (reason) {
      // If the check fails, do not silently apply a risky schedule change.
      setError(userMessage(reason, 'Could not check affected bookings. Please try again.'));
      return;
    }
    saveSpecialDayMutation.mutate({
      date: specialDate,
      closed: specialClosed,
      hours: specialHours,
      note: specialNote,
    });
  };

  const loading = branchesQuery.isLoading
    || (!!branchId && (branchScheduleQuery.isLoading || schedulesQuery.isLoading));
  const queryFailed = branchesQuery.isError
    || (!!branchId && (branchScheduleQuery.isError || schedulesQuery.isError));

  const currentBranchHours = branchHoursDraft ?? branchSchedule?.openingHours ?? [];
  const currentSlotInterval = slotIntervalDraft ?? branchSchedule?.slotIntervalMinutes ?? 15;
  const branchScheduleChanged = branchSchedule
    ? !sameRanges(currentBranchHours, branchSchedule.openingHours)
      || currentSlotInterval !== branchSchedule.slotIntervalMinutes
    : false;
  const branchHasNoOpeningHours = !!branchSchedule && branchSchedule.openingHours.length === 0;

  const visibleStaff = selectedStaffFilter === 'ALL'
    ? schedules
    : schedules.filter((s) => s.staffUserId === selectedStaffFilter);

  const tabs: { id: ScheduleTab; label: string }[] = [
    {
      id: 'branch',
      label: branchHasNoOpeningHours ? 'Branch opening hours (not set)' : 'Branch opening hours',
    },
    { id: 'staff', label: `Staff working hours (${schedules.length})` },
    { id: 'timeOff', label: 'Time off' },
    { id: 'special', label: `Special days (${specialDays.length})` },
  ];

  const activateTab = (tab: ScheduleTab, focusButton = false) => {
    setActiveTab(tab);
    const btn = tabRefs.current[tab];
    if (btn) {
      btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      if (focusButton) btn.focus();
    }
  };

  const onTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;
    if (nextIndex !== null) {
      event.preventDefault();
      activateTab(tabs[nextIndex].id, true);
    }
  };

  return (
    <div className="max-w-5xl space-y-8">
      <header>
        <h1 className="font-display text-4xl">Schedule</h1>
        <p className="mt-2 text-ash">
          Set branch opening hours, each staff member&apos;s weekly working hours and time off. Customers can book when the branch is open and someone is working and not off, in the branch&apos;s local timezone.
        </p>
      </header>

      {error && <Notice>{error}</Notice>}
      {notice && <Notice tone="info">{notice}</Notice>}
      {queryFailed && <Notice>We could not load schedule details. Please try again.</Notice>}
      {loading && <Spinner label="Loading schedules" />}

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
                disabled={saveBranchSchedule.isPending || saveStaffScheduleMutation.isPending}
                onChange={(event) => selectBranch(event.target.value)}
              >
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}{branch.city ? ` — ${branch.city}` : ''}
                  </option>
                ))}
              </SelectField>
              {selectedBranch && (
                <p className="mt-2 text-sm text-ash">
                  Editing schedules for <strong className="font-medium text-ink">{selectedBranchLabel}</strong> · Timezone: {selectedBranch.timezone}.
                </p>
              )}
            </div>

            {branchHasNoOpeningHours && (
              <Notice>
                <strong>Opening hours for {selectedBranchLabel} are not set.</strong> Customers see &ldquo;No times are available&rdquo; even when staff schedules are filled in, until you save opening hours for this branch.
              </Notice>
            )}

            {/* Single-row horizontally scrollable tabs so mobile users don't scroll past 3 full sections */}
            <div>
              <div
                role="tablist"
                aria-label="Schedule sections"
                className="flex flex-nowrap gap-1 overflow-x-auto border-b border-line"
              >
                {tabs.map((tab, index) => {
                  const selected = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      ref={(el) => { tabRefs.current[tab.id] = el; }}
                      id={`${tabBaseId}-${tab.id}-tab`}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      tabIndex={selected ? 0 : -1}
                      onClick={() => activateTab(tab.id)}
                      onKeyDown={(event) => onTabKeyDown(event, index)}
                      className={cn(
                        'relative min-h-11 shrink-0 whitespace-nowrap px-4 py-2.5 text-sm transition-colors',
                        selected ? 'font-medium text-ink' : 'text-ash hover:text-ink',
                      )}
                    >
                      {tab.label}
                      {selected && (
                        <span aria-hidden="true" className="absolute inset-x-0 bottom-0 border-b-2 border-ink" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Panel 1: Branch opening hours & slot grid */}
              <div
                role="tabpanel"
                aria-labelledby={`${tabBaseId}-branch-tab`}
                hidden={activeTab !== 'branch'}
                className="pt-6"
              >
                <section aria-labelledby="branch-hours-heading" className="space-y-5 bg-paper p-5">
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <h2 id="branch-hours-heading" className="font-display text-2xl">
                        Branch opening hours — {selectedBranchLabel}
                      </h2>
                      <p className="mt-1 text-sm text-ash">
                        When {selectedBranchLabel} is open to receive customers and how often booking slots start ({selectedBranch?.timezone}).
                      </p>
                    </div>
                    <div className="w-full sm:w-64">
                      <SelectField
                        label="Select branch"
                        name="openingHoursBranchId"
                        value={branchId}
                        disabled={saveBranchSchedule.isPending || saveStaffScheduleMutation.isPending}
                        onChange={(event) => selectBranch(event.target.value)}
                      >
                        {branches.map((branch) => (
                          <option key={branch.id} value={branch.id}>
                            {branch.name}{branch.city ? ` — ${branch.city}` : ''}
                          </option>
                        ))}
                      </SelectField>
                    </div>
                  </div>
                  <form
                    onSubmit={(event) => handleSaveBranchSchedule(event, currentBranchHours, currentSlotInterval)}
                    className="space-y-6"
                  >
                    <fieldset disabled={saveBranchSchedule.isPending} className="space-y-5">
                      <legend className="sr-only">Branch schedule settings</legend>
                      <div className="max-w-xs">
                        <SelectField
                          label="Booking slot interval"
                          name="slotIntervalMinutes"
                          value={String(currentSlotInterval)}
                          onChange={(event) => {
                            setError(null);
                            setSlotIntervalDraft(Number(event.target.value));
                          }}
                        >
                          {SLOT_INTERVALS.map((minutes) => (
                            <option key={minutes} value={String(minutes)}>Every {minutes} minutes</option>
                          ))}
                        </SelectField>
                      </div>

                      <WeeklyRangesEditor
                        legend="Weekly opening hours"
                        emptyDayLabel="Closed"
                        itemNoun="opening"
                        ranges={currentBranchHours}
                        onChange={(next) => {
                          setError(null);
                          setBranchHoursDraft(next);
                        }}
                      />
                    </fieldset>

                    <div className="flex flex-wrap gap-3">
                      <Button
                        type="submit"
                        disabled={!branchScheduleChanged || saveBranchSchedule.isPending}
                      >
                        {saveBranchSchedule.isPending ? 'Saving…' : 'Save branch hours'}
                      </Button>
                      {branchScheduleChanged && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setBranchHoursDraft(null);
                            setSlotIntervalDraft(null);
                            setError(null);
                          }}
                        >
                          Reset changes
                        </Button>
                      )}
                    </div>
                  </form>
                </section>
              </div>

              {/* Panel 2: Staff weekly working hours */}
              <div
                role="tabpanel"
                aria-labelledby={`${tabBaseId}-staff-tab`}
                hidden={activeTab !== 'staff'}
                className="pt-6"
              >
                <section aria-labelledby="staff-hours-heading" className="space-y-5">
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <h2 id="staff-hours-heading" className="font-display text-2xl">
                        Staff working hours — {selectedBranchLabel}
                      </h2>
                      <p className="mt-1 text-sm text-ash">
                        Set each staff member&apos;s recurring weekly shifts at {selectedBranchLabel}.
                      </p>
                    </div>
                    {schedules.length > 1 && (
                      <div className="w-full sm:w-64">
                        <SelectField
                          label="Filter staff"
                          name="staffFilter"
                          value={selectedStaffFilter}
                          onChange={(event) => setSelectedStaffFilter(event.target.value)}
                        >
                          <option value="ALL">All staff ({schedules.length})</option>
                          {schedules.map((staff) => (
                            <option key={staff.staffUserId} value={staff.staffUserId}>
                              {staff.fullName?.trim() || 'Staff member'}
                            </option>
                          ))}
                        </SelectField>
                      </div>
                    )}
                  </div>

                  {schedules.length === 0 ? (
                    <Notice tone="info">
                      No active Staff members have access to this branch.{' '}
                      <Link className="link-underline font-medium" to="/salon/team">Invite staff from Team</Link>.
                    </Notice>
                  ) : (
                    <ul className="divide-y divide-line bg-paper">
                      {visibleStaff.map((staff) => {
                        const selectedRanges = staffDrafts[staff.staffUserId] ?? staff.ranges;
                        const hasChanges = !sameRanges(selectedRanges, staff.ranges);
                        const headingId = `working-hours-${staff.staffUserId}`;
                        const staffName = staff.fullName?.trim() || 'Staff member';
                        const outsideBranchHours = hasHoursOutsideBranch(selectedRanges, currentBranchHours);

                        return (
                          <li key={staff.staffUserId} className="space-y-5 p-5">
                            <div>
                              <h3 id={headingId} className="font-display text-2xl">
                                {staffName}
                              </h3>
                              {staff.staffTitle && <p className="mt-1 text-sm text-ash">{staff.staffTitle}</p>}
                            </div>

                            {!staff.editable && (
                              <Notice tone="info">
                                This staff member&apos;s schedule includes branches outside your access. Ask an owner to manage their hours.
                              </Notice>
                            )}

                            {outsideBranchHours && (
                              <Notice tone="info">
                                Some of {staffName}&apos;s shifts extend outside the branch&apos;s opening hours. Only times inside the branch&apos;s opening hours are offered to customers.
                              </Notice>
                            )}

                            <form
                              aria-labelledby={headingId}
                              onSubmit={(event) => handleSaveStaffSchedule(event, staff, selectedRanges)}
                              className="space-y-5"
                            >
                              <fieldset disabled={!staff.editable || saveStaffScheduleMutation.isPending} className="space-y-4">
                                <legend className="sr-only">Weekly working hours for {staffName}</legend>
                                <WeeklyRangesEditor
                                  legend="Weekly hours"
                                  emptyDayLabel="Off"
                                  itemNoun="shift"
                                  ranges={selectedRanges}
                                  onChange={(next) => {
                                    setError(null);
                                    setStaffDrafts((current) => ({
                                      ...current,
                                      [staff.staffUserId]: next,
                                    }));
                                  }}
                                />
                              </fieldset>

                              <Button
                                type="submit"
                                disabled={!staff.editable || !hasChanges || saveStaffScheduleMutation.isPending}
                                aria-label={`Save working hours for ${staffName}`}
                              >
                                {saveStaffScheduleMutation.isPending ? 'Saving…' : 'Save working hours'}
                              </Button>
                            </form>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>

              {/* Panel 3: Staff time off */}
              <div
                role="tabpanel"
                aria-labelledby={`${tabBaseId}-timeOff-tab`}
                hidden={activeTab !== 'timeOff'}
                className="pt-6"
              >
                {selectedBranch && (
                  <TimeOffPanel
                    key={branchId}
                    salonId={salonId}
                    timeZone={selectedBranch.timezone}
                    team={schedules}
                    active={activeTab === 'timeOff'}
                  />
                )}
              </div>

              {/* Panel 4: Special days & closures */}
              <div
                role="tabpanel"
                aria-labelledby={`${tabBaseId}-special-tab`}
                hidden={activeTab !== 'special'}
                className="pt-6"
              >
                <section aria-labelledby="special-days-heading" className="space-y-5 bg-paper p-5">
                  <div>
                    <h2 id="special-days-heading" className="font-display text-2xl">
                      Special days &amp; holidays — {selectedBranchLabel}
                    </h2>
                    <p className="mt-1 text-sm text-ash">
                      Override regular weekly hours for {selectedBranchLabel} on a single date (for public holidays, maintenance, or extended hours).
                    </p>
                  </div>

                  <form onSubmit={handleSaveSpecialDay} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <TextField
                        label="Date"
                        name="specialDate"
                        type="date"
                        min={minSpecialDate}
                        max={maxSpecialDate}
                        required
                        value={specialDate}
                        onChange={(event) => setSpecialDate(event.target.value)}
                      />
                      <TextField
                        label="Note (optional)"
                        name="specialNote"
                        maxLength={200}
                        placeholder="e.g. Public holiday"
                        value={specialNote}
                        onChange={(event) => setSpecialNote(event.target.value)}
                      />
                    </div>

                    <label className="flex min-h-11 items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={specialClosed}
                        onChange={(event) => setSpecialClosed(event.target.checked)}
                      />
                      Branch is closed all day on this date
                    </label>

                    {!specialClosed && (
                      <div className="space-y-3 border border-line p-4">
                        {specialHours.map((range, index) => (
                          <div key={index} className="flex flex-wrap items-end gap-3">
                            <div className="grid min-w-0 flex-1 grid-cols-2 gap-3">
                              <TextField
                                label={`Opening ${index + 1} starts`}
                                type="time"
                                required
                                value={range.start}
                                onChange={(event) => setSpecialHours((prev) => prev.map((r, i) => (
                                  i === index ? { ...r, start: event.target.value } : r
                                )))}
                              />
                              <TextField
                                label={`Opening ${index + 1} ends`}
                                type="time"
                                min={range.start || undefined}
                                required
                                value={range.end}
                                onChange={(event) => setSpecialHours((prev) => prev.map((r, i) => (
                                  i === index ? { ...r, end: event.target.value } : r
                                )))}
                              />
                            </div>
                            {specialHours.length > 1 && (
                              <Button
                                type="button"
                                variant="outline"
                                onClick={() => setSpecialHours((prev) => prev.filter((_, i) => i !== index))}
                              >
                                Remove
                              </Button>
                            )}
                          </div>
                        ))}
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setSpecialHours((prev) => [...prev, { start: '', end: '' }])}
                        >
                          Add hours
                        </Button>
                      </div>
                    )}

                    <Button type="submit" disabled={saveSpecialDayMutation.isPending}>
                      {saveSpecialDayMutation.isPending ? 'Saving…' : 'Save special day'}
                    </Button>
                  </form>

                  {specialDays.length > 0 && (
                    <ul className="divide-y divide-line border-t border-line pt-2">
                      {specialDays.map((day) => (
                        <li key={day.date} className="flex flex-wrap items-center justify-between gap-4 py-3">
                          <div>
                            <p className="font-medium">
                              {formatDayWithYear(day.date)} · {day.closed
                                ? 'Closed'
                                : day.hours.map((h) => `${h.start}–${h.end}`).join(', ')}
                            </p>
                            {day.note && <p className="text-sm text-ash">{day.note}</p>}
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            disabled={deleteSpecialDayMutation.isPending}
                            onClick={() => deleteSpecialDayMutation.mutate(day.date)}
                          >
                            Revert to weekly hours
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </div>
          </>
        )
      )}
    </div>
  );
}

