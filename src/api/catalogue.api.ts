import { request } from './client';
import type {
  BookingDecisions,
  BranchOffering,
  BranchOfferingRequest,
  CreateSalonServiceRequest,
  SalonService,
  ServiceCategory,
  ServiceCategoryRequest,
  StaffServiceEligibility,
  StaffServiceEligibilityRequest,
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
    request<SalonService[]>(`${root(salonId)}/services${includeInactive ? '' : '?status=ACTIVE'}`),
  createService: (salonId: string, body: CreateSalonServiceRequest) =>
    request<SalonService>(`${root(salonId)}/services`, { method: 'POST', body }),
  updateService: (salonId: string, serviceId: string, body: UpdateSalonServiceRequest) =>
    request<SalonService>(`${root(salonId)}/services/${serviceId}`, { method: 'PUT', body }),
  deactivateService: (salonId: string, serviceId: string, bookingDecisions?: BookingDecisions) =>
    request<SalonService>(`${root(salonId)}/services/${serviceId}/deactivate`, { method: 'POST', body: bookingDecisions ?? {} }),
  activateService: (salonId: string, serviceId: string) =>
    request<SalonService>(`${root(salonId)}/services/${serviceId}/activate`, { method: 'POST' }),
  uploadServiceImage: (salonId: string, serviceId: string, file: File) => {
    const body = new FormData();
    body.append('file', file);
    return request<SalonService>(`${root(salonId)}/services/${serviceId}/image`, { method: 'PUT', body });
  },
  deleteServiceImage: (salonId: string, serviceId: string) =>
    request<SalonService>(`${root(salonId)}/services/${serviceId}/image`, { method: 'DELETE' }),
  listBranchOfferings: (salonId: string, branchId: string) =>
    request<BranchOffering[]>(`${root(salonId)}/branches/${branchId}/services`),
  saveBranchOffering: (salonId: string, branchId: string, serviceId: string, body: BranchOfferingRequest) =>
    request<BranchOffering>(`${root(salonId)}/branches/${branchId}/services/${serviceId}`, { method: 'PUT', body }),
  deactivateBranchOffering: (salonId: string, branchId: string, serviceId: string, body: BranchOfferingRequest) =>
    request<BranchOffering>(`${root(salonId)}/branches/${branchId}/services/${serviceId}`, { method: 'PUT', body }),
  listStaffServiceEligibilities: (salonId: string, branchId: string) =>
    request<StaffServiceEligibility[]>(`${root(salonId)}/branches/${branchId}/staff-service-eligibilities`),
  assignStaffToService: (salonId: string, branchId: string, staffUserId: string, serviceId: string, body: StaffServiceEligibilityRequest) =>
    request<StaffServiceEligibility>(
      `${root(salonId)}/branches/${branchId}/staff/${staffUserId}/services/${serviceId}/eligibility`,
      { method: 'PUT', body },
    ),
  removeStaffServiceEligibility: (
    salonId: string, branchId: string, staffUserId: string, serviceId: string, bookingDecisions?: BookingDecisions,
  ) =>
    request<void>(
      `${root(salonId)}/branches/${branchId}/staff/${staffUserId}/services/${serviceId}/eligibility/remove`,
      { method: 'POST', body: bookingDecisions ?? {} },
    ),
};
