import ComingSoon from '@/components/portal/ComingSoon';

export const CalendarPage = () => (
  <ComingSoon title="Calendar" description="Run the day on one calendar: see every beautician's bookings, move them and add walk-ins." needs="the scheduling and booking modules" planned={['Day and week view per beautician', 'Drag to reschedule', 'Add walk-in bookings']} />
);
export const AppointmentsAdminPage = () => (
  <ComingSoon title="Appointments" description="Handle booking requests and see every appointment." needs="the booking module" planned={['Accept or reject pending requests', 'Check in, start and complete visits', 'Mark no-shows']} />
);
export const SchedulePage = () => (
  <ComingSoon title="Schedule" description="Set working hours, breaks and time off." needs="the scheduling module" planned={['Weekly hours per branch and beautician', 'Block time off and holidays', 'Booking rules: notice, cancel limits, booking window']} />
);
