import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import AuthLayout from '@/features/auth/AuthLayout';
import LoginForm from '@/features/auth/LoginForm';
import { useAuth } from '@/features/auth/AuthProvider';
import { RoleRedirect } from '@/features/auth/guards';

export default function LoginPage() {
  useDocumentTitle('Log in');
  const { status, me } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: { pathname: string; search?: string } } | null)?.from;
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
      navigate('/', { replace: true });
    }
  };

  return (
    <AuthLayout title="Welcome back" subtitle="Log in to manage your appointments or your salon.">
      <LoginForm onSuccess={handleSuccess} />
      <p className="mt-10 text-sm text-ash">
        New to Glamora? <Link to="/register" state={{ from }} className="link-underline text-ink">Create an account</Link>
      </p>
    </AuthLayout>
  );
}
