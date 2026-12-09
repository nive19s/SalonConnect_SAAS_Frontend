import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { marketplaceApi } from '@/api/marketplace.api';
import type { PublicBookableStaff, PublicService } from '@/api/types';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useAuth } from '@/features/auth/AuthProvider';
import { getSlots } from '@/mocks/marketplaceApi';
import { formatDay, formatDuration, formatPrice } from '@/lib/format';
import { nextDays } from '@/lib/dates';
import type { BookingDetails } from '@/types/domain';
import Container from '@/components/ui/Container';
import Button from '@/components/ui/Button';
import Spinner from '@/components/ui/Spinner';
import { Star } from '@/components/ui/Icons';
import DetailsStep from './components/DetailsStep';
import Stepper from './components/Stepper';

const BOOKING_STEPS = ['Service', 'Staff', 'Date & time', 'Details', 'Payment'];
const EMPTY_DETAILS: BookingDetails = { name: '', phone: '', email: '', notes: '' };
const ANY_STAFF: PublicBookableStaff = {
  id: 'any',
  displayName: 'Any available staff',
  title: 'First available',
};
type PaymentMethod = 'pay-at-salon' | 'online-preview';

export default function BookingFlow() {
  const { salonId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedBranchId = searchParams.get('branch') ?? '';
  const requestedServiceId = searchParams.get('service') ?? '';
  const { me } = useAuth();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(0);
  const [step, setStep] = useState(0);
  const [selectedBranchId, setSelectedBranchId] = useState(requestedBranchId);
  const [selectedServiceId, setSelectedServiceId] = useState(requestedServiceId);
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [details, setDetails] = useState<BookingDetails>(EMPTY_DETAILS);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pay-at-salon');
  const [previewComplete, setPreviewComplete] = useState(false);

  const salonQuery = useQuery({
    queryKey: ['marketplace', 'salon', salonId],
    queryFn: ({ signal }) => marketplaceApi.getSalon(salonId, signal),
    enabled: !!salonId,
  });
  const salon = salonQuery.data;
  const serviceOptions = useMemo(
    () => salon?.branches.flatMap((branch) => branch.services.map((service) => ({ branch, service }))) ?? [],
    [salon],
  );
  const selectedOption = serviceOptions.find(({ branch, service }) => (
    service.id === selectedServiceId && (!selectedBranchId || branch.id === selectedBranchId)
  )) ?? null;
  const staffQuery = useQuery({
    queryKey: ['marketplace', 'bookable-staff', salonId, selectedBranchId, selectedServiceId],
    queryFn: ({ signal }) => marketplaceApi.getBookableStaff(
      salonId, selectedBranchId, selectedServiceId, signal,
    ),
    enabled: step === 1 && !!selectedOption && !!selectedBranchId && !!selectedServiceId,
  });
  const selectedStaff = selectedStaffId === ANY_STAFF.id
    ? staffQuery.data?.length ? ANY_STAFF : null
    : staffQuery.data?.find((staff) => staff.id === selectedStaffId) ?? null;
  const dateChoices = useMemo(() => nextDays(14), []);

  const slotsQuery = useQuery({
    queryKey: ['booking-preview', 'slots', selectedBranchId, selectedServiceId, selectedStaffId, date],
    queryFn: () => getSlots({
      date: date ?? '',
      stylistId: selectedStaffId,
      durationMinutes: selectedOption?.service.durationMinutes ?? 30,
    }),
    enabled: !!date && !!selectedStaff && !!selectedOption,
  });

  useDocumentTitle(
    previewComplete ? 'Booking preview complete' : salon ? `Book at ${salon.displayName}` : 'Book an appointment',
  );

  useEffect(() => {
    if (!me) return;
    setDetails((current) => ({
      ...current,
      name: current.name || me.fullName,
      email: current.email || me.email,
      phone: current.phone || me.phone || '',
    }));
  }, [me]);

  useEffect(() => {
    if (!salon || !requestedServiceId) return;
    const hasRequestedService = salon.branches.some((branch) => (
      (!requestedBranchId || branch.id === requestedBranchId)
      && branch.services.some((service) => service.id === requestedServiceId)
    ));
    if (hasRequestedService) setStep(1);
  }, [salon, requestedBranchId, requestedServiceId]);

  useEffect(() => {
    if (previewComplete) {
      headingRef.current?.focus();
      return;
    }
    if (previousStep.current === step) return;
    headingRef.current?.focus();
    previousStep.current = step;
  }, [step, previewComplete]);

  if (salonQuery.isLoading) return <Container><Spinner label="Loading salon" /></Container>;
  if (salonQuery.isError || !salon) {
    return (
      <Container className="py-24">
        <h1 className="font-display text-display">{salonQuery.isError ? 'Booking details unavailable' : 'Salon not found'}</h1>
        <p className="mt-4 text-ash">
          {salonQuery.isError ? 'We could not load this salon. Check your connection and try again.' : 'This salon is not currently listed.'}
        </p>
        <Button to="/salons" className="mt-8">Browse salons</Button>
      </Container>
    );
  }

  const chooseService = (branchId: string, service: PublicService) => {
    setSelectedBranchId(branchId);
    setSelectedServiceId(service.id);
    setSelectedStaffId('');
    setDate(null);
    setTime(null);
    setPreviewComplete(false);
    setSearchParams({ branch: branchId, service: service.id }, { replace: true });
    setStep(1);
  };

  const goNext = () => setStep((current) => Math.min(current + 1, BOOKING_STEPS.length - 1));
  const goBack = () => setStep((current) => Math.max(current - 1, 0));
  const heading = previewComplete ? 'Booking preview complete' : BOOKING_STEPS[step];

  if (previewComplete && selectedOption && selectedStaff && date && time) {
    return (
      <Container className="py-10 md:py-16">
        <div className="mx-auto max-w-3xl rounded-[1.75rem] border border-[#f0e2d7] bg-white p-6 shadow-[0_12px_36px_rgba(74,49,32,0.1)] md:p-10">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#925a2a]">Demo only</p>
          <h1 ref={headingRef} tabIndex={-1} className="mt-3 font-display text-4xl focus:outline-none md:text-5xl">{heading}</h1>
          <p className="mt-4 rounded-xl border border-[#e7d8c5] bg-[#fcf8f5] p-4 text-sm leading-relaxed text-ash" role="status">
            This is a booking preview. No appointment was submitted or saved, and no payment was processed.
          </p>
          <dl className="mt-7 divide-y divide-[#f0e2d7]">
            <SummaryRow label="Salon" value={salon.displayName} />
            <SummaryRow label="Branch" value={selectedOption.branch.name} />
            <SummaryRow label="Service" value={selectedOption.service.name} />
            <SummaryRow label="Staff" value={selectedStaff.displayName} />
            <SummaryRow label="Date and time" value={`${formatDay(date)} at ${time} (${selectedOption.branch.timezone})`} />
            <SummaryRow label="Payment preference" value={paymentMethod === 'pay-at-salon' ? 'Pay at the salon' : 'Online payment preview'} />
            <SummaryRow label="Customer" value={details.name} />
          </dl>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button to={`/salons/${salon.slug}`} size="lg">Back to salon</Button>
            <Button to="/salons" variant="outline" size="lg">Browse salons</Button>
          </div>
        </div>
      </Container>
    );
  }

  return (
    <div className="min-h-screen bg-[#fcf8f5]">
      <Container className="py-7 md:py-11">
        <Link to={`/salons/${salon.slug}`} className="link-underline text-sm">Back to {salon.displayName}</Link>
        <header className="mt-6">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#925a2a]">Your next appointment</p>
          <h1 className="mt-2 font-display text-[clamp(2.5rem,5vw,4rem)] leading-tight">
            Book at {salon.displayName}
          </h1>
        </header>
        <p className="mt-5 rounded-xl border border-[#e7d8c5] bg-white/70 px-4 py-3 text-sm text-ash" role="status">
          Booking preview only: staff are fetched from the salon; availability is sample data. Your appointment will not be submitted and no payment will be processed.
        </p>

        <div className="mt-8">
          <Stepper current={step} onNavigate={setStep} steps={BOOKING_STEPS} />
        </div>

        <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1.5fr)_minmax(18rem,0.8fr)] lg:gap-10">
          <section aria-labelledby="booking-step-heading" className="rounded-[1.5rem] border border-[#f0e2d7] bg-white p-5 shadow-[0_8px_24px_rgba(74,49,32,0.06)] md:p-8">
            <h2
              id="booking-step-heading"
              ref={headingRef}
              tabIndex={-1}
              className="font-display text-3xl md:text-4xl focus:outline-none"
            >
              {heading}
            </h2>

            {step === 0 && (
              <div className="mt-6">
                <p className="mb-4 text-sm text-ash">Choose a service and the branch where you would like to visit.</p>
                {serviceOptions.length === 0 ? (
                  <p className="rounded-xl bg-[#fcf8f5] p-4 text-sm text-ash">This salon has no bookable services listed yet.</p>
                ) : (
                  <ul className="space-y-3">
                    {serviceOptions.map(({ branch, service }) => (
                      <li key={`${branch.id}-${service.id}`}>
                        <button
                          type="button"
                          onClick={() => chooseService(branch.id, service)}
                          className="flex min-h-20 w-full items-center justify-between gap-4 rounded-xl border border-[#e7d8c5] p-4 text-left transition-colors hover:border-[#b8792b] hover:bg-[#fcf8f5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                        >
                          <span className="min-w-0">
                            <span className="block font-medium">{service.name}</span>
                            <span className="mt-1 block text-sm text-ash">{branch.name} · {branch.city} · {formatDuration(service.durationMinutes)}</span>
                            {service.category && <span className="mt-2 inline-flex rounded-full bg-[#fff0e2] px-2.5 py-1 text-xs text-[#754a28]">{service.category}</span>}
                          </span>
                          <span className="shrink-0 font-semibold text-[#754a28]">{formatPrice(service.price, service.currencyCode)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {step === 1 && selectedOption && (
              <div className="mt-6">
                {staffQuery.isLoading ? (
                  <Spinner label="Loading available staff" />
                ) : staffQuery.isError ? (
                  <div role="alert" className="rounded-xl border border-[#e7d8c5] bg-[#fcf8f5] p-4 text-sm text-ash">
                    <p>Available staff could not be loaded.</p>
                    <button
                      type="button"
                      onClick={() => void staffQuery.refetch()}
                      className="link-underline mt-2 font-medium text-ink"
                    >
                      Try again
                    </button>
                  </div>
                ) : staffQuery.data?.length ? (
                  <>
                    <p className="mb-4 text-sm text-ash">
                      Choose a team member assigned to this service, or let us find the first available.
                    </p>
                    <ul className="grid gap-3 sm:grid-cols-2">
                      {[ANY_STAFF, ...staffQuery.data].map((staff) => {
                        const selected = staff.id === selectedStaffId;
                        return (
                          <li key={staff.id}>
                            <button
                              type="button"
                              aria-pressed={selected}
                              onClick={() => {
                                setSelectedStaffId(staff.id);
                                setDate(null);
                                setTime(null);
                              }}
                              className={`flex min-h-20 w-full items-center gap-3 rounded-xl border p-4 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                                selected ? 'border-[#b8792b] bg-[#fff6ed]' : 'border-[#e7d8c5] hover:bg-[#fcf8f5]'
                              }`}
                            >
                              <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-[#f3e5d7] font-display text-lg text-[#925a2a]">
                                {staff.displayName.trim().charAt(0)}
                              </span>
                              <span className="min-w-0">
                                <span className="block font-medium">{staff.displayName}</span>
                                <span className="mt-1 block text-sm text-ash">{staff.title?.trim() || 'Salon staff'}</span>
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </>
                ) : (
                  <p role="status" className="rounded-xl bg-[#fcf8f5] p-4 text-sm text-ash">
                    No active team members are assigned to this service at this branch.
                  </p>
                )}
              </div>
            )}

            {step === 2 && selectedOption && selectedStaff && (
              <div className="mt-6 space-y-8">
                <p className="text-sm text-ash">Sample availability · times shown in {selectedOption.branch.timezone}.</p>
                <fieldset>
                  <legend className="text-sm font-medium">Choose a day</legend>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                    {dateChoices.map((day) => (
                      <button
                        key={day}
                        type="button"
                        aria-pressed={date === day}
                        onClick={() => {
                          setDate(day);
                          setTime(null);
                        }}
                        className={`min-h-12 w-full min-w-0 rounded-xl border px-2 py-2 text-center text-sm leading-tight transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                          date === day ? 'border-ink bg-ink text-white' : 'border-[#c9ad93] bg-white hover:bg-[#fcf8f5]'
                        }`}
                      >
                        {formatDay(day)}
                      </button>
                    ))}
                  </div>
                </fieldset>
                {date && (
                  <fieldset>
                    <legend className="text-sm font-medium">Choose a time</legend>
                    {slotsQuery.isLoading ? (
                      <Spinner label="Loading sample availability" />
                    ) : slotsQuery.isError ? (
                      <p role="alert" className="mt-3 text-sm text-ash">Sample time slots could not be loaded.</p>
                    ) : slotsQuery.data?.length ? (
                      <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6">
                        {slotsQuery.data.map((slot) => (
                          <li key={slot.time}>
                            <button
                              type="button"
                              disabled={!slot.available}
                              aria-pressed={time === slot.time}
                              onClick={() => setTime(slot.time)}
                              className={`min-h-11 w-full rounded-lg border px-2 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                                time === slot.time
                                  ? 'border-ink bg-ink text-white'
                                  : slot.available
                                    ? 'border-[#c9ad93] bg-white hover:bg-[#fcf8f5]'
                                    : 'cursor-not-allowed border-[#eadfd5] text-ash/60 line-through'
                              }`}
                            >
                              {slot.time}
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-3 text-sm text-ash">No sample times are available for this date.</p>
                    )}
                  </fieldset>
                )}
              </div>
            )}

            {step === 3 && (
              <div className="mt-6">
                <p className="mb-5 text-sm text-ash">Your details are only kept in this preview and will not be submitted.</p>
                <DetailsStep
                  details={details}
                  onChange={(patch) => setDetails((current) => ({ ...current, ...patch }))}
                  onSubmit={goNext}
                  submitting={false}
                  submitLabel="Continue to payment"
                />
              </div>
            )}

            {step === 4 && selectedOption && (
              <form
                className="mt-6 space-y-6"
                onSubmit={(event) => {
                  event.preventDefault();
                  setPreviewComplete(true);
                }}
              >
                <fieldset className="space-y-3">
                  <legend className="mb-3 text-sm font-medium">Choose a payment preference</legend>
                  <label className="flex min-h-16 cursor-pointer items-center gap-3 rounded-xl border border-[#e7d8c5] p-4 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="pay-at-salon"
                      checked={paymentMethod === 'pay-at-salon'}
                      onChange={() => setPaymentMethod('pay-at-salon')}
                      className="size-4 accent-[#925a2a]"
                    />
                    <span>
                      <span className="block font-medium">Pay at the salon</span>
                      <span className="mt-1 block text-sm text-ash">Payment is not collected in this preview.</span>
                    </span>
                  </label>
                  <label className="flex min-h-16 cursor-pointer items-center gap-3 rounded-xl border border-[#e7d8c5] p-4 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="online-preview"
                      checked={paymentMethod === 'online-preview'}
                      onChange={() => setPaymentMethod('online-preview')}
                      className="size-4 accent-[#925a2a]"
                    />
                    <span>
                      <span className="block font-medium">Online payment</span>
                      <span className="mt-1 block text-sm text-ash">Preview only · no card details or charge.</span>
                    </span>
                  </label>
                </fieldset>
                <p className="rounded-xl border border-[#e7d8c5] bg-[#fcf8f5] p-4 text-sm leading-relaxed text-ash">
                  This is a UI prototype. Your appointment will not be saved, and no payment will be processed.
                </p>
                <Button type="submit" size="lg" className="w-full sm:w-auto">Preview confirmation</Button>
              </form>
            )}

            {step > 0 && (
              <div className="mt-7 flex flex-wrap gap-3 border-t border-[#f0e2d7] pt-5">
                <Button type="button" variant="outline" onClick={goBack}>Back</Button>
                {step < 3 && (
                  <Button
                    type="button"
                    onClick={goNext}
                    disabled={step === 1 ? !selectedStaff : !date || !time}
                  >
                    Continue
                  </Button>
                )}
              </div>
            )}
          </section>

          <BookingSummary
            salonName={salon.displayName}
            branchName={selectedOption?.branch.name}
            branchTimezone={selectedOption?.branch.timezone}
            service={selectedOption?.service}
            staffName={selectedStaff?.displayName}
            date={date}
            time={time}
            paymentMethod={paymentMethod}
          />
        </div>
      </Container>
    </div>
  );
}

function BookingSummary({
  salonName,
  branchName,
  branchTimezone,
  service,
  staffName,
  date,
  time,
  paymentMethod,
}: {
  salonName: string;
  branchName?: string;
  branchTimezone?: string;
  service?: PublicService;
  staffName?: string;
  date: string | null;
  time: string | null;
  paymentMethod: PaymentMethod;
}) {
  return (
    <aside aria-labelledby="booking-summary-heading" className="rounded-[1.5rem] border border-[#f0e2d7] bg-white p-5 shadow-[0_8px_24px_rgba(74,49,32,0.06)] lg:sticky lg:top-24">
      <h2 id="booking-summary-heading" className="font-display text-2xl">{salonName}</h2>
      <dl className="mt-4 divide-y divide-[#f0e2d7]">
        <SummaryRow label="Branch" value={branchName} />
        <SummaryRow label="Service" value={service?.name} />
        <SummaryRow label="Duration" value={service ? formatDuration(service.durationMinutes) : undefined} />
        <SummaryRow label="Staff" value={staffName} />
        <SummaryRow label="Date" value={date ? formatDay(date) : undefined} />
        <SummaryRow label="Time" value={time && branchTimezone ? `${time} (${branchTimezone})` : time} />
        <SummaryRow label="Payment preference" value={paymentMethod === 'pay-at-salon' ? 'Pay at the salon' : 'Online payment preview'} />
      </dl>
      <p className="mt-5 flex items-baseline justify-between gap-4 border-t border-[#f0e2d7] pt-4">
        <span className="text-sm text-ash">Estimated total</span>
        <span className="font-display text-2xl text-[#754a28]">
          {service ? formatPrice(service.price, service.currencyCode) : '—'}
        </span>
      </p>
      <p className="mt-3 flex items-center gap-2 text-xs text-ash">
        <Star width={14} height={14} className="text-[#b8792b]" />
        Demo summary · no charge
      </p>
    </aside>
  );
}

function SummaryRow({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex justify-between gap-4 py-3 text-sm">
      <dt className="text-ash">{label}</dt>
      <dd className="min-w-0 text-right font-medium">{value ?? '—'}</dd>
    </div>
  );
}
