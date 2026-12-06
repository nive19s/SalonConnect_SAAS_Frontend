import { Link } from 'react-router-dom';
import type { PublicSalonSearchResult } from '@/api/types';

export default function SalonCard({ salon }: { salon: PublicSalonSearchResult }) {
  return (
    <article className="flex flex-col border border-line bg-paper p-6">
      <h2 className="font-display text-2xl">
        <Link to={`/salons/${salon.slug}`} className="link-underline">{salon.displayName}</Link>
      </h2>
      {salon.description && <p className="mt-3 line-clamp-3 text-sm text-ash">{salon.description}</p>}
      <ul className="mt-5 space-y-3 border-t border-line pt-4">
        {salon.branches.map((branch) => (
          <li key={branch.id}>
            <p className="font-medium">{branch.name} · {branch.city}</p>
            <p className="mt-1 text-sm text-ash">{branch.addressLine1}</p>
          </li>
        ))}
      </ul>
      <div className="mt-auto pt-6">
        <Link to={`/salons/${salon.slug}`} className="link-underline text-sm font-medium">
          View salon details
        </Link>
      </div>
    </article>
  );
}
