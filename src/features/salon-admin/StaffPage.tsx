import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { membersApi } from '@/api/members.api';
import { salonApi } from '@/api/salon.api';
import type { SalonRole } from '@/api/types';
import { userMessage } from '@/api/errors';
import Button from '@/components/ui/Button';
import { Notice, SelectField, TextField } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useActiveSalon } from './ActiveSalon';

const OWNER_INVITABLE_ROLES: SalonRole[] = ['MANAGER', 'RECEPTIONIST', 'STAFF'];
const MANAGER_INVITABLE_ROLES: SalonRole[] = ['RECEPTIONIST', 'STAFF'];
const ROLE_LABELS: Record<SalonRole, string> = {
  OWNER: 'Salon owner',
  MANAGER: 'Manager',
  RECEPTIONIST: 'Receptionist',
  STAFF: 'Staff',
};

export default function StaffPage() {
  useDocumentTitle('Team');
  const { membership } = useActiveSalon();
  const salonId = membership.salonBusinessId;
  const canViewAllRoles = membership.role === 'OWNER';
  const invitableRoles = membership.role === 'OWNER' ? OWNER_INVITABLE_ROLES : MANAGER_INVITABLE_ROLES;
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<SalonRole>('STAFF');
  const [staffTitle, setStaffTitle] = useState('');
  const [branchIds, setBranchIds] = useState<string[]>([]);
  const [createdInvite, setCreatedInvite] = useState<{ token: string; email: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setBranchIds(membership.role === 'MANAGER' ? membership.branchIds : []);
    setRole((current) => invitableRoles.includes(current) ? current : 'STAFF');
  }, [membership.salonBusinessId, membership.branchIds.join(','), membership.role]);

  const branchesQuery = useQuery({ queryKey: ['branches', salonId], queryFn: () => salonApi.listBranches(salonId) });
  const membersQuery = useQuery({ queryKey: ['members', salonId], queryFn: () => membersApi.listMembers(salonId) });
  const invitationsQuery = useQuery({ queryKey: ['member-invitations', salonId], queryFn: () => membersApi.listInvitations(salonId) });
  const branches = branchesQuery.data ?? [];
  const branchNames = new Map(branches.map((branch) => [branch.id, branch.name]));
  // The API also returns people who were removed (REVOKED), for history
  const visibleMembers = (membersQuery.data ?? []).filter((member) => member.status !== 'REVOKED'
    && (canViewAllRoles || (member.role !== 'OWNER' && member.role !== 'MANAGER')));
  const visibleInvitations = (invitationsQuery.data ?? []).filter((invitation) =>
    canViewAllRoles || (invitation.role !== 'OWNER' && invitation.role !== 'MANAGER'));

  const refresh = async () => {
    setError(null);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['members', salonId] }),
      queryClient.invalidateQueries({ queryKey: ['member-invitations', salonId] }),
    ]);
  };
  const invite = useMutation({
    mutationFn: () => membersApi.invite(salonId, {
      email: email.trim(),
      role,
      ...(role === 'STAFF' ? { staffTitle: staffTitle.trim() } : {}),
      branchIds,
    }),
    onSuccess: async (created) => {
      if (created.token) {
        setCreatedInvite({ token: created.token, email: created.email });
        setNotice('Invitation created. The link is also shown here because this is a development environment.');
      } else {
        setCreatedInvite(null);
        setNotice(`We are emailing the invitation to ${created.email}. The link works for 7 days.`);
      }
      setEmail('');
      setStaffTitle('');
      setBranchIds([]);
      setError(null);
      await refresh();
    },
    onError: (reason) => setError(userMessage(reason, 'We could not create the invitation.')),
  });
  const cancelInvite = useMutation({
    mutationFn: (id: string) => membersApi.cancelInvitation(salonId, id),
    onSuccess: refresh,
    onError: (reason) => setError(userMessage(reason, 'We could not cancel the invitation.')),
  });
  const revokeMember = useMutation({
    mutationFn: (membershipId: string) => membersApi.revokeMember(salonId, membershipId),
    onSuccess: refresh,
    onError: (reason) => setError(userMessage(reason, 'We could not revoke this membership.')),
  });

  const submitInvite = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    if (role === 'STAFF' && !staffTitle.trim()) {
      setError('Enter a job title for this staff member.');
      return;
    }
    invite.mutate();
  };

  const invitationUrl = createdInvite
    ? `${window.location.origin}/accept-invitation?token=${encodeURIComponent(createdInvite.token)}`
    : '';
  const copyInvitation = async () => {
    try {
      await navigator.clipboard.writeText(invitationUrl);
      setNotice('Invitation link copied. Share it directly with the invited person.');
    } catch {
      setError('Clipboard access is unavailable. Select and copy the invitation link below.');
    }
  };

  const loading = branchesQuery.isLoading || membersQuery.isLoading || invitationsQuery.isLoading;
  const failed = branchesQuery.isError || membersQuery.isError || invitationsQuery.isError;

  return (
    <div className="max-w-4xl space-y-10">
      <header>
        <h1 className="font-display text-4xl">Team</h1>
        <p className="mt-2 text-ash">Invite team members and manage salon access.</p>
      </header>

      {error && <Notice>{error}</Notice>}
      {notice && <Notice tone="info">{notice}</Notice>}
      {failed && <Notice>We could not load team details. Please try again.</Notice>}
      {loading && <Spinner label="Loading team" />}

      {createdInvite && (
        <section className="space-y-3 border border-line bg-paper p-5">
          <h2 className="font-display text-2xl">Invitation link for {createdInvite.email}</h2>
          <p className="text-sm text-ash">This secret link is shown only once. Share it with the invited person using a trusted channel.</p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <TextField label="Invitation link" readOnly value={invitationUrl} />
            <Button className="self-end" variant="outline" onClick={() => void copyInvitation()}>Copy link</Button>
          </div>
          <Button variant="outline" onClick={() => setCreatedInvite(null)}>Dismiss</Button>
        </section>
      )}

      {!loading && (
        <>
          <section className="space-y-5">
            <h2 className="font-display text-2xl">Invite a team member</h2>
            <form onSubmit={submitInvite} className="space-y-5 bg-paper p-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <TextField label="Email" type="email" autoComplete="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
                <SelectField label="Access role" value={role} onChange={(event) => {
                  const selected = invitableRoles.find((option) => option === event.target.value);
                  if (selected) setRole(selected);
                }}>
                  {invitableRoles.map((option) => <option key={option} value={option}>{ROLE_LABELS[option]}</option>)}
                </SelectField>
                {role === 'STAFF' && (
                  <TextField
                    label="Job title"
                    maxLength={80}
                    autoComplete="organization-title"
                    placeholder="e.g. Beautician or Stylist"
                    value={staffTitle}
                    onChange={(event) => setStaffTitle(event.target.value)}
                  />
                )}
              </div>
              <fieldset>
                <legend className="text-sm font-medium">Branch access</legend>
                <p className="mt-1 text-xs text-ash">
                  {membership.role === 'MANAGER' && membership.branchIds.length > 0
                    ? 'Team members can only be assigned to branches within your own access.'
                    : 'Leave all branches unchecked to allow access to every branch.'}
                </p>
                <div className="mt-3 flex flex-wrap gap-4">
                  {branches.filter((branch) => branch.status === 'ACTIVE').map((branch) => (
                    <label key={branch.id} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={branchIds.includes(branch.id)}
                        onChange={(event) => setBranchIds((ids) => event.target.checked
                          ? [...ids, branch.id]
                          : ids.filter((id) => id !== branch.id))}
                      />
                      {branch.name}
                    </label>
                  ))}
                  {branches.filter((branch) => branch.status === 'ACTIVE').length === 0 && <span className="text-sm text-ash">No active branches.</span>}
                </div>
              </fieldset>
              <Button type="submit" disabled={invite.isPending}>{invite.isPending ? 'Creating invitation…' : 'Create invitation'}</Button>
            </form>
          </section>

          <section className="space-y-5">
            <h2 className="font-display text-2xl">Active members</h2>
            <ul className="divide-y divide-line bg-paper">
              {visibleMembers.map((member) => (
                <li key={member.userId} className="flex flex-wrap items-center justify-between gap-4 p-4">
                  <div>
                    <p className="font-medium">
                      {member.fullName?.trim() || member.email || member.userId}
                      <span className="text-xs text-ash"> · {member.staffTitle ?? ROLE_LABELS[member.role]} · {member.status}</span>
                    </p>
                    {member.email && <p className="mt-1 text-sm text-ash">{member.email}</p>}
                    <p className="mt-1 text-sm text-ash">{member.branchIds.length ? member.branchIds.map((id) => branchNames.get(id) ?? id).join(', ') : 'All branches'}</p>
                  </div>
                  {member.manageable && <Button variant="outline" disabled={revokeMember.isPending} onClick={() => {
                    if (window.confirm('Revoke this member’s access to the salon?')) revokeMember.mutate(member.membershipId);
                  }}>Revoke access</Button>}
                  {!member.manageable && member.role !== 'OWNER' && (
                    <p className="text-xs text-ash">Also has access to other branches. Only the owner can change this.</p>
                  )}
                </li>
              ))}
              {visibleMembers.length === 0 && <li className="p-4 text-sm text-ash">No active members found.</li>}
            </ul>
          </section>

          <section className="space-y-5">
            <h2 className="font-display text-2xl">Pending invitations</h2>
            <ul className="divide-y divide-line bg-paper">
              {visibleInvitations.map((invitation) => (
                <li key={invitation.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                  <div>
                    <p className="font-medium">{invitation.email} <span className="text-xs text-ash">· {invitation.staffTitle ?? ROLE_LABELS[invitation.role]}</span></p>
                    <p className="mt-1 text-sm text-ash">
                      {invitation.branchIds.length ? invitation.branchIds.map((id) => branchNames.get(id) ?? id).join(', ') : 'All branches'}
                      {' · Expires '}{new Date(invitation.expiresAt).toLocaleString()}
                    </p>
                  </div>
                  {invitation.manageable
                    ? <Button variant="outline" disabled={cancelInvite.isPending} onClick={() => cancelInvite.mutate(invitation.id)}>Cancel invitation</Button>
                    : <p className="text-xs text-ash">Also covers other branches. Only the owner can cancel this.</p>}
                </li>
              ))}
              {visibleInvitations.length === 0 && <li className="p-4 text-sm text-ash">No pending invitations.</li>}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
