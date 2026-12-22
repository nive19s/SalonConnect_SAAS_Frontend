import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueries } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { salonApi } from '@/api/salon.api';
import type { MembershipView, SalonBusiness } from '@/api/types';
import { useAuth } from '@/features/auth/AuthProvider';
import { roleCan, type SalonPermission } from '@/lib/permissions';
import { getStoredActiveSalonId, setStoredActiveSalonId } from '@/lib/activeSalonStorage';
import Container from '@/components/ui/Container';
import Button from '@/components/ui/Button';

interface ActiveSalonValue {
  membership: MembershipView;
  salon: SalonBusiness | undefined;
  salonLoading: boolean;
  options: { membership: MembershipView; salon: SalonBusiness | undefined }[];
  setActive: (salonBusinessId: string) => void;
  can: (permission: SalonPermission) => boolean;
}

const Ctx = createContext<ActiveSalonValue | null>(null);

/**
 * The user can belong to several salons. The backend returns membership ids from /me, so the
 * names come from one GET per salon (cached). Adding the name and status to MembershipView on
 * the backend would remove these extra calls.
 */
export function ActiveSalonProvider({ children }: { children: ReactNode }) {
  const { me } = useAuth();
  const { search } = useLocation();
  const memberships = me?.memberships ?? [];
  const requestedSalonId = new URLSearchParams(search).get('salonBusinessId');
  const [activeId, setActiveId] = useState<string | null>(() => {
    return getStoredActiveSalonId();
  });

  const results = useQueries({
    queries: memberships.map((m) => ({
      queryKey: ['salon', m.salonBusinessId],
      queryFn: () => salonApi.get(m.salonBusinessId),
      staleTime: 60_000,
    })),
  });

  const requestedMembership = memberships.find((m) => m.salonBusinessId === requestedSalonId);
  const membership = requestedMembership
    ?? memberships.find((m) => m.salonBusinessId === activeId)
    ?? memberships[0];

  useEffect(() => {
    if (requestedMembership) setActiveId(requestedMembership.salonBusinessId);
  }, [requestedMembership]);
  useEffect(() => {
    if (membership) setStoredActiveSalonId(membership.salonBusinessId);
  }, [membership]);

  const value = useMemo<ActiveSalonValue | null>(() => {
    if (!membership) return null;
    const idx = memberships.findIndex((m) => m.salonBusinessId === membership.salonBusinessId);
    return {
      membership,
      salon: results[idx]?.data,
      salonLoading: !!results[idx]?.isLoading,
      options: memberships.map((m, i) => ({ membership: m, salon: results[i]?.data })),
      setActive: setActiveId,
      can: (p) => roleCan(membership.role, p),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [membership, results.map((r) => r.dataUpdatedAt).join(','), results.map((r) => r.isLoading).join(',')]);

  if (!value) {
    return (
      <Container className="py-24">
        <h1 className="font-display text-display">No salon found</h1>
        <p className="mt-4 max-w-md text-lg text-ash">
          You are not a member of any salon yet. Register your salon or accept an invitation to get started.
        </p>
        <div className="mt-8 flex flex-wrap gap-4">
          <Button to="/register-salon">Register a salon</Button>
          <Button to="/accept-invitation" variant="outline">Accept invitation</Button>
        </div>
      </Container>
    );
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useActiveSalon(): ActiveSalonValue {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useActiveSalon must be used inside <ActiveSalonProvider>');
  return ctx;
}
