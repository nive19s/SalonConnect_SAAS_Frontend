import { useEffect } from 'react';
import { useAuth } from './AuthProvider';
import ResendVerification from './ResendVerification';

/** Asks customers who have not confirmed their email to do so. Shows nothing once it is confirmed. */
export default function ConfirmEmailReminder() {
  const { me, reloadMe } = useAuth();
  const unconfirmed = !!me && !me.emailVerified;

  // The link opens in another tab, so check now and whenever they come back to this one
  useEffect(() => {
    if (!unconfirmed) return undefined;
    const check = () => {
      if (document.visibilityState === 'visible') void reloadMe().catch(() => undefined);
    };
    check();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unconfirmed]);

  if (!me || !unconfirmed) return null;

  return (
    <section aria-labelledby="confirm-email" className="rounded-xl border border-[#b8792b] bg-[#fffaf4] px-5 py-4">
      <h2 id="confirm-email" className="font-medium">Confirm your email so you don&apos;t miss booking updates and reminders</h2>
      <p className="mb-4 mt-1 break-words text-sm text-ash">We send them to {me.email}. Open the link we emailed you there, or get a new one.</p>
      <ResendVerification />
    </section>
  );
}
