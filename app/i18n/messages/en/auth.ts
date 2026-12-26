// Signed-out pages: sign in, sign up, forgot / reset password, the invite (join) page, and the session
// check (expired, "Can't reach the server"). English is the source: ../he/auth.ts is typed against it.
const auth = {
  fields: {
    email: 'Email',
    emailPlaceholder: 'you@example.com',
    password: 'Password',
    passwordPlaceholder: 'Your password',
    name: 'Name',
    namePlaceholder: 'Your name',
    newPassword: 'New password',
    confirmNewPassword: 'Confirm new password',
    /** Placeholder of a new password field */
    newPasswordPlaceholder: (min: number) => `At least ${min} characters`,
    showPassword: 'Show password',
    hidePassword: 'Hide password',
  },
  errors: {
    invalidEmail: 'Enter a valid email address.',
    enterPassword: 'Enter your password.',
    enterName: 'Enter your name.',
    passwordsDontMatch: 'The passwords don’t match.',
  },
  /** utils/passwordRules.ts — the rules for a new password (sign up, reset, change), client and server */
  password: {
    empty: 'Enter a password.',
    emptyNew: 'Enter a new password.',
    tooShort: (min: number) => `Use at least ${min} characters.`,
    tooLong: (maxBytes: number) =>
      `That password is too long — keep it to ${maxBytes} characters (fewer with emoji or non-Latin letters).`,
  },
  login: {
    title: 'Welcome back',
    subtitle: 'Sign in to continue managing your tasks.',
    noAccount: 'Don’t have an account?',
    createOne: 'Create one',
    forgotPassword: 'Forgot password?',
    submit: 'Sign in',
    submitting: 'Signing in…',
    failed: 'Sign in failed. Please try again.',
  },
  register: {
    title: 'Create your account',
    subtitle: 'Start organizing your tasks in minutes.',
    haveAccount: 'Already have an account?',
    signIn: 'Sign in',
    submit: 'Create account',
    submitting: 'Creating account…',
    failed: 'Could not create your account. Please try again.',
  },
  google: {
    continue: 'Continue with Google',
    opening: 'Opening Google…',
    /** /login?google=<code> after the Google round trip */
    cancelled: 'Google sign-in was cancelled.',
    unavailable: 'Google sign-in isn’t set up yet.',
    failed: 'Google sign-in didn’t work — please try again.',
  },
  forgot: {
    title: 'Forgot your password?',
    subtitle: 'Enter your email and we’ll send you a link to choose a new one.',
    submit: 'Send the link',
    submitting: 'Sending…',
    failed: 'Could not send the link. Please try again.',
    sentTitle: 'Check your email',
    sentSubtitle: 'The link works once, for 30 minutes.',
    /** {email} is shown in bold */
    sent: 'If there’s an account for {email}, a link to choose a new password is on its way. Nothing after a few minutes? Look in your spam folder.',
    again: 'Try again or use another email',
    backToSignIn: 'Back to sign in',
  },
  reset: {
    title: 'Choose a new password',
    forEmail: (email: string) => `For ${email}`,
    submit: 'Save and sign in',
    submitting: 'Saving…',
    changed: 'Password changed — you’re signed in',
    failed: 'Could not change your password. Please try again.',
    goneTitle: 'This link no longer works',
    goneSubtitle: 'It was already used, or it’s more than 30 minutes old.',
    sendNewLink: 'Send me a new link',
    checkFailedTitle: 'Couldn’t check the link',
    checkFailed: 'Could not check the link.',
  },
  session: {
    unreachableTitle: 'Can’t reach the server',
    checkFailed: 'Could not check your session.',
    retryingNote: 'Trying again automatically — this page continues by itself once the server answers.',
    checking: 'Checking…',
    /** Why the session check failed: the server answered with an error… */
    serverProblem: (status: number) => `The server ran into a problem (${status}).`,
    /** …or didn't answer at all */
    noAnswer: 'The server isn’t answering — it may be restarting, or you’re offline.',
    expired: 'Your session expired — please log in again',
    redirecting: 'Redirecting…',
  },
  /** services/AuthServices.ts — only when the server answered without a message of its own */
  requests: {
    registerFailed: 'Registration failed',
    loginFailed: 'Login failed',
    sendLinkFailed: 'Could not send the link',
    checkLinkFailed: 'Could not check the link',
    changePasswordFailed: 'Could not change your password',
    logoutFailed: 'Logout failed',
  },
  /** The page behind an invite link (/join/<token>) */
  join: {
    joiningTitle: 'Joining the team…',
    joiningSubtitle: 'Accepting your invite.',
    joinedTitle: 'You’re in',
    joinedSubtitle: 'Invite accepted — taking you to your dashboard…',
    goToDashboard: 'Go to dashboard',
    alreadyTitle: 'You’re already in this team',
    alreadySubtitle: 'You’re a member of this team already, so there’s nothing to accept.',
    signInTitle: 'Sign in to join the team',
    signInSentTo: (email: string) =>
      `This invite was sent to ${email}. Sign in with that account (or create it) — you’ll come right back here to join.`,
    signInAnyone: 'Sign in (or create an account) — you’ll come right back here to join.',
    signIn: 'Sign in',
    createAccount: 'Create an account',
    invalidTitle: 'This invite can’t be used',
    invalid: 'This invite link is invalid or has expired.',
    askForNewLink: 'Ask the person who invited you for a new link.',
    goToApp: 'Go to Task Manager',
    failedTitle: 'Couldn’t accept the invite',
    checkFailed: (status: number) => `Could not check the invite (HTTP ${status}).`,
    acceptFailed: (status: number) => `Could not accept the invite (HTTP ${status}).`,
    unreachable: 'Could not reach the server. Check your connection and try again.',
  },
};

export type AuthMessages = typeof auth;
export default auth;
