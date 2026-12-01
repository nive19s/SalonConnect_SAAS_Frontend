import { useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import Button from '@/components/ui/Button';
import { Close, Menu } from '@/components/ui/Icons';
import NotificationsControl from '@/components/layout/NotificationsControl';
import { cn } from '@/lib/cn';
import { initials } from '@/lib/identity';

export interface PortalNavItem {
  label: string;
  to: string;
  end?: boolean;
}

interface Props {
  title: string;
  identityRole?: string;
  nav: PortalNavItem[];
  /** Optional control shown above the nav, e.g. the salon switcher. */
  switcher?: ReactNode;
}

/** App shell with a collapsible mobile navigation and a desktop sidebar. */
export default function PortalLayout({ title, identityRole = title, nav, switcher }: Props) {
  const { me, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-bone">
      <header className="border-b border-line bg-paper">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 md:px-8">
          <Link to="/" className="font-display text-2xl" aria-label="Glamora home">Glamora</Link>
          <div className="flex items-center gap-3">
            <NotificationsControl />
            {me && (
              <Link
                to="/account"
                aria-label={`Profile for ${me.fullName}, ${identityRole}`}
                className="hidden min-w-0 items-center gap-2 md:flex"
              >
                <span
                  aria-hidden="true"
                  className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-xs font-semibold text-paper"
                >
                  {initials(me.fullName)}
                </span>
                <span className="grid min-w-0 text-left">
                  <span className="max-w-36 truncate text-sm font-medium">{me.fullName}</span>
                  <span className="max-w-36 truncate text-xs text-ash">{identityRole}</span>
                </span>
              </Link>
            )}
            <Button className="hidden md:inline-flex" variant="outline" onClick={() => void logout()}>
              Log out
            </Button>
            <button
              type="button"
              className="grid size-11 place-items-center md:hidden"
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileMenuOpen}
              aria-controls="portal-mobile-navigation"
              onClick={() => setMobileMenuOpen((open) => !open)}
            >
              {mobileMenuOpen ? <Close width={24} height={24} /> : <Menu width={24} height={24} />}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-0 md:grid-cols-[14rem_1fr] md:gap-10 md:px-8 md:py-8">
        <aside
          id="portal-mobile-navigation"
          className={`${mobileMenuOpen ? 'block' : 'hidden'} bg-paper md:block md:bg-transparent`}
        >
          {me && (
            <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4 md:hidden">
              <Link
                to="/account"
                aria-label={`Profile for ${me.fullName}, ${identityRole}`}
                className="flex min-w-0 items-center gap-2"
              >
                <span
                  aria-hidden="true"
                  className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-xs font-semibold text-paper"
                >
                  {initials(me.fullName)}
                </span>
                <span className="grid min-w-0">
                  <span className="max-w-36 truncate text-sm font-medium">{me.fullName}</span>
                  <span className="max-w-36 truncate text-xs text-ash">{identityRole}</span>
                </span>
              </Link>
              <Button
                variant="outline"
                onClick={() => {
                  setMobileMenuOpen(false);
                  void logout();
                }}
              >
                Log out
              </Button>
            </div>
          )}
          <nav aria-label={title} className="flex flex-col gap-1 overflow-y-auto border-b border-line px-5 py-3 md:border-0 md:px-0 md:py-0">
            {switcher && <div className="mb-4 shrink-0 md:mb-6">{switcher}</div>}
            {nav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  cn('w-full px-3 py-2 text-sm transition-colors', isActive ? 'bg-ink text-paper' : 'hover:bg-line')
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </aside>
        <main className="min-w-0 px-5 py-8 md:px-0 md:py-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
