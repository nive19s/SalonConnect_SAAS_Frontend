import { request } from './client';
import type {
  Branch, CreateBranchRequest, RegisterSalonBusinessRequest, SalonBusiness, UpdateBranchRequest, UpdateSalonBusinessRequest,
} from './types';

export const salonApi = {
  register: (body: RegisterSalonBusinessRequest, idempotencyKey: string) =>
    request<SalonBusiness>('/api/v1/salon-businesses', { method: 'POST', body, idempotencyKey }),
  get: (id: string) => request<SalonBusiness>(`/api/v1/salon-businesses/${id}`),
  update: (id: string, body: UpdateSalonBusinessRequest) =>
    request<SalonBusiness>(`/api/v1/salon-businesses/${id}`, { method: 'PUT', body }),
  /** After a platform admin asked for changes: puts the salon back in the review queue. */
  resubmit: (id: string) => request<SalonBusiness>(`/api/v1/salon-businesses/${id}/resubmit`, { method: 'POST' }),
  listBranches: (id: string) => request<Branch[]>(`/api/v1/salon-businesses/${id}/branches`),
  addBranch: (id: string, body: CreateBranchRequest) =>
    request<Branch>(`/api/v1/salon-businesses/${id}/branches`, { method: 'POST', body }),
  updateBranch: (salonId: string, branchId: string, body: UpdateBranchRequest) =>
    request<Branch>(`/api/v1/salon-businesses/${salonId}/branches/${branchId}`, { method: 'PUT', body }),
  setBranchPublished: (salonId: string, branchId: string, published: boolean) =>
    request<Branch>(`/api/v1/salon-businesses/${salonId}/branches/${branchId}/publication`, {
      method: 'PUT',
      body: { published },
    }),
  uploadDisplayImage: (salonId: string, file: File) => {
    const body = new FormData();
    body.append('file', file);
    return request<SalonBusiness>(`/api/v1/salon-businesses/${salonId}/display-image`, { method: 'PUT', body });
  },
  deleteDisplayImage: (salonId: string) =>
    request<SalonBusiness>(`/api/v1/salon-businesses/${salonId}/display-image`, { method: 'DELETE' }),
  uploadCoverImage: (salonId: string, file: File) => {
    const body = new FormData();
    body.append('file', file);
    return request<SalonBusiness>(`/api/v1/salon-businesses/${salonId}/cover-image`, { method: 'PUT', body });
  },
  deleteCoverImage: (salonId: string) =>
    request<SalonBusiness>(`/api/v1/salon-businesses/${salonId}/cover-image`, { method: 'DELETE' }),
};
