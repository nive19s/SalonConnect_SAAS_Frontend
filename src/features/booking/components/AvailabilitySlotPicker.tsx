import { useState, useEffect, useCallback } from 'react';
import { marketplaceApi } from '@/api/marketplace.api';
import type { PublicAvailability } from '@/api/types';
import { todayInZone, validateAvailabilityDate } from '@/lib/dates';
import { formatSlotTime } from '@/lib/format';
import { isApiError } from '@/api/errors';
import Button from '@/components/ui/Button';
import { Notice } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';

interface AvailabilitySlotPickerProps {
  salonSlug: string;
  branchId: string;
  serviceId: string;
  staffUserId?: string | null;
  value?: string | null; // ISO startsAt currently selected
  onChange: (startsAt: string) => void;
  /** Day shown first, YYYY-MM-DD. Today when omitted. */
  initialDate?: string;
  disabled?: boolean;
  error?: string;
  hint?: string;
  label?: string;
}

export function AvailabilitySlotPicker({
  salonSlug,
  branchId,
  serviceId,
  staffUserId,
  value,
  onChange,
  initialDate,
  disabled = false,
  error,
  hint,
  label = 'Choose date & time',
}: AvailabilitySlotPickerProps) {
  const [date, setDate] = useState(initialDate ?? todayInZone());
  const [slots, setSlots] = useState<PublicAvailability['slots']>([]);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(value ?? null);

  const fetchSlots = useCallback(async (pickedDate: string) => {
    if (!pickedDate || !salonSlug || !branchId || !serviceId) {
      setSlots([]);
      return;
    }
    setLoading(true);
    setFetchError(null);
    try {
      const data = await marketplaceApi.getAvailability(
        salonSlug, branchId, serviceId, pickedDate, staffUserId ?? undefined,
      );
      setSlots(data.slots ?? []);
    } catch (e: any) {
      // 404: the salon is suspended or the branch is no longer public.
      setFetchError(isApiError(e) && e.status === 404
        ? "This salon can't take bookings online at the moment, so there are no times to pick."
        : e?.message ?? 'Could not load available times.');
      setSlots([]);
    } finally {
      setLoading(false);
    }
  }, [salonSlug, branchId, serviceId, staffUserId]);

  useEffect(() => {
    const dateErr = validateAvailabilityDate(date);
    if (dateErr) {
      setSlots([]);
      return;
    }
    void fetchSlots(date);
  }, [date, fetchSlots]);

  useEffect(() => {
    if (value && value !== selected) setSelected(value);
  }, [value, selected]);

  const isSelected = (slot: string) => selected === slot;

  return (
    <div id="availability-slot-picker" className="space-y-3">
      <label className="text-sm font-medium">{label}</label>
      {error && <p id="availability-slot-picker-error" role="alert" className="mt-2 text-sm font-medium">{error}</p>}
      {hint && !error && <p id="availability-slot-picker-hint" className="mt-2 text-xs text-ash">{hint}</p>}
      <div className="space-y-3">
        <div className="flex items-end gap-3">
          <div className="min-w-[150px]">
            <label className="block text-xs text-ash mb-1">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              min={todayInZone()}
              disabled={disabled}
              className="field"
            />
          </div>
          {loading && (
            <div className="flex items-center gap-3 h-8">
              <Spinner label="Loading slots" />
            </div>
          )}
        </div>

        {fetchError && <Notice tone="error">{fetchError}</Notice>}

        {slots.length === 0 && !loading && !fetchError && (
          <p className="text-xs text-ash">No available slots for this date. Try another day.</p>
        )}

        {slots.length > 0 && (
          <div className="grid grid-cols-2 gap-2 min-[380px]:grid-cols-3 sm:grid-cols-4">
            {slots.map((slot) => {
              const active = isSelected(slot.startsAt);
              return (
                <Button
                  key={slot.startsAt}
                  variant={active ? 'primary' : 'outline'}
                  disabled={disabled}
                  onClick={() => {
                    setSelected(slot.startsAt);
                    onChange(slot.startsAt);
                  }}
                  className="min-w-[80px] text-xs justify-center"
                >
                  {slot.localTime ?? formatSlotTime(slot.startsAt, '')}
                </Button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
