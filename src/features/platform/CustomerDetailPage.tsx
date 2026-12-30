import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { platformApi } from '@/api/platform.api';
import { userMessage } from '@/api/errors';
import type { BookingStatus, CustomerDetails } from '@/api/types';
import Button from '@/components/ui/Button';
import { Notice, TextAreaField } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import { useAuth } from '@/features/auth/AuthProvider';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { statusLabel } from '@/lib/bookingStatus';
import { salonRoleLabel, teamRole } from '@/lib/identity';
import { BackLink, countOf, Fact, formatCount, formatOwnDate, formatOwnMoment, Section, Tag } from './parts';

export default function CustomerDetailPage() {
  const { customerId = '' } = useParams();
  const query = useQuery({ queryKey: ['platform-customer', customerId], queryFn: () => platformApi.getCustomer(customerId), staleTime: 0 });
  const customer = query.data;
  const canBlock = teamRole(useAuth().me) === 'PLATFORM_ADMIN';
  useDocumentTitle(customer?.fullName ?? 'Customer');

  return (
    <div className="max-w-4xl space-y-8">
      <BackLink to="/platform/customers">All customers</BackLink>
      {query.isLoading && <Spinner label="Loading the customer" />}
      {query.isError && <Notice>{userMessage(query.error, 'We could not load this customer.')}</Notice>}
      {customer && (
        <>
          <header>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="break-words font-display text-4xl">{customer.fullName}</h1>
              {customer.blocked && <Tag strong>Blocked</Tag>}
            </div>
            <p className="mt-2 text-ash">Joined {formatOwnDate(customer.joinedAt)}.</p>
          </header>
          <Contact key={customer.id} customer={customer} />
          <Bookings customer={customer} />
          {customer.teams.length > 0 && <Teams customer={customer} />}
          {canBlock && <Access key={`${customer.id}-${customer.blocked}`} customer={customer} />}
          {customer.history.length > 0 && <History customer={customer} />}
        </>
      )}
    </div>
  );
}

function Contact({ customer }: { customer: CustomerDetails }) {
  const reveal = useMutation({ mutationFn: () => platformApi.revealContactDetails(customer.id), gcTime: 0 });
  return (
    <Section title="Contact details">
      <div className="space-y-4 border border-line bg-paper p-5 text-sm">
        <dl className="grid gap-4 sm:grid-cols-2">
          <Fact label="Email">
            {reveal.data?.email ?? customer.maskedEmail}
            <span className="block text-ash">{customer.emailVerified ? 'Confirmed' : 'Not confirmed yet'}</span>
          </Fact>
          <Fact label="Phone number">{(reveal.data ? reveal.data.phone : customer.maskedPhone) ?? 'None'}</Fact>
        </dl>
        {!reveal.data && (
          <div className="flex flex-wrap items-center gap-4">
            <Button variant="outline" disabled={reveal.isPending} onClick={() => reveal.mutate()}>
              {reveal.isPending ? 'Loading…' : 'Show contact details'}
            </Button>
            <p className="text-ash">The activity log keeps a record that you looked.</p>
          </div>
        )}
        {reveal.isError && <Notice>{userMessage(reveal.error, 'We could not show the contact details.')}</Notice>}
      </div>
    </Section>
  );
}

function Bookings({ customer }: { customer: CustomerDetails }) {
  const counts = Object.entries(customer.bookings) as [BookingStatus, number][];
  return (
    <Section title="Bookings">
      {counts.length === 0 ? <Notice tone="info">This customer has not booked anything yet.</Notice> : (
        <div className="space-y-4 border border-line bg-paper p-5 text-sm">
          <p>{customer.upcomingBookings === 0 ? 'No visits still to come.' : `${countOf(customer.upcomingBookings, 'visit')} still to come.`}</p>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {counts.map(([status, count]) => <Fact key={status} label={statusLabel(status)}>{formatCount(count)}</Fact>)}
          </dl>
        </div>
      )}
    </Section>
  );
}

function Teams({ customer }: { customer: CustomerDetails }) {
  return (
    <Section title="Works at">
      <ul className="divide-y divide-line border border-line bg-paper text-sm">
        {customer.teams.map((team) => (
          <li key={team.salonBusinessId} className="flex flex-wrap justify-between gap-3 p-4">
            <Link to={`/platform/salons/${team.salonBusinessId}`} className="link-underline font-medium">{team.salonName ?? 'A salon'}</Link>
            <span className="text-ash">{salonRoleLabel(team.role)}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** Block or unblock. */
function Access({ customer }: { customer: CustomerDetails }) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState('');
  const [cancelVisits, setCancelVisits] = useState(false);
  const [open, setOpen] = useState(false);
  const change = useMutation({
    mutationFn: () => (customer.blocked
      ? platformApi.unblock(customer.id, reason.trim())
      : platformApi.block(customer.id, reason.trim(), cancelVisits)),
    onSettled: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: ['platform-customer', customer.id] }),
      queryClient.invalidateQueries({ queryKey: ['platform-customers'] }),
      queryClient.invalidateQueries({ queryKey: ['platform-overview'] }),
    ]),
  });
  const verb = customer.blocked ? 'Unblock' : 'Block';
  const visits = customer.upcomingBookings;

  return (
    <Section title="Access">
      {!open ? <Button variant="outline" onClick={() => setOpen(true)}>{verb} this account</Button> : (
        <form
          className="space-y-4 border border-ink bg-paper p-5"
          onSubmit={(event) => { event.preventDefault(); if (reason.trim()) change.mutate(); }}
        >
          <h3 className="font-display text-xl">{verb} {customer.fullName}?</h3>
          {customer.blocked
            ? <p className="text-sm">They can sign in and book again, and get an email about it. Your reason is not in it.</p>
            : (
              <ul className="list-disc space-y-1 pl-5 text-sm">
                <li>They can't sign in any more. If they are signed in now, that can take up to 15 minutes to end.</li>
                {customer.teams.length > 0 && (
                  <li>They also lose access to {customer.teams.map((team) => team.salonName ?? 'a salon').join(', ')}, where they work.</li>
                )}
                <li>They get an email about it. Your reason is not in it.</li>
              </ul>
            )}
          {!customer.blocked && visits > 0 && (
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" className="mt-1" checked={cancelVisits} onChange={(event) => setCancelVisits(event.target.checked)} />
              <span>
                Also cancel {countOf(visits, 'visit')} still to come
                <span className="block text-ash">
                  {cancelVisits
                    ? 'The salons get an email for each visit, and the times are free again.'
                    : `If not, ${visits === 1 ? 'the visit stays' : 'the visits stay'} in place and only the salon can cancel.`}
                </span>
              </span>
            </label>
          )}
          <TextAreaField label="Reason" hint="Only Glamora sees this." maxLength={500} required value={reason} onChange={(event) => setReason(event.target.value)} />
          {change.isError && <Notice>{userMessage(change.error, 'We could not change this account.')}</Notice>}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={!reason.trim() || change.isPending}>{change.isPending ? 'Saving…' : `${verb} account`}</Button>
            <Button variant="outline" disabled={change.isPending} onClick={() => setOpen(false)}>Go back</Button>
          </div>
        </form>
      )}
    </Section>
  );
}

function History({ customer }: { customer: CustomerDetails }) {
  return (
    <Section title="History">
      <ol className="divide-y divide-line border border-line bg-paper text-sm">
        {customer.history.map((change) => (
          <li key={change.changedAt} className="p-4">
            <p className="font-medium">{change.blocked ? 'Blocked' : 'Unblocked'}</p>
            <p className="text-ash">{formatOwnMoment(change.changedAt)} · {change.changedByName ?? 'an account that no longer exists'}</p>
            {change.reason && <p className="mt-2 whitespace-pre-line border-l-2 border-line pl-3">{change.reason}</p>}
          </li>
        ))}
      </ol>
    </Section>
  );
}
