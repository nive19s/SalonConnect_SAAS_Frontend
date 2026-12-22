import { useMutation } from '@tanstack/react-query';
import { authApi } from '@/api/auth.api';
import { userMessage } from '@/api/errors';
import Button from '@/components/ui/Button';
import { Notice } from '@/components/ui/Form';
import { useAuth } from './AuthProvider';

/** Emails the signed-in user a new verification link. */
export default function ResendVerification() {
  const { me } = useAuth();
  const resend = useMutation({ mutationFn: authApi.resendVerification });

  if (resend.isSuccess) {
    return <Notice tone="info">We sent a new link to {me?.email}. It works for 24 hours.</Notice>;
  }
  return (
    <div className="space-y-4">
      {resend.isError && <Notice>{userMessage(resend.error, 'We could not send the email.')}</Notice>}
      <Button variant="outline" disabled={resend.isPending} onClick={() => resend.mutate()}>
        {resend.isPending ? 'Sending…' : 'Send a new link'}
      </Button>
    </div>
  );
}
