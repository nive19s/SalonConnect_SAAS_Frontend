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
import { countOf, formatOwnDate, PageHeader, Tag } from './parts';

export default function CustomersPage() {
  useDocumentTitle('Customers');
  const filters = useUrlFilters();
  const q = filters.get('q');
  const blockedOnly = filters.get('blocked') === 'yes';
  const { page } = filters;
  const customers = useQuery({
    queryKey: ['platform-customers', q, blockedOnly, page],
    queryFn: () => platformApi.searchCustomers({ q, blockedOnly, page }),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title="Customers" description="Find an account to help its owner, or to block or unblock it." />
      <div className="grid gap-4 sm:grid-cols-2">
        <SearchField label="Name, email or phone number" value={q} onSearch={(text) => filters.set({ q: text })} />
        <SelectField label="Accounts" value={blockedOnly ? 'yes' : ''} onChange={(event) => filters.set({ blocked: event.target.value })}>
          <option value="">All accounts</option>
          <option value="yes">Blocked accounts</option>
        </SelectField>
      </div>

      {customers.isLoading && <Spinner label="Loading customers" />}
      {customers.isError && <Notice>{userMessage(customers.error, 'We could not load the customers.')}</Notice>}
      {customers.data && !customers.isError && (
        <>
          <p role="status" className="text-sm text-ash">
            {customers.data.totalItems === 0 ? 'No customers match this.' : `${countOf(customers.data.totalItems, 'customer')}, newest first`}
          </p>
          {customers.data.items.length > 0 && (
            <ul className="divide-y divide-line border border-line bg-paper">
              {customers.data.items.map((customer) => (
                <li key={customer.id}>
                  <Link to={`/platform/customers/${customer.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-4 hover:bg-bone">
                    <span className="min-w-0">
                      <span className="block break-words font-medium">{customer.fullName}</span>
                      <span className="block text-sm text-ash">
                        {[customer.maskedEmail, customer.maskedPhone].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <span className="flex flex-wrap items-center gap-2 text-sm text-ash">
                      {customer.blocked && <Tag strong>Blocked</Tag>}
                      {customer.salonTeams > 0 && <Tag>Works at {countOf(customer.salonTeams, 'salon')}</Tag>}
                      Joined {formatOwnDate(customer.joinedAt)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Pager page={page} totalPages={customers.data.totalPages} busy={customers.isFetching} onPage={filters.setPage} />
        </>
      )}
    </div>
  );
}
