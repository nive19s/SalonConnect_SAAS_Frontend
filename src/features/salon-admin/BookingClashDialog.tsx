import { useEffect, useId, useRef, useState } from 'react';
import type { AffectedBooking, BookingProblem, BookingRecord } from '@/api/types';
import Button from '@/components/ui/Button';
import { Notice, TextField } from '@/components/ui/Form';
import { formatBookingDate, formatSlotTime } from '@/lib/format';
import MoveBookingForm from './MoveBookingForm';
import type { BookingClash } from './useBookingClash';

type Choice = 'keep' | 'cancel' | 'move';

const when = (booking: BookingRecord) =>
  `${formatBookingDate(booking.startsAt, booking.branchTimezone)}, ${formatSlotTime(booking.startsAt, booking.branchTimezone)}`;

/** Only what helps to decide: someone who can't do the service at all is also outside their hours. */
function reasons({ booking, problems }: AffectedBooking): string[] {
  const has = (problem: BookingProblem) => problems.includes(problem);
  if (has('SERVICE_NOT_OFFERED')) return [`${booking.serviceName} will no longer be offered here.`];
  return [
    has('STAFF_NOT_ELIGIBLE') && `${booking.staffName} will no longer do ${booking.serviceName} here.`,
    has('OUTSIDE_WORKING_HOURS') && !has('STAFF_NOT_ELIGIBLE') && `${booking.staffName} won't be working then.`,
    has('STAFF_TIME_OFF') && `${booking.staffName} will be off then.`,
    has('BRANCH_CLOSED') && `${booking.branchName} won't be open then.`,
  ].filter((reason): reason is string => !!reason);
}

const canMove = ({ booking, problems }: AffectedBooking) =>
  (booking.status === 'CONFIRMED' || booking.status === 'PENDING') && !problems.includes('SERVICE_NOT_OFFERED');

export default function BookingClashDialog({ salonId, clash }: { salonId: string; clash: BookingClash }) {
  const { affected, saving, decide, abandon } = clash;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [moved, setMoved] = useState<Record<string, BookingRecord>>({});
  const [reason, setReason] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    titleRef.current?.focus();
    return () => dialog?.close(); // gives the focus back
  }, []);

  // A moved booking that is listed at its new time doesn't fit there either.
  const movedAway = ({ booking }: AffectedBooking) => {
    const to = moved[booking.id];
    return to && (to.startsAt !== booking.startsAt || to.staffUserId !== booking.staffUserId) ? to : undefined;
  };
  const open = affected.filter((item) => !movedAway(item));
  const withChoice = (choice: Choice) => open.filter((item) => choices[item.booking.id] === choice).map((item) => item.booking.id);
  const keep = withChoice('keep');
  const cancel = withChoice('cancel');
  const undecided = open.length - keep.length - cancel.length;

  const chooseAll = (choice: Choice) =>
    setChoices(Object.fromEntries(open.map(({ booking }) => [booking.id, choice])));

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (undecided > 0 || saving) return;
    decide({ keep, cancel, ...(cancel.length > 0 ? { cancelReason: reason.trim() } : {}) });
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => { if (saving) event.preventDefault(); }}
      onClose={() => { if (!dialogRef.current?.open) abandon(); }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(44rem,calc(100vw-2rem))] overflow-y-auto border border-line bg-paper p-0 text-ink"
    >
      <div className="space-y-5 p-5 md:p-8">
        <header>
          <p className="text-sm text-ash">{clash.change}</p>
          <h2 ref={titleRef} id={titleId} tabIndex={-1} className="mt-1 font-display text-3xl leading-tight outline-none">
            {affected.length === 1 ? '1 booking no longer fits' : `${affected.length} bookings no longer fit`}
          </h2>
          <p className="mt-2 text-sm text-ash">
            Nothing is saved yet. Choose what happens to {affected.length === 1 ? 'it' : 'each one'}, then save.
          </p>
        </header>

        {clash.message && <Notice>{clash.message}</Notice>}

        {open.length > 1 && (
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="outline" disabled={saving} onClick={() => chooseAll('keep')}>Keep all</Button>
            <Button variant="outline" disabled={saving} onClick={() => chooseAll('cancel')}>Cancel all</Button>
          </div>
        )}

        <ul className="divide-y divide-line border-y border-line">
          {affected.map((item) => (
            <ClashRow
              key={item.booking.id}
              salonId={salonId}
              item={item}
              movedTo={movedAway(item)}
              movedInVain={!!moved[item.booking.id] && !movedAway(item)}
              choice={choices[item.booking.id]}
              disabled={saving}
              onChoose={(choice) => setChoices((current) => ({ ...current, [item.booking.id]: choice }))}
              onMoved={(booking) => {
                setMoved((current) => ({ ...current, [booking.id]: booking }));
                setChoices(({ [booking.id]: _done, ...others }) => others);
              }}
            />
          ))}
        </ul>

        <form onSubmit={submit} className="space-y-5">
          {cancel.length > 0 && (
            <TextField
              label="Why are you cancelling?"
              name="cancelReason"
              required
              pattern=".*\S.*"
              maxLength={500}
              disabled={saving}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              hint={cancel.length === 1 ? 'The customer sees this.' : 'All these customers see this.'}
            />
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={undecided > 0 || saving}>{saving ? 'Saving…' : 'Save'}</Button>
            <Button variant="outline" disabled={saving} onClick={() => dialogRef.current?.close()}>Go back without saving</Button>
            {undecided > 0 && (
              <p className="text-sm text-ash">{undecided === 1 ? '1 booking still needs' : `${undecided} bookings still need`} a decision.</p>
            )}
          </div>
        </form>
      </div>
    </dialog>
  );
}

function ClashRow({ salonId, item, movedTo, movedInVain, choice, disabled, onChoose, onMoved }: {
  salonId: string;
  item: AffectedBooking;
  movedTo?: BookingRecord;
  movedInVain: boolean;
  choice?: Choice;
  disabled: boolean;
  onChoose: (choice: Choice) => void;
  onMoved: (booking: BookingRecord) => void;
}) {
  const { booking } = item;
  const options: { value: Choice; label: string }[] = [
    { value: 'keep', label: 'Keep as booked' },
    ...(canMove(item) ? [{ value: 'move' as const, label: 'Move' }] : []),
    { value: 'cancel', label: 'Cancel' },
  ];

  return (
    <li className="space-y-3 py-4">
      <div>
        <p className="font-medium">{when(booking)}</p>
        <p className="break-words text-sm">
          {booking.serviceName} for {booking.customerName} with {booking.staffName} ({booking.reference})
        </p>
        {!movedTo && <p className="text-sm text-ash">{reasons(item).join(' ')}</p>}
        {movedInVain && <p className="text-sm font-medium">You moved it here, but it doesn&apos;t fit here either.</p>}
        {movedTo && <p role="status" className="text-sm font-medium">Moved to {when(movedTo)} with {movedTo.staffName}.</p>}
        {!item.reachableByEmail && (movedTo || choice === 'cancel') && (
          <p className="text-sm font-medium">No email address: call {booking.customerPhone} to tell them.</p>
        )}
      </div>
      {!movedTo && (
        <fieldset disabled={disabled} className="flex flex-wrap gap-x-6">
          <legend className="sr-only">{booking.customerName}, {when(booking)}</legend>
          {options.map(({ value, label }) => (
            <label key={value} className="flex min-h-11 items-center gap-2 text-sm">
              <input type="radio" name={`decision-${booking.id}`} checked={choice === value} onChange={() => onChoose(value)} />
              {label}
            </label>
          ))}
        </fieldset>
      )}
      {!movedTo && choice === 'move' && (
        <MoveBookingForm
          salonId={salonId}
          booking={booking}
          without={item.problems.includes('STAFF_NOT_ELIGIBLE') ? booking.staffUserId : undefined}
          // Someone else at the same time is usually what the customer minds least, unless the branch is what closes
          suggestOther={!item.problems.includes('BRANCH_CLOSED')}
          disabled={disabled}
          hint="Your change isn't saved yet, so times it takes away are still shown."
          onMoved={onMoved}
        />
      )}
    </li>
  );
}
