import { request } from './client';
import type {
  BranchOffering,
  BranchOfferingRequest,
  CreateSalonServiceRequest,
  SalonService,
  ServiceCategory,
  ServiceCategoryRequest,
  UpdateSalonServiceRequest,
  UpdateServiceCategoryRequest,
} from './types';

const root = (salonId: string) => `/api/v1/salon-businesses/${salonId}`;
const inactiveQuery = (includeInactive: boolean) => `?includeInactive=${includeInactive}`;

export const catalogueApi = {
  listCategories: (salonId: string, includeInactive = false) =>
    request<ServiceCategory[]>(`${root(salonId)}/service-categories${inactiveQuery(includeInactive)}`),
  createCategory: (salonId: string, body: ServiceCategoryRequest) =>
    request<ServiceCategory>(`${root(salonId)}/service-categories`, { method: 'POST', body }),
  updateCategory: (salonId: string, categoryId: string, body: UpdateServiceCategoryRequest) =>
    request<ServiceCategory>(`${root(salonId)}/service-categories/${categoryId}`, { method: 'PUT', body }),
  deactivateCategory: (salonId: string, categoryId: string) =>
    request<void>(`${root(salonId)}/service-categories/${categoryId}`, { method: 'DELETE' }),
  listServices: (salonId: string, includeInactive = false) =>
    request<SalonService[]>(`${root(salonId)}/services${inactiveQuery(includeInactive)}`),
  createService: (salonId: string, body: CreateSalonServiceRequest) =>
    request<SalonService>(`${root(salonId)}/services`, { method: 'POST', body }),
  updateService: (salonId: string, serviceId: string, body: UpdateSalonServiceRequest) =>
    request<SalonService>(`${root(salonId)}/services/${serviceId}`, { method: 'PUT', body }),
  deactivateService: (salonId: string, serviceId: string) =>
    request<void>(`${root(salonId)}/services/${serviceId}`, { method: 'DELETE' }),
  listBranchOfferings: (salonId: string, branchId: string, includeInactive = false) =>
    request<BranchOffering[]>(`${root(salonId)}/branches/${branchId}/services${inactiveQuery(includeInactive)}`),
  saveBranchOffering: (salonId: string, branchId: string, serviceId: string, body: BranchOfferingRequest) =>
    request<BranchOffering>(`${root(salonId)}/branches/${branchId}/services/${serviceId}`, { method: 'PUT', body }),
  deactivateBranchOffering: (salonId: string, branchId: string, serviceId: string) =>
    request<void>(`${root(salonId)}/branches/${branchId}/services/${serviceId}`, { method: 'DELETE' }),
};
