'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useAuth, type AuthUser } from '@/components/auth/AuthContext';
import { AuthField } from '@/components/auth/AuthField';
import { AuthFormError } from '@/components/auth/AuthShell';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/ToastProvider';
import { PROFILE_BIO_MAX, PROFILE_NAME_MAX, checkProfileBio, checkProfileName } from '@/lib/publicUser';
import type { AvatarColor } from '@/types/user';
import { errorMessage } from '@/utils/error';
import { errorField, removeAvatar, updateProfile, uploadAvatar, type ProfileChanges } from './accountApi';
import { AvatarColorPicker } from './AvatarColorPicker';
import { MAX_SOURCE_MB, PhotoError, resizePhoto } from './resizePhoto';
import { useT } from '@/i18n/LocaleContext';
import type { Messages } from '@/i18n/messages';
import {
  ButtonSpinner,
  SettingsSection,
  primaryButtonClass,
  secondaryButtonClass,
} from './SettingsSection';

/** What Save will do with the photo */
type PhotoChange = { kind: 'keep' } | { kind: 'new'; blob: Blob; url: string } | { kind: 'remove' };

type ProfileErrors = Partial<Record<'name' | 'bio' | 'photo', string>>;

/** A photo the browser couldn't use → the sentence for it */
function photoErrorText(error: unknown, t: Messages): string {
  if (!(error instanceof PhotoError)) return t.account.profile.photoErrors.other;
  return error.code === 'tooLarge'
    ? t.account.profile.photoErrors.tooLarge(MAX_SOURCE_MB)
    : t.account.profile.photoErrors[error.code];
}

/**
 * Photo, avatar color, name and bio. Nothing is sent until Save: the big avatar previews the result (new
 * photo, removed photo → the letter, the color, the name's first letter), and Discard puts everything back.
 * A field without a draft (undefined) shows the account's current value, so a refresh from the server
 * shows through until the user edits that field.
 */
export function ProfileSection({ user }: { user: AuthUser }) {
  const { updateUser } = useAuth();
  const toast = useToast();
  const t = useT();

  const [nameDraft, setNameDraft] = useState<string | undefined>(undefined);
  const [bioDraft, setBioDraft] = useState<string | undefined>(undefined);
  const [colorDraft, setColorDraft] = useState<AvatarColor | null | undefined>(undefined);
  const [photo, setPhoto] = useState<PhotoChange>({ kind: 'keep' });
  const [preparingPhoto, setPreparingPhoto] = useState(false);
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const bioRef = useRef<HTMLTextAreaElement>(null);
  const bioId = useId();
  const photoStatusId = useId();

  const savedBio = user.bio ?? '';
  const savedColor = user.avatarColor ?? null;
  const name = nameDraft ?? user.name;
  const bio = bioDraft ?? savedBio;
  const color = colorDraft === undefined ? savedColor : colorDraft;
  const shownPhoto = photo.kind === 'new' ? photo.url : photo.kind === 'remove' ? null : user.avatar ?? null;

  // The preview's object URL lives as long as the staged photo: revoked when it's replaced, discarded,
  // saved, or the page is left
  const photoUrlRef = useRef<string | null>(null);
  const stagePhoto = (next: PhotoChange) => {
    if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current);
    photoUrlRef.current = next.kind === 'new' ? next.url : null;
    setPhoto(next);
  };
  // mountedRef: a resize still running when the page is left must not stage a photo (and an object URL
  // nobody would revoke) on the unmounted form. Set in the effect too — StrictMode runs it twice.
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current);
    };
  }, []);

  const nameChanged = nameDraft !== undefined && nameDraft.trim().replace(/\s+/g, ' ') !== user.name;
  const bioChanged = bioDraft !== undefined && bioDraft.trim() !== savedBio;
  const colorChanged = colorDraft !== undefined && colorDraft !== savedColor;
  const dirty = nameChanged || bioChanged || colorChanged || photo.kind !== 'keep';
  const busy = saving || preparingPhoto;

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // choosing the same file again still fires change
    if (!file) return;
    setErrors((prev) => ({ ...prev, photo: undefined }));
    setPreparingPhoto(true);
    try {
      const blob = await resizePhoto(file);
      if (!mountedRef.current) return;
      stagePhoto({ kind: 'new', blob, url: URL.createObjectURL(blob) });
    } catch (error) {
      setErrors((prev) => ({ ...prev, photo: photoErrorText(error, t) }));
    } finally {
      setPreparingPhoto(false);
    }
  };

  // "Remove": a staged new photo is dropped first (back to the saved one); a saved photo is marked for removal
  const handleRemovePhoto = () => {
    setErrors((prev) => ({ ...prev, photo: undefined }));
    if (photo.kind === 'new' && !user.avatar) stagePhoto({ kind: 'keep' });
    else stagePhoto({ kind: 'remove' });
  };

  const discard = () => {
    setNameDraft(undefined);
    setBioDraft(undefined);
    setColorDraft(undefined);
    stagePhoto({ kind: 'keep' });
    setErrors({});
    setFormError('');
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy || !dirty) return;

    const nextErrors: ProfileErrors = {};
    const changes: ProfileChanges = {};
    if (nameChanged) {
      const checked = checkProfileName(nameDraft, t);
      if ('error' in checked) nextErrors.name = checked.error;
      else changes.name = checked.value;
    }
    if (bioChanged) {
      const checked = checkProfileBio(bioDraft, t);
      if ('error' in checked) nextErrors.bio = checked.error;
      else changes.bio = checked.value;
    }
    if (colorChanged) changes.avatarColor = colorDraft;

    // Commit aria-invalid / aria-describedby before moving focus, so the error is read out
    flushSync(() => {
      setErrors(nextErrors);
      setFormError('');
    });
    if (nextErrors.name) return nameRef.current?.focus();
    if (nextErrors.bio) return bioRef.current?.focus();

    setSaving(true);
    const photoStep = photo.kind;
    let step: 'photo' | 'profile' = 'photo';
    try {
      // Each answer is the saved account, so the top bar and sidebar follow after every step — if the
      // profile step fails, the photo that was saved stays saved (and shown)
      if (photo.kind === 'new') updateUser(await uploadAvatar(photo.blob, t));
      else if (photo.kind === 'remove') updateUser(await removeAvatar(t));
      if (photo.kind !== 'keep') stagePhoto({ kind: 'keep' });

      step = 'profile';
      if (Object.keys(changes).length > 0) updateUser(await updateProfile(changes, t));
      setNameDraft(undefined);
      setBioDraft(undefined);
      setColorDraft(undefined);
      toast.success(photoStep === 'remove' ? t.account.profile.savedPhotoRemoved : t.account.profile.saved);
    } catch (error) {
      const message = errorMessage(error, t.account.profile.saveFailed);
      const field = errorField(error);
      if (field === 'name' || field === 'bio') {
        flushSync(() => setErrors({ [field]: message }));
        (field === 'name' ? nameRef : bioRef).current?.focus();
      } else if (step === 'photo') {
        setErrors({ photo: message });
      } else {
        setFormError(message);
      }
    } finally {
      setSaving(false);
    }
  };

  const photoStatusText = t.account.profile.photoStatus;
  const photoStatus = preparingPhoto
    ? photoStatusText.preparing
    : photo.kind === 'new'
      ? photoStatusText.staged
      : photo.kind === 'remove'
        ? photoStatusText.removing
        : shownPhoto
          ? photoStatusText.current
          : photoStatusText.none;

  const bioCount = bio.length;
  const bioDescribedBy = [errors.bio ? `${bioId}-error` : '', `${bioId}-count`].filter(Boolean).join(' ');

  return (
    <SettingsSection title={t.account.profile.title} description={t.account.profile.description}>
      <form noValidate onSubmit={handleSubmit}>
        <div className="grid gap-6 md:grid-cols-[176px_minmax(0,1fr)] md:gap-8">
          {/* Photo */}
          <div className="flex items-center gap-4 md:flex-col md:items-center md:text-center">
            <Avatar
              user={{ id: user.id, name: name.trim() || user.name, avatar: shownPhoto, avatarColor: color }}
              size={96}
              className="shadow-[0_12px_30px_-12px_rgba(0,0,0,0.7)]"
            />
            <div className="min-w-0 flex-1 md:flex-none">
              <div className="flex flex-wrap gap-2 md:justify-center">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={busy}
                  aria-describedby={photoStatusId}
                  className={`${secondaryButtonClass} h-9 px-3`}
                >
                  {preparingPhoto ? <ButtonSpinner /> : <Icon name="camera" className="h-4 w-4" />}
                  {shownPhoto ? t.account.profile.replacePhoto : t.account.profile.uploadPhoto}
                </button>
                {shownPhoto && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    disabled={busy}
                    className={`${secondaryButtonClass} h-9 px-3`}
                  >
                    <Icon name="trash" className="h-4 w-4" />
                    {t.account.profile.removePhoto}
                  </button>
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFile}
                tabIndex={-1}
                aria-hidden="true"
                className="sr-only"
              />
              <p id={photoStatusId} aria-live="polite" className="mt-2 text-xs text-ink-faint">
                {photoStatus}
              </p>
              {errors.photo && (
                <p role="alert" className="mt-1.5 text-[12.5px] text-rose-400">
                  {errors.photo}
                </p>
              )}
            </div>
          </div>

          {/* Fields */}
          <div className="min-w-0">
            <div className="mb-5">
              <AvatarColorPicker
                userId={user.id}
                name={name.trim() || user.name}
                value={color}
                onChange={(next) => setColorDraft(next)}
                disabled={saving}
              />
            </div>

            <AuthField
              ref={nameRef}
              label={t.account.profile.name}
              icon="user"
              name="name"
              type="text"
              autoComplete="name"
              dir="auto"
              maxLength={PROFILE_NAME_MAX}
              required
              value={name}
              onChange={(e) => {
                setNameDraft(e.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              error={errors.name}
            />

            <div className="mb-3.5">
              <label htmlFor={bioId} className="mb-1.5 block text-[13px] font-medium text-ink-muted">
                {t.account.profile.bio} <span className="font-normal text-ink-faint">{t.account.profile.optional}</span>
              </label>
              <textarea
                ref={bioRef}
                id={bioId}
                name="bio"
                rows={3}
                dir="auto"
                maxLength={PROFILE_BIO_MAX}
                placeholder={t.account.profile.bioPlaceholder}
                value={bio}
                onChange={(e) => {
                  setBioDraft(e.target.value);
                  if (errors.bio) setErrors((prev) => ({ ...prev, bio: undefined }));
                }}
                aria-invalid={errors.bio ? true : undefined}
                aria-describedby={bioDescribedBy}
                className={`block w-full resize-y rounded-xl border bg-white/[0.04] px-3.5 py-2.5 text-[15px] leading-relaxed text-ink outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-ink-faint focus:shadow-[0_0_0_3px_rgba(105,163,249,0.14)] motion-reduce:transition-none max-[480px]:text-base ${
                  errors.bio
                    ? 'border-tone-rose/60'
                    : 'border-line hover:border-line-strong focus:border-tone-blue/60 focus:hover:border-tone-blue/60'
                }`}
              />
              <div className="mt-1.5 flex items-start justify-between gap-3">
                {errors.bio ? (
                  <p id={`${bioId}-error`} className="text-[12.5px] text-rose-400">
                    {errors.bio}
                  </p>
                ) : (
                  <span />
                )}
                <span
                  id={`${bioId}-count`}
                  className={`flex-none text-xs tabular-nums ${
                    bioCount >= PROFILE_BIO_MAX ? 'text-rose-400' : 'text-ink-faint'
                  }`}
                >
                  {bioCount}/{PROFILE_BIO_MAX}
                  <span className="sr-only"> {t.account.profile.characters}</span>
                </span>
              </div>
            </div>

            <AuthFormError message={formError} />

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button type="submit" disabled={busy || !dirty} className={primaryButtonClass}>
                {saving ? <ButtonSpinner /> : <Icon name="save" className="h-4 w-4" />}
                {saving ? t.account.profile.saving : t.account.profile.save}
              </button>
              {dirty && (
                <button type="button" onClick={discard} disabled={saving} className={secondaryButtonClass}>
                  {t.account.profile.discard}
                </button>
              )}
              <span className="text-xs text-ink-faint" aria-live="polite">
                {dirty && !saving ? t.account.profile.unsaved : ''}
              </span>
            </div>
          </div>
        </div>
      </form>
    </SettingsSection>
  );
}

export default ProfileSection;
