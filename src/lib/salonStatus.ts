import type { SalonBusinessStatus } from '@/api/types';

/** As Glamora's staff see it. What the owner reads is in ReviewStatus. */
const LABELS: Record<SalonBusinessStatus, string> = {
  PENDING_APPROVAL: 'Waiting for approval',
  CHANGES_REQUESTED: 'Changes requested',
  ACTIVE: 'Approved',
  SUSPENDED: 'Suspended',
  REJECTED: 'Rejected',
  DEACTIVATED: 'Deactivated',
};

export const SALON_STATUSES = Object.keys(LABELS) as SalonBusinessStatus[];

export const salonStatusLabel = (status: SalonBusinessStatus): string => LABELS[status];
