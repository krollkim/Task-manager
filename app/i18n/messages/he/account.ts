import type { AccountMessages } from '../en/account';

/** Keeps a name in its own direction inside a Hebrew sentence (FSI … PDI, invisible) */
const bidi = (text: string) => `\u2068${text}\u2069`;

const account: AccountMessages = {
  metaTitle: 'הגדרות · Task Manager',
  menu: {
    label: (name) => `תפריט החשבון של ${bidi(name)}`,
    viewProfile: 'הפרופיל שלי',
    settings: 'הגדרות',
  },
  settings: {
    title: 'הגדרות',
    loading: 'טוענים את ההגדרות…',
    loadFailed: 'לא הצלחנו לטעון את ההגדרות.',
    sessionTitle: 'התחברות',
    sessionDescription: 'התנתקות מ־Task Manager במכשיר הזה.',
    loggingOut: 'מתנתקים…',
  },
  profile: {
    title: 'פרופיל',
    description: 'כך חברי הצוות רואים אותך.',
    uploadPhoto: 'העלאת תמונה',
    replacePhoto: 'החלפת התמונה',
    removePhoto: 'הסרה',
    photoStatus: {
      preparing: 'מכינים את התמונה…',
      staged: 'תמונה חדשה — היא תחול אחרי השמירה.',
      removing: 'התמונה תוסר ובמקומה תוצג האות הראשונה של השם — אחרי השמירה.',
      current: 'JPEG‏, PNG או WebP. התמונה נחתכת לריבוע.',
      none: 'אין תמונה — מוצגת האות הראשונה של השם על הצבע שלך. JPEG‏, PNG או WebP.',
    },
    photoErrors: {
      tooLarge: (megabytes) => `התמונה גדולה מדי — אפשר לבחור תמונה של עד ${megabytes} MB.`,
      unreadable: 'אי אפשר לקרוא את הקובץ כתמונה. אפשר לנסות JPEG‏, PNG או WebP.',
      unsupported: 'הדפדפן לא הצליח לעבד את התמונה.',
      empty: 'התמונה ריקה.',
      other: 'לא הצלחנו לקרוא את התמונה. אפשר לנסות תמונה אחרת.',
    },
    name: 'שם',
    bio: 'תיאור אישי',
    optional: '(לא חובה)',
    bioPlaceholder: 'שורה עליך — במה עובדים, איפה נמצאים…',
    characters: 'תווים',
    save: 'שמירת השינויים',
    saving: 'שומרים…',
    discard: 'ביטול השינויים',
    unsaved: 'יש שינויים שלא נשמרו.',
    saved: 'הפרופיל נשמר',
    savedPhotoRemoved: 'הפרופיל נשמר — במקום תמונה מוצגת האות הראשונה של השם',
    saveFailed: 'לא הצלחנו לשמור את הפרופיל.',
  },
  color: {
    label: 'צבע האווטאר',
    useDefault: 'צבע ברירת המחדל',
    names: {
      violet: 'סגול',
      blue: 'כחול',
      teal: 'טורקיז',
      green: 'ירוק',
      amber: 'ענבר',
      rose: 'ורוד־אדום',
      pink: 'ורוד',
      slate: 'אפור',
    },
    defaultMark: '(ברירת מחדל)',
    hintDefault: (color) => `צבע ברירת המחדל (${color}). מוצג כשאין תמונה.`,
    hint: 'מוצג כשאין תמונה.',
  },
  details: {
    title: 'חשבון',
    description: 'פרטי ההתחברות שלך.',
    email: 'אימייל',
    signInMethod: 'שיטת התחברות',
    memberSince: 'תאריך הצטרפות',
    method: { password: 'סיסמה', google: 'Google', both: 'סיסמה ו־Google' },
    passwordHeading: 'סיסמה',
    googleOnly: 'ההתחברות שלך היא דרך Google, ולכן אין כאן סיסמה לשנות. חשבון Google שומר על אבטחת ההתחברות.',
  },
  password: {
    current: 'הסיסמה הנוכחית',
    enterCurrent: 'יש להזין את הסיסמה הנוכחית.',
    sameAsCurrent: 'הסיסמה החדשה צריכה להיות שונה מהנוכחית.',
    change: 'שינוי הסיסמה',
    changing: 'משנים…',
    changed: 'הסיסמה שונתה',
    changeFailed: 'לא הצלחנו לשנות את הסיסמה.',
  },
  requests: {
    saveProfileFailed: 'לא הצלחנו לשמור את הפרופיל',
    changePasswordFailed: 'לא הצלחנו לשנות את הסיסמה',
    savePhotoFailed: 'לא הצלחנו לשמור את התמונה',
    removePhotoFailed: 'לא הצלחנו להסיר את התמונה',
  },
};

export default account;
