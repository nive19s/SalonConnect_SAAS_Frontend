import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { marketplaceApi } from '@/api/marketplace.api';
import Container from '@/components/ui/Container';
import Spinner from '@/components/ui/Spinner';
import { categories } from '@/data/services';
import SalonCard from './components/SalonCard';

type SalonSort = 'name-asc' | 'name-desc' | 'rating-desc';

interface SearchFilters {
  query: string;
  city: string;
  service: string;
  sort: SalonSort;
}

function readFilters(params: URLSearchParams): SearchFilters {
  const legacyCategory = categories.find((category) => category.id === params.get('category'));
  const rawSort = params.get('sort');
  const sort: SalonSort = rawSort === 'name-desc' || rawSort === 'rating-desc' ? rawSort : 'name-asc';
  return {
    query: params.get('query')?.trim() ?? '',
    city: params.get('city')?.trim() ?? '',
    service: params.get('service')?.trim() || legacyCategory?.name || '',
    sort,
  };
}

function sameFilters(left: SearchFilters, right: SearchFilters) {
  return left.query === right.query
    && left.city === right.city
    && left.service === right.service
    && left.sort === right.sort;
}

function SearchIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-5 w-5 shrink-0">
      <circle cx="10.8" cy="10.8" r="6.3" />
      <path d="m16 16 4.2 4.2" />
    </svg>
  );
}

function PinIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-5 w-5 shrink-0">
      <path d="M19 10.2c0 5.2-7 11-7 11s-7-5.8-7-11a7 7 0 1 1 14 0Z" />
      <circle cx="12" cy="10" r="2.2" />
    </svg>
  );
}

function FilterIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4">
      <path d="M4 7h9m4 0h3M4 17h3m4 0h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </svg>
  );
}

function ChevronDownIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4">
      <path d="m7 10 5 5 5-5" />
    </svg>
  );
}

export default function SalonDirectory() {
  const [params, setParams] = useSearchParams();
  const paramsKey = params.toString();
  const [filters, setFilters] = useState(() => readFilters(params));
  const [appliedFilters, setAppliedFilters] = useState(() => readFilters(params));
  const requestedPage = Number(params.get('page') ?? '0');
  const page = Number.isSafeInteger(requestedPage) && requestedPage >= 0 ? requestedPage : 0;

  useEffect(() => {
    const urlFilters = readFilters(new URLSearchParams(paramsKey));
    setFilters((current) => sameFilters(current, urlFilters) ? current : urlFilters);
    setAppliedFilters((current) => sameFilters(current, urlFilters) ? current : urlFilters);
  }, [paramsKey]);

  useEffect(() => {
    if (sameFilters(filters, appliedFilters)) return undefined;

    const timeout = window.setTimeout(() => {
      setAppliedFilters(filters);
      const nextParams = new URLSearchParams();
      if (filters.query) nextParams.set('query', filters.query);
      if (filters.city) nextParams.set('city', filters.city);
      if (filters.service) nextParams.set('service', filters.service);
      nextParams.set('sort', filters.sort);
      nextParams.set('page', '0');
      setParams(nextParams, { replace: true });
    }, 350);

    return () => window.clearTimeout(timeout);
  }, [filters, appliedFilters, setParams]);

  const { data: locationData } = useQuery({
    queryKey: ['marketplace', 'salons', 'locations'],
    queryFn: ({ signal }) => marketplaceApi.searchSalons({ page: 0, size: 50 }, signal),
    staleTime: 60_000,
  });
  const { data, isLoading, isFetching, isError } = useQuery({
    queryKey: [
      'marketplace',
      'salons',
      appliedFilters.query,
      appliedFilters.service,
      appliedFilters.city,
      appliedFilters.sort,
      page,
    ],
    queryFn: ({ signal }) => marketplaceApi.searchSalons({
      ...appliedFilters,
      page,
    }, signal),
    placeholderData: (previousData) => previousData,
  });

  const cities = Array.from(new Map(
    (locationData?.items ?? []).flatMap((salon) => salon.branches.map((branch) => ({
      ...branch,
      countryCode: salon.countryCode,
    })))
      .map((branch) => [branch.city, branch] as const),
  ).values()).sort((left, right) => left.city.localeCompare(right.city));
  const selectedCity = cities.find((branch) => branch.city === filters.city);
  const countryCodes = Array.from(new Set(cities.map((branch) => branch.countryCode)));
  const allLocationsLabel = countryCodes.length === 1
    ? `All ${new Intl.DisplayNames(['en'], { type: 'region' }).of(countryCodes[0]) ?? countryCodes[0]}`
    : 'All locations';

  const updateFilter = (key: keyof SearchFilters, value: string) => {
    setFilters((current) => ({ ...current, [key]: value }));
  };
  const nextPage = (next: number) => {
    const nextParams = new URLSearchParams(params);
    nextParams.set('page', String(next));
    return `/salons?${nextParams.toString()}`;
  };

  return (
    <div className="relative overflow-clip bg-[#fcf8f5]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-56 -top-72 h-[38rem] w-[38rem] rounded-full border border-[#d49a4a]/70 md:-right-40 md:-top-80"
      />

      <Container className="relative py-9 md:py-12">
        <header>
          <h2 className="font-display text-[clamp(3rem,6vw,4rem)] leading-[0.94] tracking-[-0.045em]">
            <span>Find your </span>
            <em className="inline text-[#b8792b]">perfect salon.</em>
          </h2>
          <p className="mt-3 text-base leading-relaxed text-ash md:text-lg">
            Discover beauty professionals near you.
          </p>
        </header>

        <search aria-label="Find a salon" className="mt-7">
          <div className="flex flex-col gap-3 md:flex-row">
            <form
              id="salon-search-form"
              method="get"
              action="/salons"
              onSubmit={(event) => event.preventDefault()}
              className="flex min-w-0 flex-1 flex-col items-stretch gap-1 rounded-[1.4rem] border border-[#f0e2d7] bg-white/90 p-0 shadow-[0_8px_24px_rgba(74,49,32,0.08)] md:flex-row md:items-center md:gap-0 md:rounded-full"
            >
              <label className="flex min-h-11 min-w-0 items-center gap-3 px-3 md:flex-[2]">
                <SearchIcon />
                <span className="sr-only">Search salon or location</span>
                <input
                  type="search"
                  name="query"
                  value={filters.query}
                  onChange={(event) => updateFilter('query', event.target.value)}
                  placeholder="Search salon or location..."
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="min-w-0 flex-1 border-0 bg-transparent text-sm outline-none focus:outline-none focus:ring-0 placeholder:text-ash/80"
                />
              </label>

              <span aria-hidden="true" className="hidden h-7 w-px bg-[#e7d8c5] md:block" />

              <label className="flex min-h-11 min-w-0 items-center gap-3 px-3 md:flex-1">
                <PinIcon />
                <span className="sr-only">Filter by city</span>
                <select
                  name="city"
                  value={filters.city}
                  onChange={(event) => updateFilter('city', event.target.value)}
                  aria-label="Filter by city"
                  className="min-w-0 flex-1 appearance-none border-0 bg-transparent text-sm outline-none focus:outline-none focus:ring-0"
                >
                  <option value="">{allLocationsLabel}</option>
                  {filters.city && !selectedCity && <option value={filters.city}>{filters.city}</option>}
                  {cities.map((branch) => {
                    const country = new Intl.DisplayNames(['en'], { type: 'region' }).of(branch.countryCode) ?? branch.countryCode;
                    return <option key={`${branch.countryCode}-${branch.city}`} value={branch.city}>{branch.city}, {country}</option>;
                  })}
                </select>
                <ChevronDownIcon />
              </label>

              <span aria-hidden="true" className="hidden h-7 w-px bg-[#e7d8c5] md:block" />

              <label className="flex min-h-11 min-w-0 items-center gap-3 px-3 md:flex-1">
                <FilterIcon />
                <span className="sr-only">Sort salon results</span>
                <select
                  name="sort"
                  value={filters.sort}
                  onChange={(event) => updateFilter('sort', event.target.value)}
                  className="min-w-0 flex-1 appearance-none border-0 bg-transparent text-sm outline-none focus:outline-none focus:ring-0"
                >
                  <option value="name-asc">Name: A-Z</option>
                  <option value="name-desc">Name: Z-A</option>
                  <option value="rating-desc">Highest rated</option>
                </select>
                <ChevronDownIcon />
              </label>
            </form>

            <details className="relative self-end md:self-auto">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-2 rounded-full border border-[#c9ad93] bg-white/50 px-5 text-sm transition-colors hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
                <FilterIcon />
                Filters
              </summary>
              <div className="absolute right-0 top-full z-30 mt-3 w-72 max-w-[calc(100vw-2.5rem)] rounded-2xl border border-[#f0e2d7] bg-paper p-4 shadow-[0_12px_32px_rgba(74,49,32,0.16)]">
                <label htmlFor="service-filter" className="text-sm font-medium">Service or category</label>
                <input
                  id="service-filter"
                  type="search"
                  value={filters.service}
                  onChange={(event) => updateFilter('service', event.target.value)}
                  placeholder="Hair, nails, massage..."
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="mt-2 min-h-11 w-full rounded-xl border border-[#e7d8c5] bg-white px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                />
                {filters.service && (
                  <button
                    type="button"
                    onClick={() => updateFilter('service', '')}
                    className="mt-3 min-h-10 text-sm font-medium text-[#925a2a] underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                  >
                    Clear service filter
                  </button>
                )}
              </div>
            </details>
          </div>
        </search>

        <nav aria-label="Filter salons by service" className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => updateFilter('service', '')}
            aria-pressed={!filters.service}
            className={`inline-flex min-h-11 items-center rounded-full border px-3.5 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
              !filters.service
                ? 'border-ink bg-ink text-paper'
                : 'border-[#c9ad93] bg-white/50 text-ink hover:bg-white'
            }`}
          >
            All
          </button>
          {categories.map((category) => {
            const label = category.id === 'skin'
              ? 'Skin & Facials'
              : category.id === 'spa'
                ? 'Spa & Massage'
                : category.name;
            const isSelected = filters.service.toLowerCase() === category.name.toLowerCase();
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => updateFilter('service', isSelected ? '' : category.name)}
                aria-pressed={isSelected}
                className={`inline-flex min-h-11 items-center rounded-full border px-3.5 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                  isSelected
                    ? 'border-ink bg-ink text-paper'
                    : 'border-[#c9ad93] bg-white/50 text-ink hover:bg-white'
                }`}
              >
                {label}
              </button>
            );
          })}
        </nav>

        <section className="mt-5 border-t border-[#e7d8c5] pt-4 md:mt-6" aria-labelledby="salon-results-heading">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 id="salon-results-heading" className="font-display text-2xl">Salons to explore</h2>
            {!isLoading && !isError && (
              <p className="text-xs text-ash md:text-sm" aria-live="polite">
                {isFetching && <span className="mr-2">Updating results…</span>}
                {data?.totalItems ?? 0} {data?.totalItems === 1 ? 'salon' : 'salons'} found
              </p>
            )}
          </div>

          {isLoading && <Spinner label="Loading salons" />}
          {isError && <p role="alert" className="text-sm text-ash">We could not load salons. Check your connection and try again.</p>}
          {!isLoading && !isError && (
            <div aria-busy={isFetching} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {data?.items.map((salon) => <SalonCard key={salon.id} salon={salon} />)}
            </div>
          )}
          {!isLoading && !isError && data?.items.length === 0 && (
            <p className="mt-6 text-ash">No salons match. Try another search or clear a filter.</p>
          )}
          {data && data.totalPages > 1 && (
            <nav aria-label="Salon search pages" className="mt-8 flex items-center justify-between">
              {page > 0
                ? <Link className="link-underline text-sm font-medium" to={nextPage(page - 1)}>Previous</Link>
                : <span aria-disabled="true" className="text-sm text-ash">Previous</span>}
              <p className="text-sm text-ash">Page {page + 1} of {data.totalPages}</p>
              {page + 1 < data.totalPages
                ? <Link className="link-underline text-sm font-medium" to={nextPage(page + 1)}>Next</Link>
                : <span aria-disabled="true" className="text-sm text-ash">Next</span>}
            </nav>
          )}
        </section>
      </Container>
    </div>
  );
}
