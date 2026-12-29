import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { userMessage } from '@/api/errors';
import { membersApi } from '@/api/members.api';
import type { Branch, ChangeMemberAccessRequest, SalonMember, SalonRole } from '@/api/types';
import Button from '@/components/ui/Button';
import { Notice } from '@/components/ui/Form';
import EditMemberForm from './EditMemberForm';
import { ROLE_LABELS } from './teamRoles';
import type { useBookingClash } from './useBookingClash';

type Panel = 'edit' | 'block' | 'remove';
type Change =
  | { kind: 'edit'; changes: ChangeMemberAccessRequest }
  | { kind: 'block' | 'unblock' | 'remove' };

/**
 * One person in the team, with everything the signed-in user may do to their access. Changes that take someone off
 * the schedule go through `guard`, so their upcoming bookings are kept, moved or cancelled first.
 */
export default function TeamMember({ salonId, member, branches, roles, canGiveEveryBranch, guard, onRemoved }: {
  salonId: string;
  member: SalonMember;
  /** The branches the signed-in user may give. */
  branches: Branch[];
  roles: SalonRole[];
  canGiveEveryBranch: boolean;
  guard: ReturnType<typeof useBookingClash>['guard'];
  onRemoved: (name: string) => void;
}) {
  const queryClient = useQueryClient();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [saved, setSaved] = useState('');
  const openedBy = useRef<HTMLButtonElement | null>(null);

  const name = member.fullName?.trim() || member.email || 'this person';
  const blocked = member.status === 'SUSPENDED';
  const isStaff = member.role === 'STAFF';
  const branchNames = new Map(branches.map((branch) => [branch.id, branch.name]));

  const change = useMutation({
    mutationFn: (command: Change) => {
      const id = member.membershipId;
      switch (command.kind) {
        case 'edit':
          return guard(`Edit ${name}`, (bookingDecisions) =>
            membersApi.changeAccess(salonId, id, { ...command.changes, bookingDecisions }));
        case 'block':
          return guard(`Block ${name}`, (bookingDecisions) => membersApi.suspendMember(salonId, id, bookingDecisions));
        case 'remove':
          return guard(`Remove ${name}`, (bookingDecisions) => membersApi.removeMember(salonId, id, bookingDecisions));
        case 'unblock':
          return membersApi.reactivateMember(salonId, id);
      }
    },
    onSuccess: (_member, command) => {
      if (command.kind === 'remove') {
        onRemoved(name);
        return;
      }
      setPanel(null);
      setSaved(savedMessage(command, member));
    },
    onSettled: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: ['members', salonId] }),
      queryClient.invalidateQueries({ queryKey: ['bookable-staff'] }),
      queryClient.invalidateQueries({ queryKey: ['marketplace'] }),
    ]),
  });

  const open = (next: Panel) => (event: React.MouseEvent<HTMLButtonElement>) => {
    openedBy.current = event.currentTarget;
    change.reset();
    setSaved('');
    setPanel(next);
  };
  const close = () => {
    setPanel(null);
    change.reset();
  };
  // Back to the button it came from, once that can take the focus again.
  useEffect(() => {
    if (panel || change.isPending) return;
    openedBy.current?.focus();
    openedBy.current = null;
  }, [panel, change.isPending]);
  const unblock = () => {
    setPanel(null);
    setSaved('');
    change.mutate({ kind: 'unblock' });
  };

  return (
    <li className="space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="break-words font-medium">
            {name}
            <span className="text-xs text-ash"> · {member.staffTitle ?? ROLE_LABELS[member.role]}</span>
            {blocked && <span className="ml-2 border border-ink px-2 py-0.5 text-xs">Blocked</span>}
          </p>
          {member.email && member.email !== name && <p className="mt-1 break-words text-sm text-ash">{member.email}</p>}
          <p className="mt-1 text-sm text-ash">
            {member.branchIds.length ? member.branchIds.map((id) => branchNames.get(id) ?? 'Another branch').join(', ') : 'All branches'}
          </p>
        </div>
        {member.manageable && (
          <div role="group" aria-label={name} className="flex flex-wrap gap-2">
            <Button variant="outline" aria-expanded={panel === 'edit'} disabled={change.isPending} onClick={open('edit')}>Edit</Button>
            <Button
              variant="outline"
              aria-expanded={blocked ? undefined : panel === 'block'}
              disabled={change.isPending}
              onClick={blocked ? unblock : open('block')}
            >
              {blocked ? 'Unblock' : 'Block'}
            </Button>
            <Button variant="outline" aria-expanded={panel === 'remove'} disabled={change.isPending} onClick={open('remove')}>Remove</Button>
          </div>
        )}
        {!member.manageable && member.role !== 'OWNER' && (
          <p className="text-xs text-ash">Also has access to other branches. Only the owner can change this.</p>
        )}
      </div>

      <p role="status" className="text-sm font-medium empty:hidden">{saved}</p>
      {change.isError && <Notice>{userMessage(change.error, 'We could not save this change. Please try again.')}</Notice>}

      {panel === 'edit' && (
        <EditMemberForm
          member={member}
          name={name}
          branches={branches}
          roles={roles}
          canGiveEveryBranch={canGiveEveryBranch}
          saving={change.isPending}
          onSave={(changes) => change.mutate({ kind: 'edit', changes })}
          onBack={close}
        />
      )}
      {panel === 'block' && (
        <ConfirmPanel title={`Block ${name}?`} action="Block" saving={change.isPending} onConfirm={() => change.mutate({ kind: 'block' })} onBack={close}>
          <p>They can&apos;t open this salon until you unblock them.{isStaff && ' Customers can’t book them either.'}</p>
          {isStaff && <p>If they have upcoming bookings, you choose what happens to each one before anything is saved.</p>}
        </ConfirmPanel>
      )}
      {panel === 'remove' && (
        <ConfirmPanel title={`Remove ${name} from the team?`} action="Remove" saving={change.isPending} onConfirm={() => change.mutate({ kind: 'remove' })} onBack={close}>
          <p>Their access ends right away and they are signed out on every device. Past bookings stay in your records, and you can invite them again later.</p>
          {isStaff && <p>If they have upcoming bookings, you choose what happens to each one before anything is saved.</p>}
        </ConfirmPanel>
      )}
    </li>
  );
}

function savedMessage(command: Change, before: SalonMember): string {
  switch (command.kind) {
    case 'block':
      return 'Blocked. They can’t open this salon until you unblock them.';
    case 'unblock':
      return 'Unblocked. They can use this salon again.';
    case 'edit':
      return command.changes.role === 'STAFF' && before.role !== 'STAFF'
        ? 'Saved. Give them services on the Staff page and working hours on the Schedule page, so customers can book them.'
        : 'Saved.';
    case 'remove':
      return '';
  }
}

function ConfirmPanel({ title, action, saving, onConfirm, onBack, children }: {
  title: string;
  action: string;
  saving: boolean;
  onConfirm: () => void;
  onBack: () => void;
  children: React.ReactNode;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => titleRef.current?.focus(), []);

  return (
    <section aria-label={title} className="space-y-4 border border-ink p-4">
      <h3 ref={titleRef} tabIndex={-1} className="break-words font-display text-xl outline-none">{title}</h3>
      <div className="space-y-2 text-sm">{children}</div>
      <div className="flex flex-wrap gap-3">
        <Button disabled={saving} onClick={onConfirm}>{saving ? 'Saving…' : action}</Button>
        <Button variant="outline" disabled={saving} onClick={onBack}>Go back</Button>
      </div>
    </section>
  );
}
