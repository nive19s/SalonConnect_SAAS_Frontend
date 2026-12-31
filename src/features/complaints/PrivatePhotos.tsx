import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { requestFile } from '@/api/client';
import Dialog from '@/components/ui/Dialog';

/** An <img> can't sign in, so the photo is fetched with the token and shown from memory. */
function usePrivatePhoto(path: string) {
  const { data, isError } = useQuery({
    queryKey: ['private-photo', path],
    queryFn: () => requestFile(path, 'image/*'),
    staleTime: Infinity, // a photo never changes
  });
  return { url: useObjectUrl(data), isError };
}

/** An address for a file that only exists in this page, for as long as it is shown. */
export function useObjectUrl(file: Blob | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!file) return;
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => {
      setUrl(undefined);
      URL.revokeObjectURL(next);
    };
  }, [file]);
  return url;
}

export default function PrivatePhotos({ photos, pathOf }: { photos: { id: string }[]; pathOf: (photoId: string) => string }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = photos.findIndex((photo) => photo.id === openId);
  if (photos.length === 0) return null;
  return (
    <>
      <ul className="flex flex-wrap gap-3">
        {photos.map((photo, index) => (
          <li key={photo.id}>
            <Thumbnail path={pathOf(photo.id)} label={`Open photo ${index + 1} of ${photos.length}`} onOpen={() => setOpenId(photo.id)} />
          </li>
        ))}
      </ul>
      {open >= 0 && (
        <Dialog title={`Photo ${open + 1} of ${photos.length}`} onClose={() => setOpenId(null)}>
          <FullPhoto path={pathOf(photos[open].id)} label={`Photo ${open + 1} from the customer`} />
        </Dialog>
      )}
    </>
  );
}

function Thumbnail({ path, label, onOpen }: { path: string; label: string; onOpen: () => void }) {
  const { url, isError } = usePrivatePhoto(path);
  return (
    <button type="button" aria-label={label} disabled={!url} onClick={onOpen} className="grid size-24 place-items-center overflow-hidden border border-line bg-bone text-xs text-ash">
      {url ? <img src={url} alt="" className="size-full object-cover" /> : isError ? 'Not loaded' : 'Loading…'}
    </button>
  );
}

function FullPhoto({ path, label }: { path: string; label: string }) {
  const { url } = usePrivatePhoto(path);
  return url ? <img src={url} alt={label} className="mx-auto max-h-[70dvh] max-w-full" /> : null;
}
