import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { marketplaceApi } from '@/api/marketplace.api';
import Container from '@/components/ui/Container';
import Spinner from '@/components/ui/Spinner';
import Button from '@/components/ui/Button';
import SalonCard from './components/SalonCard';

export default function SalonDirectory() {
  const [params] = useSearchParams();
  const query = params.get('query')?.trim() ?? '';
  const service = params.get('service')?.trim() ?? '';
  const city = params.get('city')?.trim() ?? '';
  const requestedPage = Number(params.get('page') ?? '0');
  const page = Number.isSafeInteger(requestedPage) && requestedPage >= 0 ? requestedPage : 0;
  const { data, isLoading, isError } = useQuery({
    queryKey: ['marketplace', 'salons', query, service, city, page],
    queryFn: ({ signal }) => marketplaceApi.searchSalons({ query, service, city, page }, signal),
  });
  const nextPage = (next: number) => {
    const nextParams = new URLSearchParams(params);
    nextParams.set('page', String(next));
    return `/salons?${nextParams.toString()}`;
  };

  return (
    <Container className="py-14 md:py-20">
      <h1 className="font-display text-display">Find a salon</h1>
      <p className="mt-4 max-w-xl text-lg text-ash">Search salons by name, location, or the service you need.</p>

      <search className="mt-10">
        <form method="get" action="/salons" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto]">
          <div>
            <label htmlFor="salon-query" className="mb-1 block text-sm font-medium">Salon or area</label>
            <input id="salon-query" name="query" type="search" className="field" defaultValue={query}
              autoCorrect="off" autoCapitalize="none" spellCheck={false} />
          </div>
          <div>
            <label htmlFor="service-query" className="mb-1 block text-sm font-medium">Service</label>
            <input id="service-query" name="service" type="search" className="field" defaultValue={service}
              autoCorrect="off" autoCapitalize="none" spellCheck={false} />
          </div>
          <div>
            <label htmlFor="city-query" className="mb-1 block text-sm font-medium">City</label>
            <input id="city-query" name="city" type="search" className="field" defaultValue={city}
              autoCorrect="off" autoCapitalize="none" spellCheck={false} />
          </div>
          <input type="hidden" name="page" value="0" />
          <div className="flex items-end">
            <Button type="submit" className="w-full sm:w-auto">Search salons</Button>
          </div>
        </form>
      </search>

      <section className="mt-12" aria-labelledby="salon-results-heading">
        <h2 id="salon-results-heading" className="sr-only">Salon search results</h2>
        {isLoading && <Spinner label="Loading salons" />}
        {isError && <p role="alert">We could not load salons. Check your connection and try again.</p>}
        {!isLoading && !isError && (
          <p className="mb-6 text-sm text-ash" aria-live="polite">
            {data?.totalItems ?? 0} {data?.totalItems === 1 ? 'salon' : 'salons'} found
          </p>
        )}
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {data?.items.map((salon) => <SalonCard key={salon.id} salon={salon} />)}
        </div>
        {!isLoading && !isError && data?.items.length === 0 && (
          <p className="text-ash">No salons match. Try another search or clear a filter.</p>
        )}
        {data && data.totalPages > 1 && (
          <nav aria-label="Salon search pages" className="mt-10 flex items-center justify-between">
            {page > 0
              ? <Link className="link-underline" to={nextPage(page - 1)}>Previous</Link>
              : <span aria-disabled="true" className="text-ash">Previous</span>}
            <p className="text-sm text-ash">Page {page + 1} of {data.totalPages}</p>
            {page + 1 < data.totalPages
              ? <Link className="link-underline" to={nextPage(page + 1)}>Next</Link>
              : <span aria-disabled="true" className="text-ash">Next</span>}
          </nav>
        )}
      </section>
    </Container>
  );
}
