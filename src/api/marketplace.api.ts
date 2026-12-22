import { request } from './client';
import type {
  PageResponse,
  PublicAvailability,
  PublicBookableStaff,
  PublicSalonProfile,
  PublicSalonSearchResult,
} from './types';

export interface SalonSearchParams {
  query?: string;
  city?: string;
  service?: string;
  sort?: 'name-asc' | 'name-desc' | 'rating-desc';
  page?: number;
  size?: number;
}

export const marketplaceApi = {
  searchSalons: (params: SalonSearchParams, signal?: AbortSignal) => {
    const search = new URLSearchParams();
    if (params.query) search.set('query', params.query);
    if (params.city) search.set('city', params.city);
    if (params.service) search.set('service', params.service);
    if (params.sort) search.set('sort', params.sort);
    search.set('page', String(params.page ?? 0));
    search.set('size', String(params.size ?? 12));
    return request<PageResponse<PublicSalonSearchResult>>(
      `/api/v1/public/salons?${search.toString()}`,
      { auth: false, signal },
    );
  },
  getSalon: (slug: string, signal?: AbortSignal) =>
    request<PublicSalonProfile>(`/api/v1/public/salons/${encodeURIComponent(slug)}`, { auth: false, signal }),
  getBookableStaff: (slug: string, branchId: string, serviceId: string, signal?: AbortSignal) =>
    request<PublicBookableStaff[]>(
      `/api/v1/public/salons/${encodeURIComponent(slug)}/branches/${encodeURIComponent(branchId)}`
        + `/services/${encodeURIComponent(serviceId)}/staff`,
      { auth: false, signal },
    ),
  getAvailability: (
    slug: string,
    branchId: string,
    serviceId: string,
    date: string,
    staffUserId?: string,
    signal?: AbortSignal,
  ) => {
    const search = new URLSearchParams({ date });
    if (staffUserId) search.set('staffUserId', staffUserId);
    return request<PublicAvailability>(
      `/api/v1/public/salons/${encodeURIComponent(slug)}/branches/${encodeURIComponent(branchId)}`
        + `/services/${encodeURIComponent(serviceId)}/availability?${search.toString()}`,
      { auth: false, signal },
    );
  },
};
