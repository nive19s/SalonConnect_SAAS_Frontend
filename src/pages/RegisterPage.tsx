import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import AuthLayout from '@/features/auth/AuthLayout';
import RegisterForm from '@/features/auth/RegisterForm';
import { useAuth } from '@/features/auth/AuthProvider';
import { RoleRedirect } from '@/features/auth/guards';

export default function RegisterPage() {
  useDocumentTitle('Create account');
  const { status, me } = useAuth();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: { pathname: string; search?: string } } | null)?.from;

  // After registration a new user has no memberships, so they go to /account.
  // If they were registering to accept an invitation, honour the "from" path.
  if (status === 'authenticated' && me) {
    if (from && from.pathname !== '/login' && from.pathname !== '/register') {
      return null;
    }
    return <RoleRedirect />;
  }

  const handleSuccess = () => {
    if (from && from.pathname !== '/login' && from.pathname !== '/register') {
      navigate(`${from.pathname}${from.search ?? ''}`, { replace: true });
    } else {
      // New users → account page; RoleRedirect drives them there once me is loaded
      navigate('/account', { replace: true });
    }
  };

  return (
    <AuthLayout title="Create your account" subtitle="Book faster and keep all your appointments in one place.">
      <RegisterForm onSuccess={handleSuccess} />
      <p className="mt-10 text-sm text-ash">
        Already have an account? <Link to="/login" state={{ from }} className="link-underline text-ink">Log in</Link>
      </p>
    </AuthLayout>
  );
}
