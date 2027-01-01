import { lazy, Suspense, type ComponentType } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import MainLayout from '@/components/layout/MainLayout';
import Spinner from '@/components/ui/Spinner';
import { RequireAuth, RequirePlatformRole, RequireSalonMember } from '@/features/auth/guards';
import HomePage from '@/pages/HomePage';

// Home is in the main bundle (first paint). Every other area is its own chunk.
const named = <T extends Record<string, ComponentType>>(load: () => Promise<T>, key: keyof T) =>
  lazy(() => load().then((m) => ({ default: m[key] })));

const SalonsPage = lazy(() => import('@/pages/SalonsPage'));
const SalonDetailPage = lazy(() => import('@/pages/SalonDetailPage'));
const BookingPage = lazy(() => import('@/pages/BookingPage'));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'));
const LoginPage = lazy(() => import('@/pages/LoginPage'));
const RegisterPage = lazy(() => import('@/pages/RegisterPage'));
const PasswordPage = lazy(() => import('@/pages/PasswordPage'));
const VerifyEmailPage = lazy(() => import('@/pages/VerifyEmailPage'));
const PrivacyPage = lazy(() => import('@/features/legal/PrivacyPage'));
const TermsPage = lazy(() => import('@/features/legal/TermsPage'));
const RegisterSalonPage = lazy(() => import('@/pages/RegisterSalonPage'));
const AcceptInvitationPage = lazy(() => import('@/features/auth/AcceptInvitationPage'));
const DashboardEntryPage = lazy(() => import('@/features/dashboard/DashboardEntryPage'));

const accountPages = () => import('@/pages/AccountPages');
const AccountLayout = named(accountPages, 'AccountLayout');
const ProfilePage = named(accountPages, 'ProfilePage');
const AppointmentsPage = named(accountPages, 'AppointmentsPage');
const AppointmentDetailPage = named(accountPages, 'AppointmentDetailPage');
const ProblemPage = named(accountPages, 'ProblemPage');

const SalonAdminLayout = lazy(() => import('@/features/salon-admin/SalonAdminLayout'));
const DashboardPage = lazy(() => import('@/features/salon-admin/DashboardPage'));
const BranchesPage = lazy(() => import('@/features/salon-admin/BranchesPage'));
const ReviewsPage = lazy(() => import('@/features/salon-admin/ReviewsPage'));
const SalonComplaints = lazy(() => import('@/features/salon-admin/ComplaintsPage'));
const SalonComplaint = lazy(() => import('@/features/salon-admin/ComplaintPage'));
const SettingsPage = lazy(() => import('@/features/salon-admin/SettingsPage'));
const adminPlaceholders = () => import('@/features/salon-admin/placeholders');
const CalendarPage = lazy(() => import('@/features/salon-admin/calendar/CalendarPage'));
const AppointmentsAdminPage = named(adminPlaceholders, 'AppointmentsAdminPage');
const ServicesPage = lazy(() => import('@/features/salon-admin/ServicesPage'));
const SchedulePage = lazy(() => import('@/features/salon-admin/SchedulePage'));
const StaffPage = lazy(() => import('@/features/salon-admin/StaffPage'));
const StaffServicesPage = lazy(() => import('@/features/salon-admin/StaffServicesPage'));

const beauticianPages = () => import('@/features/salon-admin/BeauticianPages');
const BeauticianLayout = named(beauticianPages, 'BeauticianLayout');
const BeauticianToday = named(beauticianPages, 'BeauticianToday');
const BeauticianSchedule = named(beauticianPages, 'BeauticianSchedule');

const platformPages = () => import('@/features/platform/PlatformPages');
const PlatformLayout = named(platformPages, 'PlatformLayout');
const PlatformReviews = named(platformPages, 'PlatformReviews');
const PlatformOverview = lazy(() => import('@/features/platform/OverviewPage'));
const PlatformSalons = lazy(() => import('@/features/platform/SalonsPage'));
const PlatformSalon = lazy(() => import('@/features/platform/SalonDetailPage'));
const PlatformCustomers = lazy(() => import('@/features/platform/CustomersPage'));
const PlatformCustomer = lazy(() => import('@/features/platform/CustomerDetailPage'));
const PlatformReports = lazy(() => import('@/features/platform/ReportsPage'));
const PlatformActivity = lazy(() => import('@/features/platform/ActivityPage'));
const PlatformBookings = lazy(() => import('@/features/platform/BookingLookupPage'));
const PlatformComplaints = lazy(() => import('@/features/platform/ComplaintsPage'));
const PlatformComplaint = lazy(() => import('@/features/platform/ComplaintPage'));
const PlatformTeam = lazy(() => import('@/features/platform/TeamPage'));

function LegacyPortalRedirect({ from, to }: { from: string; to: string }) {
  const { pathname, search, hash } = useLocation();
  return <Navigate to={{ pathname: `${to}${pathname.slice(from.length)}`, search, hash }} replace />;
}

export default function AppRoutes() {
  return (
    <Suspense fallback={<div className="p-8"><Spinner label="Loading" /></div>}>
      <Routes>
        {/* Public site and customer account */}
        <Route element={<MainLayout />}>
          <Route index element={<HomePage />} />
          <Route path="salons" element={<SalonsPage />} />
          <Route path="salons/:salonId" element={<SalonDetailPage />} />
          <Route path="salons/:salonId/book" element={<BookingPage />} />
          <Route path="book" element={<Navigate to="/salons" replace />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="forgot-password" element={<PasswordPage mode="forgot" />} />
          <Route path="reset-password" element={<PasswordPage mode="reset" />} />
          <Route path="verify-email" element={<VerifyEmailPage />} />
          <Route path="register-salon" element={<RegisterSalonPage />} />
          <Route path="privacy" element={<PrivacyPage />} />
          <Route path="terms" element={<TermsPage />} />
          <Route path="accept-invitation" element={<RequireAuth><AcceptInvitationPage /></RequireAuth>} />
          <Route path="dashboard" element={<RequireAuth><DashboardEntryPage /></RequireAuth>} />
          <Route path="account" element={<RequireAuth><AccountLayout /></RequireAuth>}>
            <Route index element={<ProfilePage />} />
            <Route path="appointments" element={<AppointmentsPage />} />
            <Route path="appointments/:bookingId" element={<AppointmentDetailPage />} />
            <Route path="appointments/:bookingId/problem" element={<ProblemPage />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        {/* Salon management for owners, managers and receptionists; STAFF uses the staff portal.
            SalonAdminLayout decides which of these pages each role can open. */}
        <Route
          path="salon"
          element={
            <RequireSalonMember roles={['OWNER', 'MANAGER', 'RECEPTIONIST']}>
              <SalonAdminLayout />
            </RequireSalonMember>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="calendar" element={<CalendarPage />} />
          <Route path="appointments" element={<AppointmentsAdminPage />} />
          <Route path="team" element={<StaffPage />} />
          <Route path="staff" element={<StaffServicesPage />} />
          <Route path="services" element={<ServicesPage />} />
          <Route path="schedule" element={<SchedulePage />} />
          <Route path="branches" element={<BranchesPage />} />
          <Route path="reviews" element={<ReviewsPage />} />
          <Route path="complaints" element={<SalonComplaints />} />
          <Route path="complaints/:complaintId" element={<SalonComplaint />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
        {/* Outside the layout: a redirect inside it would clash with the layout adding the salon to the address */}
        <Route path="salon/beauticians" element={<Navigate to="/salon/staff" replace />} />
        <Route path="salon-admin/*" element={<LegacyPortalRedirect from="/salon-admin" to="/salon" />} />

        {/* Staff portal (STAFF access role; staff title is profile metadata). */}
        <Route
          path="staff"
          element={
            <RequireSalonMember roles={['STAFF']}>
              <BeauticianLayout />
            </RequireSalonMember>
          }
        >
          <Route index element={<BeauticianToday />} />
          <Route path="schedule" element={<BeauticianSchedule />} />
        </Route>
        <Route path="beautician/*" element={<LegacyPortalRedirect from="/beautician" to="/staff" />} />

        {/* Glamora's own team. PlatformLayout decides which of these pages each role can open. */}
        <Route path="platform" element={<RequirePlatformRole><PlatformLayout /></RequirePlatformRole>}>
          <Route index element={<PlatformOverview />} />
          <Route path="salons" element={<PlatformSalons />} />
          <Route path="salons/:salonId" element={<PlatformSalon />} />
          <Route path="reviews" element={<PlatformReviews />} />
          <Route path="complaints" element={<PlatformComplaints />} />
          <Route path="complaints/:complaintId" element={<PlatformComplaint />} />
          <Route path="customers" element={<PlatformCustomers />} />
          <Route path="customers/:customerId" element={<PlatformCustomer />} />
          <Route path="reports" element={<PlatformReports />} />
          <Route path="activity" element={<PlatformActivity />} />
          <Route path="bookings" element={<PlatformBookings />} />
          <Route path="team" element={<PlatformTeam />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
