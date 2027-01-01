import { request } from './client';
import type { BookingComplaint, Complaint, ComplaintReason, ComplaintStatus, PageResponse, SalonComplaintSummary } from './types';

const ofBooking = (bookingId: string) => `/api/v1/bookings/${encodeURIComponent(bookingId)}/complaint`;
const ofSalon = (salonId: string) => `/api/v1/salon-businesses/${encodeURIComponent(salonId)}/complaints`;

/** Complaints for the customer and the salon. Glamora's own calls are in platform.api. */
export const complaintsApi = {
  ofBooking: (bookingId: string) => request<BookingComplaint>(ofBooking(bookingId)),
  report: (bookingId: string, body: { reason: ComplaintReason; description: string }, idempotencyKey: string) =>
    request<Complaint>(ofBooking(bookingId), { method: 'POST', body, idempotencyKey }),
  write: (bookingId: string, text: string, onlyGlamora: boolean, idempotencyKey: string) =>
    request<Complaint>(`${ofBooking(bookingId)}/messages`, { method: 'POST', body: { text, onlyGlamora }, idempotencyKey }),
  addPhoto: (bookingId: string, photo: File) => {
    const body = new FormData();
    body.append('file', photo);
    return request<Complaint>(`${ofBooking(bookingId)}/photos`, { method: 'POST', body });
  },
  photoPath: (bookingId: string, photoId: string) => `${ofBooking(bookingId)}/photos/${photoId}`,

  listForSalon: (salonId: string, filters: { status?: ComplaintStatus; page?: number; size?: number }) => {
    const params = new URLSearchParams({ page: String(filters.page ?? 0), size: String(filters.size ?? 20) });
    if (filters.status) params.set('status', filters.status);
    return request<PageResponse<SalonComplaintSummary>>(`${ofSalon(salonId)}?${params}`);
  },
  getForSalon: (salonId: string, complaintId: string) =>
    request<Complaint>(`${ofSalon(salonId)}/${encodeURIComponent(complaintId)}`),
  writeForSalon: (salonId: string, complaintId: string, text: string, onlyGlamora: boolean, idempotencyKey: string) =>
    request<Complaint>(`${ofSalon(salonId)}/${encodeURIComponent(complaintId)}/messages`, {
      method: 'POST', body: { text, onlyGlamora }, idempotencyKey,
    }),
  salonPhotoPath: (salonId: string, complaintId: string, photoId: string) =>
    `${ofSalon(salonId)}/${complaintId}/photos/${photoId}`,
};
