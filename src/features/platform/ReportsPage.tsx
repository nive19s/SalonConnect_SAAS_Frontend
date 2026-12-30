import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { platformApi, type ReportFilters } from '@/api/platform.api';
import { userMessage } from '@/api/errors';
import type { BookingReport, BookingStatus, SalonReportRow } from '@/api/types';
import Button from '@/components/ui/Button';
import { Notice, SelectField, TextField } from '@/components/ui/Form';
import Pager from '@/components/ui/Pager';
import Spinner from '@/components/ui/Spinner';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useUrlFilters } from '@/hooks/useUrlFilters';
import { statusLabel } from '@/lib/bookingStatus';
import { cn } from '@/lib/cn';
import { formatDayWithYear, formatPrice } from '@/lib/format';
import { formatCount, PageHeader, Section, Stat, StatGrid } from './parts';
import SalonPicker from './SalonPicker';

const STATUSES: BookingStatus[] = [
  'PENDING', 'CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW', 'REJECTED', 'EXPIRED',
];

const PERIODS = {
  '30days': 'Last 30 days',
  month: 'This month',
  lastMonth: 'Last month',
  year: 'This year',
  dates: 'Choose dates',
} as const;
type Period = keyof typeof PERIODS;

function datesOf(period: Exclude<Period, 'dates'>): { from: string; to: string } {
  const today = Temporal.Now.plainDateISO();
  const monthStart = today.with({ day: 1 });
  const [from, to] = {
    '30days': [today.subtract({ days: 29 }), today],
    month: [monthStart, monthStart.add({ months: 1 }).subtract({ days: 1 })],
    lastMonth: [monthStart.subtract({ months: 1 }), monthStart.subtract({ days: 1 })],
    year: [today.with({ month: 1, day: 1 }), today.with({ month: 12, day: 31 })],
  }[period];
  return { from: from.toString(), to: to.toString() };
}

export default function ReportsPage() {
  useDocumentTitle('Reports');
  const filters = useUrlFilters();
  const period = (Object.keys(PERIODS) as Period[]).find((item) => item === filters.get('period')) ?? '30days';
  const { from, to } = period === 'dates' ? { from: filters.get('from'), to: filters.get('to') } : datesOf(period);
  const status = STATUSES.find((item) => item === filters.get('status'));
  const salonBusinessId = filters.get('salon');
  const { page } = filters;

  const problem = !from || !to ? 'Choose a first and a last day.' : from > to ? 'The last day can\'t be before the first day.' : null;
  const chosen: ReportFilters = { from, to, salonBusinessId, status };
  const report = useQuery({
    queryKey: ['platform-report', from, to, salonBusinessId, status, page],
    queryFn: () => platformApi.bookingReport({ ...chosen, page }),
    enabled: !problem,
    placeholderData: keepPreviousData,
  });
  const download = useMutation({
    mutationFn: () => platformApi.exportBookingReport(chosen),
    onSuccess: (file) => saveAs(file, `glamora-bookings-${from}-to-${to}.csv`),
  });

  return (
    <div className="max-w-5xl space-y-8">
      <PageHeader title="Reports" description="Bookings by the day of the visit, in total and for each salon.">
        <Button variant="outline" disabled={!!problem || download.isPending} onClick={() => download.mutate()}>
          {download.isPending ? 'Preparing…' : 'Download CSV'}
        </Button>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField
          label="Period"
          value={period}
          onChange={(event) => filters.set(event.target.value === 'dates'
            ? { period: 'dates', from, to }
            : { period: event.target.value, from: '', to: '' })}
        >
          {Object.entries(PERIODS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </SelectField>
        <SalonPicker salonId={salonBusinessId} onPick={(salon) => filters.set({ salon })} />
        <SelectField label="Booking status" value={status ?? ''} onChange={(event) => filters.set({ status: event.target.value })}>
          <option value="">All statuses</option>
          {STATUSES.map((item) => <option key={item} value={item}>{statusLabel(item)}</option>)}
        </SelectField>
        {period === 'dates' && (
          <>
            <TextField type="date" label="First day" value={from} onChange={(event) => filters.set({ from: event.target.value })} />
            <TextField type="date" label="Last day" value={to} onChange={(event) => filters.set({ to: event.target.value })} />
          </>
        )}
      </div>

      {download.isError && <Notice>{userMessage(download.error, 'We could not make the file.')}</Notice>}
      {problem && <Notice>{problem}</Notice>}
      {!problem && report.isLoading && <Spinner label="Loading the report" />}
      {!problem && report.isError && <Notice>{userMessage(report.error, 'We could not load the report.')}</Notice>}
      {!problem && !report.isError && report.data && (
        <div className={cn('space-y-8 transition-opacity', report.isPlaceholderData && 'opacity-50')}>
          <Totals report={report.data} />
          <Salons rows={report.data.salons.items} />
          <Pager page={page} totalPages={report.data.salons.totalPages} busy={report.isFetching} onPage={filters.setPage} />
          <Growth report={report.data} />
        </div>
      )}
    </div>
  );
}

function Totals({ report }: { report: BookingReport }) {
  return (
    <Section title={`${formatDayWithYear(report.from)} to ${formatDayWithYear(report.to)}`}>
      <StatGrid>
        <Stat label="Bookings" value={report.bookings} />
        {STATUSES.filter((status) => report.byStatus[status]).map((status) => (
          <Stat key={status} label={statusLabel(status)} value={report.byStatus[status] ?? 0} />
        ))}
        {report.completedValue.map(({ currencyCode, amount }) => (
          <Stat key={currencyCode} label="Value of completed visits" value={formatPrice(amount, currencyCode)} note="Prices added up, not payments received" />
        ))}
      </StatGrid>
    </Section>
  );
}

const COLUMNS: { label: string; count: (row: SalonReportRow) => number }[] = [
  { label: 'Bookings', count: (row) => row.bookings },
  { label: 'Not finished yet', count: (row) => row.open },
  { label: 'Completed', count: (row) => row.completed },
  { label: 'Cancelled', count: (row) => row.cancelled },
  { label: 'No show', count: (row) => row.noShow },
  { label: 'Not accepted', count: (row) => row.notAccepted },
];

function Salons({ rows }: { rows: SalonReportRow[] }) {
  return (
    <Section title="Salons">
      {rows.length === 0 ? <Notice tone="info">No bookings match this.</Notice> : (
        <div className="overflow-x-auto border border-line bg-paper" tabIndex={0} role="region" aria-label="Bookings for each salon">
          <table className="w-full min-w-[46rem] text-left text-sm">
            <thead className="border-b border-line text-ash">
              <tr>
                <th scope="col" className="p-3 font-normal">Salon</th>
                {COLUMNS.map(({ label }) => <th key={label} scope="col" className="p-3 text-right font-normal">{label}</th>)}
                <th scope="col" className="p-3 text-right font-normal">Value of completed visits</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row) => (
                <tr key={`${row.salonBusinessId}-${row.currencyCode}`}>
                  <th scope="row" className="p-3 font-medium">{row.salonName ?? 'A salon'}</th>
                  {COLUMNS.map(({ label, count }) => <td key={label} className="p-3 text-right tabular-nums">{formatCount(count(row))}</td>)}
                  <td className="whitespace-nowrap p-3 text-right tabular-nums">{formatPrice(row.completedValue, row.currencyCode)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

function Growth({ report: { growth } }: { report: BookingReport }) {
  return (
    <Section title="New on Glamora">
      <StatGrid>
        <Stat label="New customers" value={growth.customersJoined} />
        <Stat label="Salons registered" value={growth.salonsRegistered} />
        <Stat label="Salons approved" value={growth.salonsApproved} />
      </StatGrid>
      <p className="text-xs text-ash">In the same period, whatever salon and status you chose.</p>
    </Section>
  );
}

function saveAs(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
