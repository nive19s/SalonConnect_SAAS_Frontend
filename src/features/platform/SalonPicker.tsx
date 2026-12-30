import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { platformApi } from '@/api/platform.api';
import { userMessage } from '@/api/errors';
import SearchField from '@/components/ui/SearchField';

const SHOWN = 6;

/** Filter on one salon: type part of its name and pick it. */
export default function SalonPicker({ salonId, onPick }: { salonId: string; onPick: (salonId: string) => void }) {
  const labelId = useId();
  const [name, setName] = useState('');
  const picked = useQuery({
    queryKey: ['platform-salon', salonId],
    queryFn: () => platformApi.getSalon(salonId),
    enabled: !!salonId,
  });
  const matches = useQuery({
    queryKey: ['platform-salons', 'pick', name],
    queryFn: () => platformApi.searchSalons({ name, size: SHOWN }),
    enabled: !salonId && !!name,
  });

  if (salonId) {
    return (
      <div role="group" aria-labelledby={labelId}>
        <span id={labelId} className="text-sm font-medium">Salon</span>
        <div className="flex h-12 items-center justify-between gap-3 border-b border-ink">
          <span className="truncate">{picked.data?.displayName ?? (picked.isError ? 'Unknown salon' : 'Loading…')}</span>
          <button type="button" className="link-underline shrink-0 text-sm" onClick={() => { setName(''); onPick(''); }}>
            All salons
          </button>
        </div>
      </div>
    );
  }

  const found = matches.data?.items ?? [];
  return (
    <div className="relative">
      <SearchField label="Salon" value={name} placeholder="All salons" onSearch={setName} />
      {name && !matches.isLoading && (
        <div className="absolute inset-x-0 top-full z-10 border border-ink bg-paper" role="status">
          {matches.isError && <p className="p-3 text-sm">{userMessage(matches.error, 'Could not look for salons.')}</p>}
          {matches.data && found.length === 0 && <p className="p-3 text-sm text-ash">No salon has this name.</p>}
          <ul>
            {found.map((salon) => (
              <li key={salon.id}>
                <button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-bone focus-visible:bg-bone" onClick={() => onPick(salon.id)}>
                  {salon.displayName} <span className="text-ash">· {salon.legalName}</span>
                </button>
              </li>
            ))}
          </ul>
          {(matches.data?.totalItems ?? 0) > found.length && <p className="border-t border-line p-3 text-xs text-ash">Type more of the name to see the others.</p>}
        </div>
      )}
    </div>
  );
}
