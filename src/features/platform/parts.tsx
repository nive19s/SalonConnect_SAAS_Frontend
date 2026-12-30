import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { formatMoment } from '@/lib/bookingRules';
import { cn } from '@/lib/cn';
import { formatBookingDate } from '@/lib/format';

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-4xl">{title}</h1>
        {description && <p className="mt-2 text-ash">{description}</p>}
      </div>
      {children}
    </header>
  );
}

export function Section({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn('space-y-4', className)}>
      <h2 className="font-display text-2xl">{title}</h2>
      {children}
    </section>
  );
}

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link to={to} className="link-underline text-sm text-ash">← {children}</Link>;
}

const numbers = new Intl.NumberFormat('en-LK');
export const formatCount = (count: number): string => numbers.format(count);
export const countOf = (count: number, one: string, many = `${one}s`): string => `${formatCount(count)} ${count === 1 ? one : many}`;

export const StatGrid = ({ children }: { children: ReactNode }) => (
  <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</dl>
);

/** One number. */
export function Stat({ label, value, note }: { label: string; value: number | string; note?: string }) {
  return (
    <div className="flex flex-col gap-1 border border-line bg-paper p-4">
      <dt className="text-sm text-ash">{label}</dt>
      <dd className="break-words text-2xl font-medium">{typeof value === 'number' ? formatCount(value) : value}</dd>
      {note && <dd className="text-xs text-ash">{note}</dd>}
    </div>
  );
}

export function Tag({ children, strong = false }: { children: ReactNode; strong?: boolean }) {
  return (
    <span className={cn('inline-block whitespace-nowrap border px-2 py-0.5 text-xs', strong ? 'border-ink bg-ink text-paper' : 'border-line text-ash')}>
      {children}
    </span>
  );
}

/** A label and its value in a <dl>. */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-ash">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}

// Moments that don't belong to a branch are shown in the reader's own time zone.
export const formatOwnDate = (instant: string): string => formatBookingDate(instant, Temporal.Now.timeZoneId());
export const formatOwnMoment = (instant: string): string => formatMoment(instant, Temporal.Now.timeZoneId());
