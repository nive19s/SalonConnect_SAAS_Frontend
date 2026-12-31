import { useRef, useState, type ChangeEvent } from 'react';
import Button from '@/components/ui/Button';
import { PHOTO_TYPES, shrinkPhoto } from './shrinkPhoto';

interface Props {
  /** How many more photos fit. */
  room: number;
  disabled?: boolean;
  onPhotos: (photos: File[]) => void;
}

/** Lets someone pick photos, and hands them over smaller and without hidden details. */
export default function AddPhotos({ room, disabled = false, onPhotos }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const pick = async (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = [...(event.target.files ?? [])];
    event.target.value = ''; // so the same file can be picked again
    if (chosen.length === 0) return;
    setBusy(true);
    const ready: File[] = [];
    const unreadable: string[] = [];
    for (const file of chosen.slice(0, room)) { // one by one: a phone photo needs a lot of memory
      try {
        ready.push(await shrinkPhoto(file));
      } catch {
        unreadable.push(file.name);
      }
    }
    setBusy(false);
    setProblem([
      unreadable.length > 0 && `We can't use ${unreadable.join(', ')}. Choose a JPEG, PNG or WebP photo.`,
      chosen.length > room && `Only ${room} more ${room === 1 ? 'photo fits' : 'photos fit'}, so we left out the rest.`,
    ].filter(Boolean).join(' ') || null);
    if (ready.length > 0) onPhotos(ready);
  };

  return (
    <div className="space-y-2">
      <input ref={inputRef} type="file" accept={PHOTO_TYPES} multiple tabIndex={-1} aria-hidden className="sr-only" onChange={(event) => void pick(event)} />
      <Button variant="outline" disabled={disabled || busy || room <= 0} onClick={() => inputRef.current?.click()}>
        {busy ? 'Preparing photos…' : 'Add photos'}
      </Button>
      {problem && <p role="alert" className="text-sm font-medium">{problem}</p>}
    </div>
  );
}
