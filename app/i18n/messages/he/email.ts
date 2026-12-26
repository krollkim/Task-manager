import type { EmailMessages } from '../en/email';

const email: EmailMessages = {
  brand: 'Task Manager',
  copyAddress: 'אם הכפתור לא עובד, אפשר להעתיק את הכתובת הזו לדפדפן:',
  reset: {
    subject: 'איפוס הסיסמה ב־Task Manager',
    title: 'בחירת סיסמה חדשה',
    intro: 'התקבלה בקשה לאפס את הסיסמה של החשבון שלך ב־Task Manager. אם הבקשה הגיעה ממך, אפשר לבחור סיסמה חדשה כאן:',
    button: 'בחירת סיסמה חדשה',
    linkWorksOnce: (minutes: number) => `הקישור תקף לשימוש אחד בלבד, במשך ${minutes} דקות.`,
    notYou: 'אם הבקשה לא הגיעה ממך, אפשר להתעלם מהאימייל הזה — הסיסמה נשארת כפי שהיא.',
  },
  google: {
    subject: 'ההתחברות ל־Task Manager היא דרך Google',
    title: 'ההתחברות היא דרך Google',
    noPassword: 'התקבלה בקשה לאפס את הסיסמה של החשבון שלך ב־Task Manager. לחשבון הזה אין סיסמה: הוא נוצר דרך Google.',
    useGoogle: 'בדף ההתחברות צריך לבחור "התחברות עם Google".',
    button: 'מעבר להתחברות',
    notYou: 'אם הבקשה לא הגיעה ממך, אפשר להתעלם מהאימייל הזה — שום דבר לא השתנה.',
  },
};

export default email;
