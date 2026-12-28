import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { catalogueApi } from '@/api/catalogue.api';
import { membersApi } from '@/api/members.api';
import { salonApi } from '@/api/salon.api';
import { isApiError, userMessage } from '@/api/errors';
import Button from '@/components/ui/Button';
import { Notice, SelectField, TextField } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { todayInZone } from '@/lib/dates';
import { useActiveSalon } from './ActiveSalon';
import { useBookingClash } from './useBookingClash';

function toggleId(ids: string[], id: string, checked: boolean): string[] {
  if (checked) return ids.includes(id) ? ids : [...ids, id];
  return ids.filter((current) => current !== id);
}

function sameIds(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((id) => right.includes(id));
}

interface SaveAssignments {
  branchId: string;
  userId: string;
  memberName: string;
  currentServiceIds: string[];
  selectedServiceIds: string[];
  effectiveFrom: string;
}

export default function StaffServicesPage() {
  useDocumentTitle('Staff');
  const { membership } = useActiveSalon();
  const salonId = membership.salonBusinessId;
  const queryClient = useQueryClient();
  const { guard, clashDialog } = useBookingClash(salonId);
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState(() => todayInZone());
  const [serviceDrafts, setServiceDrafts] = useState<Record<string, string[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const branchesQuery = useQuery({
    queryKey: ['branches', salonId],
    queryFn: () => salonApi.listBranches(salonId),
  });
  const membersQuery = useQuery({
    queryKey: ['members', salonId],
    queryFn: () => membersApi.listMembers(salonId),
  });

  const branches = branchesQuery.data ?? [];
  const manageableBranchIds = membership.role === 'MANAGER' && membership.branchIds.length > 0
    ? membership.branchIds
    : null;
  const activeBranches = branches.filter((branch) => branch.status === 'ACTIVE'
    && (!manageableBranchIds || manageableBranchIds.includes(branch.id)));
  const branchId = activeBranches.some((branch) => branch.id === selectedBranchId)
    ? selectedBranchId
    : activeBranches[0]?.id ?? '';
  const offeringsQuery = useQuery({
    queryKey: ['branch-offerings', salonId, branchId],
    queryFn: () => catalogueApi.listBranchOfferings(salonId, branchId),
    enabled: !!branchId,
  });
  const eligibilityQuery = useQuery({
    queryKey: ['staff-service-eligibilities', salonId, branchId],
    queryFn: () => catalogueApi.listStaffServiceEligibilities(salonId, branchId),
    enabled: !!branchId,
  });

  const activeStaff = (membersQuery.data ?? []).filter((member) =>
    member.role === 'STAFF'
    && member.status === 'ACTIVE'
    && (!branchId || member.branchIds.length === 0 || member.branchIds.includes(branchId)));
  const offerings = offeringsQuery.data ?? [];
  const eligibilities = eligibilityQuery.data ?? [];

  useEffect(() => {
    setServiceDrafts({});
    setError(null);
    setNotice(null);
  }, [salonId, branchId]);

  const saveAssignments = useMutation({
    mutationFn: async (command: SaveAssignments) => {
      const current = new Set(command.currentServiceIds);
      const selected = new Set(command.selectedServiceIds);
      for (const serviceId of command.currentServiceIds) {
        if (!selected.has(serviceId)) {
          const service = offerings.find((offering) => offering.serviceId === serviceId)?.name ?? 'this service';
          await guard(`${command.memberName} no longer does ${service}`, (bookingDecisions) =>
            catalogueApi.removeStaffServiceEligibility(
              salonId, command.branchId, command.userId, serviceId, bookingDecisions,
            ));
        }
      }
      for (const serviceId of command.selectedServiceIds) {
        if (!current.has(serviceId)) {
          await catalogueApi.assignStaffToService(
            salonId,
            command.branchId,
            command.userId,
            serviceId,
            { effectiveFrom: command.effectiveFrom },
          );
        }
      }
    },
    onSuccess: async (_result, command) => {
      setServiceDrafts((drafts) => {
        const next = { ...drafts };
        delete next[command.userId];
        return next;
      });
      setError(null);
      setNotice(`${command.memberName}'s service assignments were updated.`);
    },
    onError: (reason, command) => {
      setServiceDrafts((drafts) => {
        const next = { ...drafts };
        delete next[command.userId];
        return next;
      });
      setNotice(null);
      const message = userMessage(reason, 'We could not save these service assignments.');
      setError(isApiError(reason) && reason.code === 'CHANGE_ABANDONED'
        ? `${message} The list below shows what is saved.`
        : `${message} Some changes may have been saved; review the refreshed list before trying again.`);
    },
    onSettled: async (_result, _reason, command) => {
      await queryClient.invalidateQueries({
        queryKey: ['staff-service-eligibilities', salonId, command.branchId],
      });
    },
  });

  const saveMemberServices = (
    event: React.FormEvent<HTMLFormElement>,
    member: (typeof activeStaff)[number],
    currentServiceIds: string[],
    selectedServiceIds: string[],
  ) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!effectiveFrom) {
      setError('Choose an effective date for new service assignments.');
      return;
    }
    saveAssignments.mutate({
      branchId,
      userId: member.userId,
      memberName: member.fullName?.trim() || member.email || 'Staff member',
      currentServiceIds,
      selectedServiceIds,
      effectiveFrom,
    });
  };

  const loading = branchesQuery.isLoading
    || membersQuery.isLoading
    || (!!branchId && (offeringsQuery.isLoading || eligibilityQuery.isLoading));
  const queryFailed = branchesQuery.isError
    || membersQuery.isError
    || (!!branchId && (offeringsQuery.isError || eligibilityQuery.isError));

  return (
    <div className="max-w-4xl space-y-8">
      <header>
        <h1 className="font-display text-4xl">Staff</h1>
        <p className="mt-2 text-ash">
          Manage which services each active staff member can perform at each branch.
          Staff and job titles come from Team invitations.
        </p>
      </header>

      {error && <Notice>{error}</Notice>}
      {notice && <Notice tone="info">{notice}</Notice>}
      {queryFailed && <Notice>We could not load staff service assignments. Please try again.</Notice>}
      {loading && <Spinner label="Loading staff service assignments" />}

      {!loading && !queryFailed && (
        <>
          {activeBranches.length === 0 ? (
            <Notice tone="info">There are no active branches available to manage.</Notice>
          ) : (
            <>
              <div className="grid gap-5 sm:grid-cols-2">
                <SelectField
                  label="Branch"
                  name="branchId"
                  value={branchId}
                  disabled={saveAssignments.isPending}
                  onChange={(event) => setSelectedBranchId(event.target.value)}
                >
                  {activeBranches.map((branch) => (
                    <option key={branch.id} value={branch.id}>{branch.name}</option>
                  ))}
                </SelectField>
                <TextField
                  label="Assignments start on"
                  type="date"
                  name="effectiveFrom"
                  required
                  disabled={saveAssignments.isPending}
                  value={effectiveFrom}
                  onChange={(event) => setEffectiveFrom(event.target.value)}
                  hint="This date applies to newly selected services. Existing assignments are unchanged."
                />
              </div>

              {activeStaff.length === 0 ? (
                <Notice tone="info">
                  No active Staff members have access to this branch.{' '}
                  <Link className="link-underline font-medium" to="/salon/team">Invite staff from Team</Link>.
                </Notice>
              ) : (
                <section id="service-links" className="space-y-4">
                  <h2 className="font-display text-2xl">Service assignments</h2>
                  {offerings.length === 0 ? (
                    <Notice tone="info">Add services to the salon menu before assigning them to staff.</Notice>
                  ) : (
                    <ul className="divide-y divide-line bg-paper">
                      {activeStaff.map((member) => {
                        const currentServiceIds = eligibilities
                          .filter((eligibility) => eligibility.staffUserId === member.userId)
                          .map((eligibility) => eligibility.serviceId);
                        const selectedServiceIds = serviceDrafts[member.userId] ?? currentServiceIds;
                        const hasChanges = !sameIds(selectedServiceIds, currentServiceIds);
                        const headingId = `staff-services-${member.membershipId}`;

                        return (
                          <li key={member.membershipId} className="space-y-4 p-5">
                            <div>
                              <h3 id={headingId} className="font-medium">
                                {member.fullName?.trim() || member.email || 'Staff member'}
                                <span className="text-sm text-ash">
                                  {' · '}{member.staffTitle?.trim() || 'Staff'}
                                </span>
                              </h3>
                              {member.email && <p className="mt-1 text-sm text-ash">{member.email}</p>}
                            </div>

                            <form
                              aria-labelledby={headingId}
                              onSubmit={(event) => saveMemberServices(
                                event, member, currentServiceIds, selectedServiceIds,
                              )}
                              className="space-y-4"
                            >
                              <fieldset>
                                <legend className="text-sm font-medium">Services they can perform</legend>
                                <div className="mt-2 grid gap-x-6 sm:grid-cols-2">
                                  {offerings.map((offering) => {
                                    const checked = selectedServiceIds.includes(offering.serviceId);
                                    const assignable = offering.offered && offering.serviceStatus === 'ACTIVE';
                                    const unavailable = !assignable && !checked;
                                    const status = offering.serviceStatus !== 'ACTIVE'
                                      ? ' (inactive)'
                                      : !offering.offered ? ' (not offered at this branch)' : '';
                                    return (
                                      <label
                                        key={offering.serviceId}
                                        className="flex min-h-11 items-center gap-2 text-sm"
                                      >
                                        <input
                                          type="checkbox"
                                          name={`services-${member.membershipId}`}
                                          value={offering.serviceId}
                                          checked={checked}
                                          disabled={unavailable || saveAssignments.isPending}
                                          onChange={(event) => setServiceDrafts((drafts) => ({
                                            ...drafts,
                                            [member.userId]: toggleId(
                                              selectedServiceIds,
                                              offering.serviceId,
                                              event.target.checked,
                                            ),
                                          }))}
                                        />
                                        {offering.name}{status}
                                      </label>
                                    );
                                  })}
                                </div>
                              </fieldset>
                              <Button type="submit" disabled={!hasChanges || saveAssignments.isPending}>
                                {saveAssignments.isPending ? 'Saving…' : 'Save services'}
                              </Button>
                            </form>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              )}
            </>
          )}
        </>
      )}

      {clashDialog}
    </div>
  );
}
