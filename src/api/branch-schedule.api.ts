import { request } from './client';
import type {
  BookingDecisions,
  BranchSchedule,
  BranchScheduleRequest,
  BranchSpecialDay,
  BranchSpecialDayRequest,
} from './types';

const branchRoot = (salonId: string, branchId: string) =>
  `/api/v1/salon-businesses/${salonId}/branches/${branchId}`;

export const branchScheduleApi = {
  getSchedule: (salonId: string, branchId: string) =>
    request<BranchSchedule>(`${branchRoot(salonId, branchId)}/schedule`),
  saveSchedule: (salonId: string, branchId: string, body: BranchScheduleRequest) =>
    request<BranchSchedule>(`${branchRoot(salonId, branchId)}/schedule`, { method: 'PUT', body }),
  listSpecialDays: (salonId: string, branchId: string, from: string, to: string) => {
    const search = new URLSearchParams({ from, to });
    return request<BranchSpecialDay[]>(
      `${branchRoot(salonId, branchId)}/special-days?${search.toString()}`,
    );
  },
  setSpecialDay: (salonId: string, branchId: string, date: string, body: BranchSpecialDayRequest) =>
    request<BranchSpecialDay>(
      `${branchRoot(salonId, branchId)}/special-days/${encodeURIComponent(date)}`,
      { method: 'PUT', body },
    ),
  removeSpecialDay: (salonId: string, branchId: string, date: string, bookingDecisions?: BookingDecisions) =>
    request<void>(
      `${branchRoot(salonId, branchId)}/special-days/${encodeURIComponent(date)}/remove`,
      { method: 'POST', body: bookingDecisions ?? {} },
    ),
};
