import { useCallback, useRef } from 'react';
import { newIdempotencyKey } from '@/api/client';

/**
 * Gives the key for sending `body`: the same one when the same thing is sent again after an error, so it never
 * happens twice, and a new one when something changed. Call `done` after it worked.
 */
export function useIdempotencyKey() {
  const last = useRef<{ body: string; key: string } | null>(null);
  const keyFor = useCallback((body: unknown): string => {
    const text = JSON.stringify(body);
    if (last.current?.body !== text) last.current = { body: text, key: newIdempotencyKey() };
    return last.current.key;
  }, []);
  const done = useCallback(() => { last.current = null; }, []);
  return { keyFor, done };
}
