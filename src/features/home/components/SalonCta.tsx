import { site } from '@/config/site';
import Button from '@/components/ui/Button';
import { useAuth } from '@/features/auth/AuthProvider';
import { dashboardPath } from '@/lib/identity';

interface Props {
  variant: 'outline' | 'inverse';
  className?: string;
}

/** Invites visitors and customers to add a salon. People who already run one get their dashboard. */
export default function SalonCta({ variant, className = '' }: Props) {
  const { status, me } = useAuth();
  const dashboardTo = dashboardPath(me);
  if (dashboardTo) {
    return <Button to={dashboardTo} variant={variant} size="lg" className={className}>Go to dashboard</Button>;
  }
  // Keep the space while the session loads, so nothing jumps or shows the wrong button
  return (
    <Button to={site.addSalon.to} variant={variant} size="lg" className={status === 'loading' ? `${className} invisible` : className}>
      {site.addSalon.label}
    </Button>
  );
}
