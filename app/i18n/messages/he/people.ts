import type { PeopleMessages } from '../en/people';

/** Keeps a name in its own direction inside a Hebrew sentence (FSI … PDI, invisible) */
const bidi = (text: string) => `\u2068${text}\u2069`;

const people: PeopleMessages = {
  profile: {
    loading: 'טוענים את הפרופיל',
    notFoundTitle: 'הפרופיל לא נמצא',
    notFoundMessage: 'הפרופיל הזה לא קיים, או שהוא לא משותף איתך.',
    backToDashboard: 'חזרה ללוח הבקרה',
    loadFailedTitle: 'לא הצלחנו לטעון את הפרופיל',
    loadFailed: 'לא הצלחנו לטעון את הפרופיל',
    onlineNow: 'אונליין עכשיו',
    online: (name) => `${bidi(name)}, אונליין`,
    memberSince: (date) => `הצטרפות: ${date}`,
    you: '(אני)',
    noBio: 'עדיין אין תיאור אישי — אפשר להוסיף אותו בהגדרות.',
    editProfile: 'עריכת הפרופיל',
    message: 'הודעה',
  },
  teams: {
    yours: 'הצוותים שלך',
    shared: 'צוותים משותפים',
    noneSelf: 'עדיין אין לך צוות — אפשר להזמין מישהו מחלונית הצוות בלוח הבקרה.',
    noneShared: 'אין צוות משותף.',
    yourTeam: 'הצוות שלך',
    sharedWorkspace: 'סביבת עבודה משותפת',
  },
  friendship: {
    add: 'הוספה לחברים',
    sending: 'שולחים…',
    requestSent: 'הבקשה נשלחה',
    cancelRequest: 'ביטול הבקשה',
    cancelling: 'מבטלים…',
    accept: 'אישור הבקשה',
    accepting: 'מאשרים…',
    decline: 'דחייה',
    declining: 'דוחים…',
    friends: 'חברים',
    unfriend: 'הסרה מהחברים',
    removing: 'מסירים…',
    confirmTitle: (name) => `להסיר את ${bidi(name)} מהחברים?`,
    confirmMessage: 'אפשר לשלוח בקשת חברות חדשה בהמשך.',
    nowFriends: (name) => `מעכשיו ${bidi(name)} ברשימת החברים שלך`,
    requestSentTo: (name) => `בקשת החברות נשלחה אל ${bidi(name)}`,
    requestCancelled: 'בקשת החברות בוטלה',
    declined: (name) => `הבקשה של ${bidi(name)} נדחתה`,
    unfriended: (name) => `החברות עם ${bidi(name)} הוסרה`,
    sendFailed: 'לא הצלחנו לשלוח את הבקשה',
    acceptFailed: 'לא הצלחנו לאשר את הבקשה',
    declineFailed: 'לא הצלחנו לדחות את הבקשה',
    updateFailed: 'לא הצלחנו לעדכן את החברות',
  },
  justNow: 'הרגע',
};

export default people;
