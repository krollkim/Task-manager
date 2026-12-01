import { RRule } from 'rrule';

/** What expansion reads from a series */
interface SeriesFields {
  _id: string;
  rrule?: string | null;
  isRecurringBase?: boolean;
  exceptedDates?: string[];
}

/** One occurrence of a series: the series' fields, its own id (`<baseId>_YYYY-MM-DD`) and date */
export type RecurringInstance<T> = T & {
  _id: string;
  date: Date;
  isRecurringInstance: true;
  isRecurringBase: false;
  recurringId: string;
};

/** The series' occurrences between the dates. `meeting` is a plain object — pass `doc.toObject()`. */
export function expandInRange<T extends SeriesFields>(meeting: T, startDate: Date, endDate: Date): RecurringInstance<T>[] {
  if (!meeting.rrule || !meeting.isRecurringBase) return [];

  const excepted = new Set(meeting.exceptedDates || []);

  try {
    const rule = RRule.fromString(meeting.rrule);
    const occurrences = rule.between(startDate, endDate, true);
    const base = { ...meeting };

    return occurrences
      .filter((date: Date) => {
        const dateStr = toDateStr(date);
        return !excepted.has(dateStr);
      })
      .map((date: Date) => {
        const dateStr = toDateStr(date);
        return {
          ...base,
          _id: `${base._id}_${dateStr}`,
          date,
          isRecurringInstance: true as const,
          isRecurringBase: false as const,
          recurringId: base._id,
        };
      });
  } catch (err) {
    console.error(`[rruleExpander] Failed to expand meeting ${meeting._id}:`, err instanceof Error ? err.message : err);
    return [];
  }
}

export function toDateStr(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function extractRrulePart(rruleStr: string): string {
  if (!rruleStr) return '';
  const match = rruleStr.match(/RRULE:(.+)/);
  if (!match) return '';
  return match[1].replace(/;?UNTIL=[^;\n\r]+/g, '').replace(/;$/, '');
}

export function buildRrule(freqOptions: string, dtstart: Date | string): string | null {
  if (!freqOptions) return null;
  const ds = dtstart instanceof Date ? dtstart : new Date(dtstart);
  const dtStr = ds.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  return `DTSTART:${dtStr}\nRRULE:${freqOptions}`;
}
