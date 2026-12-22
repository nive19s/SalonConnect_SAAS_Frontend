import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useSearchParams } from 'react-router-dom';
import { authApi } from '@/api/auth.api';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { applyServerErrors } from '@/lib/formErrors';
import AuthLayout from '@/features/auth/AuthLayout';
import { useAuth } from '@/features/auth/AuthProvider';
import {
  forgotPasswordSchema, resetPasswordSchema,
  type ForgotPasswordForm as ForgotValues, type ResetPasswordForm as ResetValues,
} from '@/features/auth/schemas';
import { Notice, TextField } from '@/components/ui/Form';
import Button from '@/components/ui/Button';

/** /forgot-password asks for the email; /reset-password is where the emailed link lands. */
export default function PasswordPage({ mode }: { mode: 'forgot' | 'reset' }) {
  useDocumentTitle(mode === 'forgot' ? 'Forgot password' : 'Reset password');
  return mode === 'forgot' ? <ForgotPassword /> : <ResetPassword />;
}

function ForgotPassword() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<ForgotValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const submit = handleSubmit(async ({ email }) => {
    setFormError(null);
    try {
      await authApi.forgotPassword(email);
      setSentTo(email);
    } catch (e) {
      setFormError(applyServerErrors(e, setError, ['email']));
    }
  });

  if (sentTo) {
    return (
      <AuthLayout title="Check your email">
        <div className="space-y-6">
          <Notice tone="info">
            If {sentTo} has an account, we sent it a link to choose a new password. The link works for 30 minutes.
          </Notice>
          <p className="text-sm text-ash">No email? Check your spam folder, or try again in a few minutes.</p>
          <div className="flex flex-wrap gap-3">
            <Button to="/login">Back to log in</Button>
            <Button variant="outline" onClick={() => setSentTo(null)}>Try again</Button>
          </div>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Forgot your password?" subtitle="Enter your email and we will send you a link to choose a new one.">
      <form onSubmit={submit} noValidate className="space-y-7">
        {formError && <Notice>{formError}</Notice>}
        <TextField label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
        <Button type="submit" size="lg" disabled={isSubmitting}>{isSubmitting ? 'Sending…' : 'Send link'}</Button>
      </form>
      <p className="mt-10 text-sm text-ash">
        Remembered it? <Link to="/login" className="link-underline text-ink">Log in</Link>
      </p>
    </AuthLayout>
  );
}

function ResetPassword() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const { status, logout } = useAuth();
  const [done, setDone] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<ResetValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  const submit = handleSubmit(async ({ newPassword }) => {
    setFormError(null);
    try {
      await authApi.resetPassword(token, newPassword);
      if (status === 'authenticated') await logout(); // the API has ended this session too
      setDone(true);
    } catch (e) {
      setFormError(applyServerErrors(e, setError, ['newPassword']));
    }
  });

  if (done) {
    return (
      <AuthLayout title="Password changed">
        <div className="space-y-6">
          <Notice tone="info">You are now logged out on all your devices. Log in with your new password.</Notice>
          <Button to="/login">Log in</Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Choose a new password">
      <form onSubmit={submit} noValidate className="space-y-7">
        {!token && <Notice>This link is incomplete. Open the link in your email again, or ask for a new one.</Notice>}
        {formError && <Notice>{formError}</Notice>}
        <TextField label="New password" type="password" autoComplete="new-password" hint="At least 8 characters." error={errors.newPassword?.message} {...register('newPassword')} />
        <TextField label="Confirm new password" type="password" autoComplete="new-password" error={errors.confirmPassword?.message} {...register('confirmPassword')} />
        <Button type="submit" size="lg" disabled={!token || isSubmitting}>{isSubmitting ? 'Saving…' : 'Save password'}</Button>
      </form>
      <p className="mt-10 text-sm text-ash">
        Link not working? <Link to="/forgot-password" className="link-underline text-ink">Get a new link</Link>
      </p>
    </AuthLayout>
  );
}
