import { request } from './client';
import type { PlatformSalonPage, SalonBusinessStatus, SalonBusiness } from './types';

export const platformApi = {
  listSalons: (status: SalonBusinessStatus, page = 0, size = 20) => {
    const query = new URLSearchParams({ status, page: String(page), size: String(size) });
    return request<PlatformSalonPage>(`/api/v1/platform/salon-businesses?${query.toString()}`);
  },
  approve: (salonId: string, reason: string) => decide(salonId, 'approve', reason),
  requestChanges: (salonId: string, reason: string) => decide(salonId, 'request-changes', reason),
  reject: (salonId: string, reason: string) => decide(salonId, 'reject', reason),
  suspend: (salonId: string, reason: string) => decide(salonId, 'suspend', reason),
  reinstate: (salonId: string, reason: string) => decide(salonId, 'reinstate', reason),
};

function decide(salonId: string, action: string, reason: string) {
  return request<SalonBusiness>(`/api/v1/platform/salon-businesses/${salonId}/${action}`, {
    method: 'POST',
    body: { reason },
  });
}
