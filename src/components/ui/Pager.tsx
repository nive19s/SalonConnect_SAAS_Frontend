import { useEffect } from 'react';
import Button from './Button';

interface Props {
  page: number;
  totalPages: number;
  busy?: boolean;
  onPage: (page: number) => void;
}

/** Previous and next. Render it whenever there is data: it also goes back when the page you are on no longer exists. */
export default function Pager({ page, totalPages, busy = false, onPage }: Props) {
  const lastPage = Math.max(totalPages - 1, 0);
  useEffect(() => {
    if (page > lastPage) onPage(lastPage);
  }, [page, lastPage, onPage]);

  if (totalPages <= 1) return null;
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-3">
      <Button variant="outline" disabled={page === 0 || busy} onClick={() => onPage(page - 1)}>Previous</Button>
      <span className="text-sm text-ash">Page {page + 1} of {totalPages}</span>
      <Button variant="outline" disabled={page >= lastPage || busy} onClick={() => onPage(page + 1)}>Next</Button>
    </nav>
  );
}
