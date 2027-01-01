import { useId, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { userMessage } from '@/api/errors';
import Button from '@/components/ui/Button';
import { Notice, TextAreaField } from '@/components/ui/Form';
import { useIdempotencyKey } from '@/hooks/useIdempotencyKey';

interface Props<Reader extends string, Result> {
  label: string;
  hint?: string;
  readers: { value: Reader; label: string }[];
  send: (text: string, reader: Reader, idempotencyKey: string) => Promise<Result>;
  onSent: (result: Result) => void;
}

/** A message in a case. Who can read it has to be chosen each time, so nobody shares something by accident. */
export default function MessageForm<Reader extends string, Result>({ label, hint, readers, send, onSent }: Props<Reader, Result>) {
  const groupName = useId();
  const [text, setText] = useState('');
  const [reader, setReader] = useState<Reader | null>(null);
  const { keyFor, done } = useIdempotencyKey();
  const message = text.trim();

  const write = useMutation({
    mutationFn: (to: Reader) => send(message, to, keyFor([message, to])),
    onSuccess: (result) => {
      done();
      setText('');
      setReader(null);
      onSent(result);
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (message && reader) write.mutate(reader);
  };

  return (
    <form onSubmit={submit} className="space-y-4 border border-line bg-paper p-5">
      <TextAreaField label={label} hint={hint} maxLength={2000} required value={text} disabled={write.isPending} onChange={(event) => setText(event.target.value)} />
      <fieldset disabled={write.isPending}>
        <legend className="text-sm font-medium">Who can read this?</legend>
        <div className="mt-1 flex flex-wrap gap-x-6">
          {readers.map((option) => (
            <label key={option.value} className="flex min-h-11 items-center gap-2 text-sm">
              <input type="radio" name={groupName} required checked={reader === option.value} onChange={() => setReader(option.value)} />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>
      {write.isError && <Notice>{userMessage(write.error, 'We could not send your message.')}</Notice>}
      <Button type="submit" disabled={!message || !reader || write.isPending}>{write.isPending ? 'Sending…' : 'Send'}</Button>
    </form>
  );
}
