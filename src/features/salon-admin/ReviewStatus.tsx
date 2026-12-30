import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { salonApi } from '@/api/salon.api';
import { userMessage } from '@/api/errors';
import type { SalonBusiness, SalonBusinessStatus } from '@/api/types';
import Button from '@/components/ui/Button';
import { Notice } from '@/components/ui/Form';
import { useActiveSalon } from './ActiveSalon';

export const STATUS_TEXT: Record<SalonBusinessStatus, { title: string; body: string }> = {
  PENDING_APPROVAL: { title: 'Waiting for approval', body: 'Glamora is reviewing your salon. You can keep setting up while you wait. Your salon will appear in search once it is approved.' },
  CHANGES_REQUESTED: { title: 'Changes requested', body: 'Glamora asked for changes before approving your salon. Update your details, then send your salon for review again.' },
  ACTIVE: { title: 'Approved', body: 'Your salon is approved. Finish the setup checklist so customers can book.' },
  REJECTED: { title: 'Not approved', body: 'Glamora could not approve this salon. Please contact support if you have questions.' },
  SUSPENDED: { title: 'Suspended', body: 'Customers can\'t find this salon or make new bookings. Bookings you already have stay in place; cancel any you can\'t keep, so the customer knows. Please contact support.' },
  DEACTIVATED: { title: 'Deactivated', body: 'This salon is deactivated.' },
};

// PENDING_APPROVAL has a reason only after an admin reopened a rejected salon
const SHOWS_REASON: SalonBusinessStatus[] = ['PENDING_APPROVAL', 'CHANGES_REQUESTED', 'REJECTED', 'SUSPENDED'];

/** Where the salon is in the approval process, why, and (for owners) what to do next. */
export default function ReviewStatus({ salon, onSettingsPage = false }: { salon: SalonBusiness; onSettingsPage?: boolean }) {
  const { can } = useActiveSalon();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const status = STATUS_TEXT[salon.status];

  const resubmit = useMutation({
    mutationFn: () => salonApi.resubmit(salon.id),
    onSuccess: (updated) => {
      setError(null);
      queryClient.setQueryData(['salon', updated.id], updated);
    },
    onError: (reason) => {
      setError(userMessage(reason, 'We could not send your salon for review. Please try again.'));
      void queryClient.invalidateQueries({ queryKey: ['salon', salon.id] });
    },
  });

  return (
    <div className="space-y-3">
      <Notice tone="info">
        <p><strong>{status.title}.</strong> {status.body}</p>
        {SHOWS_REASON.includes(salon.status) && salon.statusReason && (
          <p className="mt-3 whitespace-pre-line border-l-2 border-ink pl-3">{salon.statusReason}</p>
        )}
        {salon.status === 'CHANGES_REQUESTED' && can('MANAGE_BUSINESS') && (
          <div className="mt-4 flex flex-wrap gap-3">
            <Button disabled={resubmit.isPending} onClick={() => resubmit.mutate()}>
              {resubmit.isPending ? 'Sending…' : 'Send for review again'}
            </Button>
            {!onSettingsPage && <Button variant="outline" to="/salon/settings">Edit salon details</Button>}
            <Button variant="outline" to="/salon/branches">Edit branches</Button>
          </div>
        )}
      </Notice>
      {error && <Notice>{error}</Notice>}
    </div>
  );
}
