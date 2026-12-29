import { isValidPhone } from '@/lib/phone';

export const MAX_NOTE_WORDS = 50;

export const countWords = (value: string): number => {
  const trimmed = value.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
};

interface Details { name: string; phone: string; notes?: string }

export type DetailField = 'name' | 'phone' | 'notes';

export function validateDetails({ name, phone, notes = '' }: Details): Partial<Record<DetailField, string>> {
  const errors: Partial<Record<DetailField, string>> = {};
  if (!name.trim()) errors.name = 'Enter your name.';
  if (!isValidPhone(phone)) errors.phone = 'Enter a mobile number like 077 123 4567.';
  if (countWords(notes) > MAX_NOTE_WORDS) {
    errors.notes = `Keep additional notes within ${MAX_NOTE_WORDS} words.`;
  }
  return errors;
}
