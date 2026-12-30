import type { MeResponse, MembershipView, SalonRole, TeamRole } from '@/api/types';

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

/** The roles on Glamora's own team, by the name we show. */
export const TEAM_ROLE_NAMES: Record<TeamRole, string> = {
  PLATFORM_ADMIN: 'Admin',
  PLATFORM_SUPPORT: 'Support',
  PLATFORM_FINANCE: 'Finance',
};

/** The role on Glamora's own team, or null for everyone else. */
export const teamRole = (me: MeResponse | null): TeamRole | null =>
  (Object.keys(TEAM_ROLE_NAMES) as TeamRole[]).find((role) => me?.roles.includes(role)) ?? null;

export function userRoleLabel(me: MeResponse, activeSalonId: string | null): string {
  const role = teamRole(me);
  if (role) return `Glamora ${TEAM_ROLE_NAMES[role].toLowerCase()}`;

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

/** Where this person's dashboard is, or null for visitors and customers, who do not have one. */
export function dashboardPath(me: MeResponse | null): string | null {
  if (!me) return null;
  if (teamRole(me)) return '/platform';
  return me.memberships.length > 0 ? '/dashboard' : null;
}

export function initials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || '?';
}
