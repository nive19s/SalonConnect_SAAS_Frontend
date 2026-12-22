import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { salonApi } from '@/api/salon.api';
import { userMessage } from '@/api/errors';
import type { SalonBusiness } from '@/api/types';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import ImageUploadField from '@/components/ui/ImageUploadField';
import Spinner from '@/components/ui/Spinner';
import { Notice } from '@/components/ui/Form';
import Button from '@/components/ui/Button';
import { useActiveSalon } from './ActiveSalon';
import ReviewStatus from './ReviewStatus';
import SalonDetailsForm from './SalonDetailsForm';

type MediaTarget = 'display' | 'cover';

export default function SettingsPage() {
  useDocumentTitle('Salon settings');
  const { salon, salonLoading } = useActiveSalon();
  const queryClient = useQueryClient();
  const [errors, setErrors] = useState<Partial<Record<MediaTarget, string | null>>>({});

  const [editing, setEditing] = useState(false);

  const syncSalon = async (updated: SalonBusiness, target: MediaTarget) => {
    setErrors((prev) => ({ ...prev, [target]: null }));
    queryClient.setQueryData(['salon', updated.id], updated);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['salon', updated.id] }),
      queryClient.invalidateQueries({ queryKey: ['marketplace'] }),
    ]);
  };

  const uploadDisplay = useMutation({
    mutationFn: (file: File) => salonApi.uploadDisplayImage(salon!.id, file),
    onSuccess: (updated) => void syncSalon(updated, 'display'),
    onError: (reason) => setErrors((prev) => ({ ...prev, display: userMessage(reason, 'Could not upload display image.') })),
  });
  const removeDisplay = useMutation({
    mutationFn: () => salonApi.deleteDisplayImage(salon!.id),
    onSuccess: (updated) => void syncSalon(updated, 'display'),
    onError: (reason) => setErrors((prev) => ({ ...prev, display: userMessage(reason, 'Could not remove display image.') })),
  });

  const uploadCover = useMutation({
    mutationFn: (file: File) => salonApi.uploadCoverImage(salon!.id, file),
    onSuccess: (updated) => void syncSalon(updated, 'cover'),
    onError: (reason) => setErrors((prev) => ({ ...prev, cover: userMessage(reason, 'Could not upload cover image.') })),
  });
  const removeCover = useMutation({
    mutationFn: () => salonApi.deleteCoverImage(salon!.id),
    onSuccess: (updated) => void syncSalon(updated, 'cover'),
    onError: (reason) => setErrors((prev) => ({ ...prev, cover: userMessage(reason, 'Could not remove cover image.') })),
  });

  if (salonLoading || !salon) return <Spinner label="Loading settings" />;

  const canEdit = salon.status === 'PENDING_APPROVAL' || salon.status === 'CHANGES_REQUESTED' || salon.status === 'ACTIVE';

  const rows: [string, string][] = [
    ['Display name', salon.displayName],
    ['Legal name', salon.legalName],
    ['Public address', `glamora.lk/salons/${salon.slug}`],
    ['Contact email', salon.contactEmail],
    ['Contact phone', salon.contactPhone],
    ['Country', salon.countryCode],
    ['Currency', salon.defaultCurrency],
    ['Description', salon.description || 'None'],
  ];

  return (
    <div className="max-w-3xl space-y-10">
      <h1 className="font-display text-4xl">Settings</h1>

      {salon.status !== 'ACTIVE' && <ReviewStatus salon={salon} onSettingsPage />}

      <section aria-labelledby="salon-images-heading" className="space-y-6 bg-paper p-6">
        <div>
          <h2 id="salon-images-heading" className="font-display text-2xl">Salon images</h2>
          <p className="mt-1 text-sm text-ash">
            Upload a display image for salon search cards and a wide cover banner for your salon details page.
          </p>
        </div>

        {!canEdit && (
          <Notice tone="info">Salon images cannot be updated while your salon is {salon.status.toLowerCase()}.</Notice>
        )}

        <div className="space-y-8 border-t border-line pt-6">
          <ImageUploadField
            title="Salon display image"
            description="Shown on cards in the salon search results."
            imageUrl={salon.displayImageUrl}
            fallbackLabel={salon.displayName}
            previewClassName="aspect-[1.62] w-full max-w-[16rem]"
            disabled={!canEdit}
            uploading={uploadDisplay.isPending}
            removing={removeDisplay.isPending}
            error={errors.display}
            onUpload={(file) => uploadDisplay.mutate(file)}
            onRemove={() => removeDisplay.mutate()}
          />

          <div className="border-t border-line pt-6">
            <ImageUploadField
              title="Salon cover image"
              description="Shown across the hero header of your salon details page."
              imageUrl={salon.coverImageUrl}
              fallbackLabel={salon.displayName}
              previewClassName="aspect-[2.2] w-full max-w-md"
              disabled={!canEdit}
              uploading={uploadCover.isPending}
              removing={removeCover.isPending}
              error={errors.cover}
              onUpload={(file) => uploadCover.mutate(file)}
              onRemove={() => removeCover.mutate()}
            />
          </div>
        </div>
      </section>

      <section aria-labelledby="salon-details-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 id="salon-details-heading" className="font-display text-2xl">Business details</h2>
          {canEdit && !editing && <Button variant="outline" onClick={() => setEditing(true)}>Edit details</Button>}
        </div>
        {!canEdit && (
          <Notice tone="info">Business details cannot be updated while your salon is {salon.status.toLowerCase()}.</Notice>
        )}
        {editing && canEdit ? (
          <SalonDetailsForm salon={salon} onClose={() => setEditing(false)} />
        ) : (
          <dl className="divide-y divide-line bg-paper">
            {rows.map(([k, v]) => (
              <div key={k} className="grid gap-1 px-5 py-4 sm:grid-cols-[12rem_1fr]">
                <dt className="text-sm text-ash">{k}</dt>
                <dd className="min-w-0 whitespace-pre-line break-words">{v}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>
    </div>
  );
}
