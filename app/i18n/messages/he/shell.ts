import type { ShellMessages } from '../en/shell';

const shell: ShellMessages = {
  home: 'Task Manager – דף הבית',
  nav: {
    label: 'ניווט ראשי',
    phoneLabel: 'ניווט',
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
    openPalette: 'פתיחת לוח הפקודות',
    palette: 'לוח הפקודות',
  },
};

export default shell;
