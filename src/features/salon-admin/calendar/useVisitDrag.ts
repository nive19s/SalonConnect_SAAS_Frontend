import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import type { Column, Visit } from './calendarModel';

export interface DropTarget {
  visit: Visit;
  column: Column;
  /** Minutes since midnight, on the slot grid. */
  start: number;
}

interface Options {
  /** The part that scrolls while someone drags towards its edge. */
  scroller: RefObject<HTMLElement>;
  /** What is under the pointer; null outside the grid. `grab` is how far down the booking it was picked up. */
  findTarget: (visit: Visit, x: number, y: number, grab: number) => Omit<DropTarget, 'visit'> | null;
  onDrop: (target: DropTarget) => void;
}

const MOUSE_START_PX = 5;
const TOUCH_HOLD_MS = 350;
const TOUCH_SLACK_PX = 10;
const EDGE_PX = 48;
const SCROLL_PX = 8;

/** Dragging with a mouse or pen, or by touch after holding for a moment, so that swiping still scrolls. Escape cancels. */
export function useVisitDrag({ scroller, findTarget, onDrop }: Options) {
  const [target, setTarget] = useState<DropTarget | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const activeRef = useRef(false);
  const justDragged = useRef(false);
  // The calendar reloads now and then, also during a drag
  const latest = useRef({ findTarget, onDrop });
  latest.current = { findTarget, onDrop };

  useEffect(() => {
    const element = scroller.current;
    const holdStill = (event: TouchEvent) => { if (activeRef.current) event.preventDefault(); };
    element?.addEventListener('touchmove', holdStill, { passive: false });
    return () => {
      element?.removeEventListener('touchmove', holdStill);
      stopRef.current?.();
    };
  }, [scroller]);

  const start = useCallback((event: ReactPointerEvent<HTMLElement>, visit: Visit) => {
    if (event.button !== 0 || !event.isPrimary) return;
    stopRef.current?.();
    const { pointerId, pointerType } = event;
    const from = { x: event.clientX, y: event.clientY };
    const grab = event.clientY - event.currentTarget.getBoundingClientRect().top;
    let at = from;
    let current: DropTarget | null = null;
    let frame = 0;
    let hold = 0;

    const update = () => {
      const found = latest.current.findTarget(visit, at.x, at.y, grab);
      if (found?.column.key === current?.column.key && found?.start === current?.start) return;
      current = found && { visit, ...found };
      setTarget(current);
    };
    const scrollAtEdges = () => {
      const box = scroller.current?.getBoundingClientRect();
      if (box) {
        const towards = (value: number, low: number, high: number) =>
          (value < low + EDGE_PX ? -SCROLL_PX : value > high - EDGE_PX ? SCROLL_PX : 0);
        const dy = towards(at.y, Math.max(box.top, 0), Math.min(box.bottom, window.innerHeight));
        const dx = towards(at.x, Math.max(box.left, 0), Math.min(box.right, window.innerWidth));
        if (dx || dy) {
          scroller.current?.scrollBy(dx, dy);
          update();
        }
      }
      frame = requestAnimationFrame(scrollAtEdges);
    };
    const begin = () => {
      activeRef.current = true;
      setDragging(visit.item.booking.id);
      update();
      frame = requestAnimationFrame(scrollAtEdges);
    };
    const stop = () => {
      window.clearTimeout(hold);
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', escape, true);
      if (activeRef.current) {
        // The click that follows a drag must not open the booking
        justDragged.current = true;
        window.setTimeout(() => { justDragged.current = false; });
      }
      activeRef.current = false;
      stopRef.current = null;
      setDragging(null);
      setTarget(null);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      at = { x: e.clientX, y: e.clientY };
      if (activeRef.current) {
        update();
        return;
      }
      const distance = Math.hypot(at.x - from.x, at.y - from.y);
      if (pointerType === 'touch') {
        if (distance > TOUCH_SLACK_PX) stop();
      } else if (distance > MOUSE_START_PX) {
        begin();
      }
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      const drop = activeRef.current ? current : null;
      stop();
      if (drop) latest.current.onDrop(drop);
    };
    const cancel = (e: PointerEvent) => { if (e.pointerId === pointerId) stop(); };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !activeRef.current) return;
      e.preventDefault();
      stop();
    };

    if (pointerType === 'touch') hold = window.setTimeout(begin, TOUCH_HOLD_MS);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', escape, true);
    stopRef.current = stop;
  }, [scroller]);

  return { target, dragging, start, wasDragged: () => justDragged.current, isDragging: () => activeRef.current };
}
