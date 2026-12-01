import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useQueries } from '@tanstack/react-query';
import { salonApi } from '@/api/salon.api';
import Button from '@/components/ui/Button';
import Container from '@/components/ui/Container';
import { Notice } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { setStoredActiveSalonId } from '@/lib/activeSalonStorage';
import { membershipRoleLabel } from '@/lib/identity';
import { useAuth } from '@/features/auth/AuthProvider';
import type { MembershipView } from '@/api/types';

const dashboardFor = (membership: MembershipView) =>
  membership.role === 'STAFF' ? '/staff' : '/salon';

export default function DashboardEntryPage() {
  useDocumentTitle('Choose a dashboard');
  const { me } = useAuth();
  const memberships = me?.memberships ?? [];
  const isPlatformAdmin = me?.roles.includes('PLATFORM_ADMIN') ?? false;
  const [readySalonId, setReadySalonId] = useState<string | null>(null);
  const salonQueries = useQueries({
    queries: memberships.map((membership) => ({
      queryKey: ['salon', membership.salonBusinessId],
      queryFn: () => salonApi.get(membership.salonBusinessId),
      enabled: memberships.length > 1 && !isPlatformAdmin,
      staleTime: 60_000,
    })),
  });

  useEffect(() => {
    if (memberships.length === 1) {
      const { salonBusinessId } = memberships[0];
      setStoredActiveSalonId(salonBusinessId);
      setReadySalonId(salonBusinessId);
    }
  }, [memberships]);

  if (!me) return null;
  if (isPlatformAdmin) return <Navigate to="/platform" replace />;
  if (memberships.length === 0) return <Navigate to="/account" replace />;
  if (memberships.length === 1) {
    const membership = memberships[0];
    return readySalonId === membership.salonBusinessId
      ? <Navigate to={dashboardFor(membership)} replace />
      : <Container className="py-24"><Spinner label="Opening your dashboard" /></Container>;
  }

  const loading = salonQueries.some((query) => query.isLoading);
  const failed = salonQueries.some((query) => query.isError);
  const retry = () => salonQueries.forEach((query) => void query.refetch());

  return (
    <Container className="max-w-4xl py-12 md:py-20">
      <header className="mb-8">
        <h1 className="font-display text-4xl md:text-5xl">Choose a dashboard</h1>
        <p className="mt-3 max-w-2xl text-ash">
          Select the salon you want to manage or the team schedule you want to view.
        </p>
      </header>
      {loading && <Spinner label="Loading your salons" />}
      {failed && (
        <div className="mb-6 space-y-3">
          <Notice>We could not load one or more salon details. Please try again.</Notice>
          <Button variant="outline" onClick={retry}>Retry</Button>
        </div>
      )}
      {!loading && !failed && (
        <ul className="grid gap-4 sm:grid-cols-2">
          {memberships.map((membership, index) => {
            const salon = salonQueries[index]?.data;
            const selectedSalon = encodeURIComponent(membership.salonBusinessId);
            return (
              <li key={membership.salonBusinessId}>
                <Link
                  to={`${dashboardFor(membership)}?salonBusinessId=${selectedSalon}`}
                  onClick={() => setStoredActiveSalonId(membership.salonBusinessId)}
                  className="block h-full border border-line bg-paper p-5 transition-colors hover:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  <span className="block font-display text-2xl">{salon?.displayName ?? 'Salon'}</span>
                  <span className="mt-2 block text-sm text-ash">{membershipRoleLabel(membership)}</span>
                  <span className="mt-5 block text-sm font-medium">Open dashboard</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-8">
        <Button to="/account" variant="outline">Back to my account</Button>
      </div>
    </Container>
  );
}
