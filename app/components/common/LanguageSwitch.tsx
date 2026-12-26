'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { useLocale } from '@/i18n/LocaleContext';
import { useSwitchLocale } from '@/i18n/useSwitchLocale';
import { LOCALES, LOCALE_NAMES, otherLocale } from '@/i18n/locale';

/**
 * One button that offers the other language by its own name ("עברית" in English, "English" in Hebrew).
 * bar  — the top bar: a globe on phones, globe + name from 768px.
 * card — the sign-in pages' corner: a pill with the name.
 * The name is marked with its language (lang) so a screen reader pronounces it right.
 */
export function LanguageButton({ variant = 'bar' }: { variant?: 'bar' | 'card' }) {
  const { locale, t } = useLocale();
  const switchLocale = useSwitchLocale();
  const target = otherLocale(locale);
  const name = LOCALE_NAMES[target];

  return (
    <button
      type="button"
      onClick={() => switchLocale(target)}
      title={`${t.common.language.change} ${name}`}
      className={
        variant === 'bar'
          ? 'focus-ring h-9 min-w-9 flex-none inline-flex items-center justify-center gap-1.5 rounded-tm-sm px-2 text-sm font-medium text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-ink md:px-2.5'
          : 'focus-ring inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-[13px] font-semibold text-ink-muted transition-colors hover:bg-white/[0.04] hover:text-ink'
      }
    >
      <Icon name="globe" className="h-[18px] w-[18px] flex-none" />
      <span className="sr-only">{t.common.language.change} </span>
      <span lang={target} className={variant === 'bar' ? 'sr-only md:not-sr-only' : undefined}>
        {name}
      </span>
    </button>
  );
}

/** Settings: both languages as a two-option radio group (arrow keys move between them) */
export function LanguageChoice() {
  const { locale, t } = useLocale();
  const switchLocale = useSwitchLocale();

  return (
    <fieldset>
      <legend className="sr-only">{t.common.language.label}</legend>
      <div className="inline-flex gap-1 rounded-xl border border-line p-1">
        {LOCALES.map((code) => {
          const selected = code === locale;
          return (
            <label
              key={code}
              className={`relative inline-flex h-9 cursor-pointer items-center rounded-tm-sm px-4 text-sm font-semibold transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-tone-blue/60 ${
                selected ? 'bg-white/[0.08] text-ink' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <input
                type="radio"
                name="ui-language"
                value={code}
                checked={selected}
                onChange={() => switchLocale(code)}
                className="sr-only"
              />
              <span lang={code}>{LOCALE_NAMES[code]}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
