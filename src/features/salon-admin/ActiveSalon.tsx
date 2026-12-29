import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueries } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import { salonApi } from '@/api/salon.api';
import type { MembershipView, SalonBusiness, SalonRole } from '@/api/types';
import { useAuth } from '@/features/auth/AuthProvider';
import { roleCan, type SalonPermission } from '@/lib/permissions';
import { getStoredActiveSalonId, setStoredActiveSalonId } from '@/lib/activeSalonStorage';
import Container from '@/components/ui/Container';
import Button from '@/components/ui/Button';

const SALON_PARAM = 'salonBusinessId';

interface ActiveSalonValue {
  membership: MembershipView;
  salon: SalonBusiness | undefined;
  salonLoading: boolean;
  options: { membership: MembershipView; salon: SalonBusiness | undefined }[];
  /** Opens the current page for another salon. */
  setActive: (salonBusinessId: string) => void;
  /** A link that stays on this salon, also when it is opened in a new tab. `path` has no query of its own. */
  salonPath: (path: string) => string;
  can: (permission: SalonPermission) => boolean;
}

const Ctx = createContext<ActiveSalonValue | null>(null);

/**
 * The user can belong to several salons. The backend returns membership ids from /me, so the
 * names come from one GET per salon (cached). Adding the name and status to MembershipView on
 * the backend would remove these extra calls.
 *
 * `roles` limits it to the salons this area is for: someone can own one salon and be staff at another.
 *
 * The address says which salon is open, so reload, Back, shared links and a second tab all show the
 * right one. The stored id is only the default for an address that does not name a salon.
 */
export function ActiveSalonProvider({ children, roles }: { children: ReactNode; roles: SalonRole[] }) {
  const { me } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const memberships = (me?.memberships ?? []).filter((m) => roles.includes(m.role));
  const requestedSalonId = new URLSearchParams(location.search).get(SALON_PARAM);
  // Kept per tab, because another tab may store a different salon meanwhile
  const [lastId, setLastId] = useState<string | null>(getStoredActiveSalonId);

  const results = useQueries({
    queries: memberships.map((m) => ({
      queryKey: ['salon', m.salonBusinessId],
      queryFn: () => salonApi.get(m.salonBusinessId),
      staleTime: 60_000,
    })),
  });

  const membership = memberships.find((m) => m.salonBusinessId === requestedSalonId)
    ?? memberships.find((m) => m.salonBusinessId === lastId)
    ?? memberships[0];
  const salonId = membership?.salonBusinessId;
  const hasChoice = memberships.length > 1;

  useEffect(() => {
    if (!salonId) return;
    setLastId(salonId);
    setStoredActiveSalonId(salonId);
  }, [salonId]);

  // Put the open salon in the address when a link left it out or named a salon this person cannot open
  useEffect(() => {
    if (!salonId || requestedSalonId === salonId || (!requestedSalonId && !hasChoice)) return;
    const params = new URLSearchParams(location.search);
    params.set(SALON_PARAM, salonId);
    navigate({ pathname: location.pathname, search: params.toString(), hash: location.hash }, { replace: true, state: location.state });
  }, [salonId, requestedSalonId, hasChoice, location, navigate]);

  const value = useMemo<ActiveSalonValue | null>(() => {
    if (!membership) return null;
    const idx = memberships.findIndex((m) => m.salonBusinessId === membership.salonBusinessId);
    return {
      membership,
      salon: results[idx]?.data,
      salonLoading: !!results[idx]?.isLoading,
      options: memberships.map((m, i) => ({ membership: m, salon: results[i]?.data })),
      // Only the salon is kept: a branch or filter in the address belongs to the salon being left
      setActive: (id) => navigate({ pathname: location.pathname, search: new URLSearchParams({ [SALON_PARAM]: id }).toString() }),
      salonPath: (path) => (hasChoice ? `${path}?${new URLSearchParams({ [SALON_PARAM]: membership.salonBusinessId })}` : path),
      can: (p) => roleCan(membership.role, p),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [membership, hasChoice, location.pathname, navigate, results.map((r) => r.dataUpdatedAt).join(','), results.map((r) => r.isLoading).join(',')]);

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
