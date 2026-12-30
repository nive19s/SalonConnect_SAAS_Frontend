import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Filters and page number kept in the address, so going back from a detail page or sharing the link shows the same list.
 * Changing a filter goes back to the first page. `page` counts from 0; the address counts from 1.
 */
export function useUrlFilters() {
  const [params, setParams] = useSearchParams();

  const change = useCallback((changes: Record<string, string | undefined>) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete('page');
      for (const [name, value] of Object.entries(changes)) {
        if (value) next.set(name, value); else next.delete(name);
      }
      return next;
    }, { replace: true });
  }, [setParams]);

  return {
    get: (name: string) => params.get(name) ?? '',
    set: change,
    page: Math.max((Number.parseInt(params.get('page') ?? '', 10) || 1) - 1, 0),
    setPage: useCallback((page: number) => change({ page: page > 0 ? String(page + 1) : undefined }), [change]),
  };
}
