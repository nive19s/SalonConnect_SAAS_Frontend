import { request } from './client';
import type { BookingRecord, BookingStatus, CreateBookingRequest, CreateSalonBookingRequest, PageResponse } from './types';

export interface SalonBookingFilters {
  branchId?: string;
  staffUserId?: string;
  status?: BookingStatus;
  from?: string;
  to?: string;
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
  if (filters.page !== undefined) s.set('page', String(filters.page));
  if (filters.size !== undefined) s.set('size', String(filters.size));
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
  rescheduleMine: (bookingId: string, body: { staffUserId?: string | null; startsAt: string }) =>
    request<BookingRecord>(`/api/v1/me/bookings/${encodeURIComponent(bookingId)}/reschedule`, {
      method: 'POST', body, idempotencyKey: crypto.randomUUID(),
    }),
  listForSalon: (salonId: string, filters: SalonBookingFilters = {}) =>
    request<PageResponse<BookingRecord>>(`/api/v1/salon-businesses/${encodeURIComponent(salonId)}/bookings${qs(filters)}`),
  getForSalon: (salonId: string, bookingId: string) =>
    request<BookingRecord>(`/api/v1/salon-businesses/${encodeURIComponent(salonId)}/bookings/${encodeURIComponent(bookingId)}`),
  action: (salonId: string, bookingId: string, action: 'check-in' | 'start' | 'complete' | 'no-show' | 'reject' | 'cancel', reason?: string) =>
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
  staffAction: (salonId: string, bookingId: string, action: 'check-in' | 'start' | 'complete' | 'no-show', reason?: string) =>
    request<BookingRecord>(`/api/v1/salon-businesses/${encodeURIComponent(salonId)}/staff/bookings/${encodeURIComponent(bookingId)}/${action}`, {
      method: 'POST', body: reason ? { reason } : {}, idempotencyKey: crypto.randomUUID(),
    }),
  affected: (salonId: string, filters: { branchId?: string; staffUserId?: string; from: string; to: string; page?: number; size?: number }) => {
    const s = new URLSearchParams({ from: filters.from, to: filters.to });
    if (filters.branchId) s.set('branchId', filters.branchId);
    if (filters.staffUserId) s.set('staffUserId', filters.staffUserId);
    if (filters.page !== undefined) s.set('page', String(filters.page));
    if (filters.size !== undefined) s.set('size', String(filters.size));
    return request<PageResponse<BookingRecord>>(`/api/v1/salon-businesses/${encodeURIComponent(salonId)}/bookings/affected?${s.toString()}`);
  },
};
