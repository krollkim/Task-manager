import type { NotificationsMessages } from '../en/notifications';

/** Keeps a name in its own direction inside a Hebrew sentence (FSI … PDI, invisible) */
const bidi = (text: string) => `\u2068${text}\u2069`;

// The sentences don't make the actor the subject of a verb: Hebrew verbs carry gender, and the app doesn't
// know it ("בקשת חברות מאת…", "…אושרה על ידי…", "קיבלת…").
const notifications: NotificationsMessages = {
  title: 'התראות',
  button: (unread) =>
    unread === 0 ? 'התראות' : unread === 1 ? 'התראות (אחת שלא נקראה)' : `התראות (${unread} שלא נקראו)`,
  loading: 'טוענים את ההתראות…',
  loadFailed: 'לא הצלחנו לטעון את ההתראות',
  loadFailedRequest: 'לא הצלחנו לטעון את ההתראות',
  empty: 'עדיין אין התראות',
  markAllRead: 'סימון הכול כנקרא',
  unread: '(לא נקראה)',
  friendsNow: 'החברות אושרה',
  noLongerPending: 'כבר לא ממתינה',
  accept: 'אישור',
  decline: 'דחייה',
  acceptLabel: (name) => `אישור בקשת החברות של ${bidi(name)}`,
  declineLabel: (name) => `דחיית בקשת החברות של ${bidi(name)}`,
  item: {
    friendRequest: 'בקשת חברות חדשה מאת {actor}',
    friendAccepted: 'בקשת החברות שלך אושרה על ידי {actor}',
    teamJoined: 'הצטרפות חדשה ל"{team}": {actor}',
    teamJoinedYours: 'הצטרפות חדשה לצוות שלך: {actor}',
    taskAssigned: 'הוקצתה לך משימה מאת {actor}: {task}',
    taskAssignedIn: 'הוקצתה לך משימה ב"{team}" מאת {actor}: {task}',
    aTask: 'משימה ללא כותרת',
    madeAdmin: 'קיבלת הרשאות מנהל ב"{team}" מאת {actor}',
    madeAdminNoTeam: 'קיבלת הרשאות מנהל בצוות מאת {actor}',
    madeMember: 'התפקיד שלך ב"{team}" שונה לחבר צוות על ידי {actor}',
    madeMemberNoTeam: 'התפקיד שלך בצוות שונה לחבר צוות על ידי {actor}',
    roleChanged: 'התפקיד שלך ב"{team}" שונה על ידי {actor}',
    roleChangedNoTeam: 'התפקיד שלך בצוות שונה על ידי {actor}',
    other: 'התראה חדשה מאת {actor}',
  },
};

export default notifications;
