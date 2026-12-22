import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { salonApi } from '@/api/salon.api';
import type { SalonBusiness } from '@/api/types';
import Button from '@/components/ui/Button';
import { Notice, TextAreaField, TextField } from '@/components/ui/Form';
import { applyServerErrors } from '@/lib/formErrors';
import { BUSINESS_FIELDS, businessSchema, businessToRequest, type BusinessValues } from '@/features/salon-registration/schemas';

interface Props {
  salon: SalonBusiness;
  onClose: () => void;
}

export default function SalonDetailsForm({ salon, onClose }: Props) {
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  // The copy being edited. Its version goes back with the save, so a newer edit is never overwritten.
  const [original] = useState(salon);
  const { register, handleSubmit, setError, formState: { errors } } = useForm<BusinessValues>({
    resolver: zodResolver(businessSchema),
    defaultValues: {
      legalName: original.legalName,
      displayName: original.displayName,
      description: original.description ?? '',
      contactEmail: original.contactEmail,
      contactPhone: original.contactPhone,
      countryCode: original.countryCode,
      defaultCurrency: original.defaultCurrency,
    },
  });
  const legalNameFixed = salon.status === 'ACTIVE';

  const save = useMutation({
    mutationFn: (values: BusinessValues) => {
      const { legalName, displayName, description, contactEmail, contactPhone } = businessToRequest(values);
      return salonApi.update(original.id, { legalName, displayName, description, contactEmail, contactPhone, version: original.version });
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['salon', updated.id], updated);
      void queryClient.invalidateQueries({ queryKey: ['marketplace'] });
      onClose();
    },
    onError: (error) => setFormError(applyServerErrors(error, setError, BUSINESS_FIELDS)),
  });

  return (
    <form noValidate className="space-y-6 bg-paper p-6" onSubmit={handleSubmit((values) => { setFormError(null); save.mutate(values); })}>
      {formError && <Notice>{formError}</Notice>}
      <TextField label="Salon name (shown to customers)" error={errors.displayName?.message} {...register('displayName')} />
      <TextField
        label="Business name (registered)"
        readOnly={legalNameFixed}
        hint={legalNameFixed ? 'Checked when your salon was approved, so it can no longer change. Contact support if it is wrong.' : undefined}
        error={errors.legalName?.message}
        {...register('legalName')}
      />
      <TextAreaField label="About your salon (optional)" error={errors.description?.message} {...register('description')} />
      <div className="grid gap-6 sm:grid-cols-2">
        <TextField label="Contact email" type="email" error={errors.contactEmail?.message} {...register('contactEmail')} />
        <TextField label="Contact phone" type="tel" inputMode="tel" error={errors.contactPhone?.message} {...register('contactPhone')} />
      </div>
      <div className="flex gap-3">
        <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save changes'}</Button>
        <Button variant="outline" disabled={save.isPending} onClick={onClose}>Cancel</Button>
      </div>
    </form>
  );
}
