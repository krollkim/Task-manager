// The rich-text editor of a ticket's details (components/editor). English is the source: ../he/editor.ts is
// typed against it. The text people type is user content and never passes through here.
const editor = {
  placeholder: 'Add details, steps, links…',
  toolbar: 'Formatting',
  bold: 'Bold',
  italic: 'Italic',
  underline: 'Underline',
  link: 'Link',
  heading: (level: number) => `Heading ${level}`,
  bulletList: 'Bulleted list',
  numberedList: 'Numbered list',
  quote: 'Quote',
  clearFormatting: 'Clear formatting',
  /** A tool's tooltip with its shortcut: "Bold (Ctrl+B)" */
  withShortcut: (label: string, shortcut: string) => `${label} (${shortcut})`,

  linkAddress: 'Link address',
  linkPlaceholder: 'https://… or name@example.com',
  linkInvalid: 'Use a web address (https://…) or an email address.',
  updateLink: 'Update',
  addLink: 'Add link',
  removeLink: 'Remove link',
  editLink: 'Edit',
  removeLinkShort: 'Remove',

  remoteChanged: 'Someone changed these details while you were editing.',
  showRemote: 'Updated elsewhere — show it',

  saving: 'Saving…',
  saved: 'Saved',
  saveFailed: (message: string) => `Couldn’t save — ${message}`,
  retry: 'Retry',
  /** When the server answers without a sentence of its own */
  saveFallback: 'Couldn’t save the details',
};

export type EditorMessages = typeof editor;
export default editor;
