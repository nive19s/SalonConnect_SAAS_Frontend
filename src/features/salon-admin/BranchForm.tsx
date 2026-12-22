import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { salonApi } from '@/api/salon.api';
import type { Branch } from '@/api/types';
import Button from '@/components/ui/Button';
import { Notice } from '@/components/ui/Form';
import { applyServerErrors } from '@/lib/formErrors';
import { BranchFields } from '@/features/salon-registration/BranchFields';
import { BRANCH_FIELDS, branchDefaults, branchSchema, branchToRequest, branchToValues, type BranchValues } from '@/features/salon-registration/schemas';

interface Props {
  salonId: string;
  /** The branch to edit; leave out to add a new one. */
  branch?: Branch;
  onClose: () => void;
}

export default function BranchForm({ salonId, branch, onClose }: Props) {
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  // The copy being edited. Its version goes back with the save, so a newer edit is never overwritten.
  const [original] = useState(branch);
  const { register, handleSubmit, setError, formState: { errors } } = useForm<BranchValues>({
    resolver: zodResolver(branchSchema),
    defaultValues: original ? branchToValues(original) : branchDefaults,
  });

  const save = useMutation({
    mutationFn: (values: BranchValues) => original
      ? salonApi.updateBranch(salonId, original.id, { ...branchToRequest(values), version: original.version })
      : salonApi.addBranch(salonId, branchToRequest(values)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['branches', salonId] });
      void queryClient.invalidateQueries({ queryKey: ['marketplace'] });
      onClose();
    },
    onError: (error) => setFormError(applyServerErrors(error, setError, BRANCH_FIELDS)),
  });

  return (
    <form
      noValidate
      aria-label={original ? `Edit ${original.name}` : 'New branch'}
      onSubmit={handleSubmit((values) => { setFormError(null); save.mutate(values); })}
      className="space-y-6 bg-paper p-6"
    >
      <h2 className="font-display text-2xl">{original ? `Edit ${original.name}` : 'New branch'}</h2>
      {formError && <Notice>{formError}</Notice>}
      <BranchFields register={register} errors={errors} />
      <div className="flex gap-3">
        <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : original ? 'Save changes' : 'Save branch'}</Button>
        <Button variant="outline" disabled={save.isPending} onClick={onClose}>Cancel</Button>
      </div>
    </form>
  );
}
