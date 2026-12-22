import PortalLayout, { type PortalNavItem } from '@/components/portal/PortalLayout';
import { ActiveSalonProvider, useActiveSalon } from './ActiveSalon';
import type { SalonPermission } from '@/lib/permissions';

const NAV: (PortalNavItem & { needs: SalonPermission })[] = [
  { label: 'Dashboard',    to: '/salon',              end: true,  needs: 'VIEW_BUSINESS' },
  { label: 'Calendar',     to: '/salon/calendar',                 needs: 'VIEW_ALL_BOOKINGS' },
  { label: 'Appointments', to: '/salon/appointments',             needs: 'VIEW_ALL_BOOKINGS' },
  { label: 'Team',         to: '/salon/team',                     needs: 'MANAGE_MEMBERS' },
  { label: 'Staff',        to: '/salon/staff',                     needs: 'MANAGE_STAFF_SCHEDULES' },
  { label: 'Services',     to: '/salon/services',                 needs: 'MANAGE_CATALOGUE' },
  { label: 'Schedule',     to: '/salon/schedule',                 needs: 'MANAGE_STAFF_SCHEDULES' },
  { label: 'Branches',     to: '/salon/branches',                 needs: 'MANAGE_BRANCHES' },
  { label: 'Reviews',      to: '/salon/reviews',                  needs: 'VIEW_BUSINESS' },
  { label: 'Settings',     to: '/salon/settings',                 needs: 'MANAGE_BUSINESS' },
];

/** Human-readable label for the portal title based on the user's highest role. */
function portalTitle(role: string): string {
  switch (role) {
    case 'OWNER':       return 'Salon owner';
    case 'MANAGER':     return 'Salon manager';
    case 'RECEPTIONIST': return 'Receptionist';
    default:            return 'Salon';
  }
}

function Switcher() {
  const { membership, options, setActive } = useActiveSalon();
  if (options.length < 2) return null;
  return (
    <label className="block text-xs text-ash">
      Salon
      <select
        className="mt-1 block w-full border border-ink bg-paper px-2 py-2 text-sm text-ink"
        value={membership.salonBusinessId}
        onChange={(e) => setActive(e.target.value)}
      >
        {options.map((o) => (
          <option key={o.membership.salonBusinessId} value={o.membership.salonBusinessId}>
            {o.salon?.displayName ?? 'Loading…'}
          </option>
        ))}
      </select>
    </label>
  );
}

function Shell() {
  const { can, membership } = useActiveSalon();
  return (
    <PortalLayout
      title={portalTitle(membership.role)}
      nav={NAV.filter((n) => can(n.needs))}
      switcher={<Switcher />}
    />
  );
}

export default function SalonAdminLayout() {
  return (
    <ActiveSalonProvider>
      <Shell />
    </ActiveSalonProvider>
  );
}
