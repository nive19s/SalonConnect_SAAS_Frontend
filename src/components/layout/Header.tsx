import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { site } from '@/config/site';
import { useAuth } from '@/features/auth/AuthProvider';
import Button from '@/components/ui/Button';
import Container from '@/components/ui/Container';
import { Close, Menu } from '@/components/ui/Icons';
import NotificationsControl from './NotificationsControl';
import { getStoredActiveSalonId } from '@/lib/activeSalonStorage';
import { initials, userRoleLabel } from '@/lib/identity';

function ProfileIdentity({ fullName, role }: { fullName: string; role: string }) {
  return (
    <Link
      to="/account"
      aria-label={`Profile for ${fullName}, ${role}`}
      className="flex items-center gap-2"
    >
      <span
        aria-hidden="true"
        className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-xs font-semibold text-paper"
      >
        {initials(fullName)}
      </span>
      <span className="grid text-left leading-tight">
        <span className="max-w-36 truncate text-sm font-medium">{fullName}</span>
        <span className="max-w-36 truncate text-xs text-ash">{role}</span>
      </span>
    </Link>
  );
}

export default function Header() {
  const [open, setOpen] = useState(false);
  const [activeSalonId, setActiveSalonId] = useState<string | null>(getStoredActiveSalonId);
  const { pathname, search } = useLocation();
  const requestedSalonId = new URLSearchParams(search).get('salonBusinessId');
  const { status, me, logout } = useAuth();
  const signedIn = status === 'authenticated';
  const roleLabel = me ? userRoleLabel(me, activeSalonId) : 'Account';
  const isPlatformAdmin = me?.roles.includes('PLATFORM_ADMIN') ?? false;
  const isNonCustomer = Boolean(me && (isPlatformAdmin || me.memberships.length > 0));
  const dashboardTo = isPlatformAdmin ? '/platform' : '/dashboard';
  const primaryAction = isNonCustomer ? null : { to: '/salons', label: 'Book now' };

  useEffect(() => {
    setOpen(false);
    setActiveSalonId(requestedSalonId ?? getStoredActiveSalonId());
  }, [pathname, requestedSalonId]);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/90 backdrop-blur">
      <Container className="flex h-16 items-center justify-between md:h-20">
        <Link to="/" className="font-display text-2xl tracking-tight md:text-3xl" aria-label="Glamora home">
          Glamora
        </Link>

        <nav
          id="mobile-menu"
          aria-label="Main"
          className={`${open ? 'flex' : 'hidden'} absolute left-0 right-0 top-full z-50 max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-line bg-paper shadow-lg lg:static lg:flex lg:max-h-none lg:flex-1 lg:items-center lg:gap-8 lg:overflow-visible lg:border-0 lg:bg-transparent lg:shadow-none`}
        >
          <div className="mx-auto flex w-full max-w-7xl flex-col gap-1 px-5 py-3 sm:py-4 lg:w-auto lg:flex-1 lg:flex-row lg:items-center lg:justify-center lg:gap-10 lg:px-0 lg:py-0">
            {site.nav.map((item) => (
              <NavLink
                key={item.label}
                to={item.to}
                className="border-b border-line py-2.5 font-display text-xl sm:py-3 sm:text-2xl lg:border-0 lg:py-1 lg:font-sans lg:text-sm lg:font-medium"
              >
                {item.label}
              </NavLink>
            ))}
            {signedIn && me ? (
              <>
                <NavLink
                  to={dashboardTo}
                  className="border-b border-line py-2.5 font-display text-xl sm:py-3 sm:text-2xl lg:border-0 lg:py-1 lg:font-sans lg:text-sm lg:font-medium"
                >
                  Dashboard
                </NavLink>
                <div className="flex flex-col gap-1 lg:hidden">
                  <div className="border-b border-line py-3">
                    <ProfileIdentity fullName={me.fullName} role={roleLabel} />
                  </div>
                  <Button
                    variant="outline"
                    size="md"
                    className="mt-3"
                    onClick={() => void logout()}
                  >
                    Log out
                  </Button>
                </div>
              </>
            ) : (
              status !== 'loading' && (
                <NavLink
                  to="/login"
                  className="border-b border-line py-2.5 font-display text-xl sm:py-3 sm:text-2xl lg:border-0 lg:py-1 lg:font-sans lg:text-sm lg:font-medium"
                >
                  Log in
                </NavLink>
              )
            )}
            {primaryAction && (
              <Button to={primaryAction.to} size="md" className="mt-2 lg:hidden">
                {primaryAction.label}
              </Button>
            )}
          </div>
        </nav>

        <div className="flex items-center gap-3">
          {signedIn && me && (
            <div className="hidden lg:block">
              <NotificationsControl />
            </div>
          )}
          {primaryAction && (
            <Button to={primaryAction.to} size="md" className="hidden lg:inline-flex">
              {primaryAction.label}
            </Button>
          )}
          {signedIn && me && (
            <div className="hidden lg:block">
              <ProfileIdentity fullName={me.fullName} role={roleLabel} />
            </div>
          )}
          <button
            type="button"
            className="-mr-2 p-2 lg:hidden"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <Close width={26} height={26} /> : <Menu width={26} height={26} />}
          </button>
        </div>
      </Container>
    </header>
  );
}
