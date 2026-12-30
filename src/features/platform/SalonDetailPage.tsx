import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiAssetUrl } from '@/api/client';
import { platformApi } from '@/api/platform.api';
import { isApiError, userMessage } from '@/api/errors';
import type { PlatformSalonDetails, SalonBusinessStatus } from '@/api/types';
import Button from '@/components/ui/Button';
import { Notice, TextAreaField } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import { useAuth } from '@/features/auth/AuthProvider';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { teamRole } from '@/lib/identity';
import { salonStatusLabel } from '@/lib/salonStatus';
import { BackLink, Fact, formatOwnDate, formatOwnMoment, Section, Tag } from './parts';
import SuspendSalon from './SuspendSalon';

export default function SalonDetailPage() {
  const { salonId = '' } = useParams();
  const query = useQuery({ queryKey: ['platform-salon', salonId], queryFn: () => platformApi.getSalon(salonId), staleTime: 0 });
  const salon = query.data;
  const canDecide = teamRole(useAuth().me) === 'PLATFORM_ADMIN';
  // Kept here: the form below starts again when the status changes.
  const [result, setResult] = useState<Result | null>(null);
  useDocumentTitle(salon?.displayName ?? 'Salon');

  return (
    <div className="max-w-4xl space-y-8">
      <BackLink to="/platform/salons">All salons</BackLink>
      {query.isLoading && <Spinner label="Loading the salon" />}
      {query.isError && <Notice>{userMessage(query.error, 'We could not load this salon.')}</Notice>}
      {salon && (
        <>
          <header>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-display text-4xl">{salon.displayName}</h1>
              <Tag strong={salon.status === 'PENDING_APPROVAL'}>{salonStatusLabel(salon.status)}</Tag>
            </div>
            <p className="mt-2 text-ash">
              Registered {formatOwnDate(salon.createdAt)}. In this status since {formatOwnMoment(salon.statusChangedAt)}.
            </p>
          </header>
          <Photos salon={salon} />
          <Details salon={salon} />
          <Branches salon={salon} />
          {/* A new status means a new decision: start it empty */}
          {result && <Notice tone={result.saved ? 'info' : 'error'}>{result.text}</Notice>}
          {canDecide && <Decision key={`${salon.id}-${salon.status}`} salon={salon} onResult={setResult} />}
          <History salon={salon} />
        </>
      )}
    </div>
  );
}

function Photos({ salon }: { salon: PlatformSalonDetails }) {
  const photos = [
    { label: 'Main photo', url: apiAssetUrl(salon.displayImageUrl) },
    { label: 'Cover photo', url: apiAssetUrl(salon.coverImageUrl) },
  ];
  return (
    <Section title="Photos">
      <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
        {photos.map(({ label, url }) => (
          <figure key={label}>
            {url
              ? <img src={url} alt={`${label} of ${salon.displayName}`} className="h-52 w-full bg-paper object-cover" />
              : <div className="grid h-52 place-items-center border border-line bg-paper text-sm text-ash">None added</div>}
            <figcaption className="mt-2 text-xs text-ash">{label}</figcaption>
          </figure>
        ))}
      </div>
    </Section>
  );
}

function Details({ salon }: { salon: PlatformSalonDetails }) {
  return (
    <Section title="Details">
      <div className="space-y-5 border border-line bg-paper p-5 text-sm">
        <p className="whitespace-pre-line text-base">{salon.description || 'No description.'}</p>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Fact label="Legal name">{salon.legalName}</Fact>
          <Fact label="Registered by">
            {salon.owner.fullName ?? 'This account no longer exists'}
            {salon.owner.email && <span className="block text-ash">{salon.owner.email}</span>}
          </Fact>
          <Fact label="Contact email">{salon.contactEmail}</Fact>
          <Fact label="Contact phone">{salon.contactPhone}</Fact>
          <Fact label="Country and currency">{salon.countryCode} · {salon.defaultCurrency}</Fact>
          <Fact label="Page address">/salons/{salon.slug}</Fact>
        </dl>
      </div>
    </Section>
  );
}

function Branches({ salon }: { salon: PlatformSalonDetails }) {
  return (
    <Section title="Branches">
      {salon.branches.length === 0 ? <Notice tone="info">This salon has not added a branch yet.</Notice> : (
        <ul className="divide-y divide-line border border-line bg-paper text-sm">
          {salon.branches.map((branch) => (
            <li key={branch.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
              <div>
                <p className="text-base font-medium">{branch.name}</p>
                <p className="text-ash">
                  {[branch.addressLine1, branch.addressLine2, branch.city, branch.postalCode, branch.countryCode].filter(Boolean).join(', ')}
                </p>
              </div>
              <Tag>{branch.status === 'INACTIVE' ? 'Closed' : branch.published ? 'Published' : 'Not published'}</Tag>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

interface Result {
  saved: boolean;
  text: string;
}

type Action = 'approve' | 'requestChanges' | 'reject' | 'reopen' | 'suspend' | 'reinstate';

const ACTIONS: Record<Action, { button: string; done: string }> = {
  approve: { button: 'Approve', done: 'Approved. The owner gets an email.' },
  requestChanges: { button: 'Request changes', done: 'Sent back to the owner, who gets an email with your reason.' },
  reject: { button: 'Reject', done: 'Rejected. The owner gets an email with your reason.' },
  reopen: { button: 'Reopen', done: 'Reopened. It waits for your decision again, and the owner gets an email with your reason.' },
  suspend: { button: 'Suspend', done: 'Suspended. The owner gets an email with your reason.' },
  reinstate: { button: 'Reinstate', done: 'Reinstated. Customers can find this salon again, and the owner gets an email.' },
};

const POSSIBLE: Record<SalonBusinessStatus, Action[]> = {
  PENDING_APPROVAL: ['approve', 'requestChanges', 'reject'],
  CHANGES_REQUESTED: ['approve', 'reject'],
  ACTIVE: ['suspend'],
  SUSPENDED: ['reinstate'],
  REJECTED: ['reopen'],
  DEACTIVATED: [],
};

function decide({ id, version }: PlatformSalonDetails, action: Action, reason: string) {
  switch (action) {
    case 'approve': return platformApi.approve(id, reason, version);
    case 'requestChanges': return platformApi.requestChanges(id, reason);
    case 'reject': return platformApi.reject(id, reason);
    case 'reopen': return platformApi.reopen(id, reason);
    case 'suspend': return platformApi.suspend(id, reason);
    case 'reinstate': return platformApi.reinstate(id, reason);
  }
}

function Decision({ salon, onResult }: { salon: PlatformSalonDetails; onResult: (result: Result | null) => void }) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState('');
  /** Suspending and rejecting take a second step. */
  const [checking, setChecking] = useState<'suspend' | 'reject' | null>(null);
  const actions = POSSIBLE[salon.status];

  const decision = useMutation({
    mutationFn: (action: Action) => decide(salon, action, reason.trim()),
    onMutate: () => onResult(null),
    onSuccess: (_salon, action) => onResult({ saved: true, text: ACTIONS[action].done }),
    onError: (error) => {
      setChecking(null);
      const outOfDate = isApiError(error)
        && (error.code === 'CONCURRENT_MODIFICATION' || error.code === 'INVALID_STATE_TRANSITION');
      onResult({
        saved: false,
        text: outOfDate
          ? 'This salon was changed while you were looking at it, so nothing was saved. The page now shows the latest details.'
          : userMessage(error, 'We could not save your decision.'),
      });
    },
    // Also after an error: someone else may have decided already, or the owner changed something.
    onSettled: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: ['platform-salon', salon.id] }),
      queryClient.invalidateQueries({ queryKey: ['platform-salons'] }),
      queryClient.invalidateQueries({ queryKey: ['platform-overview'] }),
      queryClient.invalidateQueries({ queryKey: ['marketplace'] }),
    ]),
  });

  if (actions.length === 0) return null;

  return (
    <Section title={actions.includes('reject') ? 'Your decision' : 'Change the status'}>
      <div className="space-y-4 border border-ink bg-paper p-5">
        <TextAreaField
          label="Reason"
          hint={actions.includes('approve') ? 'The owner sees this. You can leave it empty when you approve.' : 'The owner sees this.'}
          maxLength={1000}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
        {checking === 'suspend' && (
          <SuspendSalon
            salon={salon}
            hasReason={!!reason.trim()}
            saving={decision.isPending}
            onConfirm={() => decision.mutate('suspend')}
            onBack={() => setChecking(null)}
          />
        )}
        {checking === 'reject' && (
          <div className="space-y-4 border border-ink p-4">
            <h3 className="font-display text-xl">Reject {salon.displayName}?</h3>
            <p className="text-sm">The owner can't send a rejected salon for review again; only an admin can reopen it. If the owner can still fix it, request changes.</p>
            <div className="flex flex-wrap gap-3">
              <Button disabled={!reason.trim() || decision.isPending} onClick={() => decision.mutate('reject')}>
                {decision.isPending ? 'Saving…' : 'Reject salon'}
              </Button>
              <Button variant="outline" disabled={decision.isPending} onClick={() => setChecking(null)}>Go back</Button>
            </div>
          </div>
        )}
        {!checking && (
          <div className="flex flex-wrap gap-3">
            {actions.map((action) => (
              <Button
                key={action}
                variant={action === 'approve' || action === 'reinstate' || action === 'reopen' ? 'primary' : 'outline'}
                disabled={(action !== 'approve' && !reason.trim()) || decision.isPending}
                onClick={() => (action === 'suspend' || action === 'reject' ? setChecking(action) : decision.mutate(action))}
              >
                {decision.isPending && decision.variables === action ? 'Saving…' : ACTIONS[action].button}
              </Button>
            ))}
          </div>
        )}
      </div>
    </Section>
  );
}

function History({ salon }: { salon: PlatformSalonDetails }) {
  return (
    <Section title="History">
      <ol className="divide-y divide-line border border-line bg-paper text-sm">
        {salon.history.map((change) => (
          <li key={`${change.changedAt}-${change.toStatus}`} className="p-4">
            <p className="font-medium">
              {change.fromStatus ? salonStatusLabel(change.toStatus) : 'Registered'}
            </p>
            <p className="text-ash">{formatOwnMoment(change.changedAt)} · {change.changedByName ?? 'an account that no longer exists'}</p>
            {change.reason && <p className="mt-2 whitespace-pre-line border-l-2 border-line pl-3">{change.reason}</p>}
          </li>
        ))}
      </ol>
    </Section>
  );
}
