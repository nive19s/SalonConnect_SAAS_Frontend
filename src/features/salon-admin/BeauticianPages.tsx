import PortalLayout from '@/components/portal/PortalLayout';
import ComingSoon from '@/components/portal/ComingSoon';
import { salonRoleLabel } from '@/lib/identity';
import { ActiveSalonProvider, useActiveSalon } from './ActiveSalon';

function BeauticianShell() {
  const { membership } = useActiveSalon();
  return (
    <PortalLayout
      title="Staff"
      identityRole={salonRoleLabel(membership.role, membership.staffTitle)}
      nav={[
        { label: 'Today',       to: '/staff',          end: true },
        { label: 'My schedule', to: '/staff/schedule' },
      ]}
    />
  );
}

export function BeauticianLayout() {
  return (
    <ActiveSalonProvider>
      <BeauticianShell />
    </ActiveSalonProvider>
  );
}

export const BeauticianToday = () => (
  <ComingSoon
    title="Today"
    description="Your appointments for today, in order, with client notes."
    needs="the booking and staff modules"
    planned={["Today's appointments", 'Client notes', 'Mark visit started and finished']}
  />
);

export const BeauticianSchedule = () => (
  <ComingSoon
    title="My schedule"
    description="Your weekly hours and time off."
    needs="the scheduling module"
    planned={['Your weekly hours', 'Request time off']}
  />
);
