import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingsApi } from '@/api/bookings.api';
import { userMessage } from '@/api/errors';
import type { BookingPolicy } from '@/api/types';
import Button from '@/components/ui/Button';
import { Notice, SelectField } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import { formatLead } from '@/lib/bookingRules';

const ANSWER_CHOICES = [30, 60, 120, 240, 480, 720, 1440, 2880, 4320, 10080];
const CUTOFF_CHOICES = [0, 60, 120, 240, 720, 1440, 2880, 4320, 10080];

/** Keeps a value that was saved some other way selectable. */
const withCurrent = (choices: number[], current: number) =>
  [...new Set([...choices, current])].sort((a, b) => a - b);

type Rules = Pick<BookingPolicy, 'confirmationMode' | 'answerWithinMinutes' | 'changeCutoffMinutes'>;

/** How bookings at a branch are confirmed, and until when customers can change them (J11). */
export default function BookingRulesPanel({ salonId, branchId, branchLabel }: {
  salonId: string;
  branchId: string;
  branchLabel: string;
}) {
  const queryClient = useQueryClient();
  const queryKey = ['booking-policy', salonId, branchId];
  const query = useQuery({ queryKey, queryFn: () => bookingsApi.getPolicy(salonId, branchId) });
  const [draft, setDraft] = useState<Partial<Rules>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const save = useMutation({
    mutationFn: (body: Rules & { version: number | null }) => bookingsApi.savePolicy(salonId, branchId, body),
    onSuccess: (policy) => {
      queryClient.setQueryData(queryKey, policy);
      void queryClient.invalidateQueries({ queryKey: ['marketplace'] });
      setDraft({});
      setSaved(true);
    },
    onError: (failure) => {
      setError(userMessage(failure, 'We could not save the booking rules.'));
      void queryClient.invalidateQueries({ queryKey });
    },
  });

  if (query.isLoading) return <Spinner label="Loading booking rules" />;
  if (!query.data) return <Notice>We could not load the booking rules. Please try again.</Notice>;

  const rules: Rules = { ...query.data, ...draft };
  const changed = (Object.keys(draft) as (keyof Rules)[]).some((key) => draft[key] !== query.data[key]);
  const change = (patch: Partial<Rules>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setError(null);
    setSaved(false);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    save.mutate({
      confirmationMode: rules.confirmationMode,
      answerWithinMinutes: rules.answerWithinMinutes,
      changeCutoffMinutes: rules.changeCutoffMinutes,
      version: query.data.version,
    });
  };

  const mode = (value: Rules['confirmationMode'], title: string, text: string) => (
    <label className="flex cursor-pointer items-start gap-3 border border-line p-4 has-[:checked]:border-ink">
      <input
        type="radio"
        name="confirmationMode"
        value={value}
        checked={rules.confirmationMode === value}
        onChange={() => change({ confirmationMode: value })}
        className="mt-1 size-4 accent-ink"
      />
      <span>
        <span className="block font-medium">{title}</span>
        <span className="mt-1 block text-sm text-ash">{text}</span>
      </span>
    </label>
  );

  return (
    <section aria-labelledby="booking-rules-heading" className="bg-paper p-5">
      <h2 id="booking-rules-heading" className="font-display text-2xl">Booking rules — {branchLabel}</h2>
      <p className="mt-1 text-sm text-ash">
        Customers see these rules before they book. A change applies to bookings made from now on.
      </p>
      <form onSubmit={submit} className="mt-5 max-w-xl">
        <fieldset disabled={save.isPending} className="space-y-6">
          <fieldset className="space-y-3">
            <legend className="mb-3 text-sm font-medium">How are online bookings confirmed?</legend>
            {mode('AUTOMATIC', 'Automatically', 'A free time is booked as soon as the customer picks it.')}
            {mode('MANUAL', 'By hand', 'You confirm or reject each request. The time is held until you answer.')}
          </fieldset>

          {rules.confirmationMode === 'MANUAL' && (
            <SelectField
              label="How long can a request wait for your answer?"
              hint="After that, or when the visit would start, the request ends and the time is free again. Allow for the hours you are closed."
              value={rules.answerWithinMinutes}
              onChange={(event) => change({ answerWithinMinutes: Number(event.target.value) })}
            >
              {withCurrent(ANSWER_CHOICES, query.data.answerWithinMinutes).map((minutes) => (
                <option key={minutes} value={minutes}>{formatLead(minutes)}</option>
              ))}
            </SelectField>
          )}

          <SelectField
            label="Until when can customers cancel or move online?"
            hint="After that they have to contact you. You can always cancel or move a booking yourself."
            value={rules.changeCutoffMinutes}
            onChange={(event) => change({ changeCutoffMinutes: Number(event.target.value) })}
          >
            {withCurrent(CUTOFF_CHOICES, query.data.changeCutoffMinutes).map((minutes) => (
              <option key={minutes} value={minutes}>
                {minutes === 0 ? 'Until the visit starts' : `Until ${formatLead(minutes)} before`}
              </option>
            ))}
          </SelectField>

          {error && <Notice>{error}</Notice>}
          {saved && <Notice tone="info">Booking rules for {branchLabel} were saved.</Notice>}
          <Button type="submit" disabled={!changed || save.isPending}>
            {save.isPending ? 'Saving…' : 'Save booking rules'}
          </Button>
        </fieldset>
      </form>
    </section>
  );
}
