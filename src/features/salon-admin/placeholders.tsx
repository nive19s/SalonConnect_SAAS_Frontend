import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingsApi } from '@/api/bookings.api';
import { newIdempotencyKey } from '@/api/client';
import { userMessage } from '@/api/errors';
import type { BookingRecord, BookingStatus } from '@/api/types';
import { useActiveSalon } from './ActiveSalon';
import Button from '@/components/ui/Button';
import { Notice, SelectField, TextField } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import { formatBookingDate, formatPrice, formatSlotTime } from '@/lib/format';

const STATUSES: BookingStatus[] = ['PENDING','CONFIRMED','CHECKED_IN','IN_PROGRESS','COMPLETED','REJECTED','CANCELLED','EXPIRED','NO_SHOW'];

function can(action: string, status: BookingStatus) {
  return ({
    'check-in': status === 'CONFIRMED',
    start: status === 'CHECKED_IN',
    complete: status === 'IN_PROGRESS',
    'no-show': status === 'CONFIRMED',
    reject: status === 'PENDING',
    cancel: status === 'PENDING' || status === 'CONFIRMED' || status === 'CHECKED_IN',
    reschedule: status === 'PENDING' || status === 'CONFIRMED',
  } as Record<string, boolean>)[action];
}

function toLocalDateTimeValue(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function BookingRow({ booking, onAction, onReschedule }: { booking: BookingRecord; onAction: (b: BookingRecord, action: any) => void; onReschedule: (b: BookingRecord, startsAtLocal: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [when, setWhen] = useState(toLocalDateTimeValue(booking.startsAt));
  return (
    <li className="border border-line bg-paper p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs text-ash">{booking.reference} ? {booking.status}</p>
          <h3 className="font-display text-xl">{booking.serviceName}</h3>
          <p className="text-sm text-ash">{booking.customerName} ? {booking.customerPhone}</p>
        </div>
        <div className="text-sm text-right">
          <p>{formatBookingDate(booking.startsAt, booking.branchTimezone)}</p>
          <p className="text-ash">{formatSlotTime(booking.startsAt, booking.branchTimezone)} ? {booking.staffName}</p>
          <p className="mt-1">{formatPrice(booking.price, booking.currencyCode)}</p>
        </div>
      </div>
      {booking.notes && <p className="text-sm text-ash">Note: {booking.notes}</p>}
      <div className="flex flex-wrap gap-2">
        {(['check-in','start','complete','no-show','reject','cancel'] as const).filter(a => can(a, booking.status)).map((a) => (
          <Button key={a} variant={a==='cancel' || a==='reject' || a==='no-show' ? 'outline' : 'primary'} className="px-3 py-2 text-sm" onClick={() => onAction(booking, a)}>
            {a.replace('-', ' ')}
          </Button>
        ))}
        {can('reschedule', booking.status) && (
          <Button variant="outline" className="px-3 py-2 text-sm" onClick={() => setEditing(v => !v)}>{editing ? 'Close reschedule' : 'Reschedule'}</Button>
        )}
      </div>
      {editing && (
        <div className="border-t border-line pt-3 flex flex-wrap items-end gap-3">
          <div className="min-w-64">
            <TextField label="New date & time (local)" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          </div>
          <Button className="px-3 py-2 text-sm" onClick={() => onReschedule(booking, when)}>Save new time</Button>
          <p className="text-xs text-ash">Same branch/service/staff. Availability is rechecked; conflicts return 409.</p>
        </div>
      )}
    </li>
  );
}

export const CalendarPage = () => {
  const { membership } = useActiveSalon();
  const salonId = membership.salonBusinessId;
  const today = new Date().toISOString().slice(0,10);
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const query = useQuery({ queryKey: ['salon-bookings', salonId, from, to], queryFn: () => bookingsApi.listForSalon(salonId, { from, to }) });
  const byStaff = useMemo(() => {
    const map = new Map<string, BookingRecord[]>();
    for (const b of query.data ?? []) {
      const k = b.staffName || 'Unassigned';
      map.set(k, [...(map.get(k) ?? []), b].sort((a,b)=>a.startsAt.localeCompare(b.startsAt)));
    }
    return [...map.entries()];
  }, [query.data]);
  return (
    <div className="max-w-5xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ash">Salon admin</p>
          <h1 className="font-display text-4xl">Calendar</h1>
          <p className="mt-2 text-ash">Bookings by staff for the selected date range.</p>
        </div>
        <div className="flex gap-3">
          <label className="text-sm">From <input className="ml-2 border border-line px-2 py-1" type="date" value={from} onChange={e=>setFrom(e.target.value)} /></label>
          <label className="text-sm">To <input className="ml-2 border border-line px-2 py-1" type="date" value={to} onChange={e=>setTo(e.target.value)} /></label>
        </div>
      </header>
      {query.isLoading && <Spinner label="Loading calendar" />}
      {query.isError && <Notice>{userMessage(query.error, 'Could not load bookings.')}</Notice>}
      {!query.isLoading && byStaff.length === 0 && <Notice tone="info">No bookings in this date range.</Notice>}
      <div className="grid gap-6 md:grid-cols-2">
        {byStaff.map(([staff, items]) => (
          <section key={staff} className="border border-line bg-paper p-4">
            <h2 className="font-display text-2xl">{staff}</h2>
            <ul className="mt-4 space-y-3">
              {items.map(b => (
                <li key={b.id} className="border-t border-line pt-3 text-sm">
                  <div className="flex justify-between gap-3"><span className="font-medium">{formatSlotTime(b.startsAt, b.branchTimezone)}</span><span className="text-ash">{b.status}</span></div>
                  <p>{b.serviceName} ? {b.customerName}</p>
                  <p className="text-ash">{b.reference}</p>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
};

export const AppointmentsAdminPage = () => {
  const { membership } = useActiveSalon();
  const salonId = membership.salonBusinessId;
  const qc = useQueryClient();
  const [status, setStatus] = useState<BookingStatus | ''>('');
  const [error, setError] = useState<string | null>(null);
  const query = useQuery({ queryKey: ['salon-bookings', salonId, status], queryFn: () => bookingsApi.listForSalon(salonId, status ? { status } : {}) });
  const action = useMutation({
    mutationFn: ({ booking, act }: { booking: BookingRecord; act: 'check-in'|'start'|'complete'|'no-show'|'reject'|'cancel' }) =>
      bookingsApi.salonAction(salonId, booking.id, act, undefined, newIdempotencyKey()),
    onSuccess: async () => { setError(null); await qc.invalidateQueries({ queryKey: ['salon-bookings', salonId] }); },
    onError: (e) => setError(userMessage(e, 'Could not update this booking.')),
  });
  const reschedule = useMutation({
    mutationFn: ({ booking, startsAtLocal }: { booking: BookingRecord; startsAtLocal: string }) =>
      bookingsApi.reschedule(salonId, booking.id, {
        branchId: booking.branchId,
        serviceId: booking.serviceId,
        staffUserId: booking.staffUserId,
        startsAt: new Date(startsAtLocal).toISOString(),
      }, newIdempotencyKey()),
    onSuccess: async () => { setError(null); await qc.invalidateQueries({ queryKey: ['salon-bookings', salonId] }); },
    onError: (e) => setError(userMessage(e, 'Could not reschedule this booking.')),
  });
  return (
    <div className="max-w-5xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ash">Salon admin</p>
          <h1 className="font-display text-4xl">Appointments</h1>
          <p className="mt-2 text-ash">Manage booking status and reschedule. Availability is rechecked and conflicts return 409.</p>
        </div>
        <div className="w-52">
          <SelectField label="Status" value={status} onChange={e => setStatus(e.target.value as any)}>
            <option value="">All statuses</option>
            {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
          </SelectField>
        </div>
      </header>
      {error && <Notice>{error}</Notice>}
      {query.isLoading && <Spinner label="Loading appointments" />}
      {query.isError && <Notice>{userMessage(query.error, 'Could not load appointments.')}</Notice>}
      <ul className="space-y-4">
        {(query.data ?? []).map((booking) => (
          <BookingRow
            key={booking.id}
            booking={booking}
            onAction={(b, act) => action.mutate({ booking: b, act })}
            onReschedule={(b, startsAtLocal) => reschedule.mutate({ booking: b, startsAtLocal })}
          />
        ))}
      </ul>
      {!query.isLoading && (query.data?.length ?? 0) === 0 && <Notice tone="info">No appointments found.</Notice>}
    </div>
  );
};
