let pending: Promise<void> | null = null;

/**
 * Loads `temporal-polyfill` only when the browser lacks native `Temporal` support.
 * Browsers with native Temporal (Chrome 144+, Edge 144+, Firefox 139+) skip this chunk.
 */
export function ensureTemporal(): Promise<void> {
  if (typeof globalThis.Temporal !== 'undefined') {
    return Promise.resolve();
  }
  if (!pending) {
    pending = import('temporal-polyfill').then((mod) => {
      const target = globalThis as unknown as {
        Temporal?: typeof mod.Temporal;
      };
      if (typeof target.Temporal === 'undefined') {
        target.Temporal = mod.Temporal;
      }
      if (typeof Date.prototype.toTemporalInstant === 'undefined') {
        Date.prototype.toTemporalInstant = mod.toTemporalInstant;
      }
    });
  }
  return pending;
}
