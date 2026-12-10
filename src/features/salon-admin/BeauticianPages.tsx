import { useQuery } from '@tanstack/react-query';
import { bookingsApi } from '@/api/bookings.api';
import { userMessage } from '@/api/errors';
import type { BookingRecord } from '@/api/types';
import PortalLayout from '@/components/portal/PortalLayout';
import { Notice } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import { formatBookingDate, formatSlotTime } from '@/lib/format';
import { salonRoleLabel } from '@/lib/identity';
import { ActiveSalonProvider, useActiveSalon } from './ActiveSalon';

function BeauticianShell() {
  const { membership } = useActiveSalon();
  return (
    <PortalLayout
      title="Staff"
      identityRole={salonRoleLabel(membership.role, membership.staffTitle)}
      nav={[
        { label: 'Today', to: '/staff', end: true },
        { label: 'My schedule', to: '/staff/schedule' },
      ]}
    />
  );
}

export function BeauticianLayout() {
  return (
    <ActiveSalonProvider>
      <BeauticianShell />
    </ActiveSalonProvider>
  );
}

function groupByDate(items: BookingRecord[]) {
  const map = new Map<string, BookingRecord[]>();
  for (const b of items) {
    const key = b.startsAt.slice(0, 10);
    map.set(key, [...(map.get(key) ?? []), b]);
  }
  return [...map.entries()];
}

export function BeauticianToday() {
  const { membership } = useActiveSalon();
  const salonId = membership.salonBusinessId;
  const query = useQuery({ queryKey: ['staff-bookings', salonId], queryFn: () => bookingsApi.listForStaff(salonId) });
  const today = new Date().toISOString().slice(0, 10);
  const todays = (query.data ?? []).filter((b) => b.startsAt.slice(0, 10) === today && !['CANCELLED','REJECTED','EXPIRED','NO_SHOW'].includes(b.status));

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
            <div className="flex flex-wrap justify-between gap-3">
              <div>
                <p className="text-xs text-ash">{b.reference} ? {b.status}</p>
                <h2 className="font-display text-2xl">{b.serviceName}</h2>
                <p className="text-sm text-ash">{b.customerName} ? {b.customerPhone}</p>
                {b.notes && <p className="mt-2 text-sm text-ash">Note: {b.notes}</p>}
              </div>
              <div className="text-sm text-right">
                <p className="font-medium">{formatSlotTime(b.startsAt, b.branchTimezone)}</p>
                <p className="text-ash">{b.branchName}</p>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BeauticianSchedule() {
  const { membership } = useActiveSalon();
  const salonId = membership.salonBusinessId;
  const query = useQuery({ queryKey: ['staff-bookings', salonId], queryFn: () => bookingsApi.listForStaff(salonId) });
  const upcoming = (query.data ?? []).filter((b) => !['CANCELLED','REJECTED','EXPIRED','NO_SHOW','COMPLETED'].includes(b.status));
  return (
    <div className="max-w-4xl space-y-6">
      <header>
        <p className="text-sm text-ash">Staff</p>
        <h1 className="font-display text-4xl">My schedule</h1>
        <p className="mt-2 text-ash">Your upcoming assigned appointments.</p>
      </header>
      {query.isLoading && <Spinner label="Loading schedule" />}
      {query.isError && <Notice>{userMessage(query.error, 'Could not load your schedule.')}</Notice>}
      {!query.isLoading && upcoming.length === 0 && <Notice tone="info">No upcoming appointments.</Notice>}
      <div className="space-y-6">
        {groupByDate(upcoming).map(([date, items]) => (
          <section key={date} className="border border-line bg-paper p-4">
            <h2 className="font-display text-xl">{formatBookingDate(items[0].startsAt, items[0].branchTimezone)}</h2>
            <ul className="mt-3 space-y-3">
              {items.map((b) => (
                <li key={b.id} className="border-t border-line pt-3 text-sm flex flex-wrap justify-between gap-3">
                  <div>
                    <p className="font-medium">{formatSlotTime(b.startsAt, b.branchTimezone)} ? {b.serviceName}</p>
                    <p className="text-ash">{b.customerName} ? {b.status}</p>
                  </div>
                  <p className="text-ash">{b.branchName}</p>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
