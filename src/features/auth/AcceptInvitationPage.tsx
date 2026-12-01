import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { membersApi } from '@/api/members.api';
import { userMessage } from '@/api/errors';
import AuthLayout from './AuthLayout';
import { useAuth } from './AuthProvider';
import Button from '@/components/ui/Button';
import { Notice } from '@/components/ui/Form';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { setStoredActiveSalonId } from '@/lib/activeSalonStorage';

export default function AcceptInvitationPage() {
  useDocumentTitle('Accept salon invitation');
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { me, reloadMe } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const token = searchParams.get('token') ?? '';
  const accept = useMutation({
    mutationFn: () => membersApi.acceptInvitation(token),
    onSuccess: async (membership) => {
      setStoredActiveSalonId(membership.salonBusinessId);
      await reloadMe();
      navigate('/dashboard', { replace: true });
    },
    onError: (reason) => setError(userMessage(reason, 'We could not accept this invitation.')),
  });

  return (
    <AuthLayout title="Join a salon team">
      <div className="space-y-6">
        <p className="text-sm text-ash">
          You are signed in as {me?.email}. Invitations can only be accepted by the email address they were sent to.
        </p>
        {!token && <Notice>The invitation link is missing its token. Ask the salon to share a new invitation.</Notice>}
        {error && <Notice>{error}</Notice>}
        <Button onClick={() => { setError(null); accept.mutate(); }} disabled={!token || accept.isPending}>
          {accept.isPending ? 'Accepting…' : 'Accept invitation'}
        </Button>
      </div>
    </AuthLayout>
  );
}
