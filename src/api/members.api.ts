import { request } from './client';
import type {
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
  revokeMember: (salonId: string, membershipId: string) =>
    request<SalonMember>(`${root(salonId)}/${membershipId}/remove`, { method: 'POST' }),
  acceptInvitation: (token: string) =>
    request<MembershipView>('/api/v1/me/membership-invitations/accept', {
      method: 'POST',
      body: { token },
    }),
};
