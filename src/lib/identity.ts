import type { MeResponse, MembershipView, SalonRole } from '@/api/types';

export function salonRoleLabel(role: SalonRole, staffTitle?: string | null): string {
  switch (role) {
    case 'OWNER':
      return 'Salon owner';
    case 'MANAGER':
      return 'Manager';
    case 'RECEPTIONIST':
      return 'Receptionist';
    case 'STAFF':
      return staffTitle?.trim() || 'Salon staff';
  }
}

export function userRoleLabel(me: MeResponse, activeSalonId: string | null): string {
  if (me.roles.includes('PLATFORM_ADMIN')) return 'Platform administrator';

  const activeMembership = me.memberships.find((membership) => membership.salonBusinessId === activeSalonId);
  if (activeMembership) return salonRoleLabel(activeMembership.role, activeMembership.staffTitle);
  if (me.memberships.length === 1) {
    const membership = me.memberships[0];
    return salonRoleLabel(membership.role, membership.staffTitle);
  }
  if (me.memberships.length > 1) return 'Salon team member';
  return 'Customer';
}

export function membershipRoleLabel(membership: MembershipView): string {
  return salonRoleLabel(membership.role, membership.staffTitle);
}

export const isPlatformAdmin = (me: MeResponse | null): boolean => me?.roles.includes('PLATFORM_ADMIN') ?? false;

/** Where this person's dashboard is, or null for visitors and customers, who do not have one. */
export function dashboardPath(me: MeResponse | null): string | null {
  if (!me) return null;
  if (isPlatformAdmin(me)) return '/platform';
  return me.memberships.length > 0 ? '/dashboard' : null;
}

export function initials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || '?';
}
