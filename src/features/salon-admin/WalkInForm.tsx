import { useCallback, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingsApi } from '@/api/bookings.api';
import { catalogueApi } from '@/api/catalogue.api';
import { userMessage } from '@/api/errors';
import { salonApi } from '@/api/salon.api';
import type { BookingRecord, PublicAvailability } from '@/api/types';
import Button from '@/components/ui/Button';
import { Notice, SelectField, TextField } from '@/components/ui/Form';
import { AvailabilitySlotPicker } from '@/features/booking/components/AvailabilitySlotPicker';
import { formatMoment } from '@/lib/bookingRules';
import { todayInZone } from '@/lib/dates';
import { formatDuration, formatSlotTime } from '@/lib/format';
import { useBranchTeam } from './useBranchTeam';

/** Where on the calendar someone clicked. */
export interface WalkInStart {
  branchId: string;
  staffUserId?: string;
  /** Day at the branch, YYYY-MM-DD. */
  date: string;
  startsAt?: string;
}

/** A booking the salon makes for someone at the desk or on the phone. They pay at the salon. */
export default function WalkInForm({ salonId, salonSlug, start, onBooked }: {
  salonId: string;
  salonSlug: string;
  /** Fixes the branch and suggests the rest. */
  start?: WalkInStart;
  onBooked: (booking: BookingRecord) => void;
}) {
  const queryClient = useQueryClient();
  const [chosenBranch, setBranchId] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [staffUserId, setStaffUserId] = useState(start?.staffUserId ?? '');
  const [startsAt, setStartsAt] = useState<string | null>(null);
  const [doesNotFit, setDoesNotFit] = useState(false);
  const [customer, setCustomer] = useState({ name: '', phone: '', email: '', notes: '' });

  const branchesQuery = useQuery({
    queryKey: ['branches', salonId],
    queryFn: () => salonApi.listBranches(salonId),
  });
  const branches = (branchesQuery.data ?? []).filter(({ status }) => status === 'ACTIVE');
  const branchId = start?.branchId ?? (chosenBranch || (branches.length === 1 ? branches[0].id : ''));
  const branch = branches.find(({ id }) => id === branchId);

  const offeringsQuery = useQuery({
    queryKey: ['branch-offerings', salonId, branchId],
    queryFn: () => catalogueApi.listBranchOfferings(salonId, branchId),
    enabled: !!branchId,
  });
  const team = useBranchTeam(salonId, branchId, start?.date ?? todayInZone(branch?.timezone));
  const person = team.people.find((one) => one.staffUserId === staffUserId);
  const services = (offeringsQuery.data ?? [])
    .filter((one) => one.offered && one.serviceStatus === 'ACTIVE')
    .filter((one) => !person || person.services.includes(one.serviceId));
  const service = services.find((one) => one.serviceId === serviceId);
  const staff = team.people.filter((one) => !serviceId || one.services.includes(serviceId));

  const restart = () => {
    setStartsAt(null);
    setDoesNotFit(false);
  };
  const wanted = start?.startsAt;
  const wantedDate = start?.date;
  const pickWanted = useCallback((date: string, slots: PublicAvailability['slots']) => {
    if (!wanted || date !== wantedDate) return;
    const match = slots.find((slot) => Temporal.Instant.compare(slot.startsAt, wanted) === 0);
    setStartsAt((current) => current ?? match?.startsAt ?? null);
    setDoesNotFit(!match);
  }, [wanted, wantedDate]);

  const create = useMutation({
    mutationFn: (time: string) => bookingsApi.createForSalon(salonId, {
      branchId,
      serviceId,
      staffUserId: staffUserId || null,
      startsAt: time,
      paymentMethod: 'PAY_AT_SALON',
      customerName: customer.name.trim(),
      customerPhone: customer.phone.trim(),
      customerEmail: customer.email.trim() || null,
      notes: customer.notes.trim() || null,
    }),
    onSuccess: onBooked,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['salon-bookings', salonId] }),
  });
  const field = (name: keyof typeof customer) => ({
    value: customer[name],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => setCustomer((now) => ({ ...now, [name]: event.target.value })),
  });

  return (
    <form
      aria-label="New walk-in"
      onSubmit={(event) => {
        event.preventDefault();
        if (startsAt) create.mutate(startsAt);
      }}
    >
      <fieldset disabled={create.isPending} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {!start && branches.length > 1 && (
            <SelectField label="Branch" value={branchId} onChange={(event) => { setBranchId(event.target.value); setServiceId(''); setStaffUserId(''); restart(); }}>
              <option value="">Select a branch</option>
              {branches.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
            </SelectField>
          )}
          <SelectField label="Staff" value={person ? staffUserId : ''} disabled={!branchId} onChange={(event) => { setStaffUserId(event.target.value); restart(); }}>
            <option value="">Anyone who is free</option>
            {staff.map((one) => <option key={one.staffUserId} value={one.staffUserId}>{one.name}{one.title ? ` (${one.title})` : ''}</option>)}
          </SelectField>
          <SelectField label="Service" required value={service ? serviceId : ''} disabled={!branchId} onChange={(event) => { setServiceId(event.target.value); restart(); }}>
            <option value="">Select a service</option>
            {services.map((one) => <option key={one.serviceId} value={one.serviceId}>{one.name} ({formatDuration(one.durationMinutes)})</option>)}
          </SelectField>
        </div>
        {(team.isError || offeringsQuery.isError || branchesQuery.isError) && <Notice>We could not load everything for this form. Close it and try again.</Notice>}
        {person && offeringsQuery.data && services.length === 0 && (
          <Notice tone="info">{person.name} has no services at this branch yet. Choose someone else.</Notice>
        )}

        {service && (
          <>
            {doesNotFit && wanted && branch && (
              <Notice tone="info">
                {service.name} takes {formatDuration(service.durationMinutes)} and doesn&apos;t fit at {formatSlotTime(wanted, branch.timezone)}. Pick another time.
              </Notice>
            )}
            <AvailabilitySlotPicker
              salonSlug={salonSlug}
              branchId={branchId}
              serviceId={serviceId}
              staffUserId={staffUserId || undefined}
              initialDate={wantedDate}
              value={startsAt}
              onChange={(time) => { setStartsAt(time); setDoesNotFit(false); }}
              onLoaded={pickWanted}
              label="Date and time"
            />
          </>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Customer name" required maxLength={150} autoComplete="off" {...field('name')} />
          <TextField label="Customer phone" required type="tel" maxLength={20} autoComplete="off" {...field('phone')} />
          <TextField label="Customer email (optional)" type="email" maxLength={254} autoComplete="off" hint="They then get the confirmation and any change by email." {...field('email')} />
          <TextField label="Notes (optional)" maxLength={1000} autoComplete="off" {...field('notes')} />
        </div>

        {create.isError && <Notice>{userMessage(create.error, 'Could not create this booking.')}</Notice>}
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" disabled={create.isPending || !service || !startsAt}>
            {create.isPending ? 'Booking…' : 'Create booking'}
          </Button>
          <p className="text-sm text-ash" aria-live="polite">
            {startsAt && branch ? `${formatMoment(startsAt, branch.timezone)}, pay at the salon` : 'Choose a service and a free time.'}
          </p>
        </div>
      </fieldset>
    </form>
  );
}
