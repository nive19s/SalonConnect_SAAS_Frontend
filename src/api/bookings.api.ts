import { request } from './client';
import type { BookingRecord, BookingStatus, CreateBookingRequest } from './types';

export interface SalonBookingFilters {
  branchId?: string;
  staffUserId?: string;
  status?: BookingStatus;
  from?: string;
  to?: string;
}

function qs(filters: SalonBookingFilters = {}) {
  const s = new URLSearchParams();
  if (filters.branchId) s.set('branchId', filters.branchId);
  if (filters.staffUserId) s.set('staffUserId', filters.staffUserId);
  if (filters.status) s.set('status', filters.status);
  if (filters.from) s.set('from', filters.from);
  if (filters.to) s.set('to', filters.to);
  const v = s.toString();
  return v ? `?${v}` : '';
}

export const bookingsApi = {
  create: (body: CreateBookingRequest, idempotencyKey: string) =>
    request<BookingRecord>('/api/v1/bookings', { method: 'POST', body, idempotencyKey }),
  listMine: () => request<BookingRecord[]>('/api/v1/me/bookings'),
  getMine: (bookingId: string) => request<BookingRecord>(`/api/v1/me/bookings/${encodeURIComponent(bookingId)}`),
  cancelMine: (bookingId: string, reason?: string) =>
    request<BookingRecord>(`/api/v1/me/bookings/${encodeURIComponent(bookingId)}/cancel`, {
      method: 'POST',
      body: reason ? { reason } : {},
    }),

  listForSalon: (salonBusinessId: string, filters: SalonBookingFilters = {}) =>
    request<BookingRecord[]>(`/api/v1/salon-businesses/${encodeURIComponent(salonBusinessId)}/bookings${qs(filters)}`),
  getForSalon: (salonBusinessId: string, bookingId: string) =>
    request<BookingRecord>(`/api/v1/salon-businesses/${encodeURIComponent(salonBusinessId)}/bookings/${encodeURIComponent(bookingId)}`),
  salonAction: (
    salonBusinessId: string,
    bookingId: string,
    action: 'check-in' | 'start' | 'complete' | 'no-show' | 'reject' | 'cancel',
    reason: string | undefined,
    idempotencyKey: string,
  ) =>
    request<BookingRecord>(
      `/api/v1/salon-businesses/${encodeURIComponent(salonBusinessId)}/bookings/${encodeURIComponent(bookingId)}/${action}`,
      { method: 'POST', body: reason ? { reason } : {}, idempotencyKey },
    ),
  reschedule: (
    salonBusinessId: string,
    bookingId: string,
    body: { branchId: string; serviceId: string; staffUserId?: string; startsAt: string },
    idempotencyKey: string,
  ) =>
    request<BookingRecord>(
      `/api/v1/salon-businesses/${encodeURIComponent(salonBusinessId)}/bookings/${encodeURIComponent(bookingId)}/reschedule`,
      { method: 'POST', body, idempotencyKey },
    ),
  listForStaff: (salonBusinessId: string) =>
    request<BookingRecord[]>(`/api/v1/salon-businesses/${encodeURIComponent(salonBusinessId)}/staff/bookings`),
  affected: (salonBusinessId: string, params: { branchId?: string; staffUserId?: string; from: string; to: string }) => {
    const search = new URLSearchParams({ from: params.from, to: params.to });
    if (params.branchId) search.set('branchId', params.branchId);
    if (params.staffUserId) search.set('staffUserId', params.staffUserId);
    return request<BookingRecord[]>(`/api/v1/salon-businesses/${encodeURIComponent(salonBusinessId)}/bookings/affected?${search.toString()}`);
  },
};
