// Mirrors the Spring Boot DTOs (identity/web/AuthDtos, salon/web/SalonDtos).
// Run `npm run gen:api` against a running backend to produce src/api/schema.d.ts
// and migrate these hand-written types to the generated ones.

export type PlatformRole = 'CUSTOMER' | 'PLATFORM_ADMIN' | 'PLATFORM_SUPPORT' | 'PLATFORM_FINANCE';
export type SalonRole = 'OWNER' | 'MANAGER' | 'RECEPTIONIST' | 'STAFF';
export type SalonBusinessStatus =
  | 'PENDING_APPROVAL'
  | 'CHANGES_REQUESTED'
  | 'ACTIVE'
  | 'REJECTED'
  | 'SUSPENDED'
  | 'DEACTIVATED';

export interface UserSummary {
  id: string;
  fullName: string;
  email: string;
  roles: PlatformRole[];
}

export interface TokenResponse {
  accessToken: string;
  tokenType: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
  user: UserSummary;
}

export interface MembershipView {
  salonBusinessId: string;
  role: SalonRole;
  staffTitle: string | null;
  branchIds: string[];
}

export interface MeResponse {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  preferredLanguage: string;
  emailVerified: boolean;
  roles: PlatformRole[];
  memberships: MembershipView[];
}

export interface RegisterRequest {
  fullName: string;
  email: string;
  phone?: string;
  password: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterSalonBusinessRequest {
  legalName: string;
  displayName: string;
  description?: string;
  contactEmail: string;
  contactPhone: string;
  countryCode: string;
  defaultCurrency: string;
}

export interface SalonBusiness {
  id: string;
  legalName: string;
  displayName: string;
  slug: string;
  description: string | null;
  contactEmail: string;
  contactPhone: string;
  countryCode: string;
  defaultCurrency: string;
  status: SalonBusinessStatus;
  version: number;
}

export interface CreateBranchRequest {
  name: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  postalCode?: string;
  countryCode: string;
  latitude?: number;
  longitude?: number;
  timezone: string;
  contactPhone?: string;
  contactEmail?: string;
}

export interface Branch {
  id: string;
  salonBusinessId: string;
  name: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  postalCode: string | null;
  countryCode: string;
  latitude: number | null;
  longitude: number | null;
  timezone: string;
  contactPhone: string | null;
  contactEmail: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  published: boolean;
}

export interface ServiceCategory {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
  version: number;
}

export interface ServiceCategoryRequest {
  name: string;
  description?: string;
}

export interface UpdateServiceCategoryRequest extends ServiceCategoryRequest {
  active: boolean;
}

export interface SalonService {
  id: string;
  serviceCategoryId: string | null;
  name: string;
  description: string | null;
  defaultDurationMinutes: number;
  active: boolean;
  version: number;
}

export interface CreateSalonServiceRequest {
  serviceCategoryId?: string;
  name: string;
  description?: string;
  defaultDurationMinutes: number;
}

export interface UpdateSalonServiceRequest extends CreateSalonServiceRequest {
  active: boolean;
}

export interface BranchOffering {
  id: string;
  branchId: string;
  serviceId: string;
  price: number;
  currencyCode: string;
  durationMinutes: number;
  preparationBufferMinutes: number;
  cleanupBufferMinutes: number;
  active: boolean;
  version: number;
}

export interface BranchOfferingRequest {
  price: number;
  currencyCode: string;
  durationMinutes: number;
  preparationBufferMinutes: number;
  cleanupBufferMinutes: number;
}

export interface SalonMember {
  userId: string;
  salonBusinessId: string;
  role: SalonRole;
  status: string;
  staffTitle: string | null;
  branchIds: string[];
}

export interface MembershipInvitationSummary {
  id: string;
  email: string;
  role: SalonRole;
  staffTitle: string | null;
  branchIds: string[];
  expiresAt: string;
}

export interface CreatedMembershipInvitation extends MembershipInvitationSummary {
  token: string;
}

export interface InviteSalonMemberRequest {
  email: string;
  role: SalonRole;
  staffTitle?: string;
  branchIds: string[];
}

export interface PlatformSalonPage {
  items: SalonBusiness[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
}
