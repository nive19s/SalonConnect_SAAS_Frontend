import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { complaintsApi } from '@/api/complaints.api';
import { isApiError, userMessage } from '@/api/errors';
import type { Complaint } from '@/api/types';
import { Notice } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import { History, Outcome, Report, StatusTag } from '@/features/complaints/CaseParts';
import { REASON_NAMES } from '@/features/complaints/labels';
import MessageForm from '@/features/complaints/MessageForm';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { formatMoment } from '@/lib/bookingRules';
import { useActiveSalon } from './ActiveSalon';

export default function ComplaintPage() {
  useDocumentTitle('Complaint');
  const { complaintId = '' } = useParams();
  const { membership, salonPath } = useActiveSalon();
  const salonId = membership.salonBusinessId;
  const queryClient = useQueryClient();
  const key = ['salon-complaint', salonId, complaintId];
  const query = useQuery({ queryKey: key, queryFn: () => complaintsApi.getForSalon(salonId, complaintId), staleTime: 0 });

  const onChange = (complaint: Complaint) => {
    queryClient.setQueryData(key, complaint);
    void queryClient.invalidateQueries({ queryKey: ['salon-complaints', salonId] });
  };

  return (
    <div className="max-w-3xl space-y-8">
      <Link to={salonPath('/salon/complaints')} className="link-underline text-sm text-ash">← All complaints</Link>
      {query.isLoading && <Spinner label="Loading the complaint" />}
      {query.isError && (
        <Notice>
          {isApiError(query.error) && query.error.code === 'NOT_FOUND'
            ? 'This salon has no such complaint, or it is about a branch you don\'t work for.'
            : userMessage(query.error, 'We could not load this complaint.')}
        </Notice>
      )}
      {query.data && !query.isError && <Case complaint={query.data} salonId={salonId} onChange={onChange} />}
    </div>
  );
}

function Case({ complaint, salonId, onChange }: { complaint: Complaint; salonId: string; onChange: (complaint: Complaint) => void }) {
  const when = (instant: string) => formatMoment(instant, complaint.branchTimezone);
  const waiting = complaint.status === 'WAITING_FOR_SALON';
  return (
    <>
      <header className="space-y-3">
        <h1 className="font-display text-4xl">{complaint.customerName}: {complaint.serviceName}</h1>
        <p className="text-ash">
          With {complaint.staffName}, {complaint.branchName}, {when(complaint.visitAt)} · {complaint.bookingReference}
        </p>
        <StatusTag status={complaint.status} reader="SALON" />
        {waiting && <p>Please answer by {when(complaint.answerBy)}. After that, Glamora looks into it without your answer.</p>}
        {complaint.status === 'WITH_SUPPORT' && (
          <p>{complaint.salonAnsweredAt ? 'You have answered. Glamora is looking into this.' : 'Glamora is looking into this. You can still answer.'}</p>
        )}
      </header>
      <Outcome complaint={complaint} />
      <Report complaint={complaint} reason={REASON_NAMES[complaint.reason]} photoPath={(id) => complaintsApi.salonPhotoPath(salonId, complaint.id, id)} />
      <History complaint={complaint} reader="SALON" when={when} />
      {complaint.status !== 'CLOSED' && (
        <MessageForm
          label={complaint.salonAnsweredAt ? 'Write a message' : 'Your answer'}
          hint={complaint.salonAnsweredAt ? undefined : 'Say what happened and how you want to solve it. It counts as your answer when the customer can read it.'}
          readers={[
            { value: 'BOTH', label: 'The customer and Glamora' },
            { value: 'GLAMORA', label: 'Only Glamora' },
          ]}
          send={(text, reader, idempotencyKey) => complaintsApi.writeForSalon(salonId, complaint.id, text, reader === 'GLAMORA', idempotencyKey)}
          onSent={onChange}
        />
      )}
    </>
  );
}
