import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import type { MeResponse } from '@/api/types';
import { Close } from '@/components/ui/Icons';
import LoginForm from '@/features/auth/LoginForm';
import RegisterForm from '@/features/auth/RegisterForm';
import { cn } from '@/lib/cn';

type AuthMode = 'login' | 'register';

interface Props {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (me: MeResponse) => void;
}

const isOutsideDialog = (event: PointerEvent, dialog: HTMLDialogElement) => {
  const rect = dialog.getBoundingClientRect();
  return (
    event.clientX < rect.left
    || event.clientX > rect.right
    || event.clientY < rect.top
    || event.clientY > rect.bottom
  );
};

export default function AuthDialog({ open, onClose, onAuthenticated }: Props) {
  const [mode, setMode] = useState<AuthMode>('login');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const tabBaseId = useId();
  const location = useLocation();
  const loginTabRef = useRef<HTMLButtonElement>(null);
  const registerTabRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setMode('login');
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Fallback light-dismiss for browsers without native <dialog closedby="any"> (e.g. Safari).
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const onPointerDown = (event: PointerEvent) => {
      pressedOutside = dialog.open && isOutsideDialog(event, dialog);
    };
    const onPointerUp = (event: PointerEvent) => {
      if (pressedOutside && dialog.open && isOutsideDialog(event, dialog)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  const handleNativeClose = () => {
    if (dialogRef.current) dialogRef.current.returnValue = '';
    if (open) onClose();
  };

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft' || event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const next: AuthMode = event.key === 'Home'
        ? 'login'
        : event.key === 'End'
          ? 'register'
          : mode === 'login' ? 'register' : 'login';
      setMode(next);
      (next === 'login' ? loginTabRef.current : registerTabRef.current)?.focus();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={handleNativeClose}
      {...({ closedby: 'any' } as Record<string, unknown>)}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[1.5rem] border border-[#f0e2d7] bg-white p-0 text-ink shadow-[0_24px_60px_rgba(33,26,22,0.28)]"
    >
      <div className="p-6 md:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#925a2a]">Continue booking</p>
            <h1 id={titleId} className="mt-2 font-display text-3xl leading-tight">
              {mode === 'login' ? 'Log in to continue' : 'Create an account'}
            </h1>
          </div>
          <button
            type="button"
            autoFocus
            aria-label="Close sign-in dialog"
            onClick={() => dialogRef.current?.close()}
            className="grid size-11 shrink-0 place-items-center rounded-full border border-[#e7d8c5] text-ink transition-colors hover:bg-[#fcf8f5]"
          >
            <Close width={18} height={18} />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-ash">
          {mode === 'login'
            ? 'Sign in so we can fill in your details and keep your selected time slot.'
            : 'New to Glamora? Create your account and you will return right to the Details step.'}
        </p>

        <div
          role="tablist"
          aria-label="Authentication options"
          className="mt-6 flex flex-nowrap gap-1 border-b border-[#f0e2d7]"
        >
          <button
            ref={loginTabRef}
            id={`${tabBaseId}-login-tab`}
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            tabIndex={mode === 'login' ? 0 : -1}
            onClick={() => setMode('login')}
            onKeyDown={handleTabKeyDown}
            className={cn(
              'relative min-h-11 shrink-0 px-4 py-2 text-sm transition-colors',
              mode === 'login' ? 'font-medium text-ink' : 'text-ash hover:text-ink',
            )}
          >
            Log in
            {mode === 'login' && <span aria-hidden="true" className="absolute inset-x-0 bottom-0 border-b-2 border-ink" />}
          </button>
          <button
            ref={registerTabRef}
            id={`${tabBaseId}-register-tab`}
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            tabIndex={mode === 'register' ? 0 : -1}
            onClick={() => setMode('register')}
            onKeyDown={handleTabKeyDown}
            className={cn(
              'relative min-h-11 shrink-0 px-4 py-2 text-sm transition-colors',
              mode === 'register' ? 'font-medium text-ink' : 'text-ash hover:text-ink',
            )}
          >
            Create account
            {mode === 'register' && <span aria-hidden="true" className="absolute inset-x-0 bottom-0 border-b-2 border-ink" />}
          </button>
        </div>

        <div
          role="tabpanel"
          aria-labelledby={`${tabBaseId}-login-tab`}
          hidden={mode !== 'login'}
        >
          {open && mode === 'login' && (
            <div className="pt-6">
              <LoginForm onSuccess={onAuthenticated} />
              <p className="mt-6 text-sm text-ash">
                New to Glamora?{' '}
                <button
                  type="button"
                  onClick={() => setMode('register')}
                  className="link-underline font-medium text-ink"
                >
                  Create an account
                </button>
                {' · '}
                <Link to="/register" state={{ from: location }} className="link-underline text-ash hover:text-ink">
                  Open full sign-up page
                </Link>
              </p>
            </div>
          )}
        </div>

        <div
          role="tabpanel"
          aria-labelledby={`${tabBaseId}-register-tab`}
          hidden={mode !== 'register'}
        >
          {open && mode === 'register' && (
            <div className="pt-6">
              <RegisterForm onSuccess={onAuthenticated} />
              <p className="mt-6 text-sm text-ash">
                Already registered?{' '}
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="link-underline font-medium text-ink"
                >
                  Log in instead
                </button>
                {' · '}
                <Link to="/login" state={{ from: location }} className="link-underline text-ash hover:text-ink">
                  Open full login page
                </Link>
              </p>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
