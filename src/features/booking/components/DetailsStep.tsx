import { useRef, useState, type FormEvent } from 'react';
import { countWords, MAX_NOTE_WORDS, validateDetails, type DetailField } from '@/lib/validators';
import Button from '@/components/ui/Button';
import { TextAreaField, TextField } from '@/components/ui/Form';
import type { BookingDetails } from '@/types/domain';

interface Props {
  details: BookingDetails;
  onChange: (patch: Partial<BookingDetails>) => void;
  onSubmit: () => void;
  submitting: boolean;
  submitLabel?: string;
}

export default function DetailsStep({ details, onChange, onSubmit, submitting, submitLabel = 'Confirm booking' }: Props) {
  const [errors, setErrors] = useState<Partial<Record<DetailField, string>>>({});
  const [touched, setTouched] = useState<Partial<Record<DetailField, boolean>>>({});
  const nameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const notesRef = useRef<HTMLTextAreaElement>(null);

  const validateSingle = (key: DetailField, nextDetails: BookingDetails) => {
    const all = validateDetails(nextDetails);
    setErrors((current) => {
      const next = { ...current };
      if (all[key]) next[key] = all[key];
      else delete next[key];
      return next;
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateDetails(details);
    setErrors(found);
    setTouched({ name: true, phone: true, email: true, notes: true });

    if (found.name) { nameRef.current?.focus(); return; }
    if (found.phone) { phoneRef.current?.focus(); return; }
    if (found.email) { emailRef.current?.focus(); return; }
    if (found.notes) { notesRef.current?.focus(); return; }
    onSubmit();
  };

  const bindValidated = (key: DetailField) => ({
    name: key,
    value: details[key],
    onChange: (e: { target: { value: string } }) => {
      const value = e.target.value;
      const nextDetails = { ...details, [key]: value };
      onChange({ [key]: value });
      if (errors[key] || key === 'notes') {
        const all = validateDetails(nextDetails);
        if (!all[key]) {
          setErrors((current) => {
            const next = { ...current };
            delete next[key];
            return next;
          });
        } else if (key === 'notes' && countWords(value) > MAX_NOTE_WORDS) {
          setErrors((current) => ({ ...current, notes: all.notes }));
        }
      }
    },
    onBlur: () => {
      if (!details[key].trim() && !touched[key]) return;
      setTouched((current) => ({ ...current, [key]: true }));
      validateSingle(key, details);
    },
  });

  const noteWords = countWords(details.notes);

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-8">
      <TextField
        ref={nameRef}
        label="Full name"
        autoComplete="name"
        enterKeyHint="next"
        required
        error={errors.name}
        {...bindValidated('name')}
      />
      <TextField
        ref={phoneRef}
        label="Mobile number"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        enterKeyHint="next"
        placeholder="077 123 4567"
        required
        error={errors.phone}
        {...bindValidated('phone')}
      />
      <TextField
        ref={emailRef}
        label="Email (optional)"
        type="email"
        autoComplete="email"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint="next"
        error={errors.email}
        {...bindValidated('email')}
      />
      <TextAreaField
        ref={notesRef}
        label="Additional note (optional)"
        rows={3}
        placeholder="Allergies, styling preferences, or anything your stylist should know."
        hint={`${noteWords} / ${MAX_NOTE_WORDS} words`}
        error={errors.notes}
        {...bindValidated('notes')}
      />
      <Button type="submit" size="lg" disabled={submitting} className="w-full sm:w-auto">
        {submitting ? 'Booking…' : submitLabel}
      </Button>
    </form>
  );
}
