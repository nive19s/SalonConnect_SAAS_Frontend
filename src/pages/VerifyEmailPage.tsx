import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { authApi } from '@/api/auth.api';
import { userMessage } from '@/api/errors';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import AuthLayout from '@/features/auth/AuthLayout';
import { useAuth } from '@/features/auth/AuthProvider';
import ResendVerification from '@/features/auth/ResendVerification';
import Button from '@/components/ui/Button';
import { Notice } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';

/** Where the link in the "verify your email" message lands. Works signed in or not. */
export default function VerifyEmailPage() {
  useDocumentTitle('Verify your email');
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const { status, me, reloadMe } = useAuth();
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState<string | null>(
    token ? null : 'This link is incomplete. Open the link in your email again.');
  const sent = useRef(false);

  useEffect(() => {
    if (!token || sent.current) return; // the link works once, and effects run twice in development
    sent.current = true;
    authApi.verifyEmail(token)
      .then(() => setVerified(true))
      .catch((e) => setError(userMessage(e, 'We could not verify your email.')));
  }, [token]);

  // The session may still be loading when the link is confirmed, so refresh it once it is there
  useEffect(() => {
    if (verified && status === 'authenticated') void reloadMe().catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verified, status]);

  const signedIn = status === 'authenticated';
  const working = status === 'loading' || (!verified && !error);

  if (!working && (verified || me?.emailVerified)) {
    return (
      <AuthLayout title="Email verified">
        <div className="space-y-6">
          <Notice tone="info">{verified ? 'Thank you. Your email is verified.' : 'Your email is already verified.'}</Notice>
          {signedIn ? <Button to="/dashboard">Continue</Button> : <Button to="/login">Log in</Button>}
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Verify your email">
      {working ? (
        <Spinner label="Verifying your email" />
      ) : (
        <div className="space-y-6">
          <Notice>{error}</Notice>
          {signedIn ? <ResendVerification /> : (
            <>
              <p className="text-sm text-ash">Log in to check your email address or get a new link.</p>
              <Button to="/login" state={{ from: { pathname: '/account' } }}>Log in</Button>
            </>
          )}
        </div>
      )}
    </AuthLayout>
  );
}
