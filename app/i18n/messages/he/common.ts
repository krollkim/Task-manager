import type { CommonMessages } from '../en/common';

const common: CommonMessages = {
  save: 'שמירה',
  cancel: 'ביטול',
  delete: 'מחיקה',
  edit: 'עריכה',
  close: 'סגירה',
  tryAgain: 'ניסיון נוסף',
  loading: 'בטעינה…',
  somethingWentWrong: 'משהו השתבש',
  or: 'או',
  dismissNotification: 'סגירת ההודעה',
  status: { todo: 'לביצוע', 'in-progress': 'בתהליך', done: 'הושלמה' },
  priority: { urgent: 'דחופה', high: 'גבוהה', medium: 'בינונית', low: 'נמוכה' },
  team: {
    defaultName: (firstName: string) => `\u200Fהצוות של \u2068${firstName}\u2069`,
    fallback: 'צוות',
  },
  language: {
    label: 'שפה',
    change: 'החלפת שפה:',
    description: 'השפה של התפריטים, הכפתורים וההודעות. משימות, פתקים והודעות נשארים בשפה שבה נכתבו.',
    saveFailed: 'לא הצלחנו לשמור את השפה בחשבון. היא תחול רק במכשיר הזה.',
    loadFailed: 'לא הצלחנו להחליף את השפה. כדאי לבדוק את החיבור ולנסות שוב.',
  },
};

export default common;
