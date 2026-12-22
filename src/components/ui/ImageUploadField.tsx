import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import { apiAssetUrl } from '@/api/client';
import Button from '@/components/ui/Button';
import { Notice } from '@/components/ui/Form';
import { cn } from '@/lib/cn';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;

interface Props {
  title: string;
  description?: string;
  imageUrl?: string | null;
  fallbackLabel: string;
  maxBytes?: number;
  previewClassName?: string;
  disabled?: boolean;
  uploading?: boolean;
  removing?: boolean;
  error?: string | null;
  onUpload: (file: File) => void;
  onRemove?: () => void;
}

/** Shared image upload/preview/remove control for salon and service imagery. */
export default function ImageUploadField({
  title,
  description,
  imageUrl,
  fallbackLabel,
  maxBytes = DEFAULT_MAX_BYTES,
  previewClassName = 'aspect-[1.62] w-full max-w-xs',
  disabled = false,
  uploading = false,
  removing = false,
  error,
  onUpload,
  onRemove,
}: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const inputId = useId();
  const helpId = useId();
  const errorId = useId();

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!uploading && previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
  }, [uploading, previewUrl]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const resolvedSrc = previewUrl ?? apiAssetUrl(imageUrl);
  const showImage = Boolean(resolvedSrc && resolvedSrc !== failedSrc);
  const busy = disabled || uploading || removing;
  const maxMb = Math.round(maxBytes / (1024 * 1024));
  const combinedError = localError ?? error ?? null;
  const initial = fallbackLabel.trim().charAt(0).toUpperCase() || 'S';

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setLocalError('Error: Choose a JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > maxBytes) {
      setLocalError(`Error: Image must be ${maxMb} MB or smaller.`);
      return;
    }

    setLocalError(null);
    setPreviewUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return URL.createObjectURL(file);
    });
    onUpload(file);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start gap-5">
        <div
          className={cn(
            'relative grid shrink-0 place-items-center overflow-hidden border border-line bg-gradient-to-br from-[#f3e5d7] via-[#fdf8f3] to-[#e9d8c8]',
            previewClassName,
          )}
        >
          {showImage ? (
            <img
              src={resolvedSrc!}
              alt={title}
              onError={() => setFailedSrc(resolvedSrc)}
              className="size-full object-cover"
            />
          ) : (
            <span aria-hidden="true" className="font-display text-4xl text-[#b8792b]/55">
              {initial}
            </span>
          )}
        </div>

        <div className="min-w-[min(100%,12rem)] flex-1 space-y-2">
          <h3 className="font-display text-xl">{title}</h3>
          {description && <p className="text-sm text-ash">{description}</p>}
          <p id={helpId} className="text-xs text-ash">
            JPEG, PNG, or WebP, up to {maxMb} MB.
          </p>
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            tabIndex={-1}
            aria-describedby={combinedError ? `${helpId} ${errorId}` : helpId}
            aria-invalid={combinedError ? 'true' : undefined}
            disabled={busy}
            onChange={handleFileChange}
            className="sr-only"
          />
          <div className="flex flex-wrap gap-3 pt-1">
            <Button
              type="button"
              size="md"
              disabled={busy}
              aria-describedby={combinedError ? `${helpId} ${errorId}` : helpId}
              onClick={() => inputRef.current?.click()}
            >
              {uploading ? 'Uploading…' : imageUrl ? 'Change image' : 'Upload image'}
            </Button>
            {imageUrl && onRemove && (
              <Button
                type="button"
                variant="outline"
                size="md"
                disabled={busy}
                onClick={onRemove}
              >
                {removing ? 'Removing…' : 'Remove'}
              </Button>
            )}
          </div>
        </div>
      </div>

      {combinedError && (
        <div id={errorId}>
          <Notice>{combinedError}</Notice>
        </div>
      )}
    </div>
  );
}
