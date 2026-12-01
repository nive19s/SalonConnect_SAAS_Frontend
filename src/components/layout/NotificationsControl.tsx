import { useEffect, useId, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Bell } from '@/components/ui/Icons';

export default function NotificationsControl() {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const { pathname, search } = useLocation();

  useEffect(() => {
    setOpen(false);
  }, [pathname, search]);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [open]);

  return (
    <div className="relative">
      <button
        type="button"
        className="grid size-11 place-items-center rounded-full hover:bg-line focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        aria-label="Notifications"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <Bell width={21} height={21} />
      </button>
      <div
        id={panelId}
        role="status"
        hidden={!open}
        className="absolute right-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] border border-line bg-paper p-4 text-sm shadow-lg"
      >
        Notifications are not available yet.
      </div>
    </div>
  );
}
