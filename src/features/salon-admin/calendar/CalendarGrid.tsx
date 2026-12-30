import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { BookingStatus, CalendarBooking } from '@/api/types';
import { statusLabel } from '@/lib/bookingStatus';
import { cn } from '@/lib/cn';
import {
  canMove, clock, hoursToShow, isFree, minuteOn, whyNot, type Column, type Span, type Visit,
} from './calendarModel';
import { useVisitDrag, type DropTarget } from './useVisitDrag';

interface Props {
  columns: Column[];
  slotMinutes: number;
  timeZone: string;
  now: string;
  /** False hides adding and moving. */
  canChange: boolean;
  /** Where a booking would go, while the move is being confirmed. */
  proposed: DropTarget | null;
  header: (column: Column) => ReactNode;
  onOpen: (item: CalendarBooking) => void;
  onAdd: (column: Column, minute: number) => void;
  onMove: (target: DropTarget) => void;
  /** Dropped where it can't go; it stays where it was. */
  onRefuse: (target: DropTarget, reason: string) => void;
}

const NOT_BOOKABLE: CSSProperties = {
  backgroundColor: '#f5f5f5',
  backgroundImage: 'repeating-linear-gradient(135deg, #e0e0e0 0 1px, transparent 1px 7px)',
};

/** The API leaves out the statuses that are missing here. */
const LOOK: Partial<Record<BookingStatus, string>> = {
  PENDING: 'border border-dashed border-ink bg-paper',
  CONFIRMED: 'border border-l-4 border-ink bg-bone',
  CHECKED_IN: 'border border-l-4 border-ink bg-[#d4d4d4]',
  IN_PROGRESS: 'border border-ink bg-ink text-paper',
  COMPLETED: 'border border-line bg-paper text-ash',
  NO_SHOW: 'border border-line bg-paper text-ash line-through',
};

const statusWords = ({ booking }: CalendarBooking) =>
  (booking.status === 'PENDING' ? 'Needs an answer' : statusLabel(booking.status));

export default function CalendarGrid({
  columns, slotMinutes, timeZone, now, canChange, proposed, header, onOpen, onAdd, onMove, onRefuse,
}: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const bodies = useRef(new Map<string, HTMLDivElement>());
  const [hover, setHover] = useState<{ key: string; minute: number } | null>(null);

  const hours = useMemo(() => hoursToShow(columns), [columns]);
  // High enough to hit one slot, but a day still fits on two screens
  const px = Math.min(2.4, Math.max(1.2, 18 / slotMinutes));
  const top = (minute: number) => (minute - hours.start) * px;
  const box = ({ start, end }: Span): CSSProperties => ({ top: top(start), height: (end - start) * px });
  const nowOn = useCallback((column: Column) => minuteOn(column.day.date, now, timeZone), [now, timeZone]);

  const findTarget = useCallback((visit: Visit, x: number, y: number, grab: number) => {
    const area = scroller.current?.getBoundingClientRect();
    if (!area || x < area.left || x > area.right || y < area.top || y > area.bottom) return null;
    const column = columns.find(({ key }) => {
      const rect = bodies.current.get(key)?.getBoundingClientRect();
      return rect && x >= rect.left && x < rect.right;
    });
    const rect = column && bodies.current.get(column.key)?.getBoundingClientRect();
    if (!column || !rect) return null;
    const slots = Math.round((y - grab - rect.top) / px / slotMinutes);
    const last = Math.floor((hours.end - hours.start - visit.item.booking.durationMinutes) / slotMinutes);
    return { column, start: hours.start + Math.min(Math.max(slots, 0), Math.max(last, 0)) * slotMinutes };
  }, [columns, hours, px, slotMinutes]);

  const drag = useVisitDrag({
    scroller,
    findTarget,
    onDrop: (target) => {
      const { visit, column, start } = target;
      if (start === visit.start && column.visits.some(({ item }) => item.booking.id === visit.item.booking.id)) return;
      const reason = whyNot(column, visit, start, nowOn(column));
      if (reason) onRefuse(target, reason); else onMove(target);
    },
  });
  const ghost = drag.target ?? proposed;

  // Start at the current time, but leave the reader where they are when the calendar refreshes
  const shown = columns.map(({ key }) => key).join();
  useEffect(() => {
    const element = scroller.current;
    const today = columns.find((column) => nowOn(column) >= hours.start && nowOn(column) < hours.end);
    if (element) element.scrollTop = today ? Math.max((nowOn(today) - hours.start) * px - 120, 0) : 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);

  const minuteAt = (element: HTMLElement, y: number) =>
    hours.start + Math.floor((y - element.getBoundingClientRect().top) / px / slotMinutes) * slotMinutes;
  const addable = (column: Column, minute: number) => canChange && isFree(column, minute, nowOn(column));

  return (
    <div
      ref={scroller}
      className="max-h-[calc(100dvh-8rem)] min-h-80 overflow-auto border border-line bg-paper"
      style={drag.dragging ? { cursor: 'grabbing' } : undefined}
    >
      <div
        className="grid w-max min-w-full"
        style={{ gridTemplateColumns: `3.5rem repeat(${columns.length}, minmax(8rem, 1fr))` }}
      >
        <div className="sticky left-0 top-0 z-30 border-b border-line bg-paper" />
        {columns.map((column) => (
          <div key={column.key} className="sticky top-0 z-20 min-w-0 border-b border-l border-line bg-paper px-2 py-2">
            {header(column)}
          </div>
        ))}

        <div className="sticky left-0 z-10 bg-paper" style={{ height: top(hours.end) }} aria-hidden="true">
          {Array.from({ length: (hours.end - hours.start) / 60 }, (_, index) => hours.start + index * 60).map((minute) => (
            <span key={minute} className={cn('absolute right-2 text-xs tabular-nums text-ash', minute !== hours.start && '-translate-y-1/2')} style={{ top: top(minute) }}>
              {clock(minute)}
            </span>
          ))}
        </div>

        {columns.map((column) => {
          const currentMinute = nowOn(column);
          return (
            <div
              key={column.key}
              ref={(element) => { if (element) bodies.current.set(column.key, element); else bodies.current.delete(column.key); }}
              role="group"
              aria-label={`${column.person.name}, ${column.day.date}`}
              className={cn('relative border-l border-line', hover?.key === column.key && !drag.dragging && 'cursor-pointer')}
              style={{ ...NOT_BOOKABLE, height: top(hours.end) }}
              onMouseMove={(event) => {
                const minute = minuteAt(event.currentTarget, event.clientY);
                const free = event.target === event.currentTarget && !drag.isDragging() && addable(column, minute);
                if (!free) setHover(null);
                else if (hover?.key !== column.key || hover.minute !== minute) setHover({ key: column.key, minute });
              }}
              onMouseLeave={() => setHover(null)}
              onClick={(event) => {
                if (event.target !== event.currentTarget || drag.wasDragged()) return;
                const minute = minuteAt(event.currentTarget, event.clientY);
                if (addable(column, minute)) onAdd(column, minute);
              }}
            >
              {column.bookable.map((span) => (
                <div key={span.start} className="pointer-events-none absolute inset-x-0 bg-paper" style={box(span)} />
              ))}
              <div
                className="pointer-events-none absolute inset-0"
                style={{ backgroundImage: `repeating-linear-gradient(to bottom, #e5e5e5 0 1px, transparent 1px ${60 * px}px)` }}
              />
              {column.breaks.map((span) => <Label key={`break-${span.start}`} style={box(span)}>Break</Label>)}
              {column.away.map((span) => (
                <Label key={`${span.why}-${span.start}`} style={{ ...NOT_BOOKABLE, ...box(span) }}>
                  {span.why === 'timeOff' ? 'Time off' : 'At another branch'}
                </Label>
              ))}
              {column.visits.map(({ item, held }) => held && (
                <div key={`gap-${item.booking.id}`} className="pointer-events-none absolute inset-x-0" style={{ ...NOT_BOOKABLE, ...box(held) }} />
              ))}
              {currentMinute > hours.start && (
                <div className="pointer-events-none absolute inset-x-0 top-0 bg-[#ebebeb]/70" style={{ height: top(Math.min(currentMinute, hours.end)) }} />
              )}
              {hover?.key === column.key && !drag.dragging && (
                <div className="pointer-events-none absolute inset-x-0.5 flex items-center border border-dashed border-ink bg-paper px-1.5 text-xs leading-none" style={box({ start: hover.minute, end: hover.minute + slotMinutes })}>
                  + {clock(hover.minute)}
                </div>
              )}
              {column.visits.map((visit) => (
                <VisitBlock
                  key={visit.item.booking.id}
                  visit={visit}
                  staffName={column.person.name}
                  style={{
                    ...box(visit),
                    left: `calc(${(visit.lane / visit.lanes) * 100}% + 2px)`,
                    width: `calc(${100 / visit.lanes}% - 4px)`,
                  }}
                  movable={canChange && canMove(visit.item.booking)}
                  faded={drag.dragging === visit.item.booking.id || proposed?.visit.item.booking.id === visit.item.booking.id}
                  onPick={(event) => drag.start(event, visit)}
                  onOpen={() => { if (!drag.wasDragged()) onOpen(visit.item); }}
                  isDragging={drag.isDragging}
                />
              ))}
              {ghost?.column.key === column.key && (
                <Ghost target={ghost} problem={whyNot(column, ghost.visit, ghost.start, currentMinute)} style={box({ start: ghost.start, end: ghost.start + ghost.visit.item.booking.durationMinutes })} />
              )}
              {currentMinute >= hours.start && currentMinute < hours.end && (
                <div className="pointer-events-none absolute inset-x-0 z-[5] border-t-2 border-ink" style={{ top: top(currentMinute) }}>
                  <span className="absolute -left-1 -top-[5px] size-2 rounded-full bg-ink" />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Label({ style, children }: { style: CSSProperties; children: ReactNode }) {
  return <p className="pointer-events-none absolute inset-x-0 overflow-hidden px-2 py-1 text-xs text-ash" style={style}>{children}</p>;
}

function Ghost({ target, problem, style }: { target: DropTarget; problem: string | null; style: CSSProperties }) {
  return (
    <div
      className={cn('pointer-events-none absolute inset-x-0.5 z-[6] min-h-fit border-2 px-1.5 py-0.5 text-xs leading-tight', problem ? 'border-dashed border-ink bg-paper' : 'border-ink bg-ink text-paper')}
      style={{ minHeight: style.height, top: style.top }}
    >
      <p className="font-medium">{clock(target.start)} {target.visit.item.booking.customerName}</p>
      {problem && <p>{problem}</p>}
    </div>
  );
}

function VisitBlock({ visit, staffName, style, movable, faded, onPick, onOpen, isDragging }: {
  visit: Visit;
  staffName: string;
  style: CSSProperties;
  movable: boolean;
  faded: boolean;
  onPick: (event: React.PointerEvent<HTMLElement>) => void;
  onOpen: () => void;
  isDragging: () => boolean;
}) {
  const { booking } = visit.item;
  const time = `${clock(visit.start)}–${clock(visit.end)}`;
  const height = Number(style.height);
  const oneLine = height < 34;
  return (
    <button
      type="button"
      data-booking={booking.reference}
      aria-label={`${time}, ${booking.customerName}, ${booking.serviceName} with ${staffName}, ${statusWords(visit.item)}`}
      className={cn(
        'absolute z-[4] flex select-none overflow-hidden px-1.5 text-left text-xs leading-tight [-webkit-touch-callout:none] focus-visible:outline-offset-1',
        oneLine ? 'items-center gap-1 whitespace-nowrap' : 'flex-col py-1',
        LOOK[booking.status],
        movable && 'cursor-grab',
        faded && 'opacity-40',
      )}
      style={{ ...style, height: Math.max(height - 1, 16) }}
      onPointerDown={movable ? onPick : undefined}
      onContextMenu={(event) => { if (isDragging()) event.preventDefault(); }}
      onDragStart={(event) => event.preventDefault()}
      onClick={onOpen}
    >
      <span className="shrink-0 font-medium tabular-nums">{oneLine ? clock(visit.start) : time}</span>
      <span className="truncate font-medium">{booking.customerName}</span>
      <span className="truncate">{booking.serviceName}</span>
      {height >= 64 && <span className="truncate">{statusWords(visit.item)}</span>}
    </button>
  );
}
