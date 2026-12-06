import { request } from './client';
import type {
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
};
