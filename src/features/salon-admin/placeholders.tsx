import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingsApi } from '@/api/bookings.api';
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
          <p className="text-xs text-ash">Availability is rechecked; conflicts return 409. (Cross-branch/service reschedule supported by API; this UI keeps the same service/branch for now.)</p>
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
  const query = useQuery({ queryKey: ['salon-bookings', salonId, from, to], queryFn: () => bookingsApi.listForSalon(salonId, { from, to, size: 200 }) });
  const byStaff = useMemo(() => {
    const map = new Map<string, BookingRecord[]>();
    for (const b of query.data?.items ?? []) {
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
      <div className="overflow-x-auto">
        <div className="grid min-w-[720px] gap-4" style={{ gridTemplateColumns: `repeat(${Math.max(byStaff.length, 1)}, minmax(180px, 1fr))` }}>
          {(byStaff.length ? byStaff : [['No staff', []] as [string, BookingRecord[]]]).map(([staff, items]) => (
            <section key={staff} className="border border-line bg-paper p-4">
              <h2 className="font-display text-2xl">{staff}</h2>
              <ul className="mt-4 space-y-2">
                {items.map(b => (
                  <li key={b.id} className="rounded border border-line/70 p-2 text-sm">
                    <div className="flex justify-between gap-2"><span className="font-medium">{formatSlotTime(b.startsAt, b.branchTimezone)}</span><span className="text-xs text-ash">{b.status}</span></div>
                    <p className="truncate">{b.serviceName}</p>
                    <p className="truncate text-ash">{b.customerName}</p>
                  </li>
                ))}
                {items.length === 0 && <li className="text-sm text-ash">No bookings</li>}
              </ul>
            </section>
          ))}
        </div>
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
  const [showWalkIn, setShowWalkIn] = useState(false);
  const [walkIn, setWalkIn] = useState({ branchId: '', serviceId: '', staffUserId: '', startsAt: '', customerName: '', customerPhone: '', customerEmail: '', notes: '' });
  const query = useQuery({ queryKey: ['salon-bookings', salonId, status], queryFn: () => bookingsApi.listForSalon(salonId, { ...(status ? { status } : {}), size: 50 }) });
  const create = useMutation({
    mutationFn: () => bookingsApi.createForSalon(salonId, { branchId: walkIn.branchId, serviceId: walkIn.serviceId, staffUserId: walkIn.staffUserId || null, startsAt: new Date(walkIn.startsAt).toISOString(), paymentMethod: 'PAY_AT_SALON', customerName: walkIn.customerName, customerPhone: walkIn.customerPhone, customerEmail: walkIn.customerEmail || null, notes: walkIn.notes || null }),
    onSuccess: async () => { setError(null); setShowWalkIn(false); setWalkIn({ branchId: '', serviceId: '', staffUserId: '', startsAt: '', customerName: '', customerPhone: '', customerEmail: '', notes: '' }); await qc.invalidateQueries({ queryKey: ['salon-bookings', salonId] }); },
    onError: (e) => setError(userMessage(e, 'Could not create walk-in booking.')),
  });
  const action = useMutation({
    mutationFn: ({ booking, act }: { booking: BookingRecord; act: 'check-in'|'start'|'complete'|'no-show'|'reject'|'cancel' }) =>
      bookingsApi.action(salonId, booking.id, act),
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
      }),
    onSuccess: async () => { setError(null); await qc.invalidateQueries({ queryKey: ['salon-bookings', salonId] }); },
    onError: (e) => setError(userMessage(e, 'Could not reschedule this booking.'))
  });
  return (
    <div className="max-w-5xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ash">Salon admin</p>
          <h1 className="font-display text-4xl">Appointments</h1>
          <p className="mt-2 text-ash">Manage booking status and reschedule. Availability is rechecked and conflicts return 409.</p>
        </div>
        <div className="flex items-end gap-2">
          <div className="w-52">
            <SelectField label="Status" value={status} onChange={e => setStatus(e.target.value as any)}>
              <option value="">All statuses</option>
              {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
            </SelectField>
          </div>
          <Button variant="outline" onClick={() => setShowWalkIn(v => !v)}>{showWalkIn ? 'Close walk-in' : 'New walk-in'}</Button>
        </div>
      </header>
      {error && <Notice>{error}</Notice>}
      {showWalkIn && (
        <div className="card space-y-3 p-4">
          <p className="font-medium">Walk-in / phone booking (Pay at salon)</p>
          <div className="grid gap-3 md:grid-cols-2">
            <TextField label="Branch ID" value={walkIn.branchId} onChange={e=>setWalkIn(v=>({...v,branchId:e.target.value}))} />
            <TextField label="Service ID" value={walkIn.serviceId} onChange={e=>setWalkIn(v=>({...v,serviceId:e.target.value}))} />
            <TextField label="Staff user ID (optional)" value={walkIn.staffUserId} onChange={e=>setWalkIn(v=>({...v,staffUserId:e.target.value}))} />
            <TextField label="Starts at (local)" type="datetime-local" value={walkIn.startsAt} onChange={e=>setWalkIn(v=>({...v,startsAt:e.target.value}))} />
            <TextField label="Customer name" value={walkIn.customerName} onChange={e=>setWalkIn(v=>({...v,customerName:e.target.value}))} />
            <TextField label="Customer phone" value={walkIn.customerPhone} onChange={e=>setWalkIn(v=>({...v,customerPhone:e.target.value}))} />
            <TextField label="Customer email (optional)" value={walkIn.customerEmail} onChange={e=>setWalkIn(v=>({...v,customerEmail:e.target.value}))} />
            <TextField label="Notes (optional)" value={walkIn.notes} onChange={e=>setWalkIn(v=>({...v,notes:e.target.value}))} />
          </div>
          <Button disabled={create.isPending || !walkIn.branchId || !walkIn.serviceId || !walkIn.startsAt || !walkIn.customerName || !walkIn.customerPhone} onClick={() => create.mutate()}>
            {create.isPending ? 'Creating...' : 'Create booking'}
          </Button>
          <p className="text-xs text-ash">IDs can be copied from existing appointments/services setup. Availability/overlaps are enforced (409 on conflict).</p>
        </div>
      )}
      {query.isLoading && <Spinner label="Loading appointments" />}
      {query.isError && <Notice>{userMessage(query.error, 'Could not load appointments.')}</Notice>}
      <ul className="space-y-4">
        {(query.data?.items ?? []).map((booking) => (
          <BookingRow
            key={booking.id}
            booking={booking}
            onAction={(b, act) => action.mutate({ booking: b, act })}
            onReschedule={(b, startsAtLocal) => reschedule.mutate({ booking: b, startsAtLocal })}
          />
        ))}
      </ul>
      {!query.isLoading && (query.data?.items?.length ?? 0) === 0 && <Notice tone="info">No appointments found.</Notice>}
    </div>
  );
};


