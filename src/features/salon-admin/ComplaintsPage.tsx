import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { complaintsApi } from '@/api/complaints.api';
import { userMessage } from '@/api/errors';
import { Notice, SelectField } from '@/components/ui/Form';
import Pager from '@/components/ui/Pager';
import Spinner from '@/components/ui/Spinner';
import { StatusTag } from '@/features/complaints/CaseParts';
import { COMPLAINT_STATUSES, complaintStatusLabel, REASON_NAMES } from '@/features/complaints/labels';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useUrlFilters } from '@/hooks/useUrlFilters';
import { formatMoment } from '@/lib/bookingRules';
import { useActiveSalon } from './ActiveSalon';

/** Problems customers reported with a visit at this salon (FR-TRU-004). */
export default function ComplaintsPage() {
  useDocumentTitle('Complaints');
  const { membership, salonPath } = useActiveSalon();
  const salonId = membership.salonBusinessId;
  const filters = useUrlFilters();
  const status = COMPLAINT_STATUSES.find((item) => item === filters.get('status'));
  const { page } = filters;
  const complaints = useQuery({
    queryKey: ['salon-complaints', salonId, status, page],
    queryFn: () => complaintsApi.listForSalon(salonId, { status, page }),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });

  return (
    <div className="max-w-4xl space-y-6">
      <header>
        <h1 className="font-display text-4xl">Complaints</h1>
        <p className="mt-2 text-ash">Problems customers reported with a visit. Answer in time, so Glamora hears your side too.</p>
      </header>
      <div className="sm:w-72">
        <SelectField label="Status" value={status ?? ''} onChange={(event) => filters.set({ status: event.target.value })}>
          <option value="">All</option>
          {COMPLAINT_STATUSES.map((item) => <option key={item} value={item}>{complaintStatusLabel(item, 'SALON')}</option>)}
        </SelectField>
      </div>

      {complaints.isLoading && <Spinner label="Loading complaints" />}
      {complaints.isError && <Notice>{userMessage(complaints.error, 'We could not load the complaints.')}</Notice>}
      {complaints.data && !complaints.isError && (
        <>
          {complaints.data.items.length === 0 ? (
            <Notice tone="info">{status ? 'No complaints have this status.' : 'No customer has reported a problem.'}</Notice>
          ) : (
            <ul className="divide-y divide-line border border-line bg-paper">
              {complaints.data.items.map((complaint) => (
                <li key={complaint.id}>
                  <Link to={salonPath(`/salon/complaints/${complaint.id}`)} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 p-4 hover:bg-bone">
                    <span className="min-w-0">
                      <span className="block font-medium">{REASON_NAMES[complaint.reason]}</span>
                      <span className="block text-sm text-ash">
                        {complaint.customerName} · {complaint.serviceName} with {complaint.staffName}
                      </span>
                      <span className="block text-sm text-ash">
                        {complaint.branchName}, {formatMoment(complaint.visitAt, complaint.branchTimezone)}
                      </span>
                    </span>
                    <span className="text-sm text-ash sm:text-right">
                      <StatusTag status={complaint.status} reader="SALON" />
                      {complaint.status === 'WAITING_FOR_SALON' && (
                        <span className="mt-1 block">answer by {formatMoment(complaint.answerBy, complaint.branchTimezone)}</span>
                      )}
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
