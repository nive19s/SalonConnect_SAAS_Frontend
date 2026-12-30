import type { ReactNode } from 'react';
import { legal } from '@/config/legal';
import Container from '@/components/ui/Container';
import { Notice } from '@/components/ui/Form';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { formatDayWithYear } from '@/lib/format';

/** The frame of the privacy notice and the terms. */
export default function LegalPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  useDocumentTitle(title);
  return (
    <Container className="py-12 md:py-20">
      <article className="max-w-3xl space-y-10">
        <header className="space-y-4">
          <h1 className="font-display text-display">{title}</h1>
          <p className="text-lg text-ash">{intro}</p>
          <p className="text-sm text-ash">
            Valid from: {legal.effectiveDate ? formatDayWithYear(legal.effectiveDate) : <Detail value="" name="date" />}
          </p>
          {!legal.approved && <Notice>Draft. This text still has to be checked by a lawyer and does not count yet.</Notice>}
        </header>
        {children}
      </article>
    </Container>
  );
}

export function Clause({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="font-display text-2xl">{title}</h2>
      {children}
    </section>
  );
}

export const Points = ({ children }: { children: ReactNode }) => <ul className="list-disc space-y-2 pl-5">{children}</ul>;

/** A detail from the configuration, or a marked gap while nobody has filled it in. */
export function Detail({ value, name }: { value: string; name: string }) {
  return value ? <>{value}</> : <mark className="bg-line px-1">[{name}]</mark>;
}

export function PrivacyEmail() {
  return legal.privacyEmail
    ? <a href={`mailto:${legal.privacyEmail}`} className="link-underline font-medium">{legal.privacyEmail}</a>
    : <Detail value="" name="privacy email address" />;
}
