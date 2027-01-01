import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingsApi } from '@/api/bookings.api';
import { complaintsApi } from '@/api/complaints.api';
import { isApiError, userMessage } from '@/api/errors';
import type { BookingComplaint, BookingRecord, Complaint, ComplaintReason } from '@/api/types';
import Button from '@/components/ui/Button';
import { Notice, SelectField, TextAreaField } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import AddPhotos from '@/features/complaints/AddPhotos';
import { History, Outcome, Report, StatusTag } from '@/features/complaints/CaseParts';
import { REASON_LABELS } from '@/features/complaints/labels';
import MessageForm from '@/features/complaints/MessageForm';
import { useObjectUrl } from '@/features/complaints/PrivatePhotos';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useIdempotencyKey } from '@/hooks/useIdempotencyKey';
import { formatLead, formatMoment } from '@/lib/bookingRules';

/** FR-TRU-004: report a problem with a visit, and follow what happens with it. */
export default function ProblemPage() {
  useDocumentTitle('A problem with your visit');
  const { bookingId = '' } = useParams();
  const queryClient = useQueryClient();
  const [photosLeftOut, setPhotosLeftOut] = useState(0);
  const booking = useQuery({ queryKey: ['my-booking', bookingId], queryFn: () => bookingsApi.getMine(bookingId) });
  const caseKey = ['booking-complaint', bookingId];
  const state = useQuery({ queryKey: caseKey, queryFn: () => complaintsApi.ofBooking(bookingId), staleTime: 0 });

  const showCase = (complaint: Complaint) =>
    queryClient.setQueryData<BookingComplaint>(caseKey, (old) => old && { ...old, canReport: false, notPossibleBecause: null, complaint });

  if (booking.isLoading || state.isLoading) return <Spinner label="Loading" />;
  const visit = booking.data;
  const problem = state.data;
  if (!visit || !problem) {
    return (
      <div className="max-w-2xl space-y-6">
        <Notice>{userMessage(booking.error ?? state.error, 'We could not load this page.')}</Notice>
        <Button to="/account/appointments">Back to appointments</Button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-8">
      <Link to={`/account/appointments/${bookingId}`} className="link-underline text-sm">Back to the appointment</Link>
      <header>
        <h2 className="font-display text-4xl">{problem.complaint ? 'The problem you reported' : 'Report a problem'}</h2>
        <p className="mt-2 text-ash">
          {visit.serviceName} at {visit.salonName}, {visit.branchName}, {formatMoment(visit.startsAt, visit.branchTimezone)} · {visit.reference}
        </p>
      </header>
      {photosLeftOut > 0 && (
        <Notice>
          We have your report, but {photosLeftOut === 1 ? 'one photo' : `${photosLeftOut} photos`} could not be added. You can try again below.
        </Notice>
      )}
      {problem.complaint ? (
        <Case complaint={problem.complaint} maxPhotos={problem.maxPhotos} onChange={(complaint) => { setPhotosLeftOut(0); showCase(complaint); }} />
      ) : problem.canReport ? (
        <ReportForm
          visit={visit}
          problem={problem}
          onReported={(complaint, leftOut) => { setPhotosLeftOut(leftOut); showCase(complaint); }}
          onAlreadyReported={() => void state.refetch()}
        />
      ) : (
        <Notice tone="info">{problem.notPossibleBecause}</Notice>
      )}
    </div>
  );
}

function ReportForm({ visit, problem, onReported, onAlreadyReported }: {
  visit: BookingRecord;
  problem: BookingComplaint;
  onReported: (complaint: Complaint, photosLeftOut: number) => void;
  onAlreadyReported: () => void;
}) {
  const [reason, setReason] = useState<ComplaintReason | ''>('');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);
  const [progress, setProgress] = useState('');
  const { keyFor } = useIdempotencyKey();

  const report = useMutation({
    mutationFn: async (chosen: ComplaintReason) => {
      const body = { reason: chosen, description: description.trim() };
      setProgress('Sending…');
      let complaint = await complaintsApi.report(visit.id, body, keyFor(body));
      let leftOut = 0;
      for (const [index, photo] of photos.entries()) {
        setProgress(`Sending photo ${index + 1} of ${photos.length}…`);
        try {
          complaint = await complaintsApi.addPhoto(visit.id, photo);
        } catch {
          leftOut += 1; // the report itself is in, so don't lose it over a photo
        }
      }
      return { complaint, leftOut };
    },
    onSuccess: ({ complaint, leftOut }) => onReported(complaint, leftOut),
    onError: (error) => { if (isApiError(error) && error.code === 'CONFLICT') onAlreadyReported(); },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (reason && description.trim()) report.mutate(reason);
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <div className="space-y-2 text-sm">
        <p>
          {visit.salonName} reads your report and has {formatLead(problem.answerHours * 60)} to answer. After that, Glamora looks into it and decides.
          We email you when there is news.
        </p>
        <p className="text-ash">You paid at the salon, so Glamora can&apos;t give you money back. If you should get some back, it comes from the salon.</p>
      </div>
      <SelectField label="What is the problem?" required value={reason} disabled={report.isPending} onChange={(event) => setReason(event.target.value as ComplaintReason | '')}>
        <option value="">Choose one</option>
        {Object.entries(REASON_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </SelectField>
      <TextAreaField
        label="What happened?"
        hint="Say what went wrong and what you would like the salon to do. Up to 2000 characters."
        rows={7}
        maxLength={2000}
        required
        value={description}
        disabled={report.isPending}
        onChange={(event) => setDescription(event.target.value)}
      />
      <div className="space-y-3">
        <div>
          <p className="text-sm font-medium">Photos, if they help (up to {problem.maxPhotos})</p>
          <p className="mt-1 text-xs text-ash">
            Only you, {visit.salonName} and Glamora can see them. We leave out hidden details, such as where a photo was taken.
          </p>
        </div>
        {photos.length > 0 && (
          <ul className="flex flex-wrap gap-3">
            {photos.map((photo, index) => (
              <ChosenPhoto key={index} photo={photo} number={index + 1} disabled={report.isPending} onRemove={() => setPhotos((all) => all.filter((other) => other !== photo))} />
            ))}
          </ul>
        )}
        <AddPhotos room={problem.maxPhotos - photos.length} disabled={report.isPending} onPhotos={(more) => setPhotos((all) => [...all, ...more])} />
      </div>
      {report.isError && <Notice>{userMessage(report.error, 'We could not send your report.')}</Notice>}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={!reason || !description.trim() || report.isPending}>{report.isPending ? progress : 'Send report'}</Button>
        <p className="text-sm text-ash">You can do this until {formatMoment(problem.reportUntil, visit.branchTimezone)}.</p>
      </div>
    </form>
  );
}

function ChosenPhoto({ photo, number, disabled, onRemove }: { photo: File; number: number; disabled: boolean; onRemove: () => void }) {
  const url = useObjectUrl(photo);
  return (
    <li className="w-24 space-y-1 text-center">
      {url && <img src={url} alt={`Photo ${number}`} className="size-24 border border-line object-cover" />}
      <button type="button" disabled={disabled} className="link-underline text-xs disabled:opacity-40" aria-label={`Remove photo ${number}`} onClick={onRemove}>Remove</button>
    </li>
  );
}

function Case({ complaint, maxPhotos, onChange }: { complaint: Complaint; maxPhotos: number; onChange: (complaint: Complaint) => void }) {
  const isOpen = complaint.status !== 'CLOSED';
  const when = (instant: string) => formatMoment(instant, complaint.branchTimezone);
  const addPhotos = useMutation({
    mutationFn: async (photos: File[]) => {
      for (const photo of photos) onChange(await complaintsApi.addPhoto(complaint.bookingId, photo));
    },
  });

  return (
    <>
      <div className="space-y-3">
        <StatusTag status={complaint.status} reader="CUSTOMER" />
        {complaint.status === 'WAITING_FOR_SALON' && (
          <p>{complaint.salonName} has until {when(complaint.answerBy)} to answer. After that, Glamora looks into it.</p>
        )}
        {complaint.status === 'WITH_SUPPORT' && <p>Glamora is looking into this. We email you when there is news.</p>}
      </div>
      <Outcome complaint={complaint} />
      <Report complaint={complaint} reason={REASON_LABELS[complaint.reason]} photoPath={(id) => complaintsApi.photoPath(complaint.bookingId, id)}>
        {isOpen && complaint.photos.length < maxPhotos && (
          <AddPhotos room={maxPhotos - complaint.photos.length} disabled={addPhotos.isPending} onPhotos={(photos) => addPhotos.mutate(photos)} />
        )}
        {addPhotos.isPending && <p role="status" className="text-sm text-ash">Sending your photos…</p>}
        {addPhotos.isError && <Notice>{userMessage(addPhotos.error, 'We could not add your photo.')}</Notice>}
      </Report>
      <History complaint={complaint} reader="CUSTOMER" when={when} />
      {isOpen && (
        <MessageForm
          label="Write a message"
          readers={[
            { value: 'BOTH', label: `${complaint.salonName} and Glamora` },
            { value: 'GLAMORA', label: 'Only Glamora' },
          ]}
          send={(text, reader, key) => complaintsApi.write(complaint.bookingId, text, reader === 'GLAMORA', key)}
          onSent={onChange}
        />
      )}
    </>
  );
}
