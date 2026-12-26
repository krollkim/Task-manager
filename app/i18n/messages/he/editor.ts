import type { EditorMessages } from '../en/editor';

/** Keeps a Latin fragment ("https://…", "mailto:") left to right inside a Hebrew sentence (LRI … PDI, invisible) */
const ltr = (text: string) => `\u2066${text}\u2069`;

const editor: EditorMessages = {
  placeholder: 'הוספת פרטים, שלבים, קישורים…',
  toolbar: 'עיצוב טקסט',
  bold: 'מודגש',
  italic: 'נטוי',
  underline: 'קו תחתון',
  link: 'קישור',
  heading: (level: number) => `כותרת ${level}`,
  bulletList: 'רשימת תבליטים',
  numberedList: 'רשימה ממוספרת',
  quote: 'ציטוט',
  clearFormatting: 'ניקוי עיצוב',
  withShortcut: (label: string, shortcut: string) => `${label} (${shortcut})`,

  linkAddress: 'כתובת הקישור',
  linkPlaceholder: `${ltr('https://…')} או ${ltr('name@example.com')}`,
  linkInvalid: `צריך כתובת אינטרנט (${ltr('https://…')}) או כתובת אימייל.`,
  updateLink: 'עדכון',
  addLink: 'הוספת קישור',
  removeLink: 'הסרת הקישור',
  editLink: 'עריכה',
  removeLinkShort: 'הסרה',

  remoteChanged: 'מישהו שינה את הפרטים האלה בזמן העריכה.',
  showRemote: 'עודכן במקום אחר — הצגת העדכון',

  saving: 'בשמירה…',
  saved: 'נשמר',
  saveFailed: (message: string) => `השמירה נכשלה — ${message}`,
  retry: 'ניסיון נוסף',
  saveFallback: 'לא הצלחנו לשמור את הפרטים',
};

export default editor;
