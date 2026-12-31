import { matchPath, Outlet, useLocation } from 'react-router-dom';
import PortalLayout, { type PortalNavItem } from '@/components/portal/PortalLayout';
import { ActiveSalonProvider, useActiveSalon } from './ActiveSalon';
import Button from '@/components/ui/Button';
import type { SalonPermission } from '@/lib/permissions';

/** The menu, and who can open each page: `needs` hides the menu item and blocks the page itself. */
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
  { label: 'Complaints',   to: '/salon/complaints',               needs: 'MANAGE_COMPLAINTS' },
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

function NoAccess() {
  const { salonPath } = useActiveSalon();
  return (
    <div className="max-w-md">
      <h1 className="font-display text-4xl">No access</h1>
      <p className="mt-3 text-ash">Your role at this salon does not include this page. Ask the salon owner if you need it.</p>
      <Button to={salonPath('/salon')} className="mt-6">Back to dashboard</Button>
    </div>
  );
}

function Shell() {
  const { can, membership, salonPath } = useActiveSalon();
  const { pathname } = useLocation();
  const page = NAV.find((n) => matchPath({ path: n.to, end: n.end ?? false }, pathname));
  return (
    <PortalLayout
      title={portalTitle(membership.role)}
      nav={NAV.filter((n) => can(n.needs)).map((n) => ({ ...n, to: salonPath(n.to) }))}
      switcher={<Switcher />}
    >
      {/* The key starts the page afresh for each salon, so a half-filled form never carries over to another one */}
      {page && !can(page.needs) ? <NoAccess /> : <Outlet key={membership.salonBusinessId} />}
    </PortalLayout>
  );
}

export default function SalonAdminLayout() {
  return (
    <ActiveSalonProvider roles={['OWNER', 'MANAGER', 'RECEPTIONIST']}>
      <Shell />
    </ActiveSalonProvider>
  );
}
