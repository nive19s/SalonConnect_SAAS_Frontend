import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingsApi } from '@/api/bookings.api';
import { newIdempotencyKey } from '@/api/client';
import { isApiError, userMessage } from '@/api/errors';
import { marketplaceApi } from '@/api/marketplace.api';
import type {
  BookingRecord,
  MeResponse,
  PublicAvailabilitySlot,
  PublicBookableStaff,
  PublicService,
} from '@/api/types';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useAuth } from '@/features/auth/AuthProvider';
import ConfirmEmailReminder from '@/features/auth/ConfirmEmailReminder';
import {
  formatBookingDate,
  formatDay,
  formatDayWithYear,
  formatDuration,
  formatPrice,
  formatSlotTime,
  formatVisitorTimeNote,
} from '@/lib/format';
import {
  maxAvailabilityDate,
  nextDays,
  relativeDayLabel,
  todayInZone,
  validateAvailabilityDate,
} from '@/lib/dates';
import { changeRule, confirmRule, formatMoment } from '@/lib/bookingRules';
import { normalizePhone } from '@/lib/phone';
import type { BookingDetails } from '@/types/domain';
import Container from '@/components/ui/Container';
import Button from '@/components/ui/Button';
import { Notice, TextField } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import { Check, Star } from '@/components/ui/Icons';
import AuthDialog from './components/AuthDialog';
import DetailsStep from './components/DetailsStep';
import Stepper from './components/Stepper';

const BOOKING_STEPS = ['Service', 'Staff', 'Date & time', 'Details', 'Review & pay'];
const EMPTY_DETAILS: BookingDetails = { name: '', phone: '', email: '', notes: '' };
const ANY_STAFF: PublicBookableStaff = {
  id: 'any',
  displayName: 'Any available staff',
  title: 'First available',
};
const NEXT_AVAILABLE_LOOKAHEAD_DAYS = 14;

interface BookingDraft {
  step: number;
  selectedBranchId: string;
  selectedServiceId: string;
  selectedStaffId: string;
  date: string | null;
  selectedSlot: PublicAvailabilitySlot | null;
  details: BookingDetails;
}

const draftKey = (salonId: string) => `glamora.bookingDraft.${salonId}`;

function readDraft(salonId: string, requestedBranchId: string, requestedServiceId: string): BookingDraft | null {
  if (!salonId) return null;
  try {
    const raw = sessionStorage.getItem(draftKey(salonId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BookingDraft>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (requestedServiceId && parsed.selectedServiceId && parsed.selectedServiceId !== requestedServiceId) {
      return null;
    }
    if (requestedBranchId && parsed.selectedBranchId && parsed.selectedBranchId !== requestedBranchId) {
      return null;
    }
    return {
      step: typeof parsed.step === 'number' ? Math.max(0, Math.min(parsed.step, BOOKING_STEPS.length - 1)) : 0,
      selectedBranchId: typeof parsed.selectedBranchId === 'string' ? parsed.selectedBranchId : requestedBranchId,
      selectedServiceId: typeof parsed.selectedServiceId === 'string' ? parsed.selectedServiceId : requestedServiceId,
      selectedStaffId: typeof parsed.selectedStaffId === 'string' ? parsed.selectedStaffId : '',
      date: typeof parsed.date === 'string' ? parsed.date : null,
      selectedSlot: parsed.selectedSlot && typeof parsed.selectedSlot.startsAt === 'string'
        ? parsed.selectedSlot
        : null,
      details: {
        name: typeof parsed.details?.name === 'string' ? parsed.details.name : '',
        phone: typeof parsed.details?.phone === 'string' ? parsed.details.phone : '',
        email: typeof parsed.details?.email === 'string' ? parsed.details.email : '',
        notes: typeof parsed.details?.notes === 'string' ? parsed.details.notes : '',
      },
    };
  } catch {
    return null;
  }
}

function writeDraft(salonId: string, draft: BookingDraft) {
  if (!salonId) return;
  try {
    sessionStorage.setItem(draftKey(salonId), JSON.stringify(draft));
  } catch {
    /* ignore storage quota errors */
  }
}

function clearDraft(salonId: string) {
  if (!salonId) return;
  try {
    sessionStorage.removeItem(draftKey(salonId));
  } catch {
    /* ignore */
  }
}

export default function BookingFlow() {
  const { salonId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedBranchId = searchParams.get('branch') ?? '';
  const requestedServiceId = searchParams.get('service') ?? '';
  const { status: authStatus, me } = useAuth();
  const queryClient = useQueryClient();

  const initialDraft = useMemo(
    () => readDraft(salonId, requestedBranchId, requestedServiceId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [salonId],
  );

  const headingRef = useRef<HTMLHeadingElement>(null);
  const dateInputRef = useRef<HTMLInputElement>(null);
  const initializedFromParams = useRef(Boolean(initialDraft && initialDraft.selectedServiceId));
  const nextAvailableAbort = useRef<AbortController | null>(null);
  const previousStep = useRef(initialDraft?.step ?? 0);
  const lastAuthUserIdRef = useRef<string | null>(null);
  const editedFieldsRef = useRef<Set<keyof BookingDetails>>(new Set());
  const idempotencyKeyRef = useRef(newIdempotencyKey());

  const [step, setStep] = useState(() => {
    if (!initialDraft) return 0;
    return initialDraft.step >= 3 && authStatus !== 'authenticated' ? 2 : initialDraft.step;
  });
  const [selectedBranchId, setSelectedBranchId] = useState(
    () => initialDraft?.selectedBranchId || requestedBranchId,
  );
  const [selectedServiceId, setSelectedServiceId] = useState(
    () => initialDraft?.selectedServiceId || requestedServiceId,
  );
  const [selectedStaffId, setSelectedStaffId] = useState(() => initialDraft?.selectedStaffId ?? '');
  const [date, setDate] = useState<string | null>(() => initialDraft?.date ?? null);
  const [dateInput, setDateInput] = useState(() => initialDraft?.date ?? '');
  const [dateInputError, setDateInputError] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<PublicAvailabilitySlot | null>(
    () => initialDraft?.selectedSlot ?? null,
  );
  const [stepError, setStepError] = useState<string | null>(null);
  const [findingNextDate, setFindingNextDate] = useState(false);
  const [nextDateMessage, setNextDateMessage] = useState<string | null>(null);
  const [details, setDetails] = useState<BookingDetails>(() => initialDraft?.details ?? EMPTY_DETAILS);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingRecord | null>(null);
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const pendingAuthStepRef = useRef(Boolean(initialDraft && initialDraft.step >= 3 && authStatus !== 'authenticated'));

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
  const activeBranchId = selectedOption?.branch.id ?? selectedBranchId;

  const staffQuery = useQuery({
    queryKey: ['marketplace', 'bookable-staff', salonId, activeBranchId, selectedServiceId],
    queryFn: ({ signal }) => marketplaceApi.getBookableStaff(
      salonId, activeBranchId, selectedServiceId, signal,
    ),
    enabled: step >= 1 && !!selectedOption && !!activeBranchId && !!selectedServiceId,
  });
  const selectedStaff = selectedStaffId === ANY_STAFF.id
    ? staffQuery.data?.length ? ANY_STAFF : null
    : staffQuery.data?.find((staff) => staff.id === selectedStaffId) ?? null;

  const branchTimezone = selectedOption?.branch.timezone;
  const minDate = useMemo(
    () => (branchTimezone ? todayInZone(branchTimezone) : undefined),
    [branchTimezone],
  );
  const maxDate = useMemo(
    () => (branchTimezone ? maxAvailabilityDate(branchTimezone) : undefined),
    [branchTimezone],
  );
  const dateChoices = useMemo(
    () => (branchTimezone ? nextDays(14, branchTimezone) : []),
    [branchTimezone],
  );
  const dateValidationError = useMemo(
    () => (date && branchTimezone ? validateAvailabilityDate(date, branchTimezone) : null),
    [date, branchTimezone],
  );
  const effectiveDateError = dateInputError ?? dateValidationError;

  const slotsQuery = useQuery({
    queryKey: [
      'marketplace',
      'availability',
      salonId,
      activeBranchId,
      selectedServiceId,
      selectedStaffId === ANY_STAFF.id ? null : selectedStaffId,
      date,
    ],
    queryFn: ({ signal }) => marketplaceApi.getAvailability(
      salonId,
      activeBranchId,
      selectedServiceId,
      date!,
      selectedStaffId === ANY_STAFF.id ? undefined : selectedStaffId,
      signal,
    ),
    enabled: step === 2 && !!date && !effectiveDateError && !!selectedStaff && !!selectedOption,
  });

  const availableSlots = slotsQuery.data?.slots ?? [];
  const effectiveTimezone = slotsQuery.data?.timezone ?? branchTimezone;
  const validSelectedSlot = useMemo(() => {
    if (!selectedSlot) return null;
    if (!slotsQuery.data) return selectedSlot;
    return slotsQuery.data.slots.find((slot) => slot.startsAt === selectedSlot.startsAt) ?? null;
  }, [selectedSlot, slotsQuery.data]);
  const slotNoLongerAvailable = Boolean(
    selectedSlot && slotsQuery.data && !slotsQuery.isFetching && !validSelectedSlot,
  );
  const formattedSelectedTime = useMemo(() => {
    if (!validSelectedSlot) return null;
    return effectiveTimezone
      ? formatSlotTime(validSelectedSlot.startsAt, effectiveTimezone, validSelectedSlot.localTime)
      : validSelectedSlot.localTime;
  }, [validSelectedSlot, effectiveTimezone]);
  const visitorTimeNote = useMemo(() => {
    if (!validSelectedSlot || !effectiveTimezone) return null;
    return formatVisitorTimeNote(validSelectedSlot.startsAt, effectiveTimezone);
  }, [validSelectedSlot, effectiveTimezone]);

  // Keep a stable Idempotency-Key per attempt; reset only when booking inputs change.
  useEffect(() => {
    idempotencyKeyRef.current = newIdempotencyKey();
  }, [salonId, activeBranchId, selectedServiceId, selectedStaffId, validSelectedSlot?.startsAt, details]);

  const createBooking = useMutation({
    mutationFn: () => {
      if (!salon || !selectedOption || !selectedStaff || !validSelectedSlot) {
        throw new Error('Booking details are incomplete.');
      }
      const trimmedEmail = details.email.trim();
      const trimmedNotes = details.notes.trim();
      return bookingsApi.create(
        {
          salonSlug: salon.slug,
          branchId: selectedOption.branch.id,
          serviceId: selectedOption.service.id,
          staffUserId: selectedStaffId === ANY_STAFF.id ? undefined : selectedStaffId,
          startsAt: validSelectedSlot.startsAt,
          paymentMethod: 'PAY_AT_SALON',
          customerName: details.name.trim(),
          customerPhone: normalizePhone(details.phone),
          customerEmail: trimmedEmail || undefined,
          notes: trimmedNotes || undefined,
        },
        idempotencyKeyRef.current,
      );
    },
    onSuccess: async (created) => {
      clearDraft(salonId);
      setStepError(null);
      setConfirmedBooking(created);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['marketplace', 'availability', salonId] }),
        queryClient.invalidateQueries({ queryKey: ['my-bookings'] }),
      ]);
    },
    onError: async (reason) => {
      if (isApiError(reason) && (reason.code === 'SLOT_UNAVAILABLE' || reason.status === 409)) {
        idempotencyKeyRef.current = newIdempotencyKey();
        setSelectedSlot(null);
        setStep(2);
        setStepError('That time was just booked by someone else. Choose another available time.');
        await queryClient.invalidateQueries({
          queryKey: ['marketplace', 'availability', salonId, activeBranchId, selectedServiceId],
        });
        return;
      }
      setStepError(userMessage(reason, 'We could not confirm your booking. Please try again.'));
    },
  });

  useDocumentTitle(
    confirmedBooking
      ? `Booking ${confirmedBooking.reference}`
      : salon ? `Book at ${salon.displayName}` : 'Book an appointment',
  );

  const applyProfileToDetails = useCallback((profile: MeResponse, forceReset = false) => {
    const userChanged = lastAuthUserIdRef.current !== profile.id;
    if (forceReset || userChanged) {
      editedFieldsRef.current.clear();
      lastAuthUserIdRef.current = profile.id;
    }
    setDetails((current) => ({
      name: !editedFieldsRef.current.has('name') ? profile.fullName : current.name,
      email: profile.email,
      phone: !editedFieldsRef.current.has('phone') ? (profile.phone ?? '') : current.phone,
      notes: current.notes,
    }));
  }, []);

  useEffect(() => {
    if (authStatus === 'authenticated' && me) {
      applyProfileToDetails(me);
      if (pendingAuthStepRef.current) {
        pendingAuthStepRef.current = false;
        setAuthDialogOpen(false);
        setStep(3);
      }
      return;
    }
    if (authStatus === 'anonymous') {
      if (pendingAuthStepRef.current) {
        pendingAuthStepRef.current = false;
        setAuthDialogOpen(true);
      }
      if (lastAuthUserIdRef.current !== null) {
        lastAuthUserIdRef.current = null;
        editedFieldsRef.current.clear();
        setDetails((current) => ({ ...EMPTY_DETAILS, notes: current.notes }));
      }
      if (step >= 3 && !confirmedBooking) {
        setStep(2);
        setAuthDialogOpen(true);
      }
    }
  }, [authStatus, me, step, confirmedBooking, applyProfileToDetails]);

  useEffect(() => {
    if (confirmedBooking) {
      clearDraft(salonId);
      return;
    }
    if (!selectedServiceId) return;
    writeDraft(salonId, {
      step: authDialogOpen ? 3 : step,
      selectedBranchId,
      selectedServiceId,
      selectedStaffId,
      date,
      selectedSlot,
      details,
    });
  }, [
    salonId,
    step,
    authDialogOpen,
    selectedBranchId,
    selectedServiceId,
    selectedStaffId,
    date,
    selectedSlot,
    details,
    confirmedBooking,
  ]);

  useEffect(() => {
    if (!salon || !requestedServiceId || initializedFromParams.current) return;
    const matched = serviceOptions.find(({ branch, service }) => (
      service.id === requestedServiceId && (!requestedBranchId || branch.id === requestedBranchId)
    ));
    if (matched) {
      initializedFromParams.current = true;
      setSelectedBranchId(matched.branch.id);
      setSelectedServiceId(matched.service.id);
      setStep(1);
    }
  }, [salon, serviceOptions, requestedBranchId, requestedServiceId]);

  useEffect(() => {
    if (confirmedBooking) {
      headingRef.current?.focus();
      return;
    }
    if (previousStep.current === step) return;
    headingRef.current?.focus();
    previousStep.current = step;
  }, [step, confirmedBooking]);

  useEffect(() => () => nextAvailableAbort.current?.abort(), []);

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

  const clearDateTimeState = () => {
    nextAvailableAbort.current?.abort();
    setFindingNextDate(false);
    setNextDateMessage(null);
    setDate(null);
    setDateInput('');
    setDateInputError(null);
    setSelectedSlot(null);
    setStepError(null);
  };

  const resetForAnotherBooking = () => {
    clearDraft(salonId);
    setConfirmedBooking(null);
    setSelectedStaffId('');
    clearDateTimeState();
    setDetails(me ? { name: me.fullName, email: me.email, phone: me.phone ?? '', notes: '' } : EMPTY_DETAILS);
    editedFieldsRef.current.clear();
    setStep(0);
  };

  const selectDate = (nextDate: string) => {
    nextAvailableAbort.current?.abort();
    setFindingNextDate(false);
    setNextDateMessage(null);
    setStepError(null);
    setSelectedSlot(null);
    setDateInput(nextDate);

    const validation = branchTimezone ? validateAvailabilityDate(nextDate, branchTimezone) : null;
    setDateInputError(validation);
    setDate(validation ? null : nextDate);
  };

  const chooseService = (branchId: string, service: PublicService) => {
    setSelectedBranchId(branchId);
    setSelectedServiceId(service.id);
    setSelectedStaffId('');
    clearDateTimeState();
    setConfirmedBooking(null);
    setSearchParams({ branch: branchId, service: service.id }, { replace: true });
    setStep(1);
  };

  const handleFindNextAvailableDate = async () => {
    if (!date || !selectedOption || !selectedStaff || !branchTimezone) return;
    nextAvailableAbort.current?.abort();
    const controller = new AbortController();
    nextAvailableAbort.current = controller;

    setFindingNextDate(true);
    setNextDateMessage(null);
    setStepError(null);

    try {
      const start = Temporal.PlainDate.from(date);
      const limit = maxDate ? Temporal.PlainDate.from(maxDate) : start.add({ days: 366 });
      const staffFilter = selectedStaffId === ANY_STAFF.id ? undefined : selectedStaffId;

      for (let offset = 1; offset <= NEXT_AVAILABLE_LOOKAHEAD_DAYS; offset += 1) {
        if (controller.signal.aborted) return;
        const candidate = start.add({ days: offset });
        if (Temporal.PlainDate.compare(candidate, limit) > 0) break;
        const iso = candidate.toString();
        const result = await marketplaceApi.getAvailability(
          salonId,
          activeBranchId,
          selectedServiceId,
          iso,
          staffFilter,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        if (result.slots.length > 0) {
          setDate(iso);
          setDateInput(iso);
          setDateInputError(null);
          setSelectedSlot(null);
          setNextDateMessage(`Showing the next available day: ${formatDay(iso)}.`);
          return;
        }
      }
      setNextDateMessage(
        `No available times were found in the next ${NEXT_AVAILABLE_LOOKAHEAD_DAYS} days. Try another date or staff member.`,
      );
    } catch (reason) {
      if ((reason as { name?: string })?.name === 'AbortError') return;
      setNextDateMessage('We could not check upcoming dates. Please pick another day manually.');
    } finally {
      if (!controller.signal.aborted) {
        setFindingNextDate(false);
      }
    }
  };

  const goBack = () => {
    setStepError(null);
    setStep((current) => Math.max(current - 1, 0));
  };

  const navigateViaStepper = (targetStep: number) => {
    setStepError(null);
    if (targetStep >= 3 && (authStatus !== 'authenticated' || !me)) {
      setAuthDialogOpen(true);
      return;
    }
    setStep(targetStep);
  };

  const validateStepAndAdvance = () => {
    setStepError(null);
    if (step === 1) {
      if (staffQuery.isLoading) {
        setStepError('Please wait while available staff load.');
        return;
      }
      if (staffQuery.isError) {
        setStepError('Load available staff before continuing.');
        return;
      }
      if (!selectedStaff) {
        setStepError('Choose a staff member or "Any available staff" to continue.');
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      if (dateInputError) {
        setStepError(dateInputError);
        dateInputRef.current?.focus();
        return;
      }
      if (!date) {
        setStepError('Choose a date to continue.');
        dateInputRef.current?.focus();
        return;
      }
      if (effectiveDateError) {
        setStepError(effectiveDateError);
        dateInputRef.current?.focus();
        return;
      }
      if (slotsQuery.isLoading || slotsQuery.isFetching) {
        setStepError('Wait for available times to finish loading.');
        return;
      }
      if (slotsQuery.isError) {
        setStepError('Load available times before continuing.');
        return;
      }
      if (!validSelectedSlot) {
        setStepError(
          slotNoLongerAvailable
            ? 'Your previously selected time is no longer available. Choose another time.'
            : 'Choose an available time slot to continue.',
        );
        return;
      }
      if (authStatus === 'loading') {
        setStepError('Checking your session… Please try again in a moment.');
        return;
      }
      if (authStatus !== 'authenticated' || !me) {
        writeDraft(salonId, {
          step: 3,
          selectedBranchId: activeBranchId,
          selectedServiceId,
          selectedStaffId,
          date,
          selectedSlot: validSelectedSlot,
          details,
        });
        setAuthDialogOpen(true);
        return;
      }
      setStep(3);
      return;
    }

    setStep((current) => Math.min(current + 1, BOOKING_STEPS.length - 1));
  };

  const handleAuthenticated = (loggedInMe: MeResponse) => {
    applyProfileToDetails(loggedInMe, true);
    pendingAuthStepRef.current = false;
    setAuthDialogOpen(false);
    setStepError(null);
    setStep(3);
  };

  const handleDetailsChange = (patch: Partial<BookingDetails>) => {
    (Object.keys(patch) as (keyof BookingDetails)[]).forEach((key) => {
      editedFieldsRef.current.add(key);
    });
    setDetails((current) => ({ ...current, ...patch }));
  };

  if (confirmedBooking) {
    const confirmedDate = formatBookingDate(confirmedBooking.startsAt, confirmedBooking.branchTimezone);
    const confirmedTime = formatSlotTime(confirmedBooking.startsAt, confirmedBooking.branchTimezone);
    const confirmedVisitorTime = formatVisitorTimeNote(
      confirmedBooking.startsAt,
      confirmedBooking.branchTimezone,
    );
    const isPending = confirmedBooking.status === 'PENDING';

    return (
      <div className="min-h-screen bg-[#fcf8f5]">
        <Container className="py-10 md:py-16">
          <div className="mx-auto max-w-3xl rounded-[1.75rem] border border-[#f0e2d7] bg-white p-6 shadow-[0_12px_36px_rgba(74,49,32,0.1)] md:p-10">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <span className="flex size-14 items-center justify-center rounded-full bg-ink text-white">
                <Check width={26} height={26} />
              </span>
              <span className="rounded-full border border-[#c9ad93] bg-[#fcf8f5] px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#754a28]">
                {isPending ? 'Pending confirmation' : 'Confirmed'}
              </span>
            </div>

            <h1 ref={headingRef} tabIndex={-1} className="mt-6 font-display text-4xl focus:outline-none md:text-5xl">
              {isPending ? 'Booking request sent' : 'You are booked.'}
            </h1>
            <p className="mt-3 text-base leading-relaxed text-ash" role="status">
              {isPending
                ? `${confirmedBooking.salonName} has to confirm it first. We'll email you their answer.${confirmedBooking.expiresAt ? ` If they don't answer by ${formatMoment(confirmedBooking.expiresAt, confirmedBooking.branchTimezone)}, your request ends and you can pick another time.` : ''}`
                : `Your appointment at ${confirmedBooking.salonName} is confirmed. Please pay ${formatPrice(confirmedBooking.price, confirmedBooking.currencyCode)} at the salon when you arrive.`}
            </p>

            <div className="mt-6 rounded-xl border border-[#e7d8c5] bg-[#fcf8f5] px-5 py-4">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#925a2a]">Booking reference</p>
              <p className="mt-1 font-display text-2xl text-ink">{confirmedBooking.reference}</p>
            </div>

            <div className="mt-4 empty:hidden"><ConfirmEmailReminder /></div>

            <dl className="mt-7 divide-y divide-[#f0e2d7]">
              <SummaryRow label="Salon" value={confirmedBooking.salonName} />
              <SummaryRow label="Branch" value={confirmedBooking.branchName} />
              <SummaryRow
                label="Service"
                value={`${confirmedBooking.serviceName} (${formatDuration(confirmedBooking.durationMinutes)})`}
              />
              <SummaryRow label="Staff" value={confirmedBooking.staffName} />
              <SummaryRow
                label="Date and time"
                value={`${confirmedDate} at ${confirmedTime} (${confirmedBooking.branchTimezone})`}
              />
              {confirmedVisitorTime && <SummaryRow label="Your local time" value={confirmedVisitorTime} />}
              <SummaryRow
                label="Payment"
                value={`${formatPrice(confirmedBooking.price, confirmedBooking.currencyCode)} · Pay at the salon`}
              />
              <SummaryRow label="Customer" value={confirmedBooking.customerName} />
              <SummaryRow label="Mobile" value={confirmedBooking.customerPhone} />
              {confirmedBooking.customerEmail && <SummaryRow label="Email" value={confirmedBooking.customerEmail} />}
              {confirmedBooking.notes && <SummaryRow label="Additional note" value={confirmedBooking.notes} />}
            </dl>

            <div className="mt-8 flex flex-wrap gap-3">
              <Button to="/account/appointments" size="lg">My appointments</Button>
              <Button to={`/salons/${confirmedBooking.salonSlug}`} variant="outline" size="lg">
                Back to {confirmedBooking.salonName}
              </Button>
              <Button type="button" variant="outline" size="lg" onClick={resetForAnotherBooking}>
                Book another service
              </Button>
            </div>
          </div>
        </Container>
      </div>
    );
  }

  const heading = BOOKING_STEPS[step];
  const rules = selectedOption?.branch.bookingRules;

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

        <div className="mt-8">
          <Stepper current={step} onNavigate={navigateViaStepper} steps={BOOKING_STEPS} />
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

            {stepError && (
              <div className="mt-5">
                <Notice>{stepError}</Notice>
              </div>
            )}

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
                                clearDateTimeState();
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
                <p className="text-sm text-ash">
                  Available times are calculated from the salon&apos;s schedule and shown in{' '}
                  <strong className="font-medium text-ink">{effectiveTimezone ?? selectedOption.branch.timezone}</strong>.
                </p>

                <fieldset className="space-y-5">
                  <legend className="text-sm font-medium">Choose a day</legend>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                    {dateChoices.map((day) => {
                      const rel = relativeDayLabel(day, branchTimezone);
                      const selected = date === day && !effectiveDateError;
                      return (
                        <button
                          key={day}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => selectDate(day)}
                          className={`min-h-12 w-full min-w-0 rounded-xl border px-2 py-2 text-center text-sm leading-tight transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                            selected ? 'border-ink bg-ink text-white' : 'border-[#c9ad93] bg-white hover:bg-[#fcf8f5]'
                          }`}
                        >
                          <span className="block">{formatDay(day)}</span>
                          {rel && (
                            <span className={`mt-0.5 block text-[11px] ${selected ? 'text-white/80' : 'text-ash'}`}>
                              {rel}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="max-w-xs">
                    <TextField
                      ref={dateInputRef}
                      label="Or choose another date"
                      name="bookingDate"
                      type="date"
                      min={minDate}
                      max={maxDate}
                      value={dateInput}
                      error={effectiveDateError ?? undefined}
                      hint={minDate && maxDate ? `Available from ${formatDayWithYear(minDate)} up to ${formatDayWithYear(maxDate)}.` : undefined}
                      onChange={(event) => selectDate(event.target.value)}
                    />
                  </div>
                </fieldset>

                {nextDateMessage && (
                  <Notice tone="info">{nextDateMessage}</Notice>
                )}

                {date && !effectiveDateError && (
                  <fieldset aria-live="polite">
                    <legend className="text-sm font-medium">
                      Choose a time for {formatDay(date)}
                    </legend>
                    {slotNoLongerAvailable && (
                      <div className="mt-3">
                        <Notice>Your previously selected time is no longer available. Please choose another time.</Notice>
                      </div>
                    )}
                    {slotsQuery.isLoading ? (
                      <Spinner label="Loading available times" />
                    ) : slotsQuery.isError ? (
                      <div role="alert" className="mt-3 rounded-xl border border-[#e7d8c5] bg-[#fcf8f5] p-4 text-sm text-ash">
                        <p>Available times could not be loaded.</p>
                        <button
                          type="button"
                          onClick={() => void slotsQuery.refetch()}
                          className="link-underline mt-2 font-medium text-ink"
                        >
                          Try again
                        </button>
                      </div>
                    ) : availableSlots.length ? (
                      <>
                        <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6">
                          {availableSlots.map((slot) => {
                            const selected = validSelectedSlot?.startsAt === slot.startsAt;
                            const label = effectiveTimezone
                              ? formatSlotTime(slot.startsAt, effectiveTimezone, slot.localTime)
                              : slot.localTime;
                            return (
                              <li key={slot.startsAt}>
                                <button
                                  type="button"
                                  aria-pressed={selected}
                                  onClick={() => {
                                    setSelectedSlot(slot);
                                    setStepError(null);
                                  }}
                                  className={`min-h-11 w-full rounded-lg border px-2 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                                    selected
                                      ? 'border-ink bg-ink text-white'
                                      : 'border-[#c9ad93] bg-white hover:bg-[#fcf8f5]'
                                  }`}
                                >
                                  {label}
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                        {visitorTimeNote && (
                          <p className="mt-3 text-xs text-ash">
                            That is {visitorTimeNote}.
                          </p>
                        )}
                      </>
                    ) : (
                      <div className="mt-3 space-y-3 rounded-xl bg-[#fcf8f5] p-4">
                        <p className="text-sm text-ash">
                          No times are available for {formatDay(date)}. Choose another day or check the next open day.
                        </p>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={findingNextDate}
                          onClick={() => void handleFindNextAvailableDate()}
                        >
                          {findingNextDate ? 'Checking upcoming days…' : 'Show next available date'}
                        </Button>
                      </div>
                    )}
                  </fieldset>
                )}
              </div>
            )}

            {step === 3 && (
              <div className="mt-6 space-y-6">
                {me ? (
                  <>
                    <p className="rounded-xl border border-[#e7d8c5] bg-[#fcf8f5] px-4 py-3 text-sm text-ash" role="status">
                      Signed in as <strong className="font-medium text-ink">{me.fullName}</strong>. Your details are filled in below. Change your name or mobile number if needed, or add a note (within 50 words).
                    </p>
                    <DetailsStep
                      details={details}
                      onChange={handleDetailsChange}
                      onSubmit={() => {
                        setStepError(null);
                        setStep(4);
                      }}
                      submitting={false}
                      submitLabel="Review & pay"
                    />
                  </>
                ) : (
                  <div className="space-y-4 rounded-xl border border-[#e7d8c5] bg-[#fcf8f5] p-5">
                    <p className="text-sm text-ash">Please log in or create an account to continue with your booking details.</p>
                    <Button type="button" onClick={() => setAuthDialogOpen(true)}>
                      Log in or create account
                    </Button>
                  </div>
                )}
              </div>
            )}

            {step === 4 && selectedOption && selectedStaff && date && validSelectedSlot && formattedSelectedTime && (
              <form
                className="mt-6 space-y-7"
                onSubmit={(event) => {
                  event.preventDefault();
                  setStepError(null);
                  if (authStatus !== 'authenticated' || !me) {
                    setAuthDialogOpen(true);
                    return;
                  }
                  if (effectiveDateError || !validSelectedSlot) {
                    setStepError('Your selected date or time is no longer valid. Go back to choose another slot.');
                    return;
                  }
                  createBooking.mutate();
                }}
              >
                <fieldset className="space-y-3">
                  <legend className="mb-3 text-sm font-medium">Payment option</legend>
                  <label className="flex min-h-16 cursor-pointer items-start gap-3 rounded-xl border border-[#b8792b] bg-[#fffaf4] p-4 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="PAY_AT_SALON"
                      checked
                      readOnly
                      className="mt-1 size-4 accent-[#925a2a]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">Pay at the salon</span>
                        <span className="rounded-full bg-[#fff0e2] px-2.5 py-0.5 text-xs font-medium text-[#754a28]">
                          Available
                        </span>
                      </span>
                      <span className="mt-1 block text-sm text-ash">
                        Pay {formatPrice(selectedOption.service.price, selectedOption.service.currencyCode)} directly at the salon on arrival. No online charge today.
                      </span>
                    </span>
                  </label>

                  <label
                    aria-disabled="true"
                    className="flex min-h-16 cursor-not-allowed items-start gap-3 rounded-xl border border-[#e7d8c5] bg-[#faf7f4] p-4 opacity-70"
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="CARD_UNAVAILABLE"
                      disabled
                      className="mt-1 size-4"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-ash">Online card payment</span>
                        <span className="rounded-full border border-[#e7d8c5] bg-white px-2.5 py-0.5 text-xs text-ash">
                          Unavailable
                        </span>
                      </span>
                      <span className="mt-1 block text-sm text-ash">
                        Online card payments are not enabled yet. Please continue with Pay at the salon.
                      </span>
                    </span>
                  </label>
                </fieldset>

                <div className="rounded-xl border border-[#f0e2d7] bg-[#fcf8f5] p-5">
                  <h3 className="font-display text-xl">Final booking review</h3>
                  <dl className="mt-3 divide-y divide-[#f0e2d7]">
                    <SummaryRow label="Salon" value={salon.displayName} />
                    <SummaryRow label="Branch" value={selectedOption.branch.name} />
                    <SummaryRow
                      label="Service"
                      value={`${selectedOption.service.name} (${formatDuration(selectedOption.service.durationMinutes)})`}
                    />
                    <SummaryRow label="Staff" value={selectedStaff.displayName} />
                    <SummaryRow
                      label="Date & time"
                      value={`${formatDayWithYear(date)} at ${formattedSelectedTime} (${effectiveTimezone ?? selectedOption.branch.timezone})`}
                    />
                    {visitorTimeNote && <SummaryRow label="Your local time" value={visitorTimeNote} />}
                    <SummaryRow label="Customer" value={details.name} />
                    <SummaryRow label="Mobile" value={details.phone} />
                    {details.email && <SummaryRow label="Email" value={details.email} />}
                    {details.notes.trim() && <SummaryRow label="Additional note" value={details.notes.trim()} />}
                    <SummaryRow
                      label="Amount due at salon"
                      value={formatPrice(selectedOption.service.price, selectedOption.service.currencyCode)}
                    />
                    {rules && confirmRule(rules) && <SummaryRow label="Confirmation" value={confirmRule(rules)!} />}
                    {rules && <SummaryRow label="Changes" value={changeRule(rules)} />}
                  </dl>
                </div>

                <Button type="submit" size="lg" disabled={createBooking.isPending} className="w-full sm:w-auto">
                  {rules?.confirmedByHand
                    ? createBooking.isPending ? 'Sending request…' : 'Send request'
                    : createBooking.isPending ? 'Confirming booking…' : 'Confirm booking'}
                </Button>
              </form>
            )}

            {step > 0 && (
              <div className="mt-7 flex flex-wrap gap-3 border-t border-[#f0e2d7] pt-5">
                <Button type="button" variant="outline" disabled={createBooking.isPending} onClick={goBack}>
                  Back
                </Button>
                {step < 3 && (
                  <Button type="button" onClick={validateStepAndAdvance}>
                    {step === 2 && authStatus === 'anonymous' ? 'Continue to details' : 'Continue'}
                  </Button>
                )}
              </div>
            )}
          </section>

          <BookingSummary
            salonName={salon.displayName}
            branchName={selectedOption?.branch.name}
            branchTimezone={effectiveTimezone}
            service={selectedOption?.service}
            staffName={selectedStaff?.displayName}
            date={date && !effectiveDateError ? date : null}
            time={formattedSelectedTime}
            visitorTimeNote={visitorTimeNote}
          />
        </div>
      </Container>

      <AuthDialog
        open={authDialogOpen}
        onClose={() => setAuthDialogOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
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
  visitorTimeNote,
}: {
  salonName: string;
  branchName?: string;
  branchTimezone?: string;
  service?: PublicService;
  staffName?: string;
  date: string | null;
  time: string | null;
  visitorTimeNote: string | null;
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
        {visitorTimeNote && <SummaryRow label="Local time" value={visitorTimeNote} />}
        <SummaryRow label="Payment" value="Pay at the salon" />
      </dl>
      <p className="mt-5 flex items-baseline justify-between gap-4 border-t border-[#f0e2d7] pt-4">
        <span className="text-sm text-ash">Total due at salon</span>
        <span className="font-display text-2xl text-[#754a28]">
          {service ? formatPrice(service.price, service.currencyCode) : '—'}
        </span>
      </p>
      <p className="mt-3 flex items-center gap-2 text-xs text-ash">
        <Star width={14} height={14} className="text-[#b8792b]" />
        Pay at the salon on arrival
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
