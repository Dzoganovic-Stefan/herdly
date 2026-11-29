// The active language. Components and lib files import `t` from here.
//
// How switching works (React in short):
// - `t` always reads the dictionary of the language that is active *right now*,
//   so any code that runs after a switch gets the new text.
// - A screen only shows the new text after it renders again. Every screen calls
//   `useLanguage()`; that subscribes it to language changes, so React re-renders
//   the screen (and all components inside it) when setLanguage() is called.
//   That is why the change shows everywhere at once, with no restart and
//   without losing what the user typed or which screen is open.
// - The chosen language is saved in the settings table (see src/db/index.ts,
//   which loads it before the first screen is drawn).

import { useSyncExternalStore } from 'react';
import { en, type Strings } from './en';
import { me } from './me';

export type Language = 'me' | 'en';
export const LANGUAGES: Language[] = ['me', 'en'];
export const DEFAULT_LANGUAGE: Language = 'me';

export const dictionaries: Record<Language, Strings> = { me, en };

let active: Language = DEFAULT_LANGUAGE;
const listeners = new Set<() => void>();

export function getLanguage(): Language {
  return active;
}

// Switches the language and tells every subscribed screen to redraw.
export function setLanguage(language: Language): void {
  if (language === active) return;
  active = language;
  listeners.forEach((listener) => listener());
}

// Call this at the top of a screen component so it redraws on a language change.
// Returns the active language (handy as `extraData` for lists).
export function useLanguage(): Language {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getLanguage,
  );
}

// `t.tabs.home`, `t.cows.title` ... A Proxy forwards each section lookup to the
// active dictionary, so `t` never goes stale.
export const t: Strings = new Proxy({} as Strings, {
  get: (_target, section) =>
    typeof section === 'string' ? dictionaries[active][section as keyof Strings] : undefined,
});

export { plural } from './plural';
export type { Strings } from './en';
