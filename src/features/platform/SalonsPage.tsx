import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { platformApi } from '@/api/platform.api';
import { userMessage } from '@/api/errors';
import { Notice, SelectField } from '@/components/ui/Form';
import Pager from '@/components/ui/Pager';
import SearchField from '@/components/ui/SearchField';
import Spinner from '@/components/ui/Spinner';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useUrlFilters } from '@/hooks/useUrlFilters';
import { SALON_STATUSES, salonStatusLabel } from '@/lib/salonStatus';
import { countOf, formatOwnDate, PageHeader, Tag } from './parts';

export default function SalonsPage() {
  useDocumentTitle('Salons');
  const filters = useUrlFilters();
  const status = SALON_STATUSES.find((item) => item === filters.get('status'));
  const name = filters.get('name');
  const { page } = filters;
  const salons = useQuery({
    queryKey: ['platform-salons', status, name, page],
    queryFn: () => platformApi.searchSalons({ status, name, page }),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title="Salons" description="Open a salon to see its details, approve it or change its status." />
      <div className="grid gap-4 sm:grid-cols-2">
        <SearchField label="Find by name" value={name} onSearch={(text) => filters.set({ name: text })} />
        <SelectField label="Status" value={status ?? ''} onChange={(event) => filters.set({ status: event.target.value })}>
          <option value="">All statuses</option>
          {SALON_STATUSES.map((item) => <option key={item} value={item}>{salonStatusLabel(item)}</option>)}
        </SelectField>
      </div>

      {salons.isLoading && <Spinner label="Loading salons" />}
      {salons.isError && <Notice>{userMessage(salons.error, 'We could not load the salons.')}</Notice>}
      {salons.data && !salons.isError && (
        <>
          <p role="status" className="text-sm text-ash">
            {salons.data.totalItems === 0 ? 'No salons match this.' : countOf(salons.data.totalItems, 'salon')}
            {status === 'PENDING_APPROVAL' && salons.data.totalItems > 1 && ', the one that has waited longest first'}
          </p>
          {salons.data.items.length > 0 && (
            <ul className="divide-y divide-line border border-line bg-paper">
              {salons.data.items.map((salon) => (
                <li key={salon.id}>
                  <Link to={`/platform/salons/${salon.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-4 hover:bg-bone">
                    <span className="min-w-0">
                      <span className="block font-display text-xl">{salon.displayName}</span>
                      <span className="block text-sm text-ash">{salon.legalName} · {salon.countryCode}</span>
                    </span>
                    <span className="text-sm text-ash sm:text-right">
                      <Tag strong={salon.status === 'PENDING_APPROVAL'}>{salonStatusLabel(salon.status)}</Tag>
                      <span className="mt-1 block">since {formatOwnDate(salon.statusChangedAt)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Pager page={page} totalPages={salons.data.totalPages} busy={salons.isFetching} onPage={filters.setPage} />
        </>
      )}
    </div>
  );
}
