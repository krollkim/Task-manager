'use client';

import React, { useEffect, useRef, useState } from 'react';
import { RecurrenceFreq } from '@/types/types';
import { useLocale } from '@/i18n/LocaleContext';
import { weekStartOf } from '@/i18n/locale';
import { weekdayNames } from '@/utils/format';

interface RecurrenceSelectorProps {
  /** Full rrule string (with DTSTART) or null for no recurrence */
  value: string | null;
  onChange: (rrule: string | null) => void;
  /** The meeting's current date (YYYY-MM-DD) — used to derive DTSTART and monthly day */
  baseDate: string;
}

// RRULE weekday codes, Sunday first (Date#getDay order); the pills start on the language's first weekday
const DAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

function toDateStr(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function buildRrule(freq: RecurrenceFreq, weekDays: string[], baseDate: string): string | null {
  if (freq === 'none') return null;
  const dt = new Date(baseDate + 'T00:00:00Z');
  const dtstart = toDateStr(dt);

  if (freq === 'daily')   return `DTSTART:${dtstart}\nRRULE:FREQ=DAILY`;
  if (freq === 'monthly') return `DTSTART:${dtstart}\nRRULE:FREQ=MONTHLY;BYMONTHDAY=${dt.getUTCDate()}`;
  if (freq === 'weekly') {
    const days = weekDays.length > 0 ? weekDays.join(',') : getDayCode(dt);
    return `DTSTART:${dtstart}\nRRULE:FREQ=WEEKLY;BYDAY=${days}`;
  }
  return null;
}

function getDayCode(date: Date): string {
  return DAY_CODES[date.getUTCDay()];
}

function parseRrule(rrule: string | null): { freq: RecurrenceFreq; weekDays: string[] } {
  if (!rrule) return { freq: 'none', weekDays: [] };
  const freqMatch = rrule.match(/FREQ=(\w+)/);
  const raw = freqMatch?.[1]?.toLowerCase();
  const freq: RecurrenceFreq =
    raw === 'daily' || raw === 'weekly' || raw === 'monthly' ? raw : 'none';
  const byday = rrule.match(/BYDAY=([^;\n\r]+)/)?.[1]?.split(',') ?? [];
  return { freq, weekDays: byday };
}

const dayCodeOf = (baseDate: string): string | null =>
  baseDate ? getDayCode(new Date(baseDate + 'T00:00:00Z')) : null;

const RecurrenceSelector: React.FC<RecurrenceSelectorProps> = ({ value, onChange, baseDate }) => {
  const { t, locale } = useLocale();
  const words = t.calendar.recurrence;
  // Pills in the language's week order (Hebrew from Sunday, English from Monday); names from Intl
  const start = weekStartOf(locale);
  const narrow = weekdayNames(locale, 'narrow');
  const long = weekdayNames(locale, 'long');
  const pills = narrow.map((label, i) => ({ key: DAY_CODES[(start + i) % 7], label, name: long[i] }));
  const parsed = parseRrule(value);
  const [freq, setFreq] = useState<RecurrenceFreq>(parsed.freq);
  const [weekDays, setWeekDays] = useState<string[]>(
    parsed.weekDays.length > 0
      ? parsed.weekDays
      : baseDate ? [getDayCode(new Date(baseDate + 'T00:00:00Z'))] : []
  );

  // `value` is "ours" only after the user touched the controls in this session. A rule loaded
  // from the server (existing series: original DTSTART, maybe UNTIL) is never rebuilt on its own.
  const touched = useRef(false);
  const lastEmitted = useRef<string | null>(value);
  const emit = (next: string | null) => {
    touched.current = true;
    lastEmitted.current = next;
    onChange(next);
  };

  // A new `value` (parent reset, another meeting loaded, or our own emit) → the controls show it.
  // Adjusted during render, not in an effect (no extra render).
  const [shownValue, setShownValue] = useState(value);
  if (shownValue !== value) {
    setShownValue(value);
    const p = parseRrule(value);
    setFreq(p.freq);
    setWeekDays(
      p.weekDays.length > 0
        ? p.weekDays
        : baseDate ? [getDayCode(new Date(baseDate + 'T00:00:00Z'))] : []
    );
  }
  // Set from outside (reset / a different meeting loaded) — not built by this selector
  useEffect(() => {
    if (value !== lastEmitted.current) {
      touched.current = false;
      lastEmitted.current = value;
    }
  }, [value]);

  // Date changed after a repeat was picked here → rebuild DTSTART / BYMONTHDAY, and move a
  // single auto-picked weekday along with the date (custom multi-day picks are kept).
  const prevBaseDate = useRef(baseDate);
  useEffect(() => {
    const prev = prevBaseDate.current;
    prevBaseDate.current = baseDate;
    if (prev === baseDate || !baseDate || !touched.current || freq === 'none') return;
    let days = weekDays;
    if (freq === 'weekly') {
      const prevCode = dayCodeOf(prev);
      if (days.length === 0 || (days.length === 1 && days[0] === prevCode)) {
        days = [dayCodeOf(baseDate)!];
      }
    }
    emit(buildRrule(freq, days, baseDate));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseDate]);

  const handleFreqChange = (f: RecurrenceFreq) => {
    setFreq(f);
    if (f === 'none') {
      emit(null);
      return;
    }
    // Switching to Weekly starts from the meeting's own weekday
    const days = f === 'weekly' ? [dayCodeOf(baseDate) ?? 'MO'] : [];
    emit(buildRrule(f, days, baseDate));
  };

  const toggleDay = (dayKey: string) => {
    const next = weekDays.includes(dayKey)
      ? weekDays.filter((d) => d !== dayKey)
      : [...weekDays, dayKey];
    if (next.length === 0) return; // keep at least one day
    setWeekDays(next);
    emit(buildRrule('weekly', next, baseDate));
  };

  // Redesign `.field` look (matches the surrounding sheet dialog)
  const inputClass =
    'h-[42px] rounded-tm-sm border border-line bg-white/[0.04] px-3 text-sm text-ink outline-none transition-colors hover:border-line-strong focus:border-tone-primary [&>option]:bg-surface';

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="recurrence-freq" className="text-xs font-medium text-ink-muted">{words.label}</label>

      {/* Frequency selector */}
      <select
        id="recurrence-freq"
        value={freq}
        onChange={(e) => handleFreqChange(e.target.value as RecurrenceFreq)}
        className={`${inputClass} w-full`}
      >
        <option value="none">{words.none}</option>
        <option value="daily">{words.daily}</option>
        <option value="weekly">{words.weekly}</option>
        <option value="monthly">{words.monthly}</option>
      </select>

      {/* Weekly day picker */}
      {freq === 'weekly' && (
        <div className="mt-1 flex gap-1.5" role="group" aria-label={words.repeatOn}>
          {pills.map((d) => (
            <button
              key={d.key}
              type="button"
              onClick={() => toggleDay(d.key)}
              aria-pressed={weekDays.includes(d.key)}
              aria-label={d.name}
              className={`touch-hit focus-ring h-8 w-8 rounded-full border text-xs font-semibold transition-colors ${
                weekDays.includes(d.key)
                  ? 'border-transparent bg-grad text-white'
                  : 'border-line bg-white/[0.04] text-ink-muted hover:border-line-strong hover:text-ink'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
      )}

      {/* Monthly — read-only label */}
      {freq === 'monthly' && baseDate && (
        <p className="mt-1 text-xs text-ink-faint">
          {words.monthDay(new Date(baseDate + 'T00:00:00Z').getUTCDate())}
        </p>
      )}
    </div>
  );
};

export default RecurrenceSelector;
