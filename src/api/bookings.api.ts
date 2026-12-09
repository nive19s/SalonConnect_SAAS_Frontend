import { request } from './client';
import type { BookingRecord, CreateBookingRequest } from './types';

export const bookingsApi = {
  create: (body: CreateBookingRequest, idempotencyKey: string) =>
    request<BookingRecord>('/api/v1/bookings', {
      method: 'POST',
      body,
      idempotencyKey,
    }),
  listMine: () => request<BookingRecord[]>('/api/v1/me/bookings'),
  getMine: (bookingId: string) =>
    request<BookingRecord>(`/api/v1/me/bookings/${encodeURIComponent(bookingId)}`),
  cancelMine: (bookingId: string, reason?: string) =>
    request<BookingRecord>(`/api/v1/me/bookings/${encodeURIComponent(bookingId)}/cancel`, {
      method: 'POST',
      body: reason ? { reason } : {},
    }),
};
