import { useId } from 'react';
import { Star } from '@/components/ui/Icons';
import { cn } from '@/lib/cn';

interface Props {
  label: string;
  value: number | null;
  onChange: (rating: number | null) => void;
  required?: boolean;
  optional?: boolean;
  disabled?: boolean;
}

const STARS = [1, 2, 3, 4, 5] as const;

/** Accessible 1–5 star selector backed by native radio buttons. */
export default function StarRatingInput({
  label,
  value,
  onChange,
  required = false,
  optional = false,
  disabled = false,
}: Props) {
  const groupName = useId();

  return (
    <fieldset disabled={disabled} className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <legend className="text-sm font-medium">
          {label} {required && <span aria-hidden="true">*</span>}
        </legend>
        {optional && value !== null && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="text-xs text-ash underline underline-offset-2 hover:text-ink"
          >
            Clear rating
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {STARS.map((star) => {
          const checked = value === star;
          const filled = value !== null && star <= value;
          return (
            <label
              key={star}
              className={cn(
                'inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 border px-3 text-sm transition-colors focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink',
                checked
                  ? 'border-ink bg-ink text-paper'
                  : filled
                    ? 'border-[#b8792b] bg-[#fff5eb] text-[#754a28]'
                    : 'border-line bg-paper text-ink hover:bg-bone',
              )}
            >
              <input
                type="radio"
                name={groupName}
                value={star}
                checked={checked}
                required={required && star === 1}
                onChange={() => onChange(star)}
                className="sr-only"
              />
              <Star width={15} height={15} className={checked ? 'text-[#f2c276]' : filled ? 'text-[#b8792b]' : 'text-ash'} />
              <span>{star}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
