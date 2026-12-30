import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Close } from './Icons';

interface Props {
  title: string;
  /** Small text above the title. */
  eyebrow?: ReactNode;
  /** While something is being saved the dialog can't be closed. */
  busy?: boolean;
  onClose: () => void;
  children: ReactNode;
}

/** A modal that is open for as long as it is rendered. Clicking next to it does nothing, so a half-filled form is safe. */
export default function Dialog({ title, eyebrow, busy = false, onClose, children }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    titleRef.current?.focus();
    return () => dialog?.close(); // gives the focus back
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => { if (busy) event.preventDefault(); }}
      onClose={(event) => { if (event.target === dialogRef.current && !dialogRef.current?.open) onClose(); }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(40rem,calc(100vw-2rem))] overflow-y-auto border border-line bg-paper p-0 text-ink"
    >
      <div className="space-y-5 p-5 md:p-8">
        <header className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            {eyebrow && <p className="text-sm text-ash">{eyebrow}</p>}
            <h2 ref={titleRef} id={titleId} tabIndex={-1} className="mt-1 break-words font-display text-3xl leading-tight outline-none">
              {title}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close"
            disabled={busy}
            className="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center disabled:opacity-40"
            onClick={() => dialogRef.current?.close()}
          >
            <Close />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
