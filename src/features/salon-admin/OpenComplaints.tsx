import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { complaintsApi } from '@/api/complaints.api';
import { formatMoment } from '@/lib/bookingRules';
import { useActiveSalon } from './ActiveSalon';

const SHOWN = 5;

/** Complaints waiting for the salon's answer, the one that has waited longest on top. Nothing when there are none. */
export default function OpenComplaints({ salonId }: { salonId: string }) {
  const { salonPath } = useActiveSalon();
  const { data } = useQuery({
    queryKey: ['salon-complaints', salonId, 'to-answer'],
    queryFn: () => complaintsApi.listForSalon(salonId, { status: 'WAITING_FOR_SALON', size: SHOWN }),
    refetchInterval: 60_000,
  });
  if (!data?.totalItems) return null;

  return (
    <section aria-labelledby="open-complaints" className="border border-ink bg-paper p-5">
      <h2 id="open-complaints" className="font-display text-2xl">
        {data.totalItems === 1 ? '1 complaint is' : `${data.totalItems} complaints are`} waiting for your answer
      </h2>
      <ul className="mt-3 divide-y divide-line">
        {data.items.map((complaint) => (
          <li key={complaint.id} className="py-3">
            <Link to={salonPath(`/salon/complaints/${complaint.id}`)} className="link-underline font-medium">
              {complaint.customerName}, {complaint.serviceName} with {complaint.staffName}
            </Link>
            <p className="text-sm text-ash">
              {complaint.branchName} · answer by {formatMoment(complaint.answerBy, complaint.branchTimezone)}
            </p>
          </li>
        ))}
      </ul>
      {data.totalItems > data.items.length && (
        <p className="text-sm text-ash">
          and <Link to={salonPath('/salon/complaints')} className="link-underline">{data.totalItems - data.items.length} more</Link>
        </p>
      )}
    </section>
  );
}
