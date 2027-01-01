import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { platformApi } from '@/api/platform.api';
import { userMessage } from '@/api/errors';
import type { TeamMember, TeamRole } from '@/api/types';
import Button from '@/components/ui/Button';
import { Notice, SelectField, TextField } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import { useAuth } from '@/features/auth/AuthProvider';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { TEAM_ROLE_NAMES } from '@/lib/identity';
import { PageHeader, Section, Tag } from './parts';

const ROLES = Object.keys(TEAM_ROLE_NAMES) as TeamRole[];

/** What each role can open: see NAV in PlatformPages. */
const ROLE_TEXT: Record<TeamRole, string> = {
  PLATFORM_ADMIN: 'Can do everything: decide on salons, block accounts, see the activity log and change this team.',
  PLATFORM_SUPPORT: 'Helps customers and salons: finds bookings and customers, sees salons, handles complaints, and hides or restores reviews.',
  PLATFORM_FINANCE: 'Sees salons and reports, and downloads reports. No customers or bookings by name.',
};

const TEAM_KEY = ['platform-team'];

/** J14: who works for Glamora, and what each person may do. */
export default function TeamPage() {
  useDocumentTitle('Team');
  const team = useQuery({ queryKey: TEAM_KEY, queryFn: platformApi.team, staleTime: 0 });
  const [saved, setSaved] = useState<string | null>(null);

  return (
    <div className="max-w-4xl space-y-10">
      <PageHeader title="Team" description="Who works for Glamora, and what each person can do." />
      {saved && <Notice tone="info">{saved}</Notice>}

      <Section title="People">
        {team.isLoading && <Spinner label="Loading the team" />}
        {team.isError && <Notice>{userMessage(team.error, 'We could not load the team.')}</Notice>}
        {team.data && (
          <ul className="divide-y divide-line border border-line bg-paper">
            {team.data.map((member) => <Member key={`${member.userId}-${member.role}`} member={member} onSaved={setSaved} />)}
          </ul>
        )}
      </Section>

      <AddPerson onSaved={setSaved} />
    </div>
  );
}

function RoleField({ value, onChange }: { value: TeamRole; onChange: (role: TeamRole) => void }) {
  return (
    <SelectField label="Role" value={value} onChange={(event) => onChange(event.target.value as TeamRole)}>
      {ROLES.map((role) => <option key={role} value={role}>{TEAM_ROLE_NAMES[role]}</option>)}
    </SelectField>
  );
}

function Member({ member, onSaved }: { member: TeamMember; onSaved: (text: string | null) => void }) {
  const { me } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState(member.role);
  const isMe = me?.id === member.userId;

  // Also after an error: another admin may have changed the team already.
  const refresh = () => queryClient.invalidateQueries({ queryKey: TEAM_KEY });
  const change = useMutation({
    mutationFn: () => platformApi.changeTeamRole(member.userId, role),
    onMutate: () => onSaved(null),
    onSuccess: () => onSaved(`${member.fullName} now has the role ${TEAM_ROLE_NAMES[role]}. They get an email about it.`),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: () => platformApi.removeTeamMember(member.userId),
    onMutate: () => onSaved(null),
    onSuccess: () => onSaved(`${member.fullName} is no longer on the team. Their own account stays.`),
    onSettled: refresh,
  });
  const busy = change.isPending || remove.isPending;
  const error = change.error ?? remove.error;

  return (
    <li className="space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-medium">
            <span className="break-words">{member.fullName}</span>
            {isMe && <Tag>You</Tag>}
          </p>
          <p className="break-words text-sm text-ash">{member.email}</p>
          {member.configured && <p className="mt-1 text-xs text-ash">Admin through the server settings, so only changed there.</p>}
        </div>
        <div className="flex items-center gap-4">
          <span className="text-sm">{TEAM_ROLE_NAMES[member.role]}</span>
          {!isMe && !member.configured && !open && (
            <Button variant="outline" aria-label={`Change ${member.fullName}`} onClick={() => setOpen(true)}>Change</Button>
          )}
        </div>
      </div>
      {open && (
        <form
          aria-label={`Change ${member.fullName}`}
          className="space-y-4 border border-ink p-4"
          onSubmit={(event: FormEvent) => { event.preventDefault(); remove.reset(); change.mutate(); }}
        >
          <div className="max-w-xs"><RoleField value={role} onChange={setRole} /></div>
          <p className="text-sm text-ash">{ROLE_TEXT[role]}</p>
          {error && <Notice>{userMessage(error, 'We could not change the team.')}</Notice>}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={busy || role === member.role}>{change.isPending ? 'Saving…' : 'Save role'}</Button>
            <Button variant="outline" disabled={busy} onClick={() => { change.reset(); remove.mutate(); }}>
              {remove.isPending ? 'Saving…' : 'Take off the team'}
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => { setOpen(false); setRole(member.role); change.reset(); remove.reset(); }}>Go back</Button>
          </div>
        </form>
      )}
    </li>
  );
}

function AddPerson({ onSaved }: { onSaved: (text: string | null) => void }) {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<TeamRole>('PLATFORM_SUPPORT');
  const add = useMutation({
    mutationFn: () => platformApi.addTeamMember(email.trim(), role),
    onMutate: () => onSaved(null),
    onSuccess: (member) => {
      setEmail('');
      onSaved(`${member.fullName} is on the team now, with the role ${TEAM_ROLE_NAMES[member.role]}. They get an email about it.`);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: TEAM_KEY }),
  });

  return (
    <Section title="Add someone">
      <form
        aria-label="Add someone"
        className="space-y-4 border border-line bg-paper p-5"
        onSubmit={(event) => { event.preventDefault(); add.mutate(); }}
      >
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <TextField
            label="Their email"
            hint="They need a Glamora account with a confirmed email first."
            type="email"
            autoComplete="off"
            maxLength={254}
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <RoleField value={role} onChange={setRole} />
        </div>
        <p className="text-sm text-ash">{ROLE_TEXT[role]}</p>
        {add.isError && <Notice>{userMessage(add.error, 'We could not add this person.')}</Notice>}
        <Button type="submit" disabled={!email.trim() || add.isPending}>{add.isPending ? 'Saving…' : 'Add to the team'}</Button>
      </form>
    </Section>
  );
}
