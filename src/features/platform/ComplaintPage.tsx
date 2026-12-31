import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { platformApi } from '@/api/platform.api';
import { isApiError, userMessage } from '@/api/errors';
import type { ComplaintOutcome, PlatformComplaint } from '@/api/types';
import Button from '@/components/ui/Button';
import { Notice, SelectField, TextAreaField } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import { useAuth } from '@/features/auth/AuthProvider';
import { History, Outcome, Report, StatusTag } from '@/features/complaints/CaseParts';
import { OUTCOME_LABELS, REASON_NAMES } from '@/features/complaints/labels';
import MessageForm from '@/features/complaints/MessageForm';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { formatMoment } from '@/lib/bookingRules';
import { BackLink, Fact, formatOwnMoment, Section } from './parts';

interface CaseProps {
  complaint: PlatformComplaint;
  onChange: (complaint: PlatformComplaint) => void;
}

/** FR-TRU-005: one complaint. Write to both sides, hand it over, and close it with a reason. */
export default function ComplaintPage() {
  useDocumentTitle('Complaint');
  const { complaintId = '' } = useParams();
  const queryClient = useQueryClient();
  const key = ['platform-complaint', complaintId];
  const query = useQuery({ queryKey: key, queryFn: () => platformApi.getComplaint(complaintId), staleTime: 0 });

  const onChange = (complaint: PlatformComplaint) => {
    queryClient.setQueryData(key, complaint);
    void queryClient.invalidateQueries({ queryKey: ['platform-complaints'] });
    void queryClient.invalidateQueries({ queryKey: ['platform-overview'] });
  };

  const complaint = query.data;
  return (
    <div className="max-w-4xl space-y-8">
      <BackLink to="/platform/complaints">All complaints</BackLink>
      {query.isLoading && <Spinner label="Loading the complaint" />}
      {query.isError && (
        <Notice>
          {isApiError(query.error) && query.error.code === 'NOT_FOUND' ? 'This complaint does not exist.' : userMessage(query.error, 'We could not load this complaint.')}
        </Notice>
      )}
      {complaint && !query.isError && (
        <>
          <header className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-display text-4xl">{complaint.salonName}</h1>
              <StatusTag status={complaint.status} reader="GLAMORA" />
            </div>
            <p>{progressOf(complaint)}</p>
          </header>
          <Outcome complaint={complaint} />
          <Facts complaint={complaint} />
          {complaint.status !== 'CLOSED' && <Handler key={complaint.handlerUserId} complaint={complaint} onChange={onChange} />}
          <Report complaint={complaint} reason={REASON_NAMES[complaint.reason]} photoPath={(id) => platformApi.complaintPhotoPath(complaint.id, id)} />
          <History complaint={complaint} reader="GLAMORA" when={formatOwnMoment} />
          {complaint.status !== 'CLOSED' && (
            <>
              <MessageForm
                label="Write a message"
                hint={complaint.handlerUserId ? undefined : 'Nobody handles this complaint yet. If you write, it becomes yours.'}
                readers={[
                  { value: 'BOTH', label: 'The customer and the salon' },
                  { value: 'CUSTOMER', label: 'Only the customer' },
                  { value: 'SALON', label: 'Only the salon' },
                ]}
                send={(text, to) => platformApi.writeInComplaint(complaint.id, text, to)}
                onSent={onChange}
              />
              <CloseCase complaint={complaint} onChange={onChange} />
            </>
          )}
        </>
      )}
    </div>
  );
}

function progressOf(complaint: PlatformComplaint): string {
  switch (complaint.status) {
    case 'WAITING_FOR_SALON': return `The salon can answer until ${formatOwnMoment(complaint.answerBy)}.`;
    case 'WITH_SUPPORT': return complaint.salonAnsweredAt ? 'The salon has answered. Decide, or ask for more.' : 'The salon didn\'t answer in time. Decide, or ask for more.';
    case 'CLOSED': return complaint.closedAt ? `Closed on ${formatOwnMoment(complaint.closedAt)}.` : 'Closed.';
  }
}

function Facts({ complaint }: { complaint: PlatformComplaint }) {
  return (
    <dl className="grid gap-4 border border-line bg-paper p-5 text-sm sm:grid-cols-2">
      <Fact label="Customer">
        {complaint.customerUserId
          ? <Link to={`/platform/customers/${complaint.customerUserId}`} className="link-underline font-medium">{complaint.customerName}</Link>
          : complaint.customerName}
      </Fact>
      <Fact label="Salon">
        <Link to={`/platform/salons/${complaint.salonBusinessId}`} className="link-underline font-medium">{complaint.salonName}</Link>
        <span className="block text-ash">{complaint.branchName}</span>
      </Fact>
      <Fact label="Visit">
        {complaint.serviceName}, with {complaint.staffName}
        <span className="block text-ash">{formatMoment(complaint.visitAt, complaint.branchTimezone)}, the branch's own time</span>
      </Fact>
      <Fact label="Booking">
        <Link to={`/platform/bookings?reference=${encodeURIComponent(complaint.bookingReference)}`} className="link-underline font-medium">{complaint.bookingReference}</Link>
      </Fact>
      <Fact label="Reported">{formatOwnMoment(complaint.createdAt)}</Fact>
      {complaint.status === 'CLOSED' && <Fact label="Handled by">{complaint.handlerName ?? 'An account that no longer exists'}</Fact>}
    </dl>
  );
}

function Handler({ complaint, onChange }: CaseProps) {
  const { me } = useAuth();
  const [chosen, setChosen] = useState(complaint.handlerUserId ?? '');
  const team = useQuery({ queryKey: ['platform-complaint-handlers'], queryFn: platformApi.complaintHandlers });
  const change = useMutation({
    mutationFn: (userId: string | null) => platformApi.changeComplaintHandler(complaint.id, userId),
    onSuccess: onChange,
  });
  // Someone who has left the team can still be on the case
  const people = team.data ?? [];
  const isGone = complaint.handlerUserId && team.data && !people.some((person) => person.userId === complaint.handlerUserId);

  return (
    <Section title="Who handles this">
      <div className="space-y-4 border border-line bg-paper p-5">
        <form
          onSubmit={(event) => { event.preventDefault(); change.mutate(chosen || null); }}
          className="flex flex-wrap items-end gap-4"
        >
          <div className="w-full sm:w-72">
            <SelectField label="Handled by" value={chosen} disabled={change.isPending || !team.data} onChange={(event) => setChosen(event.target.value)}>
              <option value="">Nobody yet</option>
              {isGone && <option value={complaint.handlerUserId!}>{complaint.handlerName ?? 'Someone who left the team'}</option>}
              {people.map((person) => <option key={person.userId} value={person.userId}>{person.fullName}{person.userId === me?.id && ' (you)'}</option>)}
            </SelectField>
          </div>
          <Button type="submit" variant="outline" disabled={change.isPending || chosen === (complaint.handlerUserId ?? '')}>Save</Button>
          {me && complaint.handlerUserId !== me.id && (
            <Button disabled={change.isPending} onClick={() => change.mutate(me.id)}>Take this case</Button>
          )}
        </form>
        <p className="text-sm text-ash">A colleague you choose gets an email.</p>
        {team.isError && <Notice>{userMessage(team.error, 'We could not load the team.')}</Notice>}
        {change.isError && <Notice>{userMessage(change.error, 'We could not change who handles this.')}</Notice>}
      </div>
    </Section>
  );
}

function CloseCase({ complaint, onChange }: CaseProps) {
  const [outcome, setOutcome] = useState<ComplaintOutcome | ''>('');
  const [reason, setReason] = useState('');
  const salonHasTime = complaint.status === 'WAITING_FOR_SALON';
  const close = useMutation({
    mutationFn: (chosen: ComplaintOutcome) => platformApi.closeComplaint(complaint.id, chosen, reason.trim()),
    onSuccess: onChange,
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (outcome && reason.trim() && window.confirm('Close this complaint? The customer and the salon get an email, and it can\'t be opened again.')) close.mutate(outcome);
  };

  return (
    <Section title="Close this complaint">
      <form onSubmit={submit} className="space-y-5 border border-line bg-paper p-5">
        <SelectField
          label="Outcome"
          required
          value={outcome}
          disabled={close.isPending}
          hint={salonHasTime ? 'You can decide for the customer once the salon has answered or its time is over.' : 'Glamora handles no money. If the customer should get money back, the salon pays it.'}
          onChange={(event) => setOutcome(event.target.value as ComplaintOutcome | '')}
        >
          <option value="">Choose one</option>
          {(Object.keys(OUTCOME_LABELS) as ComplaintOutcome[]).map((item) => (
            <option key={item} value={item} disabled={item === 'FOR_CUSTOMER' && salonHasTime}>{OUTCOME_LABELS[item]}</option>
          ))}
        </SelectField>
        <TextAreaField
          label="Reason"
          hint="The customer and the salon both read this. Leave out what one of them told only you."
          maxLength={1000}
          required
          value={reason}
          disabled={close.isPending}
          onChange={(event) => setReason(event.target.value)}
        />
        {close.isError && <Notice>{userMessage(close.error, 'We could not close this complaint.')}</Notice>}
        <Button type="submit" disabled={!outcome || !reason.trim() || close.isPending}>{close.isPending ? 'Closing…' : 'Close complaint'}</Button>
      </form>
    </Section>
  );
}
