import { Link, useLocation, useNavigate } from 'react-router-dom';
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

  // If already authenticated, redirect to role-appropriate page or the page they came from.
  if (status === 'authenticated' && me) {
    if (from && from.pathname !== '/login' && from.pathname !== '/register') {
      // respect explicit "from" (e.g. a guarded route that redirected to login)
      return null; // let RoleRedirect below handle the state
    }
    return <RoleRedirect />;
  }

  const handleSuccess = () => {
    if (from && from.pathname !== '/login' && from.pathname !== '/register') {
      navigate(`${from.pathname}${from.search ?? ''}`, { replace: true });
    } else {
      // LoginForm will re-render; RoleRedirect will fire once me is set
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
