import type { MeetingsMessages } from '../en/meetings';

/** Keeps a name in its own direction inside a Hebrew sentence (FSI … PDI, invisible) */
const bidi = (text: string) => `\u2068${text}\u2069`;

const meetingCount = (n: number) => (n === 1 ? 'פגישה אחת' : `${n} פגישות`);

/** "+יום", "+שבוע" — the +1d / +7d buttons */
const plusDays = (days: number) => (days === 1 ? '+יום' : days === 7 ? '+שבוע' : `+${days} ימים`);
const byDays = (days: number) => (days === 1 ? 'ביום' : days === 7 ? 'בשבוע' : `ב־${days} ימים`);

const meetings: MeetingsMessages = {
  metaTitle: 'פגישות · Task Manager',
  views: { label: 'תצוגה', upcoming: 'הקרובות', calendar: 'יומן' },
  newMeeting: 'פגישה חדשה',
  meetingCount,
  day: { today: 'היום', tomorrow: 'מחר', yesterday: 'אתמול' },
  untitled: 'פגישה ללא כותרת',
  time: { until: (time) => `עד ${time}`, allDay: 'כל היום' },
  repeat: { DAILY: 'יומית', WEEKLY: 'שבועית', MONTHLY: 'חודשית', YEARLY: 'שנתית', other: 'חוזרת' },
  repeatSpoken: {
    DAILY: 'חוזרת כל יום',
    WEEKLY: 'חוזרת כל שבוע',
    MONTHLY: 'חוזרת כל חודש',
    YEARLY: 'חוזרת כל שנה',
    other: 'פגישה חוזרת',
  },
  now: 'עכשיו',
  ended: 'הסתיימה',
  spokenNow: 'מתקיימת עכשיו',
  spokenEnded: 'הסתיימה',
  row: {
    openToEdit: (label) => `${label}. פתיחה לעריכה`,
    actions: (title) => `פעולות עבור ${bidi(title)}`,
    plusDays,
    moveLater: (days) => `דחייה ${byDays(days)}`,
    moveLaterLabel: (title, days) => `דחיית ${bidi(title)} ${byDays(days)}`,
    deleteOccurrence: 'מחיקת המופע הזה',
    deleteMeeting: 'מחיקת הפגישה',
    deleteOccurrenceLabel: (title) => `מחיקת המופע הזה של ${bidi(title)}`,
    deleteLabel: (title) => `מחיקת ${bidi(title)}`,
  },
  list: {
    which: 'אילו פגישות',
    next: (days) => `${days} הימים הבאים`,
    past: (days) => `${days} הימים האחרונים`,
    summaryNext: (n, days) => `${meetingCount(n)} ב־${days} הימים הבאים`,
    summaryPast: (n, days) => `${meetingCount(n)} ב־${days} הימים האחרונים`,
    emptyNextTitle: 'אין פגישות קרובות',
    emptyNextBody: (days) => `אין שום דבר ב־${days} הימים הבאים.`,
    emptyPastTitle: (days) => `לא היו פגישות ב־${days} הימים האחרונים`,
  },
  calendar: {
    month: 'חודש',
    today: 'היום',
    previousMonth: 'החודש הקודם',
    nextMonth: 'החודש הבא',
    showing: (month) => `מוצג: ${month}. הכפתור "היום" מחזיר לחודש הנוכחי.`,
    noMeetings: 'אין פגישות',
    newOn: (day) => `פגישה חדשה ב${day}`,
    add: 'הוספה',
    nothingToday: 'אין שום דבר מתוכנן להיום.',
    nothingOnDay: 'אין שום דבר מתוכנן ליום הזה.',
  },
  loading: 'טוענים את הפגישות…',
  loadFailed: 'לא הצלחנו לטעון את הפגישות',
  loadError: (message) => `לא הצלחנו לטעון את הפגישות: ${message}`,
  retry: 'ניסיון נוסף',
  actions: {
    occurrenceUpdated: 'המופע עודכן',
    followingUpdated: 'המופע הזה והבאים אחריו עודכנו',
    seriesUpdated: 'הסדרה עודכנה',
    movedTo: (day) => `הפגישה הועברה ל${day}`,
    updated: 'הפגישה עודכנה',
    recurringCreated: 'נוצרה פגישה חוזרת',
    created: 'הפגישה נוצרה',
    deleteFailed: 'לא הצלחנו למחוק את הפגישה',
    moveFailed: 'לא הצלחנו להעביר את הפגישה',
    failedWith: (prefix, reason) => `${prefix}: ${reason}`,
  },
  deleteCopy: {
    thisTitle: 'למחוק את המופע הזה?',
    thisMessage: (name, day) =>
      `רק המופע של ${bidi(name)} ${day ? `ב${day}` : 'בתאריך הזה'} יימחק. שאר הסדרה תישאר.`,
    thisDone: 'המופע נמחק',
    followingTitle: 'למחוק את המופע הזה ואת כל הבאים אחריו?',
    followingMessage: (name, day) =>
      `הפגישה ${bidi(name)} תימחק החל ${day ? `מ${day}` : 'מהתאריך הזה'}. מופעים קודמים יישארו.`,
    followingDone: 'המופע הזה והבאים אחריו נמחקו',
    allTitle: 'למחוק את כל הסדרה?',
    allMessage: (name) => `כל המופעים של ${bidi(name)} יימחקו.`,
    allDone: 'הסדרה נמחקה',
    oneTitle: 'למחוק את הפגישה?',
    oneMessage: (name) => `הפגישה ${bidi(name)} תימחק לצמיתות.`,
    oneDone: 'הפגישה נמחקה',
  },
};

export default meetings;
