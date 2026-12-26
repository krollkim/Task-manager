// The account: the top bar's avatar menu and the Settings page (profile, photo, color, account, password,
// session). English is the source: ../he/account.ts is typed against it.
const account = {
  /** Browser tab title of /settings */
  metaTitle: 'Settings · Task Manager',
  menu: {
    /** The avatar button's accessible name */
    label: (name: string) => `Account menu, signed in as ${name}`,
    viewProfile: 'View profile',
    settings: 'Settings',
  },
  settings: {
    title: 'Settings',
    loading: 'Loading your settings…',
    loadFailed: 'Could not load your settings.',
    sessionTitle: 'Session',
    sessionDescription: 'Log out of Task Manager on this device.',
    loggingOut: 'Logging out…',
  },
  profile: {
    title: 'Profile',
    description: 'How you appear to your teammates.',
    uploadPhoto: 'Upload photo',
    replacePhoto: 'Replace photo',
    removePhoto: 'Remove',
    photoStatus: {
      preparing: 'Preparing your photo…',
      staged: 'New photo — save to apply it.',
      removing: 'Your photo will be removed and your initial shown instead — save to apply.',
      current: 'JPEG, PNG or WebP. It’s cropped to a square.',
      none: 'No photo — your initial is shown on your color. JPEG, PNG or WebP.',
    },
    /** resizePhoto.ts PhotoError codes */
    photoErrors: {
      tooLarge: (megabytes: number) => `That image is too large — pick one under ${megabytes} MB.`,
      unreadable: 'That file isn’t an image we can read. Try a JPEG, PNG or WebP.',
      unsupported: 'Your browser couldn’t process that image.',
      empty: 'That image is empty.',
      other: 'Couldn’t read that image. Try another one.',
    },
    name: 'Name',
    bio: 'Bio',
    optional: '(optional)',
    bioPlaceholder: 'A line about you — what you work on, where you are…',
    /** After the "12/280" counter, for screen readers */
    characters: 'characters',
    save: 'Save changes',
    saving: 'Saving…',
    discard: 'Discard',
    unsaved: 'You have unsaved changes.',
    saved: 'Profile saved',
    savedPhotoRemoved: 'Profile saved — your initial shows instead of a photo',
    saveFailed: 'Could not save your profile.',
  },
  color: {
    label: 'Avatar color',
    useDefault: 'Use default',
    names: {
      violet: 'Violet',
      blue: 'Blue',
      teal: 'Teal',
      green: 'Green',
      amber: 'Amber',
      rose: 'Rose',
      pink: 'Pink',
      slate: 'Slate',
    },
    /** After a swatch's name for screen readers: "Blue (default)" */
    defaultMark: '(default)',
    hintDefault: (color: string) => `Using the default color (${color}). Shown when you have no photo.`,
    hint: 'Shown when you have no photo.',
  },
  details: {
    title: 'Account',
    description: 'Your sign-in details.',
    email: 'Email',
    signInMethod: 'Sign-in method',
    memberSince: 'Member since',
    method: { password: 'Password', google: 'Google', both: 'Password and Google' },
    passwordHeading: 'Password',
    googleOnly:
      'You sign in with Google, so there’s no password to change here. Your Google account keeps your sign-in secure.',
  },
  password: {
    current: 'Current password',
    enterCurrent: 'Enter your current password.',
    sameAsCurrent: 'Choose a password that’s different from your current one.',
    change: 'Change password',
    changing: 'Changing…',
    changed: 'Password changed',
    changeFailed: 'Could not change your password.',
  },
  /** accountApi.ts — only when the server answered without a message of its own */
  requests: {
    saveProfileFailed: 'Could not save your profile',
    changePasswordFailed: 'Could not change your password',
    savePhotoFailed: 'Could not save your photo',
    removePhotoFailed: 'Could not remove your photo',
  },
};

export type AccountMessages = typeof account;
export default account;
