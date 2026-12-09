import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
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
  const returnTarget = from && from.pathname !== '/login' && from.pathname !== '/register'
    ? `${from.pathname}${from.search ?? ''}`
    : null;

  if (status === 'authenticated' && me) {
    if (returnTarget) return <Navigate to={returnTarget} replace />;
    return <RoleRedirect />;
  }

  const handleSuccess = () => {
    if (returnTarget) {
      navigate(returnTarget, { replace: true });
    } else {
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
