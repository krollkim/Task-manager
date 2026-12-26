// Words every area uses. English is the source: the Hebrew file is typed against this one, so a missing or
// extra key, or a function with other parameters, fails tsc. Values are strings, or functions for text
// with numbers / names in it (plurals live inside the function).
const common = {
  save: 'Save',
  cancel: 'Cancel',
  delete: 'Delete',
  edit: 'Edit',
  close: 'Close',
  tryAgain: 'Try again',
  loading: 'Loading…',
  somethingWentWrong: 'Something went wrong',
  or: 'or',
  dismissNotification: 'Dismiss notification',
  status: { todo: 'To do', 'in-progress': 'In progress', done: 'Completed' },
  priority: { urgent: 'Urgent', high: 'High', medium: 'Medium', low: 'Low' },
  team: {
    /** A team nobody renamed is called after its owner (use teamName() from '@/i18n/teamName') */
    defaultName: (firstName: string) => `${firstName}’s team`,
    /** …when the owner's account is gone */
    fallback: 'Team',
  },
  language: {
    label: 'Language',
    /** Before the other language's name, which follows in its own language ("Change language: עברית") */
    change: 'Change language:',
    description:
      'The language of menus, buttons and messages. Tasks, notes and messages keep the language they were written in.',
    saveFailed: 'Couldn’t save the language to your account. It will apply on this device only.',
  },
};

export type CommonMessages = typeof common;
export default common;
