import { useState, useEffect, useCallback, useMemo } from 'react';
import { AgendaData, AgendaView, WeekAgendaDay } from '@/types/types';
import { formatLocalDate, parseLocalDate, toDateKey } from '@/utils/date';
import { errorMessage } from '@/utils/error';
import { apiFetch, uiMessages } from '@/services/http';
import { useLocale } from '@/i18n/LocaleContext';
import { weekStartOf } from '@/i18n/locale';
import { formatDate } from '@/utils/format';

/** The calendar's error sentences in the UI language (read when a request fails) */
const errorWords = () => uiMessages().calendar.errors;

// apiFetch: a 401 here (session expired) signals auth:unauthorized → toast + /login, like every other call
async function getAgenda(date: Date): Promise<AgendaData> {
    const dateStr = formatLocalDate(date);
    return apiFetch<AgendaData>(`/api/agenda?date=${dateStr}`, {}, errorWords().agenda);
}

/** Week / month routes: days keyed by their UTC-midnight date — as an array, or wrapped in { data } */
type AgendaDays = { date: string; agenda: AgendaData }[];

// One request per week containing `date` — Mon–Sun, or Sun–Sat with weekStart 0 (Hebrew); the route returns
// the 7 days keyed by their UTC-midnight date, with the same day ranges and series expansion as
// /api/agenda?date=. The week's days are the ones the server answered (a server that ignores weekStart
// still gets its own days shown); without 7 of them, the week is computed here.
async function getWeekAgenda(
    date: Date,
    weekStart: 0 | 1
): Promise<{ days: Date[]; byDay: Record<string, AgendaData> }> {
    const body = await apiFetch<AgendaDays | { data?: AgendaDays }>(
        `/api/agenda/week?date=${formatLocalDate(date)}&weekStart=${weekStart}`,
        {},
        errorWords().week
    );
    const days: AgendaDays = Array.isArray(body) ? body : (body?.data ?? []);
    const byDay: Record<string, AgendaData> = {};
    days.forEach(day => { byDay[toDateKey(day.date)] = day.agenda; });
    const served = days.map((day) => parseLocalDate(toDateKey(day.date)));
    return { days: served.length === 7 ? served : getWeekDays(date, weekStart), byDay };
}

// One request per month; the route returns only the days that have items.
async function getMonthAgenda(year: number, month: number): Promise<Record<string, AgendaData>> {
    const body = await apiFetch<AgendaDays | { data?: AgendaDays }>(
        `/api/agenda/month?year=${year}&month=${month + 1}`,
        {},
        errorWords().month
    );
    const days: AgendaDays = Array.isArray(body) ? body : (body?.data ?? []);
    const byDay: Record<string, AgendaData> = {};
    days.forEach(day => { byDay[toDateKey(day.date)] = day.agenda; });
    return byDay;
}

const PRIORITY_ORDER: Record<string, number> = {
    urgent: 0, high: 1, medium: 2, low: 3,
};

function sortAgenda(data: AgendaData): AgendaData {
    const meetings = [...data.meetings].sort((a, b) => {
        const aHas = !!a.startTime;
        const bHas = !!b.startTime;
        if (!aHas && !bHas) return 0;
        if (!aHas) return 1;
        if (!bHas) return -1;
        return a.startTime!.localeCompare(b.startTime!);
    });

    const tasks = [...data.tasks].sort((a, b) => {
        const aPri = a.priority ? (PRIORITY_ORDER[a.priority] ?? 4) : 4;
        const bPri = b.priority ? (PRIORITY_ORDER[b.priority] ?? 4) : 4;
        return aPri - bPri;
    });

    const notes = [...data.notes].sort((a, b) => {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    return { meetings, tasks, notes };
}

function getMonthDays(date: Date): Date[] {
    const year = date.getFullYear();
    const month = date.getMonth();
    const total = new Date(year, month + 1, 0).getDate();
    const days: Date[] = [];
    for (let d = 1; d <= total; d++) days.push(new Date(year, month, d));
    return days;
}

/** The 7 days of the week containing `date`, starting on `weekStart` (0 = Sunday, 1 = Monday) */
function getWeekDays(date: Date, weekStart: 0 | 1): Date[] {
    const d = new Date(date);
    const offset = (d.getDay() - weekStart + 7) % 7;
    const first = new Date(d.getFullYear(), d.getMonth(), d.getDate() - offset);

    const days: Date[] = [];
    for (let i = 0; i < 7; i++) {
        days.push(new Date(first.getFullYear(), first.getMonth(), first.getDate() + i));
    }
    return days;
}

const DAY_LABEL: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' };

const EMPTY_AGENDA: AgendaData = { tasks: [], notes: [], meetings: [] };

/**
 * One entry per day, each day's items sorted (a day without items gets an empty agenda). The label is
 * filled in by the hook in the UI language (a language switch relabels without a new request).
 */
function buildDays(days: Date[], byDay: Record<string, AgendaData>): WeekAgendaDay[] {
    return days.map((d) => {
        const dayAgenda = byDay[formatLocalDate(d)];
        return {
            date: d,
            label: '',
            agenda: sortAgenda({
                tasks: dayAgenda?.tasks || [],
                notes: dayAgenda?.notes || [],
                meetings: dayAgenda?.meetings || [],
            }),
        };
    });
}

/** Which request last finished (data or error). "Loading" = it isn't the request the screen needs. */
type Settled = { key: string; error: string | null } | null;

export const useAgenda = (selectedDate: Date, agendaView: AgendaView = 'day') => {
    const { locale } = useLocale();
    // The week the Week view asks for: Sunday-first in Hebrew, Monday-first in English
    const weekStart = weekStartOf(locale);
    const [agenda, setAgenda] = useState<AgendaData>(EMPTY_AGENDA);
    const [weekAgenda, setWeekAgenda] = useState<WeekAgendaDay[]>([]);
    const [monthAgenda, setMonthAgenda] = useState<WeekAgendaDay[]>([]);
    // refetch() (after an edit) bumps this; it is part of both request keys, so both reload
    const [refresh, setRefresh] = useState(0);

    // ---- Day / Week ----
    // Loading is derived from the keys, so the first render of a new day or view already shows it —
    // no effect has to switch a flag on (and no frame of the old day without a spinner).
    const dateKey = formatLocalDate(selectedDate);
    // The week start is part of the Week key only: switching language reloads the week, not the day
    const viewRequest = agendaView === 'week' ? `week-${weekStart}` : agendaView;
    const viewKey = agendaView === 'month' ? null : `${viewRequest}:${dateKey}:${refresh}`;
    const [viewSettled, setViewSettled] = useState<Settled>(null);

    useEffect(() => {
        if (agendaView === 'month') return;
        const key = `${agendaView === 'week' ? `week-${weekStart}` : agendaView}:${dateKey}:${refresh}`;
        const date = parseLocalDate(dateKey);
        // Only the latest Day/Week request may write: a newer day or view (fast Prev/Next, Day↔Week)
        // or unmounting makes this one stale
        let current = true;
        if (agendaView === 'day') {
            getAgenda(date).then(
                (data) => {
                    if (!current) return;
                    setAgenda(sortAgenda({
                        tasks: data.tasks || [],
                        notes: data.notes || [],
                        meetings: data.meetings || []
                    }));
                    setViewSettled({ key, error: null });
                },
                (err) => {
                    if (!current) return;
                    console.error('Error fetching agenda:', err);
                    setAgenda(EMPTY_AGENDA);
                    setViewSettled({ key, error: errorMessage(err, errorWords().agenda) });
                }
            );
        } else {
            getWeekAgenda(date, weekStart).then(
                ({ days, byDay }) => {
                    if (!current) return;
                    setWeekAgenda(buildDays(days, byDay));
                    setViewSettled({ key, error: null });
                },
                (err) => {
                    if (!current) return;
                    console.error('Error fetching week agenda:', err);
                    setWeekAgenda([]);
                    setViewSettled({ key, error: errorMessage(err, errorWords().week) });
                }
            );
        }
        return () => {
            current = false;
        };
    }, [agendaView, dateKey, refresh, weekStart]);

    // ---- Month ----
    // Month data feeds the Month view AND the event dots in every view. The month shown by the calendar
    // grid follows the selected month, but the grid's ‹ › arrows browse other months without moving
    // selectedDate (loadMonth) — dots must load for the displayed month.
    const selectedYear = selectedDate.getFullYear();
    const selectedMonth = selectedDate.getMonth();
    const [visibleMonth, setVisibleMonth] = useState({ year: selectedYear, month: selectedMonth });
    // A new selected month (not every day click) brings the grid's data back to it — during render
    const [monthFor, setMonthFor] = useState(`${selectedYear}-${selectedMonth}`);
    if (monthFor !== `${selectedYear}-${selectedMonth}`) {
        setMonthFor(`${selectedYear}-${selectedMonth}`);
        setVisibleMonth({ year: selectedYear, month: selectedMonth });
    }
    const loadMonth = useCallback((year: number, month: number) => {
        setVisibleMonth((prev) => (prev.year === year && prev.month === month ? prev : { year, month }));
    }, []);

    const { year: visibleYear, month: visibleMonthIndex } = visibleMonth;
    const monthKey = `${visibleYear}-${visibleMonthIndex}:${refresh}`;
    const [monthSettled, setMonthSettled] = useState<Settled>(null);

    useEffect(() => {
        const key = `${visibleYear}-${visibleMonthIndex}:${refresh}`;
        let current = true; // a newer month (arrows, a new selected month) makes this one stale
        getMonthAgenda(visibleYear, visibleMonthIndex).then(
            (byDay) => {
                if (!current) return;
                setMonthAgenda(buildDays(getMonthDays(new Date(visibleYear, visibleMonthIndex, 1)), byDay));
                setMonthSettled({ key, error: null });
            },
            (err) => {
                if (!current) return;
                console.error('Error fetching month agenda:', err);
                setMonthAgenda([]);
                setMonthSettled({ key, error: errorMessage(err, errorWords().month) });
            }
        );
        return () => {
            current = false;
        };
    }, [visibleYear, visibleMonthIndex, refresh]);

    // Reload what's on screen (current Day/Week + the displayed month) after an edit
    const refetch = useCallback(() => setRefresh((n) => n + 1), []);

    // Day/Week and Month load independently, so a background month request can't clear (or hold)
    // the Day/Week spinner. `loading` / `error` = those of the current view.
    const viewLoading = viewKey !== null && viewSettled?.key !== viewKey;
    const viewError = viewKey !== null && viewSettled?.key === viewKey ? viewSettled.error : null;
    const monthLoading = monthSettled?.key !== monthKey;
    const monthError = monthSettled?.key === monthKey ? monthSettled.error : null;
    const loading = agendaView === 'month' ? monthLoading : viewLoading;
    const error = agendaView === 'month' ? monthError : viewError;

    const isEmpty = agendaView === 'day'
        ? (agenda.tasks.length === 0 && agenda.notes.length === 0 && agenda.meetings.length === 0)
        : agendaView === 'week'
        ? (weekAgenda.length > 0 && weekAgenda.every(d =>
            d.agenda.tasks.length === 0 && d.agenda.notes.length === 0 && d.agenda.meetings.length === 0
        ))
        : (monthAgenda.length > 0 && monthAgenda.every(d =>
            d.agenda.tasks.length === 0 && d.agenda.notes.length === 0 && d.agenda.meetings.length === 0
        ));

    // Day labels ("Mon, Dec 7" / "יום ב׳, 7 בדצמ׳") in the UI language
    const labelledWeek = useMemo(
        () => weekAgenda.map((day) => ({ ...day, label: formatDate(day.date, locale, DAY_LABEL) })),
        [weekAgenda, locale]
    );
    const labelledMonth = useMemo(
        () => monthAgenda.map((day) => ({ ...day, label: formatDate(day.date, locale, DAY_LABEL) })),
        [monthAgenda, locale]
    );

    return {
        agenda,
        weekAgenda: labelledWeek,
        monthAgenda: labelledMonth,
        loading,
        error,
        isEmpty,
        refetch,
        loadMonth
    };
};
