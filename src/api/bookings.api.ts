import { request } from './client';
import type { BookingPolicy, BookingRecord, BookingStatus, CreateBookingRequest, CreateSalonBookingRequest, PageResponse, PublicAvailability, SalonCalendar } from './types';

export type SalonBookingAction = 'confirm' | 'reject' | 'check-in' | 'start' | 'complete' | 'no-show' | 'cancel';

export interface SalonBookingFilters {
  branchId?: string;
  staffUserId?: string;
  status?: BookingStatus;
  /** First and last day, both included, by the branch's own clock. */
  from?: string;
  to?: string;
  /** SOONEST_FIRST puts requests in the order they run out. The API uses LATEST_FIRST when this is left out. */
  order?: 'SOONEST_FIRST' | 'LATEST_FIRST';
  page?: number;
  size?: number;
}

function qs(filters: SalonBookingFilters = {}) {
  const s = new URLSearchParams();
  if (filters.branchId) s.set('branchId', filters.branchId);
  if (filters.staffUserId) s.set('staffUserId', filters.staffUserId);
  if (filters.status) s.set('status', filters.status);
  if (filters.from) s.set('from', filters.from);
  if (filters.to) s.set('to', filters.to);
  if (filters.order) s.set('order', filters.order);
  if (filters.page !== undefined) s.set('page', String(filters.page));
  if (filters.size !== undefined) s.set('size', String(filters.size));
  const v = s.toString();
  return v ? `?${v}` : '';
}

const FULL_PAGE = 100; // the most the API gives at once
const MAX_PAGES = 10;

/** Every booking in a period, for views without pages. `total` is higher than the number of items if there are too many. */
async function everyPage(load: (page: number, size: number) => Promise<PageResponse<BookingRecord>>) {
  const first = await load(0, FULL_PAGE);
  const rest = await Promise.all(
    Array.from({ length: Math.min(first.totalPages, MAX_PAGES) - 1 }, (_, i) => load(i + 1, FULL_PAGE)),
  );
  return { items: [first, ...rest].flatMap((page) => page.items), total: first.totalItems };
}

const policyPath = (salonId: string, branchId: string) =>
  `/api/v1/salon-businesses/${encodeURIComponent(salonId)}/branches/${encodeURIComponent(branchId)}/booking-policy`;

export const bookingsApi = {
  getPolicy: (salonId: string, branchId: string) => request<BookingPolicy>(policyPath(salonId, branchId)),
  savePolicy: (salonId: string, branchId: string, body: Omit<BookingPolicy, 'branchId'>) =>
    request<BookingPolicy>(policyPath(salonId, branchId), { method: 'PUT', body }),
  create: (body: CreateBookingRequest, idempotencyKey: string) =>
    request<BookingRecord>('/api/v1/bookings', { method: 'POST', body, idempotencyKey }),
  listMine: () => request<BookingRecord[]>('/api/v1/me/bookings'),
  getMine: (bookingId: string) => request<BookingRecord>(`/api/v1/me/bookings/${encodeURIComponent(bookingId)}`),
  cancelMine: (bookingId: string, reason?: string) =>
    request<BookingRecord>(`/api/v1/me/bookings/${encodeURIComponent(bookingId)}/cancel`, {
      method: 'POST',
      body: reason ? { reason } : {},
    }),
  rescheduleMine: (bookingId: string, body: { staffUserId?: string | null; startsAt: string }) =>
    request<BookingRecord>(`/api/v1/me/bookings/${encodeURIComponent(bookingId)}/reschedule`, {
      method: 'POST', body, idempotencyKey: crypto.randomUUID(),
    }),
  listForSalon: (salonId: string, filters: SalonBookingFilters = {}) =>
    request<PageResponse<BookingRecord>>(`/api/v1/salon-businesses/${encodeURIComponent(salonId)}/bookings${qs(filters)}`),
  listAllForSalon: (salonId: string, filters: Omit<SalonBookingFilters, 'page' | 'size'>) =>
    everyPage((page, size) => bookingsApi.listForSalon(salonId, { ...filters, page, size })),
  /** Both dates included, at most seven days. */
  getCalendar: (salonId: string, branchId: string, from: string, to: string) =>
    request<SalonCalendar>(`/api/v1/salon-businesses/${encodeURIComponent(salonId)}/branches/${encodeURIComponent(branchId)}/calendar?${new URLSearchParams({ from, to })}`),
  /** Times this booking can move to. The time it takes now counts as free. */
  getFreeTimes: (salonId: string, bookingId: string, date: string, staffUserId?: string) =>
    request<PublicAvailability>(`/api/v1/salon-businesses/${encodeURIComponent(salonId)}/bookings/${encodeURIComponent(bookingId)}/free-times?${new URLSearchParams({ date, ...(staffUserId ? { staffUserId } : {}) })}`),
  getForSalon: (salonId: string, bookingId: string) =>
    request<BookingRecord>(`/api/v1/salon-businesses/${encodeURIComponent(salonId)}/bookings/${encodeURIComponent(bookingId)}`),
  action: (salonId: string, bookingId: string, action: SalonBookingAction, reason?: string) =>
    request<BookingRecord>(`/api/v1/salon-businesses/${encodeURIComponent(salonId)}/bookings/${encodeURIComponent(bookingId)}/${action}`, {
      method: 'POST', body: reason ? { reason } : {}, idempotencyKey: crypto.randomUUID(),
    }),
  reschedule: (salonId: string, bookingId: string, body: { branchId: string; serviceId: string; staffUserId?: string | null; startsAt: string }) =>
    request<BookingRecord>(`/api/v1/salon-businesses/${encodeURIComponent(salonId)}/bookings/${encodeURIComponent(bookingId)}/reschedule`, {
      method: 'POST', body, idempotencyKey: crypto.randomUUID(),
    }),
  createForSalon: (salonId: string, body: CreateSalonBookingRequest) =>
    request<BookingRecord>(`/api/v1/salon-businesses/${encodeURIComponent(salonId)}/bookings`, {
      method: 'POST', body, idempotencyKey: crypto.randomUUID(),
    }),
  listForStaff: (salonId: string, filters: { status?: BookingStatus; from?: string; to?: string; page?: number; size?: number } = {}) => {
    const s = new URLSearchParams();
    if (filters.status) s.set('status', filters.status);
    if (filters.from) s.set('from', filters.from);
    if (filters.to) s.set('to', filters.to);
    if (filters.page !== undefined) s.set('page', String(filters.page));
    if (filters.size !== undefined) s.set('size', String(filters.size));
    const v = s.toString();
    return request<PageResponse<BookingRecord>>(`/api/v1/salon-businesses/${encodeURIComponent(salonId)}/staff/bookings${v ? `?${v}` : ''}`);
  },
  listAllForStaff: (salonId: string, filters: { status?: BookingStatus; from?: string; to?: string }) =>
    everyPage((page, size) => bookingsApi.listForStaff(salonId, { ...filters, page, size })),
  staffAction: (salonId: string, bookingId: string, action: 'check-in' | 'start' | 'complete' | 'no-show', reason?: string) =>
    request<BookingRecord>(`/api/v1/salon-businesses/${encodeURIComponent(salonId)}/staff/bookings/${encodeURIComponent(bookingId)}/${action}`, {
      method: 'POST', body: reason ? { reason } : {}, idempotencyKey: crypto.randomUUID(),
    }),
};
