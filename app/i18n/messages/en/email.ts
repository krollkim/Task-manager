// The password-reset emails (lib/emailTemplates.ts). English is the source: ../he/email.ts is typed against it.
// The brand stays "Task Manager" in every language.
const email = {
  brand: 'Task Manager',
  copyAddress: 'If the button doesn’t work, copy this address into your browser:',
  reset: {
    subject: 'Reset your Task Manager password',
    title: 'Choose a new password',
    intro: 'Someone asked to reset the password of your Task Manager account. If that was you, choose a new one here:',
    button: 'Choose a new password',
    linkWorksOnce: (minutes: number) => `The link works once, for ${minutes} minutes.`,
    notYou: 'If it wasn’t you, ignore this email — your password stays as it is.',
  },
  google: {
    subject: 'You sign in to Task Manager with Google',
    title: 'You sign in with Google',
    noPassword:
      'Someone asked to reset the password of your Task Manager account. Your account doesn’t have one: it was created with Google.',
    useGoogle: 'On the sign-in page, choose “Continue with Google”.',
    button: 'Go to sign in',
    notYou: 'If it wasn’t you, ignore this email — nothing has changed.',
  },
};

export type EmailMessages = typeof email;
export default email;
