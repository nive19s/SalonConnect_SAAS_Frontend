import { useEffect, useRef, useState } from 'react';
import type { Branch, ChangeMemberAccessRequest, SalonMember, SalonRole } from '@/api/types';
import Button from '@/components/ui/Button';
import { SelectField, TextField } from '@/components/ui/Form';
import { ROLE_LABELS } from './teamRoles';

function roleHint(from: SalonRole, to: SalonRole): string | undefined {
  if (from === to) return undefined;
  if (from === 'STAFF') return 'Customers can no longer book them.';
  if (to === 'STAFF') return 'Customers can book them once they have services and working hours.';
  return undefined;
}

/** Role, job title and branches of someone in the team. */
export default function EditMemberForm({ member, name, branches, roles, canGiveEveryBranch, saving, onSave, onBack }: {
  member: SalonMember;
  name: string;
  /** The branches the signed-in user may give. */
  branches: Branch[];
  roles: SalonRole[];
  canGiveEveryBranch: boolean;
  saving: boolean;
  onSave: (changes: ChangeMemberAccessRequest) => void;
  onBack: () => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [role, setRole] = useState(member.role);
  const [title, setTitle] = useState(member.staffTitle ?? '');
  const [everyBranch, setEveryBranch] = useState(canGiveEveryBranch && member.branchIds.length === 0);
  const [branchIds, setBranchIds] = useState(member.branchIds);
  const [errors, setErrors] = useState<{ title?: string; branches?: string }>({});

  useEffect(() => formRef.current?.querySelector('select')?.focus(), []);

  // A branch that is closed now stays listed for someone who has it, so saving doesn't take it away unseen.
  const offered = branches.filter((branch) => branch.status === 'ACTIVE' || member.branchIds.includes(branch.id));

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const problems = {
      ...(role === 'STAFF' && !title.trim() ? { title: 'Enter a job title. Customers see it.' } : {}),
      ...(!everyBranch && branchIds.length === 0 ? { branches: 'Choose at least one branch.' } : {}),
    };
    setErrors(problems);
    if (Object.keys(problems).length > 0) return;

    const newBranchIds = everyBranch ? [] : branchIds;
    const unchanged = role === member.role
      && (role !== 'STAFF' || title.trim() === (member.staffTitle ?? ''))
      && newBranchIds.length === member.branchIds.length
      && newBranchIds.every((id) => member.branchIds.includes(id));
    if (unchanged) onBack();
    else onSave({ role, ...(role === 'STAFF' ? { staffTitle: title.trim() } : {}), branchIds: newBranchIds });
  };

  return (
    <form ref={formRef} noValidate aria-label={`Edit ${name}`} onSubmit={submit} className="space-y-5 border border-ink p-4">
      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField
          label="Access role"
          value={role}
          disabled={saving}
          hint={roleHint(member.role, role)}
          onChange={(event) => setRole(event.target.value as SalonRole)}
        >
          {roles.map((option) => <option key={option} value={option}>{ROLE_LABELS[option]}</option>)}
        </SelectField>
        {role === 'STAFF' && (
          <TextField
            label="Job title"
            required
            maxLength={80}
            placeholder="e.g. Beautician or Stylist"
            value={title}
            disabled={saving}
            error={errors.title}
            onChange={(event) => setTitle(event.target.value)}
          />
        )}
      </div>
      <fieldset disabled={saving}>
        <legend className="text-sm font-medium">Branch access</legend>
        {canGiveEveryBranch && (
          <label className="mt-2 flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={everyBranch} onChange={(event) => setEveryBranch(event.target.checked)} />
            Every branch, also ones you add later
          </label>
        )}
        {!everyBranch && (
          <div className="flex flex-wrap gap-x-6">
            {offered.map((branch) => (
              <label key={branch.id} className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={branchIds.includes(branch.id)}
                  onChange={(event) => setBranchIds((ids) => event.target.checked
                    ? [...ids, branch.id]
                    : ids.filter((id) => id !== branch.id))}
                />
                {branch.name}{branch.status !== 'ACTIVE' && ' (closed)'}
              </label>
            ))}
          </div>
        )}
        {errors.branches && !everyBranch && branchIds.length === 0 && (
          <p role="alert" className="mt-2 text-sm font-medium">{errors.branches}</p>
        )}
      </fieldset>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
        <Button variant="outline" disabled={saving} onClick={onBack}>Go back</Button>
      </div>
    </form>
  );
}
