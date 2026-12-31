import { request, requestFile } from './client';
import type {
  Activity,
  BookingReport,
  BookingStatus,
  ComplaintOutcome,
  ComplaintReaders,
  ComplaintStatus,
  ContactDetails,
  CustomerDetails,
  CustomerSummary,
  PageResponse,
  PlatformBooking,
  PlatformComplaint,
  PlatformComplaintSummary,
  PlatformOverview,
  PlatformSalonDetails,
  PlatformSalonSummary,
  SalonBusiness,
  SalonBusinessStatus,
  TeamMember,
  TeamRole,
  UpcomingBookings,
} from './types';

const ROOT = '/api/v1/platform';

export interface ReportFilters {
  /** First and last day of the visits, both included. */
  from: string;
  to: string;
  salonBusinessId?: string;
  status?: BookingStatus;
}

export interface ComplaintFilters {
  status?: ComplaintStatus;
  handlerUserId?: string;
  /** Only those nobody takes care of yet. */
  unhandledOnly?: boolean;
  salonBusinessId?: string;
  /** Part of the booking reference. */
  reference?: string;
  page?: number;
}

export interface ActivityFilters {
  /** Also what customers and salons did, not only Glamora. */
  everyone?: boolean;
  salonBusinessId?: string;
  deniedOnly?: boolean;
  /** Instants; `to` itself is not included. */
  from?: string;
  to?: string;
  page?: number;
}

export const platformApi = {
  overview: () => request<PlatformOverview>(`${ROOT}/overview`),

  searchSalons: (filters: { status?: SalonBusinessStatus; name?: string; page?: number; size?: number }) =>
    request<PageResponse<PlatformSalonSummary>>(`${ROOT}/salons${query(filters)}`),
  getSalon: (salonId: string) => request<PlatformSalonDetails>(`${ROOT}/salons/${salonId}`),
  /**
   * `version` is the copy the admin looked at: approving fails if the owner has edited the salon since.
   * The reason may be empty here; every other decision needs one.
   */
  approve: (salonId: string, reason: string, version: number) => decide(salonId, 'approve', reason, version),
  requestChanges: (salonId: string, reason: string) => decide(salonId, 'request-changes', reason),
  reject: (salonId: string, reason: string) => decide(salonId, 'reject', reason),
  /** Puts a rejected salon back in the queue. */
  reopen: (salonId: string, reason: string) => decide(salonId, 'reopen', reason),
  upcomingBookings: (salonId: string) =>
    request<UpcomingBookings>(`${ROOT}/salon-businesses/${salonId}/upcoming-bookings`),
  suspend: (salonId: string, reason: string) => decide(salonId, 'suspend', reason),
  reinstate: (salonId: string, reason: string) => decide(salonId, 'reinstate', reason),

  searchCustomers: (filters: { q?: string; blockedOnly?: boolean; page?: number }) =>
    request<PageResponse<CustomerSummary>>(`${ROOT}/customers${query(filters)}`),
  getCustomer: (customerId: string) => request<CustomerDetails>(`${ROOT}/customers/${customerId}`),
  /** The API keeps a record of who looked. */
  revealContactDetails: (customerId: string) =>
    request<ContactDetails>(`${ROOT}/customers/${customerId}/contact-details`, { method: 'POST' }),
  block: (customerId: string, reason: string, cancelUpcomingBookings: boolean) =>
    request<CustomerDetails>(`${ROOT}/customers/${customerId}/block`, { method: 'POST', body: { reason, cancelUpcomingBookings } }),
  unblock: (customerId: string, reason: string) =>
    request<CustomerDetails>(`${ROOT}/customers/${customerId}/unblock`, { method: 'POST', body: { reason } }),

  getBooking: (reference: string) => request<PlatformBooking>(`${ROOT}/bookings/${encodeURIComponent(reference)}`),
  /** The API keeps a record of who looked. */
  revealBookingContact: (reference: string) =>
    request<ContactDetails>(`${ROOT}/bookings/${encodeURIComponent(reference)}/contact-details`, { method: 'POST' }),

  bookingReport: (filters: ReportFilters & { page?: number }) =>
    request<BookingReport>(`${ROOT}/reports/bookings${query({ ...filters, timezone: Temporal.Now.timeZoneId() })}`),
  exportBookingReport: ({ from, to, salonBusinessId, status }: ReportFilters) =>
    requestFile(`${ROOT}/reports/bookings/export${query({ from, to, salonBusinessId, status })}`, 'text/csv'),

  searchComplaints: (filters: ComplaintFilters) =>
    request<PageResponse<PlatformComplaintSummary>>(`${ROOT}/complaints${query(filters)}`),
  getComplaint: (complaintId: string) => request<PlatformComplaint>(`${ROOT}/complaints/${encodeURIComponent(complaintId)}`),
  complaintPhotoPath: (complaintId: string, photoId: string) => `${ROOT}/complaints/${complaintId}/photos/${photoId}`,
  /** Who can be given a complaint. */
  complaintHandlers: () => request<{ userId: string; fullName: string }[]>(`${ROOT}/complaint-handlers`),
  writeInComplaint: (complaintId: string, text: string, to: Exclude<ComplaintReaders, 'NOBODY'>) =>
    request<PlatformComplaint>(`${ROOT}/complaints/${complaintId}/messages`, { method: 'POST', body: { text, to } }),
  /** Null for nobody. */
  changeComplaintHandler: (complaintId: string, userId: string | null) =>
    request<PlatformComplaint>(`${ROOT}/complaints/${complaintId}/handler`, { method: 'PUT', body: { userId } }),
  closeComplaint: (complaintId: string, outcome: ComplaintOutcome, reason: string) =>
    request<PlatformComplaint>(`${ROOT}/complaints/${complaintId}/close`, { method: 'POST', body: { outcome, reason } }),

  activity: (filters: ActivityFilters) => request<PageResponse<Activity>>(`${ROOT}/activity${query(filters)}`),

  team: () => request<TeamMember[]>(`${ROOT}/team`),
  addTeamMember: (email: string, role: TeamRole) =>
    request<TeamMember>(`${ROOT}/team`, { method: 'POST', body: { email, role } }),
  changeTeamRole: (userId: string, role: TeamRole) =>
    request<TeamMember>(`${ROOT}/team/${userId}`, { method: 'PUT', body: { role } }),
  removeTeamMember: (userId: string) => request<void>(`${ROOT}/team/${userId}`, { method: 'DELETE' }),
};

function decide(salonId: string, action: string, reason: string, version?: number) {
  return request<SalonBusiness>(`${ROOT}/salon-businesses/${salonId}/${action}`, {
    method: 'POST',
    body: { reason: reason || undefined, version },
  });
}

/** Leaves out whatever is empty, false or missing. */
function query(filters: object): string {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '' && value !== false) params.set(name, String(value));
  }
  const text = params.toString();
  return text && `?${text}`;
}
