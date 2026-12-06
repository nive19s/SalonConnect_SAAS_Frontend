import { formatDuration, formatPrice } from '@/lib/format';
import type { PublicService } from '@/api/types';

interface Props { services: PublicService[] }

export default function ServiceMenu({ services }: Props) {
  if (services.length === 0) {
    return <p className="text-sm text-ash">No services are listed for this branch yet.</p>;
  }
  return (
    <ul className="border-t border-ink">
      {services.map((service) => (
        <li key={service.id} className="border-b border-line py-5">
          <p className="font-medium">{service.name}</p>
          {service.category && <p className="mt-1 text-sm text-ash">{service.category}</p>}
          {service.description && <p className="mt-2 text-sm text-ash">{service.description}</p>}
          <p className="mt-2 text-sm text-ash">
            {formatDuration(service.durationMinutes)} · {formatPrice(service.price, service.currencyCode)}
          </p>
        </li>
      ))}
    </ul>
  );
}
