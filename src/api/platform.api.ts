import { request } from './client';
import type { PlatformSalonPage, SalonBusinessStatus, SalonBusiness, UpcomingBookings } from './types';

export const platformApi = {
  listSalons: (status: SalonBusinessStatus, page = 0, size = 20) => {
    const query = new URLSearchParams({ status, page: String(page), size: String(size) });
    return request<PlatformSalonPage>(`/api/v1/platform/salon-businesses?${query.toString()}`);
  },
  /** `version` is the copy the admin looked at: approving fails if the owner has edited the salon since. */
  approve: (salonId: string, reason: string, version: number) => decide(salonId, 'approve', reason, version),
  requestChanges: (salonId: string, reason: string) => decide(salonId, 'request-changes', reason),
  reject: (salonId: string, reason: string) => decide(salonId, 'reject', reason),
  upcomingBookings: (salonId: string) =>
    request<UpcomingBookings>(`/api/v1/platform/salon-businesses/${salonId}/upcoming-bookings`),
  suspend: (salonId: string, reason: string) => decide(salonId, 'suspend', reason),
  reinstate: (salonId: string, reason: string) => decide(salonId, 'reinstate', reason),
};

function decide(salonId: string, action: string, reason: string, version?: number) {
  return request<SalonBusiness>(`/api/v1/platform/salon-businesses/${salonId}/${action}`, {
    method: 'POST',
    body: { reason, version },
  });
}
