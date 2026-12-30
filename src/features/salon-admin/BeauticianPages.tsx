import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Outlet } from 'react-router-dom';
import { bookingsApi } from '@/api/bookings.api';
import { userMessage } from '@/api/errors';
import type { BookingRecord, BookingStatus } from '@/api/types';
import Button from '@/components/ui/Button';
import PortalLayout from '@/components/portal/PortalLayout';
import { Notice } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import { statusLabel } from '@/lib/bookingStatus';
import { todayInZone } from '@/lib/dates';
import { formatBookingDate, formatSlotTime } from '@/lib/format';
import { salonRoleLabel } from '@/lib/identity';
import { ActiveSalonProvider, useActiveSalon } from './ActiveSalon';

function BeauticianShell() {
  const { membership, salonPath } = useActiveSalon();
  return (
    <PortalLayout
      title="Staff"
      identityRole={salonRoleLabel(membership.role, membership.staffTitle)}
      nav={[
        { label: 'Today', to: salonPath('/staff'), end: true },
        { label: 'My schedule', to: salonPath('/staff/schedule') },
      ]}
    >
      <Outlet key={membership.salonBusinessId} />
    </PortalLayout>
  );
}

export function BeauticianLayout() {
  return (
    <ActiveSalonProvider roles={['STAFF']}>
      <BeauticianShell />
    </ActiveSalonProvider>
  );
}

/** By day at the branch. The bookings must already be in order. */
function groupByDate(items: BookingRecord[]) {
  const map = new Map<string, BookingRecord[]>();
  for (const b of items) {
    const key = formatBookingDate(b.startsAt, b.branchTimezone);
    map.set(key, [...(map.get(key) ?? []), b]);
  }
  return [...map.entries()];
}

function can(action: 'check-in' | 'start' | 'complete' | 'no-show', status: BookingStatus) {
  return ({ 'check-in': status === 'CONFIRMED', start: status === 'CHECKED_IN', complete: status === 'IN_PROGRESS', 'no-show': status === 'CONFIRMED' } as const)[action];
}

function Actions({ salonId, booking }: { salonId: string; booking: BookingRecord }) {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: (action: 'check-in' | 'start' | 'complete' | 'no-show') => bookingsApi.staffAction(salonId, booking.id, action),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ['staff-bookings', salonId] }); },
  });
  const actions = (['check-in', 'start', 'complete', 'no-show'] as const).filter((a) => can(a, booking.status));
  if (actions.length === 0) return <span className="border border-line px-2 py-1 text-xs">{statusLabel(booking.status)}</span>;
  return (
    <div className="flex flex-wrap gap-2">
      {actions.map((a) => (
        <Button key={a} variant={a === 'no-show' ? 'outline' : 'primary'} disabled={m.isPending} onClick={() => m.mutate(a)}>{a}</Button>
      ))}
      {m.isError && <span className="text-xs text-red-700">{userMessage(m.error, 'Action failed.')}</span>}
    </div>
  );
}

export function BeauticianToday() {
  const { membership } = useActiveSalon();
  const salonId = membership.salonBusinessId;
  const today = todayInZone();
  const query = useQuery({ queryKey: ['staff-bookings', salonId, today], queryFn: () => bookingsApi.listForStaff(salonId, { from: today, to: today, size: 100 }) });
  const todays = (query.data?.items ?? []).filter((b) => !['CANCELLED', 'REJECTED', 'EXPIRED', 'NO_SHOW'].includes(b.status));

  return (
    <div className="max-w-4xl space-y-6">
      <header>
        <p className="text-sm text-ash">Staff</p>
        <h1 className="font-display text-4xl">Today</h1>
        <p className="mt-2 text-ash">Your appointments for today, in order.</p>
      </header>
      {query.isLoading && <Spinner label="Loading appointments" />}
      {query.isError && <Notice>{userMessage(query.error, 'Could not load your appointments.')}</Notice>}
      {!query.isLoading && todays.length === 0 && <Notice tone="info">No appointments scheduled for today.</Notice>}
      <ul className="space-y-4">
        {todays.map((b) => (
          <li key={b.id} className="border border-line bg-paper p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-medium">{formatSlotTime(b.startsAt, b.branchTimezone)} · {b.serviceName}</p>
                <p className="text-sm text-ash">{b.customerName} · {b.customerPhone}</p>
                <p className="text-sm text-ash">{b.branchName} · {b.reference}</p>
              </div>
              <Actions salonId={salonId} booking={b} />
            </div>
            {b.notes && <p className="mt-2 text-sm text-ash">Note: {b.notes}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BeauticianSchedule() {
  const { membership } = useActiveSalon();
  const salonId = membership.salonBusinessId;
  const today = todayInZone();
  const query = useQuery({
    queryKey: ['staff-bookings', salonId, 'upcoming', today],
    queryFn: () => bookingsApi.listAllForStaff(salonId, { from: today }),
  });
  const upcoming = (query.data?.items ?? []).filter((b) => !['CANCELLED', 'REJECTED', 'EXPIRED', 'NO_SHOW', 'COMPLETED'].includes(b.status));
  const grouped = groupByDate(upcoming);

  return (
    <div className="max-w-4xl space-y-6">
      <header>
        <p className="text-sm text-ash">Staff</p>
        <h1 className="font-display text-4xl">My schedule</h1>
        <p className="mt-2 text-ash">Your upcoming assigned appointments.</p>
      </header>
      {query.isLoading && <Spinner label="Loading schedule" />}
      {query.isError && <Notice>{userMessage(query.error, 'Could not load your schedule.')}</Notice>}
      {!query.isLoading && grouped.length === 0 && <Notice tone="info">No upcoming appointments.</Notice>}
      {grouped.map(([date, items]) => (
        <section key={date} className="space-y-3">
          <h2 className="text-sm font-medium text-ash">{date}</h2>
          <ul className="space-y-3">
            {items.map((b) => (
              <li key={b.id} className="border border-line bg-paper p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-medium">{formatSlotTime(b.startsAt, b.branchTimezone)} · {b.serviceName}</p>
                    <p className="text-sm text-ash">{b.customerName} · {b.branchName}</p>
                  </div>
                  <Actions salonId={salonId} booking={b} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
