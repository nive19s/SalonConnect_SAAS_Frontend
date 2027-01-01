import type { ComplaintOutcome, ComplaintReason, ComplaintSide, ComplaintStatus } from '@/api/types';

export const REASON_LABELS: Record<ComplaintReason, string> = {
  RESULT: 'I am not happy with the result',
  HYGIENE: 'It was not clean or not safe',
  BEHAVIOUR: 'How I was treated',
  PRICE: 'The price was not what we agreed',
  TIME: 'I had to wait, or there was no visit',
  OTHER: 'Something else',
};

/** For the salon and Glamora, who read about someone else. */
export const REASON_NAMES: Record<ComplaintReason, string> = {
  RESULT: 'The result',
  HYGIENE: 'Cleanliness or safety',
  BEHAVIOUR: 'How they were treated',
  PRICE: 'The price',
  TIME: 'Waiting, or no visit',
  OTHER: 'Something else',
};

/** The emails use the same words: see ComplaintNotificationListener in the API. */
export const OUTCOME_LABELS: Record<ComplaintOutcome, string> = {
  SOLVED_WITH_SALON: 'Solved between the customer and the salon',
  FOR_CUSTOMER: 'Decided for the customer',
  FOR_SALON: 'Decided for the salon',
  NOT_CLEAR: 'We could not find out what happened',
  WITHDRAWN: 'Taken back by the customer',
};

export const COMPLAINT_STATUSES: ComplaintStatus[] = ['WAITING_FOR_SALON', 'WITH_SUPPORT', 'CLOSED'];

export function complaintStatusLabel(status: ComplaintStatus, reader: ComplaintSide): string {
  switch (status) {
    case 'WAITING_FOR_SALON': return reader === 'SALON' ? 'Waiting for your answer' : 'Waiting for the salon';
    case 'WITH_SUPPORT': return reader === 'GLAMORA' ? 'Waiting for Glamora' : 'With Glamora';
    case 'CLOSED': return 'Closed';
  }
}

/** Is it this reader's turn to do something? */
export const isTheirTurn = (status: ComplaintStatus, reader: ComplaintSide): boolean =>
  (status === 'WAITING_FOR_SALON' && reader === 'SALON') || (status === 'WITH_SUPPORT' && reader === 'GLAMORA');
