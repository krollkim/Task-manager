import { useState, useEffect, useCallback, useRef } from 'react';
import { AgendaData, AgendaView, WeekAgendaDay } from '@/types/types';
import { formatLocalDate, toDateKey } from '@/utils/date';
import { apiFetch } from '@/services/http';

// apiFetch: a 401 here (session expired) signals auth:unauthorized → toast + /login, like every other call
async function getAgenda(date: Date): Promise<AgendaData> {
    const dateStr = formatLocalDate(date);
    return apiFetch<AgendaData>(`/api/agenda?date=${dateStr}`, {}, 'Failed to fetch agenda');
}

// One request per week (Mon–Sun containing `date`); the route returns the 7 days keyed by their
// UTC-midnight date, with the same day ranges and series expansion as /api/agenda?date=.
async function getWeekAgenda(date: Date): Promise<Record<string, AgendaData>> {
    const body = await apiFetch(
        `/api/agenda/week?date=${formatLocalDate(date)}`,
        {},
        'Failed to fetch week agenda'
    );
    const days: { date: string; agenda: AgendaData }[] = Array.isArray(body) ? body : (body?.data ?? []);
    const byDay: Record<string, AgendaData> = {};
    days.forEach(day => { byDay[toDateKey(day.date)] = day.agenda; });
    return byDay;
}

// One request per month; the route returns only the days that have items.
async function getMonthAgenda(year: number, month: number): Promise<Record<string, AgendaData>> {
    const body = await apiFetch(
        `/api/agenda/month?year=${year}&month=${month + 1}`,
        {},
        'Failed to fetch month agenda'
    );
    const days: { date: string; agenda: AgendaData }[] = Array.isArray(body) ? body : (body?.data ?? []);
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

function getWeekDays(date: Date): Date[] {
    const d = new Date(date);
    const day = d.getDay();
    // Monday = start of week (day 0 = Sunday → offset 6, else offset day-1)
    const mondayOffset = day === 0 ? -6 : 1 - day;
    const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() + mondayOffset);

    const days: Date[] = [];
    for (let i = 0; i < 7; i++) {
        days.push(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i));
    }
    return days;
}

function formatDayLabel(date: Date): string {
    return date.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
    });
}

export const useAgenda = (selectedDate: Date, agendaView: AgendaView = 'day') => {
    const [agenda, setAgenda] = useState<AgendaData>({
        tasks: [],
        notes: [],
        meetings: []
    });
    const [weekAgenda, setWeekAgenda] = useState<WeekAgendaDay[]>([]);
    const [monthAgenda, setMonthAgenda] = useState<WeekAgendaDay[]>([]);
    // Day/Week and Month load independently, so a background month request can't
    // clear (or hold) the Day/Week spinner. `loading` below = "the current view is loading".
    const [viewLoading, setViewLoading] = useState(false);
    const [monthLoading, setMonthLoading] = useState(false);
    const [viewError, setViewError] = useState<string | null>(null);
    const [monthError, setMonthError] = useState<string | null>(null);

    // Day and Week share one counter: only the latest Day/Week request may write state,
    // so fast Prev/Next (or a Day↔Week switch) can't show an older response.
    const viewRequest = useRef(0);

    const fetchDayAgenda = useCallback(async (date: Date) => {
        const requestId = ++viewRequest.current;
        try {
            setViewLoading(true);
            setViewError(null);
            const data = await getAgenda(date);
            if (requestId !== viewRequest.current) return; // superseded
            setAgenda(sortAgenda({
                tasks: data.tasks || [],
                notes: data.notes || [],
                meetings: data.meetings || []
            }));
        } catch (err) {
            if (requestId !== viewRequest.current) return;
            console.error('Error fetching agenda:', err);
            setViewError(err instanceof Error ? err.message : 'Failed to fetch agenda');
            setAgenda({ tasks: [], notes: [], meetings: [] });
        } finally {
            if (requestId === viewRequest.current) setViewLoading(false);
        }
    }, []);

    const fetchWeekAgenda = useCallback(async (date: Date) => {
        const requestId = ++viewRequest.current;
        try {
            setViewLoading(true);
            setViewError(null);
            const days = getWeekDays(date);
            const byDay = await getWeekAgenda(date);
            if (requestId !== viewRequest.current) return; // superseded

            const week: WeekAgendaDay[] = days.map((d) => {
                const dayAgenda = byDay[formatLocalDate(d)];
                return {
                    date: d,
                    label: formatDayLabel(d),
                    agenda: sortAgenda({
                        tasks: dayAgenda?.tasks || [],
                        notes: dayAgenda?.notes || [],
                        meetings: dayAgenda?.meetings || [],
                    }),
                };
            });

            setWeekAgenda(week);
        } catch (err) {
            if (requestId !== viewRequest.current) return;
            console.error('Error fetching week agenda:', err);
            setViewError(err instanceof Error ? err.message : 'Failed to fetch week agenda');
            setWeekAgenda([]);
        } finally {
            if (requestId === viewRequest.current) setViewLoading(false);
        }
    }, []);

    // Month data feeds the Month view AND the event dots in every view. It has its own
    // loading/error flags; they only surface as `loading`/`error` while the Month view is shown.
    const monthRequest = useRef(0);
    const fetchMonthAgenda = useCallback(async (date: Date) => {
        const requestId = ++monthRequest.current;
        try {
            setMonthLoading(true);
            setMonthError(null);
            const days = getMonthDays(date);
            const byDay = await getMonthAgenda(date.getFullYear(), date.getMonth());
            if (requestId !== monthRequest.current) return; // a newer month was requested
            setMonthAgenda(days.map(d => {
                const dayAgenda = byDay[formatLocalDate(d)];
                return {
                    date: d,
                    label: formatDayLabel(d),
                    agenda: sortAgenda({
                        tasks: dayAgenda?.tasks || [],
                        notes: dayAgenda?.notes || [],
                        meetings: dayAgenda?.meetings || [],
                    }),
                };
            }));
        } catch (err) {
            if (requestId !== monthRequest.current) return;
            console.error('Error fetching month agenda:', err);
            setMonthError(err instanceof Error ? err.message : 'Failed to fetch month agenda');
            setMonthAgenda([]);
        } finally {
            if (requestId === monthRequest.current) setMonthLoading(false);
        }
    }, []);

    useEffect(() => {
        if (agendaView === 'day') {
            fetchDayAgenda(selectedDate);
        } else if (agendaView === 'week') {
            fetchWeekAgenda(selectedDate);
        }
    }, [selectedDate, agendaView, fetchDayAgenda, fetchWeekAgenda]);

    // Month shown by the calendar grid. It follows selectedDate, but the grid's ‹ › arrows can
    // browse other months without moving selectedDate — dots must load for the displayed month.
    const visibleMonth = useRef<{ year: number; month: number } | null>(null);
    const loadMonth = useCallback((year: number, month: number) => {
        const v = visibleMonth.current;
        if (v && v.year === year && v.month === month) return; // already loaded / loading
        visibleMonth.current = { year, month };
        fetchMonthAgenda(new Date(year, month, 1));
    }, [fetchMonthAgenda]);

    // Refetch month data only when the selected month changes (not on every day click).
    const selectedYear = selectedDate.getFullYear();
    const selectedMonth = selectedDate.getMonth();
    useEffect(() => {
        loadMonth(selectedYear, selectedMonth);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedYear, selectedMonth]);

    const refetch = useCallback(() => {
        if (agendaView === 'day') {
            fetchDayAgenda(selectedDate);
        } else if (agendaView === 'week') {
            fetchWeekAgenda(selectedDate);
        }
        const v = visibleMonth.current ?? { year: selectedDate.getFullYear(), month: selectedDate.getMonth() };
        fetchMonthAgenda(new Date(v.year, v.month, 1));
    }, [selectedDate, agendaView, fetchDayAgenda, fetchWeekAgenda, fetchMonthAgenda]);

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

    return {
        agenda,
        weekAgenda,
        monthAgenda,
        loading,
        error,
        isEmpty,
        refetch,
        loadMonth
    };
};
