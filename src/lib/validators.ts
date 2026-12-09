import { isValidPhone } from '@/lib/phone';

export const MAX_NOTE_WORDS = 50;

export const countWords = (value: string): number => {
  const trimmed = value.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
};

export const isValidEmail = (value: string): boolean => !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

interface Details { name: string; phone: string; email: string; notes?: string }

export type DetailField = 'name' | 'phone' | 'email' | 'notes';

export function validateDetails({ name, phone, email, notes = '' }: Details): Partial<Record<DetailField, string>> {
  const errors: Partial<Record<DetailField, string>> = {};
  if (!name.trim()) errors.name = 'Enter your name.';
  if (!isValidPhone(phone)) errors.phone = 'Enter a mobile number like 077 123 4567.';
  if (!isValidEmail(email)) errors.email = 'Enter a valid email address or leave it blank.';
  if (countWords(notes) > MAX_NOTE_WORDS) {
    errors.notes = `Keep additional notes within ${MAX_NOTE_WORDS} words.`;
  }
  return errors;
}
