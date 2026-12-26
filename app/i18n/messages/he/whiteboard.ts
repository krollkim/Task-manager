import type { WbElementKind, WhiteboardMessages } from '../en/whiteboard';

/** Keeps a name in its own direction inside a Hebrew sentence (FSI … PDI, invisible) */
const bidi = (text: string) => `\u2068${text}\u2069`;

// "פתק דביק", not "פתק": the glossary gives "פתק" to the Notes feature
const types: WhiteboardMessages['types'] = {
  sticky: 'פתק דביק',
  text: 'טקסט',
  rect: 'מלבן',
  ellipse: 'אליפסה',
  line: 'קו',
  arrow: 'חץ',
  path: 'ציור',
};

/** Element names that take a feminine verb ("נוספה אליפסה", "נוסף מלבן") */
const feminine = (kind: WbElementKind) => kind === 'ellipse';

/** "המלבן", "הפתק הדביק" — the definite form (each word of a two-word name takes ה) */
const definite = (kind: WbElementKind) => (kind === 'sticky' ? 'הפתק הדביק' : `ה${types[kind]}`);

const items = (count: number) => (count === 1 ? 'פריט אחד' : `${count} פריטים`);

const whiteboard: WhiteboardMessages = {
  region: 'לוח התכנון של הצוות',
  title: 'לוח תכנון',
  items,
  backTo: (teamName) => `חזרה אל ${bidi(teamName)}`,
  backToTeam: 'חזרה לצוות',
  loading: 'טוענים את לוח התכנון…',
  loadFailedTitle: 'לא הצלחנו לטעון את לוח התכנון',
  goneTitle: 'לוח התכנון הזה לא זמין',
  goneText: 'אין לך גישה לצוות הזה, או שהצוות כבר לא קיים.',
  backToSpaces: 'חזרה למרחבים',
  outline: 'תוכן הלוח',
  outlineLabel: 'תוכן הלוח — הפתקים והטקסטים שבלוח כרשימה',
  shortcutsLabel: 'קיצורי מקלדת (?)',
  fullScreen: 'מסך מלא',
  fullScreenLabel: 'פתיחת לוח התכנון במסך מלא',
  roleDescription: 'לוח תכנון',
  canvasLabel: (teamName, viewOnly) => `לוח התכנון של ${bidi(teamName)}${viewOnly ? ' (לצפייה בלבד)' : ''}`,
  empty: {
    title: 'הלוח ריק',
    // The tool rail sits on the right in Hebrew
    hint: (where, touch) =>
      `אפשר לבחור כלי ${where === 'below' ? 'בשורה שלמטה' : 'בצד ימין'} כדי להוסיף פתק דביק, צורה או ציור${
        touch ? '.' : ' — או ללחוץ לחיצה כפולה בכל מקום כדי להוסיף פתק דביק.'
      }`,
    viewOnly: 'עדיין לא נוסף כלום. מנהלי הצוות קובעים למי יש הרשאת עריכה.',
  },
  instructions: {
    edit: 'אפשר לבחור כלי בסרגל הכלים או במקש האות שלו: V בחירה, S פתק דביק, T טקסט, R מלבן, O אליפסה, A חץ, L קו, P עט, H הזזת התצוגה. מקשי החיצים מזיזים את הבחירה, Enter פותח את הטקסט שלה לעריכה, Delete מוחק אותה, Control Z מבטל את הפעולה האחרונה. הכפתור "תוכן הלוח" מציג את כל הפתקים והטקסטים לפי סדר הקריאה.',
    view: 'לצפייה בלבד. אפשר לגרור כדי להסתכל מסביב, להשתמש בכפתורי הזום, או לפתוח את "תוכן הלוח" כדי לקרוא את כל הפתקים והטקסטים לפי הסדר.',
  },
  tools: {
    select: 'בחירה',
    hand: 'יד (הזזת התצוגה)',
    sticky: 'פתק דביק',
    text: 'טקסט',
    rect: 'מלבן',
    ellipse: 'אליפסה',
    arrow: 'חץ',
    line: 'קו',
    pen: 'עט',
  },
  types,
  colors: {
    yellow: 'צהוב',
    pink: 'ורוד',
    blue: 'כחול',
    green: 'ירוק',
    purple: 'סגול',
    lav: 'לבנדר',
    ink: 'לבן',
  },
  textSizes: { S: 'קטן', M: 'בינוני', L: 'גדול', XL: 'גדול מאוד' },
  strokes: { thin: 'דק', medium: 'בינוני', bold: 'עבה' },
  controls: {
    tools: 'כלים',
    history: 'היסטוריה',
    undo: 'ביטול פעולה',
    redo: 'ביצוע מחדש',
    color: 'צבע',
    colorMixed: 'צבע (מעורב)',
    stroke: 'עובי קו',
    textSize: 'גודל טקסט',
    styleOfSelection: (count) => (count === 1 ? 'עיצוב הפריט שנבחר' : `עיצוב ${count} הפריטים שנבחרו`),
    styleForNew: 'עיצוב לפריטים חדשים',
    bringToFront: 'הבאה לחזית',
    sendToBack: 'שליחה לרקע',
    duplicate: 'שכפול',
    delete: 'מחיקה',
    zoom: 'זום',
    zoomOut: 'הקטנת התצוגה',
    zoomIn: 'הגדלת התצוגה',
    zoomLevel: (percent) => `זום ${percent}% — איפוס ל־100%`,
    resetZoom: 'איפוס ל־100%',
    fit: 'התאמה לכל התוכן',
  },
  sync: {
    offlineTitle: 'אין חיבור לשרת — השינויים נשמרים במכשיר ויישלחו כשהחיבור יחזור',
    offline: 'אין חיבור',
    retry: 'ניסיון נוסף',
    viewOnlyTitle: 'מנהלי הצוות קובעים למי יש הרשאת עריכה',
    viewOnly: 'לצפייה בלבד',
    notSaved: 'לא נשמר',
    saving: 'בשמירה…',
    saved: 'נשמר',
    lostEditing: 'כבר אין לך הרשאה לערוך את לוח התכנון הזה',
    loadFailed: 'לא הצלחנו לטעון את לוח התכנון',
    saveFailed: 'לא הצלחנו לשמור את לוח התכנון',
    notFound: 'לוח התכנון לא נמצא',
    someNotSaved: 'חלק מהשינויים לא נשמרו',
  },
  announce: {
    offline: 'אין חיבור. השינויים נשמרים במכשיר ויישלחו כשהחיבור יחזור.',
    someNotSaved: 'חלק מהשינויים לא נשמרו.',
    allSaved: 'כל השינויים נשמרו.',
    undone: 'הפעולה בוטלה',
    redone: 'הפעולה בוצעה מחדש',
    deleted: (count) => (count === 1 ? 'נמחק פריט אחד' : `נמחקו ${count} פריטים`),
    duplicated: (count) => (count === 1 ? 'שוכפל פריט אחד' : `שוכפלו ${count} פריטים`),
    moved: (count) => (count === 1 ? 'הוזז פריט אחד' : `הוזזו ${count} פריטים`),
    selectedCount: (count) => (count === 1 ? 'נבחר פריט אחד' : `נבחרו ${count} פריטים`),
    selectedOne: (kind, text) => `${feminine(kind) ? 'נבחרה' : 'נבחר'} ${types[kind]}${text ? `: ${text}` : ''}`,
    nothingSelected: 'לא נבחר כלום',
    broughtToFront: 'הבחירה הועברה לחזית',
    sentToBack: 'הבחירה נשלחה לרקע',
    zoom: (percent) => `זום ${percent}%`,
    fitted: (percent) => `כל התוכן מוצג, זום ${percent}%`,
    textAdded: 'נוסף טקסט',
    emptyTextRemoved: 'טקסט ריק הוסר',
    resized: (kind) => `גודל ${definite(kind)} שונה`,
    added: (kind) => `${feminine(kind) ? 'נוספה' : 'נוסף'} ${types[kind]}`,
    drawingAdded: 'נוסף ציור',
    stickyAdded: 'נוסף פתק דביק',
    tool: (label) => `הכלי: ${label}`,
  },
  outlinePanel: {
    close: 'סגירת תוכן הלוח',
    list: 'פריטי הלוח לפי סדר הקריאה',
    empty: 'עדיין אין בלוח פתקים או טקסט.',
    emptyItem: 'ריק',
  },
  shortcuts: {
    title: 'קיצורי מקלדת',
    close: 'סגירת קיצורי המקלדת',
    groups: { tools: 'כלים', edit: 'עריכה', view: 'תצוגה' },
    edit: [
      ['לחיצה כפולה / Enter', 'עריכת טקסט'],
      ['Esc', 'סיום עריכה · ניקוי הבחירה'],
      ['Del / Backspace', 'מחיקה'],
      ['Ctrl D', 'שכפול'],
      ['Ctrl A', 'בחירת הכול'],
      ['חיצים', 'הזזה קטנה (Shift = יחידה אחת)'],
      [']  /  [', 'הבאה לחזית / שליחה לרקע'],
      ['Ctrl Z', 'ביטול פעולה'],
      ['Ctrl Shift Z / Ctrl Y', 'ביצוע מחדש'],
      ['Shift + גרירה', 'שמירה על הפרופורציות · הוספה לבחירה'],
    ],
    view: [
      ['Space + גרירה', 'הזזת התצוגה'],
      ['גלגלת / צביטה', 'זום במיקום הסמן'],
      ['+  /  −', 'הגדלה / הקטנה'],
      ['Shift 1', 'התאמה לכל התוכן'],
      ['Shift 0', 'זום ל־100%'],
      ['?', 'הרשימה הזו'],
    ],
    touch: 'במסך מגע: הקשה לבחירה, גרירה להזזה, שתי אצבעות להזזת התצוגה ולזום, הקשה על פתק שנבחר לעריכתו.',
  },
  editorLabel: (kind) => `עריכת טקסט (${types[kind]}) — Escape או Ctrl+Enter לסיום`,
};

export default whiteboard;
