import type { BookingStatus } from '@/api/types';

export function statusLabel(status: BookingStatus): string {
  switch (status) {
    case 'CONFIRMED': return 'Confirmed';
    case 'PENDING': return 'Pending';
    case 'CHECKED_IN': return 'Checked in';
    case 'IN_PROGRESS': return 'In progress';
    case 'COMPLETED': return 'Completed';
    case 'CANCELLED': return 'Cancelled';
    case 'REJECTED': return 'Rejected';
    case 'EXPIRED': return 'Expired';
    case 'NO_SHOW': return 'No show';
  }
}
