import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { marketplaceApi } from '@/api/marketplace.api';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import Container from '@/components/ui/Container';
import Button from '@/components/ui/Button';
import Spinner from '@/components/ui/Spinner';
import ServiceMenu from './components/ServiceMenu';

export default function SalonDetail() {
  const { salonId = '' } = useParams();
  const salon = useQuery({
    queryKey: ['marketplace', 'salon', salonId],
    queryFn: ({ signal }) => marketplaceApi.getSalon(salonId, signal),
    enabled: !!salonId,
  });

  useDocumentTitle(salon.data?.displayName);

  if (salon.isLoading) return <Container><Spinner label="Loading salon" /></Container>;
  if (salon.isError || !salon.data) {
    return (
      <Container className="py-24">
        <h1 className="font-display text-display">{salon.isError ? 'Salon details unavailable' : 'Salon not found'}</h1>
        <p className="mt-4 text-ash">
          {salon.isError ? 'We could not load this salon. Check your connection and try again.' : 'This salon is not currently listed.'}
        </p>
        <Button to="/salons" className="mt-8">Browse salons</Button>
      </Container>
    );
  }

  const s = salon.data;

  return (
    <Container className="py-8 md:py-12">
      <Link to="/salons" className="link-underline text-sm">Back to all salons</Link>

      <div className="mt-6 flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="font-display text-display">{s.displayName}</h1>
          {s.description && <p className="mt-3 max-w-2xl text-lg text-ash">{s.description}</p>}
        </div>
        <Button href="#branches" size="lg">View branches</Button>
      </div>

      <section id="branches" aria-labelledby="branches-heading" className="mt-12 scroll-mt-32">
        <h2 id="branches-heading" className="font-display text-3xl md:text-4xl">Branches and services</h2>
        <ul className="mt-8 space-y-10">
          {s.branches.map((branch) => (
            <li key={branch.id} className="border-t border-line pt-8">
              <div className="grid gap-8 lg:grid-cols-[minmax(16rem,1fr)_2fr]">
                <div>
                  <h3 className="font-display text-2xl">{branch.name}</h3>
                  <address className="mt-3 not-italic text-sm text-ash">
                    {[branch.addressLine1, branch.addressLine2, branch.city, branch.postalCode]
                      .filter(Boolean).join(', ')}
                  </address>
                  <p className="mt-2 text-sm text-ash">{branch.timezone}</p>
                  {branch.contactPhone && (
                    <a href={`tel:${branch.contactPhone}`} className="link-underline mt-3 inline-block text-sm">
                      {branch.contactPhone}
                    </a>
                  )}
                </div>
                <div>
                  <h4 className="mb-4 font-medium">Available services</h4>
                  <ServiceMenu services={branch.services} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </Container>
  );
}
