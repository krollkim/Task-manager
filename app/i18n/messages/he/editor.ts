import type { EditorMessages } from '../en/editor';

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
  linkPlaceholder: 'https://… או name@example.com',
  linkInvalid: 'צריך כתובת אינטרנט (https://…) או כתובת אימייל.',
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
  retry: 'ניסיון חוזר',
  saveFallback: 'לא הצלחנו לשמור את הפרטים',
};

export default editor;
