import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { platformApi } from '@/api/platform.api';
import { userMessage } from '@/api/errors';
import { Notice, SelectField } from '@/components/ui/Form';
import Pager from '@/components/ui/Pager';
import SearchField from '@/components/ui/SearchField';
import Spinner from '@/components/ui/Spinner';
import { useAuth } from '@/features/auth/AuthProvider';
import { StatusTag } from '@/features/complaints/CaseParts';
import { COMPLAINT_STATUSES, complaintStatusLabel, REASON_NAMES } from '@/features/complaints/labels';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useUrlFilters } from '@/hooks/useUrlFilters';
import { countOf, formatOwnMoment, PageHeader } from './parts';
import SalonPicker from './SalonPicker';

const NOBODY = 'nobody';

/** FR-TRU-005: every complaint, who takes care of it and how far it is. */
export default function ComplaintsPage() {
  useDocumentTitle('Complaints');
  const { me } = useAuth();
  const filters = useUrlFilters();
  const status = COMPLAINT_STATUSES.find((item) => item === filters.get('status'));
  const handler = filters.get('handler');
  const salonBusinessId = filters.get('salon');
  const reference = filters.get('reference');
  const { page } = filters;
  const handlers = useQuery({ queryKey: ['platform-complaint-handlers'], queryFn: platformApi.complaintHandlers });
  const complaints = useQuery({
    queryKey: ['platform-complaints', status, handler, salonBusinessId, reference, page],
    queryFn: () => platformApi.searchComplaints({
      status,
      handlerUserId: handler === NOBODY ? undefined : handler,
      unhandledOnly: handler === NOBODY,
      salonBusinessId,
      reference,
      page,
    }),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title="Complaints" description="Problems customers reported with a visit. The salon answers first, then Glamora decides." />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Status" value={status ?? ''} onChange={(event) => filters.set({ status: event.target.value })}>
          <option value="">All</option>
          {COMPLAINT_STATUSES.map((item) => <option key={item} value={item}>{complaintStatusLabel(item, 'GLAMORA')}</option>)}
        </SelectField>
        <SelectField label="Handled by" value={handler} onChange={(event) => filters.set({ handler: event.target.value })}>
          <option value="">Anyone</option>
          <option value={NOBODY}>Nobody yet</option>
          {me && <option value={me.id}>Me</option>}
          {handlers.data?.filter((person) => person.userId !== me?.id).map((person) => <option key={person.userId} value={person.userId}>{person.fullName}</option>)}
        </SelectField>
        <SalonPicker salonId={salonBusinessId} onPick={(salon) => filters.set({ salon })} />
        <SearchField label="Booking reference" value={reference} onSearch={(text) => filters.set({ reference: text })} />
      </div>

      {complaints.isLoading && <Spinner label="Loading complaints" />}
      {complaints.isError && <Notice>{userMessage(complaints.error, 'We could not load the complaints.')}</Notice>}
      {complaints.data && !complaints.isError && (
        <>
          <p role="status" className="text-sm text-ash">
            {complaints.data.totalItems === 0 ? 'No complaints match this.' : countOf(complaints.data.totalItems, 'complaint')}
            {status && status !== 'CLOSED' && complaints.data.totalItems > 1 && ', the one that has waited longest first'}
          </p>
          {complaints.data.items.length > 0 && (
            <ul className="divide-y divide-line border border-line bg-paper">
              {complaints.data.items.map((complaint) => (
                <li key={complaint.id}>
                  <Link to={`/platform/complaints/${complaint.id}`} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 p-4 hover:bg-bone">
                    <span className="min-w-0">
                      <span className="block font-medium">{complaint.salonName}: {REASON_NAMES[complaint.reason]}</span>
                      <span className="block text-sm text-ash">{complaint.customerName} · {complaint.serviceName} · {complaint.bookingReference}</span>
                      <span className="block text-sm text-ash">{complaint.handlerName ? `Handled by ${complaint.handlerName}` : 'Nobody handles this yet'}</span>
                    </span>
                    <span className="text-sm text-ash sm:text-right">
                      <StatusTag status={complaint.status} reader="GLAMORA" />
                      <span className="mt-1 block">
                        {complaint.status === 'WAITING_FOR_SALON' ? `until ${formatOwnMoment(complaint.answerBy)}` : `since ${formatOwnMoment(complaint.statusChangedAt)}`}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Pager page={page} totalPages={complaints.data.totalPages} busy={complaints.isFetching} onPage={filters.setPage} />
        </>
      )}
    </div>
  );
}
