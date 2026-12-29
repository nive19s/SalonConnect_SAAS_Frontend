import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { authApi } from '@/api/auth.api';
import { userMessage } from '@/api/errors';
import { site } from '@/config/site';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import Button from '@/components/ui/Button';
import { Notice } from '@/components/ui/Form';
import UserAvatar from '@/components/ui/UserAvatar';
import { useAuth } from '@/features/auth/AuthProvider';
import ResendVerification from '@/features/auth/ResendVerification';
import { dashboardPath } from '@/lib/identity';

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export default function ProfilePage() {
  useDocumentTitle('My profile');
  const { me, logout, reloadMe } = useAuth();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const inputId = useId();
  const helpId = useId();
  const errorId = useId();

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarMessage, setAvatarMessage] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const upload = useMutation({
    mutationFn: (file: File) => authApi.uploadAvatar(file),
    onSuccess: async (updated) => {
      await reloadMe(updated);
      setPreviewUrl((current) => {
        if (current) URL.revokeObjectURL(current);
        return null;
      });
      setAvatarError(null);
      setAvatarMessage('Profile picture updated.');
    },
    onError: (reason) => {
      setPreviewUrl((current) => {
        if (current) URL.revokeObjectURL(current);
        return null;
      });
      setAvatarMessage(null);
      setAvatarError(userMessage(reason, 'Could not upload profile picture.'));
    },
  });

  const remove = useMutation({
    mutationFn: () => authApi.deleteAvatar(),
    onSuccess: async (updated) => {
      await reloadMe(updated);
      setAvatarError(null);
      setAvatarMessage('Profile picture removed.');
    },
    onError: (reason) => {
      setAvatarMessage(null);
      setAvatarError(userMessage(reason, 'Could not remove profile picture.'));
    },
  });

  if (!me) return null;

  const busy = upload.isPending || remove.isPending;

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setAvatarMessage(null);

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setAvatarError('Error: Choose a JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setAvatarError('Error: Profile picture must be 2 MB or smaller.');
      return;
    }

    setAvatarError(null);
    setPreviewUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return URL.createObjectURL(file);
    });
    upload.mutate(file);
  };

  const rows: [string, string][] = [
    ['Name', me.fullName],
    ['Email', me.email],
    ['Mobile', me.phone ?? 'Not added'],
    ['Language', me.preferredLanguage.toUpperCase()],
  ];

  return (
    <div className="max-w-2xl space-y-8">
      {!me.emailVerified && (
        <div className="space-y-4">
          <Notice tone="info">Your email is not verified. Open the link we sent to {me.email}.</Notice>
          <ResendVerification />
        </div>
      )}

      <section aria-labelledby="profile-picture-heading" className="space-y-4 border-t border-line pt-6">
        <div className="flex flex-wrap items-center gap-6">
          <UserAvatar
            fullName={me.fullName}
            avatarUrl={me.avatarUrl}
            previewUrl={previewUrl}
            size="lg"
            decorative={false}
          />
          <div className="min-w-0 flex-1 space-y-2">
            <h2 id="profile-picture-heading" className="font-display text-2xl">Profile picture</h2>
            <p id={helpId} className="text-sm text-ash">
              JPEG, PNG, or WebP, up to 2 MB.
            </p>
            <input
              ref={inputRef}
              id={inputId}
              name="avatar"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              tabIndex={-1}
              aria-describedby={avatarError ? `${helpId} ${errorId}` : helpId}
              aria-invalid={avatarError ? 'true' : undefined}
              disabled={busy}
              onChange={handleFileChange}
              className="sr-only"
            />
            <div className="flex flex-wrap gap-3 pt-1">
              <Button
                type="button"
                size="md"
                disabled={busy}
                aria-describedby={avatarError ? `${helpId} ${errorId}` : helpId}
                onClick={() => inputRef.current?.click()}
              >
                {upload.isPending ? 'Uploading…' : me.avatarUrl ? 'Change photo' : 'Upload photo'}
              </Button>
              {me.avatarUrl && (
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  disabled={busy}
                  onClick={() => remove.mutate()}
                >
                  {remove.isPending ? 'Removing…' : 'Remove photo'}
                </Button>
              )}
            </div>
          </div>
        </div>
        {avatarError && (
          <div id={errorId} aria-live="polite">
            <Notice>{avatarError}</Notice>
          </div>
        )}
        {!avatarError && avatarMessage && (
          <div aria-live="polite">
            <Notice tone="info">{avatarMessage}</Notice>
          </div>
        )}
      </section>

      <dl className="divide-y divide-line border-y border-line">
        {rows.map(([k, v]) => (
          <div key={k} className="grid gap-1 py-4 sm:grid-cols-[10rem_1fr]">
            <dt className="text-sm text-ash">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap gap-3">
        {!dashboardPath(me) && (
          <Button to={site.addSalon.to} variant="outline">{site.addSalon.label}</Button>
        )}
        <Button variant="outline" onClick={() => void logout()}>Log out</Button>
      </div>
    </div>
  );
}
