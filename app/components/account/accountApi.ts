// Settings page → /api/users/me/**. Every call goes through apiFetch: JSON errors become ApiError
// (message = the server's text, data.field = the form field it belongs to), and a 401 runs the app's
// session-expiry flow (toast + /login).
import { ApiError, apiFetch } from '@/services/http';
import type { AccountUser } from '@/lib/publicUser';
import type { AvatarColor } from '@/types/user';

interface UserAnswer {
  user: AccountUser;
}

export interface ProfileChanges {
  name?: string;
  /** '' removes the bio */
  bio?: string;
  /** null = back to the color picked from the user id */
  avatarColor?: AvatarColor | null;
}

export const updateProfile = async (changes: ProfileChanges): Promise<AccountUser> =>
  (await apiFetch<UserAnswer>('/api/users/me', { method: 'PATCH', body: changes }, 'Could not save your profile')).user;

export const changePassword = (currentPassword: string, newPassword: string): Promise<unknown> =>
  apiFetch(
    '/api/users/me/password',
    { method: 'POST', body: { currentPassword, newPassword } },
    'Could not change your password'
  );

/** The photo goes up as multipart form data (apiFetch passes FormData through untouched) */
export const uploadAvatar = async (photo: Blob): Promise<AccountUser> => {
  const form = new FormData();
  form.append('file', photo, photo.type === 'image/webp' ? 'avatar.webp' : 'avatar.jpg');
  return (await apiFetch<UserAnswer>('/api/users/me/avatar', { method: 'POST', body: form }, 'Could not save your photo'))
    .user;
};

export const removeAvatar = async (): Promise<AccountUser> =>
  (await apiFetch<UserAnswer>('/api/users/me/avatar', { method: 'DELETE' }, 'Could not remove your photo')).user;

/** Which form field a server error belongs to (the routes answer { error, field } for field errors) */
export function errorField(error: unknown): string | undefined {
  if (!(error instanceof ApiError) || !error.data || typeof error.data !== 'object') return undefined;
  const field = (error.data as { field?: unknown }).field;
  return typeof field === 'string' ? field : undefined;
}
