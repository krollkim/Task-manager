import type { ShellMessages } from '../en/shell';

const shell: ShellMessages = {
  home: 'Task Manager — דף הבית',
  nav: {
    label: 'ניווט ראשי',
    phoneLabel: 'ניווט תחתון',
    section: 'סביבת עבודה',
    dashboard: 'לוח הבקרה',
    charts: 'גרפים',
    meetings: 'פגישות',
    chat: 'צ׳אט',
    spaces: 'מרחבים',
    mail: 'דואר',
    withOpen: (label, count) => `${label}, ${count === 1 ? 'משימה פתוחה אחת' : `${count} משימות פתוחות`}`,
    withUnread: (label, count) => `${label}, ${count === 1 ? 'שיחה אחת שלא נקראה' : `${count} שיחות שלא נקראו`}`,
  },
  personalWorkspace: 'סביבת עבודה אישית',
  newTask: 'משימה חדשה',
  viewYourProfile: 'הפרופיל שלך',
  yourProfile: (name) => `${name}, הפרופיל שלך`,
  logOut: 'התנתקות',
  loggedOut: 'ההתנתקות בוצעה',
  logOutFailed: (reason) => `ההתנתקות נכשלה: ${reason}`,
  menu: 'תפריט',
  openMenu: 'פתיחת התפריט',
  closeMenu: 'סגירת התפריט',
  userFallback: 'משתמש',
  search: {
    tasks: 'חיפוש משימות',
    placeholder: 'חיפוש משימות…',
    everything: 'חיפוש בכל המערכת',
    close: 'סגירת החיפוש',
    open: 'חיפוש',
    openPalette: 'פתיחת חלון הפקודות',
    palette: 'חלון הפקודות',
  },
  comingSoon: {
    badge: 'בקרוב',
    title: (name) => `${name} — בקרוב`,
    message: 'אנחנו עובדים על זה ממש עכשיו.',
    back: 'חזרה ללוח הבקרה',
  },
  mailPage: 'דואר והודעות',
  notFound: {
    title: 'הדף לא נמצא',
    message: 'הדף שחיפשת לא קיים או שהועבר למקום אחר. אפשר לחזור מכאן.',
    backToDashboard: 'חזרה ללוח הבקרה',
    backHome: 'חזרה לדף הבית',
  },
  crash: {
    title: 'אופס, משהו השתבש',
    message: 'אירעה שגיאה באחד מרכיבי הדף. אפשר לרענן את הדף או לנסות שוב מאוחר יותר.',
    refresh: 'רענון הדף',
    details: 'פרטי השגיאה',
  },
  errors: {
    network: 'שגיאת רשת — כדאי לבדוק את החיבור ולנסות שוב',
    requestFailed: (status) => `הבקשה נכשלה (${status})`,
  },
  confirm: 'אישור',
};

export default shell;
