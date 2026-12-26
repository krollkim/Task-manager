import type { ChartsMessages } from '../en/charts';

const days = (n: number) => (n === 1 ? 'יום אחד' : n === 2 ? 'יומיים' : `${n} ימים`);
const tasks = (n: number) => (n === 1 ? 'משימה אחת' : `${n} משימות`);

const charts: ChartsMessages = {
  metaTitle: 'גרפים · Task Manager',
  loading: 'טוענים את הנתונים…',
  loadFailed: 'לא הצלחנו לטעון את הנתונים: ',
  refreshFailed: 'לא הצלחנו לרענן את הנתונים — מוצגים הנתונים האחרונים: ',
  retry: 'ניסיון נוסף',
  retrying: 'מנסים שוב…',
  empty: {
    title: 'הנתונים יופיעו כאן אחרי השלמת משימה',
    body: 'כמה משימות הושלמו, הרצף ועד כמה משימות מסתיימות בזמן — הכול יופיע כאן.',
    goToTasks: 'מעבר למשימות',
  },
  ranges: {
    label: 'טווח זמן',
    button: { '7d': '7 ימים', '30d': '30 יום', '12w': '12 שבועות' },
    caption: { '7d': '7 הימים האחרונים', '30d': '30 הימים האחרונים', '12w': '12 השבועות האחרונים' },
    period: { '7d': '7 הימים האחרונים', '30d': '30 הימים האחרונים', '12w': '12 השבועות האחרונים' },
  },
  bucket: {
    today: 'היום',
    todayWith: (day) => `היום, ${day}`,
    onDay: (day) => `ב${day}`,
    todayPhrase: 'היום',
    thisWeek: 'השבוע',
    thisWeekFrom: (day) => `השבוע עד עכשיו, מ־${day}`,
    weekOf: (day) => `השבוע של ${day}`,
    thisWeekPhrase: 'השבוע',
    inWeekOf: (day) => `בשבוע של ${day}`,
  },
  overTime: 'לאורך זמן',
  rightNow: 'כרגע',
  series: { completed: 'הושלמו', created: 'נוצרו' },
  columns: { completed: 'הושלמו', created: 'נוצרו' },
  rowHeader: { day: 'יום', week: 'שבוע' },
  completed: {
    title: 'הושלמו',
    unit: (n) => (n === 1 ? 'משימה הושלמה' : 'משימות הושלמו'),
    average: (average, unit, most, when) =>
      `${average} ${unit === 'day' ? 'ביום' : 'בשבוע'} בממוצע · הכי הרבה: ${most} ${when}`,
    chartTitle: (unit, period) => `משימות שהושלמו ${unit === 'day' ? 'בכל יום' : 'בכל שבוע'}, ${period}`,
    description: (total, unit, most, when) =>
      `${total} בסך הכול; הכי הרבה ${unit === 'day' ? 'ביום אחד' : 'בשבוע אחד'}: ${most}, ${when}.`,
    none: (period) => `לא הושלמו משימות ב־${period}.`,
  },
  createdVsCompleted: {
    title: 'נוצרו מול הושלמו',
    moreCreated: (n) => (n === 1 ? 'נוצרה משימה אחת יותר משהושלמו' : `נוצרו ${n} משימות יותר משהושלמו`),
    moreCompleted: (n) => (n === 1 ? 'הושלמה משימה אחת יותר משנוצרו' : `הושלמו ${n} משימות יותר משנוצרו`),
    even: 'הושלמו בדיוק כמה משימות שנוצרו',
    chartTitle: (unit, period) => `משימות שנוצרו והושלמו ${unit === 'day' ? 'בכל יום' : 'בכל שבוע'}, ${period}`,
    description: (created, completed) => `בסך הכול נוצרו ${created} והושלמו ${completed}.`,
    none: (period) => `לא נוצרו ולא הושלמו משימות ב־${period}.`,
  },
  plotHint: (title, unit) =>
    `${title}. אפשר לעבור בין ${unit === 'day' ? 'הימים' : 'השבועות'} עם מקשי החיצים ימינה ושמאלה.`,
  chart: 'גרף',
  table: 'טבלה',
  status: {
    title: 'סטטוס',
    caption: 'כל המשימות',
    unit: (n) => (n === 1 ? 'משימה' : 'משימות'),
    summary: (parts) => `משימות לפי סטטוס: ${parts}`,
  },
  priority: {
    title: 'פתוחות לפי עדיפות',
    caption: 'משימות פתוחות',
    unit: (n) => (n === 1 ? 'פתוחה' : 'פתוחות'),
    overdue: (n) => `${n} באיחור`,
    dueToday: (n) => `${n} עם תאריך יעד היום`,
    nothingOverdue: 'אין משימות באיחור',
    none: 'אין משימות פתוחות — הכול הושלם.',
    summary: (parts) => `משימות פתוחות לפי עדיפות: ${parts}`,
  },
  tiles: {
    label: 'עיקרי הנתונים',
    week: 'הושלמו השבוע',
    lastWeek: (n) => `${n} בשבוע שעבר`,
    rate: 'שיעור השלמה',
    noTasks: 'אין משימות',
    rateDetail: (completed, all) => `${completed} מתוך ${tasks(all)}`,
    onTime: 'בזמן',
    noData: 'עדיין אין נתונים',
    onTimeDetail: (onTime, withDue) => `${onTime} מתוך ${withDue} הושלמו עד תאריך היעד`,
    onTimeNone: 'עדיין אין משימות שהושלמו עם תאריך יעד',
    streak: 'רצף',
    days,
    streakStart: 'השלמת משימה תתחיל רצף',
    streakKeep: 'השלמת משימה היום תשמור על הרצף',
    best: (n) => `השיא: ${days(n)}`,
    yourBest: 'השיא שלך עד עכשיו',
  },
  footnote: (n) =>
    n === 1
      ? 'משימה אחת הושלמה לפני שהתחלנו לשמור תאריכי השלמה. היא נספרת בסטטוסים ובשיעור ההשלמה, אבל לא בגרפים לאורך זמן, בשיעור העמידה בזמנים או ברצף.'
      : `${n} משימות הושלמו לפני שהתחלנו לשמור תאריכי השלמה. הן נספרות בסטטוסים ובשיעור ההשלמה, אבל לא בגרפים לאורך זמן, בשיעור העמידה בזמנים או ברצף.`,
};

export default charts;
