import type { SalonRole } from '@/api/types';

export const ROLE_LABELS: Record<SalonRole, string> = {
  OWNER: 'Salon owner',
  MANAGER: 'Manager',
  RECEPTIONIST: 'Receptionist',
  STAFF: 'Staff',
};

/** The roles someone may give to others. Nobody can make another owner, and managers can't make managers. */
export const grantableRoles = (role: SalonRole): SalonRole[] =>
  role === 'OWNER' ? ['MANAGER', 'RECEPTIONIST', 'STAFF'] : ['RECEPTIONIST', 'STAFF'];
