import { request } from './client';
import type {
  StaffProfile,
  StaffTimeOff,
  StaffTimeOffRequest,
  TeamStaffWorkingHours,
  TeamStaffWorkingHoursRequest,
} from './types';

const root = (salonId: string) => `/api/v1/salon-businesses/${salonId}/staff`;

export const staffScheduleApi = {
  listTeamWorkingHours: (salonId: string, branchId: string) =>
    request<TeamStaffWorkingHours[]>(`${root(salonId)}/branches/${branchId}/team-working-hours`),
  saveTeamWorkingHours: (
    salonId: string,
    staffUserId: string,
    branchId: string,
    body: TeamStaffWorkingHoursRequest,
  ) =>
    request<TeamStaffWorkingHours>(
      `${root(salonId)}/members/${staffUserId}/branches/${branchId}/working-hours`,
      { method: 'PUT', body },
    ),
  listActiveProfiles: (salonId: string) => request<StaffProfile[]>(`${root(salonId)}?status=ACTIVE`),
  /** Time off overlapping [from, to). */
  listTimeOff: (salonId: string, staffId: string, from: string, to: string) =>
    request<StaffTimeOff[]>(`${root(salonId)}/${staffId}/time-off?${new URLSearchParams({ from, to })}`),
  addTimeOff: (salonId: string, staffId: string, body: StaffTimeOffRequest) =>
    request<StaffTimeOff>(`${root(salonId)}/${staffId}/time-off`, { method: 'POST', body }),
  deleteTimeOff: (salonId: string, staffId: string, timeOffId: string) =>
    request<void>(`${root(salonId)}/${staffId}/time-off/${timeOffId}`, { method: 'DELETE' }),
};
