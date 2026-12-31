import type { ReactNode } from 'react';
import type { Complaint, ComplaintEntry, ComplaintSide, ComplaintStatus, PlatformComplaint, PlatformComplaintEntry } from '@/api/types';
import { Notice } from '@/components/ui/Form';
import { cn } from '@/lib/cn';
import { complaintStatusLabel, isTheirTurn, OUTCOME_LABELS } from './labels';
import PrivatePhotos from './PrivatePhotos';

type AnyComplaint = Complaint | PlatformComplaint;

export function StatusTag({ status, reader }: { status: ComplaintStatus; reader: ComplaintSide }) {
  return (
    <span className={cn('inline-block whitespace-nowrap border px-2 py-0.5 text-xs', isTheirTurn(status, reader) ? 'border-ink bg-ink text-paper' : 'border-line text-ash')}>
      {complaintStatusLabel(status, reader)}
    </span>
  );
}

export function CaseSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="font-display text-2xl">{title}</h2>
      {children}
    </section>
  );
}

/** How the case ended, and why. */
export function Outcome({ complaint }: { complaint: AnyComplaint }) {
  if (!complaint.outcome) return null;
  return (
    <div className="border border-ink bg-paper p-5">
      <p className="text-sm text-ash">Outcome</p>
      <p className="font-display text-2xl">{OUTCOME_LABELS[complaint.outcome]}</p>
      <p className="mt-3 whitespace-pre-line break-words">{complaint.closingReason}</p>
    </div>
  );
}

/** What the customer reported. */
export function Report({ complaint, reason, photoPath, children }: {
  complaint: AnyComplaint;
  reason: string;
  photoPath: (photoId: string) => string;
  children?: ReactNode;
}) {
  return (
    <CaseSection title="What happened">
      <div className="space-y-4 border border-line bg-paper p-5">
        <p className="font-medium">{reason}</p>
        <p className="whitespace-pre-line break-words">{complaint.description}</p>
        <PrivatePhotos photos={complaint.photos} pathOf={photoPath} />
        {children}
      </div>
    </CaseSection>
  );
}

interface HistoryProps {
  complaint: AnyComplaint;
  reader: ComplaintSide;
  /** Writes a moment in the time zone this reader expects. */
  when: (instant: string) => string;
}

/** Everything written and decided, oldest first. */
export function History({ complaint, reader, when }: HistoryProps) {
  return (
    <CaseSection title={reader === 'GLAMORA' ? 'Messages and decisions' : 'Messages'}>
      {complaint.history.length === 0 ? <Notice tone="info">No messages yet.</Notice> : (
        <ol className="divide-y divide-line border border-line bg-paper text-sm">
          {complaint.history.map((entry) => (
            <li key={entry.id} className="space-y-2 p-4">
              <p className="flex flex-wrap items-baseline justify-between gap-x-4">
                <span className="font-medium">{titleOf(entry, reader, complaint)}</span>
                <time dateTime={entry.at} className="text-ash">{when(entry.at)}</time>
              </p>
              {entry.kind === 'MESSAGE' && whoElse(entry, reader) && <p className="text-xs text-ash">{whoElse(entry, reader)}</p>}
              {entry.text && <p className="whitespace-pre-line break-words">{entry.text}</p>}
            </li>
          ))}
        </ol>
      )}
    </CaseSection>
  );
}

const SIDE_NAMES: Record<ComplaintSide, string> = { CUSTOMER: 'customer', SALON: 'salon', GLAMORA: 'Glamora' };

function titleOf(entry: ComplaintEntry | PlatformComplaintEntry, reader: ComplaintSide, complaint: AnyComplaint): string {
  const colleague = entry.authorName ?? 'An account that no longer exists';
  switch (entry.kind) {
    case 'NO_ANSWER':
      return reader === 'SALON' ? 'You didn\'t answer in time, so Glamora looks into it' : 'The salon didn\'t answer in time, so Glamora looks into it';
    case 'CLOSED':
      return reader === 'GLAMORA' ? `${colleague} closed this case` : 'Glamora closed this case';
    case 'HANDLER': {
      const handler = 'handlerName' in entry ? entry.handlerName : null;
      if (!handler) return `${colleague} gave this case back to the team`;
      return handler === entry.authorName ? `${colleague} took this case` : `${colleague} gave this case to ${handler}`;
    }
    case 'MESSAGE':
      if (!entry.from) return 'Glamora';
      if (reader === 'GLAMORA') return `${colleague} (${SIDE_NAMES[entry.from]})`;
      if (entry.from === 'CUSTOMER') return reader === 'CUSTOMER' ? 'You' : complaint.customerName;
      if (entry.from === 'SALON') return reader === 'SALON' ? entry.authorName ?? 'Your salon' : complaint.salonName;
      return 'Glamora';
  }
}

/** Says so when the other side can't read a message. */
function whoElse({ from, readers }: ComplaintEntry, reader: ComplaintSide): string | null {
  if (readers === 'BOTH') return null;
  if (reader !== 'GLAMORA') return from === 'GLAMORA' ? 'Only you and Glamora can read this' : 'Only Glamora can read this';
  if (from !== 'GLAMORA') return 'Written only to Glamora';
  return readers === 'CUSTOMER' ? 'Written only to the customer' : 'Written only to the salon';
}
