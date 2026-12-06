import { request } from './client';
import type { PageResponse, PublicSalonProfile, PublicSalonSearchResult } from './types';

export interface SalonSearchParams {
  query?: string;
  city?: string;
  service?: string;
  page?: number;
  size?: number;
}

export const marketplaceApi = {
  searchSalons: (params: SalonSearchParams, signal?: AbortSignal) => {
    const search = new URLSearchParams();
    if (params.query) search.set('query', params.query);
    if (params.city) search.set('city', params.city);
    if (params.service) search.set('service', params.service);
    search.set('page', String(params.page ?? 0));
    search.set('size', String(params.size ?? 12));
    return request<PageResponse<PublicSalonSearchResult>>(
      `/api/v1/public/salons?${search.toString()}`,
      { auth: false, signal },
    );
  },
  getSalon: (slug: string, signal?: AbortSignal) =>
    request<PublicSalonProfile>(`/api/v1/public/salons/${encodeURIComponent(slug)}`, { auth: false, signal }),
};
