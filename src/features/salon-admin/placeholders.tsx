import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingsApi, type SalonBookingAction } from '@/api/bookings.api';
import { catalogueApi } from '@/api/catalogue.api';
import { membersApi } from '@/api/members.api';
import { salonApi } from '@/api/salon.api';
import { isApiError, userMessage } from '@/api/errors';
import type { BookingRecord, BookingStatus, Branch, BranchOffering, SalonMember, StaffServiceEligibility } from '@/api/types';
import { AvailabilitySlotPicker } from '@/features/booking/components/AvailabilitySlotPicker';
import { useActiveSalon } from './ActiveSalon';
import Button from '@/components/ui/Button';
import { Notice, SelectField, TextField } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import { formatMoment } from '@/lib/bookingRules';
import { statusLabel } from '@/lib/bookingStatus';
import { formatBookingDate, formatPrice, formatSlotTime } from '@/lib/format';

const STATUSES: BookingStatus[] = ['PENDING','CONFIRMED','CHECKED_IN','IN_PROGRESS','COMPLETED','REJECTED','CANCELLED','EXPIRED','NO_SHOW'];

function can(action: string, status: BookingStatus) {
  return ({
    confirm: status === 'PENDING',
    'check-in': status === 'CONFIRMED',
    start: status === 'CHECKED_IN',
    complete: status === 'IN_PROGRESS',
    'no-show': status === 'CONFIRMED',
    reject: status === 'PENDING',
    cancel: status === 'CONFIRMED' || status === 'CHECKED_IN',
    reschedule: status === 'PENDING' || status === 'CONFIRMED',
  } as Record<string, boolean>)[action];
}

function BookingRow({ booking, onAction, onReschedule }: { booking: BookingRecord; onAction: (b: BookingRecord, action: SalonBookingAction, reason?: string) => void; onReschedule: (b: BookingRecord, startsAtLocal: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [when, setWhen] = useState(booking.startsAt);
  // Rejecting and cancelling can't be undone and the customer hears about it, so they take a second step.
  const [ending, setEnding] = useState<'reject' | 'cancel' | null>(null);
  const [reason, setReason] = useState('');
  return (
    <li className="border border-line bg-paper p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs text-ash">{booking.reference} · {statusLabel(booking.status)}</p>
          <h3 className="font-display text-xl">{booking.serviceName}</h3>
          <p className="text-sm text-ash">{booking.customerName} · {booking.customerPhone}</p>
          {booking.status === 'PENDING' && booking.expiresAt && (
            <p className="mt-1 text-sm font-medium">Answer by {formatMoment(booking.expiresAt, booking.branchTimezone)}, or the request ends.</p>
          )}
        </div>
        <div className="text-sm sm:text-right">
          <p>{formatBookingDate(booking.startsAt, booking.branchTimezone)}</p>
          <p className="text-ash">{formatSlotTime(booking.startsAt, booking.branchTimezone)} · {booking.staffName}</p>
          <p className="mt-1">{formatPrice(booking.price, booking.currencyCode)}</p>
        </div>
      </div>
      {booking.notes && <p className="text-sm text-ash">Note: {booking.notes}</p>}
      <div className="flex flex-wrap gap-2">
        {(['confirm','check-in','start','complete','no-show','reject','cancel'] as const).filter(a => can(a, booking.status)).map((a) => (
          <Button key={a} variant={a==='cancel' || a==='reject' || a==='no-show' ? 'outline' : 'primary'} className="px-3 py-2 text-sm capitalize" onClick={() => (a === 'reject' || a === 'cancel' ? setEnding(a) : onAction(booking, a))}>
            {a.replace('-', ' ')}
          </Button>
        ))}
        {can('reschedule', booking.status) && (
          <Button variant="outline" className="px-3 py-2 text-sm" onClick={() => setEditing(v => !v)}>{editing ? 'Close reschedule' : 'Reschedule'}</Button>
        )}
      </div>
      {ending && can(ending, booking.status) && (
        <form
          className="space-y-3 border-t border-line pt-3"
          onSubmit={(event) => { event.preventDefault(); onAction(booking, ending, reason.trim() || undefined); setEnding(null); }}
        >
          <TextField label={`Reason for ${booking.customerName} (optional)`} value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" className="px-3 py-2 text-sm">{ending === 'reject' ? 'Reject request' : 'Cancel booking'}</Button>
            <Button type="button" variant="outline" className="px-3 py-2 text-sm" onClick={() => setEnding(null)}>Go back</Button>
          </div>
        </form>
      )}
      {editing && (
        <div className="border-t border-line pt-3 flex flex-wrap items-end gap-3">
          <div className="min-w-[260px]">
            <AvailabilitySlotPicker
              salonSlug={booking.salonSlug}
              branchId={booking.branchId}
              serviceId={booking.serviceId}
              staffUserId={booking.staffUserId ?? undefined}
              value={when}
              onChange={(startsAt) => setWhen(startsAt)}
              disabled={false}
              label="New date & time"
            />
          </div>
          <Button className="px-3 py-2 text-sm" onClick={() => onReschedule(booking, when)}>Save new time</Button>
          <p className="text-xs text-ash">The branch and service stay the same. You can pick another staff member. Only free times can be booked.</p>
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
  const { membership, salon } = useActiveSalon();
  const salonId = membership.salonBusinessId;
  const salonSlug = salon?.slug ?? '';
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const status = STATUSES.find((s) => s === params.get('status')) ?? '';
  const [error, setError] = useState<string | null>(null);
  const [showWalkIn, setShowWalkIn] = useState(false);
  const [walkIn, setWalkIn] = useState({ branchId: '', serviceId: '', staffUserId: '', startsAt: '', customerName: '', customerPhone: '', customerEmail: '', notes: '' });
  const [branches, setBranches] = useState<Branch[]>([]);
  const [services, setServices] = useState<BranchOffering[]>([]);
  const [staff, setStaff] = useState<SalonMember[]>([]);
  const [serviceEligibilities, setServiceEligibilities] = useState<StaffServiceEligibility[]>([]);

  useEffect(() => {
    salonApi.listBranches(salonId).then(setBranches).catch(() => setBranches([]));
  }, [salonId]);

  useEffect(() => {
    if (!walkIn.branchId) { setServices([]); setServiceEligibilities([]); return; }
    catalogueApi.listBranchOfferings(salonId, walkIn.branchId)
      .then((offerings) => setServices(offerings.filter((o) => o.offered)))
      .catch(() => setServices([]));
    catalogueApi.listStaffServiceEligibilities(salonId, walkIn.branchId)
      .then(setServiceEligibilities)
      .catch(() => setServiceEligibilities([]));
  }, [salonId, walkIn.branchId]);

  useEffect(() => {
    if (!walkIn.branchId) { setStaff([]); return; }
    membersApi.listMembers(salonId)
      .then((members) => {
        const eligible = members.filter((m) => m.status === 'ACTIVE' && m.role === 'STAFF' && m.branchIds.includes(walkIn.branchId));
        if (!walkIn.serviceId) {
          setStaff(eligible);
          return;
        }
        const assignedStaffIds = new Set(serviceEligibilities
          .filter((e) => e.serviceId === walkIn.serviceId && e.active)
          .map((e) => e.staffUserId));
        setStaff(eligible.filter((m) => assignedStaffIds.has(m.userId ?? '')));
      })
      .catch(() => setStaff([]));
  }, [salonId, walkIn.branchId, walkIn.serviceId, serviceEligibilities]);
  const query = useQuery({ queryKey: ['salon-bookings', salonId, status], queryFn: () => bookingsApi.listForSalon(salonId, { ...(status ? { status } : {}), size: 50 }) });
  // Requests: the one that ends first comes first.
  const items = status === 'PENDING'
    ? [...(query.data?.items ?? [])].sort((a, b) => (a.expiresAt ?? a.startsAt).localeCompare(b.expiresAt ?? b.startsAt))
    : query.data?.items ?? [];
  const create = useMutation({
    mutationFn: () => bookingsApi.createForSalon(salonId, { branchId: walkIn.branchId, serviceId: walkIn.serviceId, staffUserId: walkIn.staffUserId || null, startsAt: walkIn.startsAt, paymentMethod: 'PAY_AT_SALON', customerName: walkIn.customerName, customerPhone: walkIn.customerPhone, customerEmail: walkIn.customerEmail || null, notes: walkIn.notes || null }),
    onSuccess: async () => { setError(null); setShowWalkIn(false); setWalkIn({ branchId: '', serviceId: '', staffUserId: '', startsAt: '', customerName: '', customerPhone: '', customerEmail: '', notes: '' }); await qc.invalidateQueries({ queryKey: ['salon-bookings', salonId] }); },
    onError: (e) => setError(userMessage(e, 'Could not create walk-in booking.')),
  });
  const action = useMutation({
    mutationFn: ({ booking, act, reason }: { booking: BookingRecord; act: SalonBookingAction; reason?: string }) =>
      bookingsApi.action(salonId, booking.id, act, reason),
    onSuccess: () => setError(null),
    onError: (e) => setError(isApiError(e) && (e.code === 'INVALID_STATE_TRANSITION' || e.code === 'CONCURRENT_MODIFICATION')
      ? 'Someone else already handled this booking, or its time to answer has passed. The list below is up to date now.'
      : userMessage(e, 'Could not update this booking.')),
    onSettled: () => qc.invalidateQueries({ queryKey: ['salon-bookings', salonId] }),
  });
  const reschedule = useMutation({
    mutationFn: ({ booking, startsAtLocal }: { booking: BookingRecord; startsAtLocal: string }) =>
      bookingsApi.reschedule(salonId, booking.id, {
        branchId: booking.branchId,
        serviceId: booking.serviceId,
        staffUserId: booking.staffUserId,
        startsAt: startsAtLocal,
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
          <p className="mt-2 text-ash">Answer requests, keep bookings up to date and move them to another time.</p>
        </div>
        <div className="flex items-end gap-2">
          <div className="w-52">
            <SelectField label="Status" value={status} onChange={e => setParams(e.target.value ? { status: e.target.value } : {}, { replace: true })}>
              <option value="">All statuses</option>
              {STATUSES.map(s => <option key={s} value={s}>{statusLabel(s)}</option>)}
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
            <SelectField label="Branch" value={walkIn.branchId} onChange={(e) => setWalkIn(v => ({ ...v, branchId: e.target.value, serviceId: '', staffUserId: '', startsAt: '' }))}>
              <option value="">Select a branch</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </SelectField>
            <SelectField label="Service" value={walkIn.serviceId} disabled={!walkIn.branchId} onChange={(e) => setWalkIn(v => ({ ...v, serviceId: e.target.value, staffUserId: '', startsAt: '' }))}>
              <option value="">Select a service</option>
              {services.map((s) => <option key={s.serviceId} value={s.serviceId}>{s.name} ({s.durationMinutes} min)</option>)}
            </SelectField>
            <SelectField label="Staff (optional)" value={walkIn.staffUserId} disabled={!walkIn.branchId} onChange={(e) => setWalkIn(v => ({ ...v, staffUserId: e.target.value, startsAt: '' }))}>
              <option value="">Any available staff</option>
              {staff.map((s) => <option key={s.userId} value={s.userId}>{s.fullName ?? s.email} ({s.staffTitle ?? s.role})</option>)}
            </SelectField>
            <div>
              <AvailabilitySlotPicker
                salonSlug={salonSlug}
                branchId={walkIn.branchId}
                serviceId={walkIn.serviceId}
                staffUserId={walkIn.staffUserId || undefined}
                value={walkIn.startsAt || null}
                onChange={(startsAt) => setWalkIn(v => ({ ...v, startsAt }))}
                disabled={!walkIn.branchId || !walkIn.serviceId}
                label="Date & time"
              />
            </div>
            <TextField label="Customer name" value={walkIn.customerName} onChange={e=>setWalkIn(v=>({...v,customerName:e.target.value}))} />
            <TextField label="Customer phone" value={walkIn.customerPhone} onChange={e=>setWalkIn(v=>({...v,customerPhone:e.target.value}))} />
            <TextField label="Customer email (optional)" value={walkIn.customerEmail} onChange={e=>setWalkIn(v=>({...v,customerEmail:e.target.value}))} />
            <TextField label="Notes (optional)" value={walkIn.notes} onChange={e=>setWalkIn(v=>({...v,notes:e.target.value}))} />
          </div>
          <Button disabled={create.isPending || !walkIn.branchId || !walkIn.serviceId || !walkIn.startsAt || !walkIn.customerName || !walkIn.customerPhone} onClick={() => create.mutate()}>
            {create.isPending ? 'Creating...' : 'Create booking'}
          </Button>
          <p className="text-xs text-ash">Pick a branch, a service and a free time. If you don't pick a staff member, someone who is free is assigned.</p>
        </div>
      )}
      {query.isLoading && <Spinner label="Loading appointments" />}
      {query.isError && <Notice>{userMessage(query.error, 'Could not load appointments.')}</Notice>}
      <ul className="space-y-4">
        {items.map((booking) => (
          <BookingRow
            key={booking.id}
            booking={booking}
            onAction={(b, act, reason) => action.mutate({ booking: b, act, reason })}
            onReschedule={(b, startsAtLocal) => reschedule.mutate({ booking: b, startsAtLocal })}
          />
        ))}
      </ul>
      {!query.isLoading && items.length === 0 && <Notice tone="info">{status === 'PENDING' ? 'No requests are waiting for an answer.' : 'No appointments found.'}</Notice>}
    </div>
  );
};


