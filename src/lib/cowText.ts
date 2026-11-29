// Turns cow data into the words and colors shown on screen.
// Kept apart from cows.ts so the rules there stay free of UI text.

import { t } from '../i18n';
import type { CowStatus, LeftReason } from '../db/types';
import { status as statusColors } from '../theme';
import { ageOf, type CowData, type HistoryEvent, type Note } from './cows';
import { formatDay } from './format';

export type Tone = keyof typeof statusColors;

export function noteText(note: Note, today: string): string {
  const n = t.cows.note;
  switch (note.kind) {
    case 'left':
      return n.left(leftReasonText(note.reason), formatDay(note.on, today));
    case 'withdrawal':
      return n.withdrawal(formatDay(note.until, today));
    case 'heat':
      return n.heat;
    case 'calvingSoon':
      if (note.days === 0) return n.calvingToday;
      return note.days < 0 ? n.calvingOverdue(-note.days) : n.calvingIn(note.days);
    case 'pregnant':
      return n.pregnantDue(formatDay(note.dueOn, today));
    case 'mother':
      return n.mother(note.motherEarTag);
    case 'young':
      return note.motherEarTag ? n.mother(note.motherEarTag) : n.motherUnknown;
    case 'notPregnant':
      return n.notPregnant;
  }
}

// Tag chip and note line colors: red, amber, blue or neutral.
export function noteTone(note: Note): Tone {
  switch (note.kind) {
    case 'withdrawal':
      return 'danger';
    case 'heat':
      return 'warning';
    case 'calvingSoon':
      return 'info';
    default:
      return 'neutral';
  }
}

export function ageText(cow: CowData, today: string): string {
  const age = ageOf(cow, today);
  return age.unit === 'months' ? t.cows.age.months(age.n) : t.cows.age.years(age.n);
}

export function leftReasonText(reason: LeftReason | null): string {
  return t.cows.leftReason[reason ?? 'other'];
}

export function statusText(s: CowStatus): string {
  return t.cows.status[s];
}

// Milking green, Dry neutral, Young amber.
export function statusTone(s: CowStatus): Tone {
  return s === 'milking' ? 'good' : s === 'dry' ? 'neutral' : 'warning';
}

export function historyText(event: HistoryEvent): string {
  const h = t.cowDetail.history;
  switch (event.kind) {
    case 'service':
      return event.method === 'ai' ? h.ai : h.bull;
    case 'calved':
      return h.calved(event.number);
    case 'born':
      return h.born(event.motherEarTag);
    case 'treated':
      // "Mastitis" -> "mastitis" so it reads as part of a sentence.
      return h.treated(event.reason.charAt(0).toLowerCase() + event.reason.slice(1));
    case 'heat':
      return h.heat;
    case 'left':
      return h.left(leftReasonText(event.reason).toLowerCase());
  }
}
