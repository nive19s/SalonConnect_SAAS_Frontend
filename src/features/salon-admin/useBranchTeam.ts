import { useQuery } from '@tanstack/react-query';
import { bookingsApi } from '@/api/bookings.api';

/**
 * Who can be booked at a branch around a date, and for which services. Read from the calendar because everyone who
 * handles bookings may see that, including receptionists, who can't open the team or service assignments.
 */
export function useBranchTeam(salonId: string, branchId: string, date: string) {
  const query = useQuery({
    queryKey: ['salon-bookings', salonId, 'calendar', branchId, date, date],
    queryFn: () => bookingsApi.getCalendar(salonId, branchId, date, date),
    enabled: !!branchId,
  });
  return {
    isLoading: query.isLoading,
    isError: query.isError,
    people: (query.data?.people ?? []).filter((person) => person.onTeam && person.hoursSet),
  };
}
