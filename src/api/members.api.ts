import { request } from './client';
import type {
  BookingDecisions,
  ChangeMemberAccessRequest,
  CreatedMembershipInvitation,
  InviteSalonMemberRequest,
  MembershipInvitationSummary,
  MembershipView,
  SalonMember,
} from './types';

const root = (salonId: string) => `/api/v1/salon-businesses/${salonId}/members`;

export const membersApi = {
  listMembers: (salonId: string) => request<SalonMember[]>(root(salonId)),
  listInvitations: (salonId: string) =>
    request<MembershipInvitationSummary[]>(`${root(salonId)}/invitations`),
  invite: (salonId: string, body: InviteSalonMemberRequest) =>
    request<CreatedMembershipInvitation>(`${root(salonId)}/invitations`, { method: 'POST', body }),
  cancelInvitation: (salonId: string, invitationId: string) =>
    request<void>(`${root(salonId)}/invitations/${invitationId}/revoke`, { method: 'POST' }),
  // These three answer BOOKINGS_AFFECTED when someone can't do their upcoming bookings any more (useBookingClash).
  changeAccess: (salonId: string, membershipId: string, body: ChangeMemberAccessRequest) =>
    request<SalonMember>(`${root(salonId)}/${membershipId}`, { method: 'PUT', body }),
  suspendMember: (salonId: string, membershipId: string, bookingDecisions?: BookingDecisions) =>
    request<SalonMember>(`${root(salonId)}/${membershipId}/suspend`, { method: 'POST', body: bookingDecisions }),
  removeMember: (salonId: string, membershipId: string, bookingDecisions?: BookingDecisions) =>
    request<SalonMember>(`${root(salonId)}/${membershipId}/remove`, { method: 'POST', body: bookingDecisions }),
  reactivateMember: (salonId: string, membershipId: string) =>
    request<SalonMember>(`${root(salonId)}/${membershipId}/reactivate`, { method: 'POST' }),
  acceptInvitation: (token: string) =>
    request<MembershipView>('/api/v1/me/membership-invitations/accept', {
      method: 'POST',
      body: { token },
    }),
};
