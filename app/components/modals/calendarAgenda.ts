import type { AgendaData, AgendaView, WeekAgendaDay } from '@/types/types';
import { formatLocalDate } from '@/utils/date';
import { formatDate } from '@/utils/format';
import type { Messages } from '@/i18n/messages';
import { loadedMessages } from '@/i18n/messages/loaded';
import type { Locale } from '@/i18n/locale';

// Pure helpers shared by the rail (CalendarSidebar) and the full calendar (CalendarWidget). Not in a
// component file on purpose: Next hot-swaps a component module only when every export is a component —
// one plain function exported next to them turns each edit into a full page reload.

export const EMPTY_AGENDA: AgendaData = { meetings: [], tasks: [], notes: [] };

export interface AgendaDayInput {
  /** Local YYYY-MM-DD */
  key: string;
  /** Shown above the day's rows when `showDayLabels` (Week / Month) */
  label?: string;
  agenda: AgendaData;
}

const shortDate = (date: Date, locale: Locale) => formatDate(date, locale, { month: 'short', day: 'numeric' });

/** "Sun, Nov 29, 2026" (Day) · "Nov 23 – Nov 29, 2026" (Week) · "November 2026" (Month), in the page's language */
export const agendaHeading = (
  view: AgendaView,
  selectedDate: Date,
  weekAgenda: WeekAgendaDay[] | undefined,
  monthAgenda: WeekAgendaDay[] | undefined,
  locale: Locale = 'en',
  t: Messages = loadedMessages()
) => {
  if (view === 'week' && weekAgenda && weekAgenda.length > 0) {
    const last = weekAgenda[weekAgenda.length - 1].date;
    return t.calendar.weekRange(shortDate(weekAgenda[0].date, locale), shortDate(last, locale), last.getFullYear());
  }
  if (view === 'month') {
    const first = monthAgenda?.[0]?.date ?? selectedDate;
    return formatDate(first, locale, { month: 'long', year: 'numeric' });
  }
  return formatDate(selectedDate, locale, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
};

/** Day → the selected day; Week / Month → their days (falls back to the selected day without data) */
export const agendaDays = (
  view: AgendaView,
  selectedDate: Date,
  agenda?: AgendaData,
  weekAgenda?: WeekAgendaDay[],
  monthAgenda?: WeekAgendaDay[]
): AgendaDayInput[] => {
  const grouped = view === 'week' ? weekAgenda : view === 'month' ? monthAgenda : undefined;
  if (grouped) {
    return grouped.map((d) => ({ key: formatLocalDate(d.date), label: d.label, agenda: d.agenda }));
  }
  return [{ key: formatLocalDate(selectedDate), agenda: agenda ?? EMPTY_AGENDA }];
};
