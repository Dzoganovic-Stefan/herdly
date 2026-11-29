// Cow rules from docs/data-model.md and docs/screens.md as plain functions.
// No UI and no database here, so the logic is easy to read and to test.
// Derived values (pregnant, in withdrawal, ...) are computed, never stored.

import type { Breed, CowStatus, LeftReason, Method } from '../db/types';
import { daysBetween, monthsBetween } from './dates';

export type BreedingEvent = {
  date: string;
  method: Method;
  expectedCalvingDate: string;
  confirmed: boolean;
};

export type Treatment = {
  date: string;
  reason: string;
  withdrawalEndsOn: string | null;
};

// A cow exactly as stored, with all its events attached.
export type CowData = {
  id: number;
  earTag: number;
  breed: Breed;
  birthDate: string;
  motherEarTag: number | null;
  status: CowStatus;
  calvingCount: number;
  leftOn: string | null; // set when the animal has left the herd
  leftReason: LeftReason | null;
  breeding: BreedingEvent[];
  calvings: string[]; // dates
  heats: string[]; // dates
  treatments: Treatment[];
};

export type Pregnancy = {
  method: Method;
  servedOn: string;
  dueOn: string;
  daysToCalving: number; // negative = overdue
};

// The one-line note under a cow in the list. First matching rule wins.
export type Note =
  | { kind: 'left'; reason: LeftReason | null; on: string }
  | { kind: 'withdrawal'; until: string }
  | { kind: 'heat' }
  | { kind: 'calvingSoon'; days: number } // due in 30 days or less (also overdue)
  | { kind: 'pregnant'; dueOn: string }
  | { kind: 'young'; motherEarTag: number | null }
  | { kind: 'mother'; motherEarTag: number } // born on the farm, nothing else to say
  | { kind: 'notPregnant' };

export type CowView = CowData & {
  pregnancy: Pregnancy | null;
  withdrawalEndsOn: string | null; // set only while still in withdrawal
  heatToday: boolean;
  note: Note;
  sortGroup: number; // 0 = most urgent, see compareCows
};

export function deriveCow(cow: CowData, today: string): CowView {
  // Pregnant: the latest confirmed service with no calving after it.
  const lastService = cow.breeding
    .filter((b) => b.confirmed)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const calvedSince = lastService ? cow.calvings.some((c) => c > lastService.date) : false;
  const pregnancy: Pregnancy | null =
    lastService && !calvedSince
      ? {
          method: lastService.method,
          servedOn: lastService.date,
          dueOn: lastService.expectedCalvingDate,
          daysToCalving: daysBetween(today, lastService.expectedCalvingDate),
        }
      : null;

  // In withdrawal: a treatment whose withdrawal end date is today or later.
  const ends = cow.treatments
    .map((t) => t.withdrawalEndsOn)
    .filter((d): d is string => d !== null && d >= today)
    .sort();
  const withdrawalEndsOn = ends.length > 0 ? ends[ends.length - 1] : null;

  // Heat expected today: a heat event dated today.
  const heatToday = cow.heats.includes(today);

  const days = pregnancy?.daysToCalving ?? null;

  let note: Note;
  if (cow.leftOn) note = { kind: 'left', reason: cow.leftReason, on: cow.leftOn };
  else if (withdrawalEndsOn) note = { kind: 'withdrawal', until: withdrawalEndsOn };
  else if (heatToday) note = { kind: 'heat' };
  else if (pregnancy && days !== null && days <= 30) note = { kind: 'calvingSoon', days };
  else if (pregnancy) note = { kind: 'pregnant', dueOn: pregnancy.dueOn };
  else if (cow.status === 'young') note = { kind: 'young', motherEarTag: cow.motherEarTag };
  else if (cow.motherEarTag) note = { kind: 'mother', motherEarTag: cow.motherEarTag };
  else note = { kind: 'notPregnant' };

  // Sort groups: due within 7 days, withdrawal, heat, due within 30 days, everyone else.
  // An animal that has left is never urgent.
  let sortGroup = 4;
  if (cow.leftOn) sortGroup = 4;
  else if (days !== null && days <= 7) sortGroup = 0;
  else if (withdrawalEndsOn) sortGroup = 1;
  else if (heatToday) sortGroup = 2;
  else if (days !== null && days <= 30) sortGroup = 3;

  return { ...cow, pregnancy, withdrawalEndsOn, heatToday, note, sortGroup };
}

// Most urgent first; inside a group by soonest calving (groups 0 and 3) or by ear tag.
export function compareCows(a: CowView, b: CowView): number {
  if (a.sortGroup !== b.sortGroup) return a.sortGroup - b.sortGroup;
  if (a.sortGroup === 0 || a.sortGroup === 3) {
    const byDays = (a.pregnancy?.daysToCalving ?? 0) - (b.pregnancy?.daysToCalving ?? 0);
    if (byDays !== 0) return byDays;
  }
  return a.earTag - b.earTag;
}

// Young animals show months, adult cows show years.
export function ageOf(cow: CowData, today: string): { unit: 'months' | 'years'; n: number } {
  const months = monthsBetween(cow.birthDate, today);
  return cow.status === 'young'
    ? { unit: 'months', n: months }
    : { unit: 'years', n: Math.floor(months / 12) };
}

export type Filter = 'all' | 'milking' | 'dry' | 'pregnant' | 'young' | 'left';

export const hasLeft = (cow: CowData) => cow.leftOn !== null;

export function matchesFilter(cow: CowView, filter: Filter): boolean {
  if (filter === 'left') return hasLeft(cow);
  if (hasLeft(cow)) return false; // animals that left only appear under "Left"
  if (filter === 'all') return true;
  if (filter === 'pregnant') return cow.pregnancy !== null; // regardless of milking/dry
  return cow.status === filter;
}

// Counts the animals in the herd. Animals that have left are not counted.
export function herdCounts(allCows: CowView[]) {
  const cows = allCows.filter((c) => !hasLeft(c));
  return {
    all: cows.length,
    milking: cows.filter((c) => c.status === 'milking').length,
    dry: cows.filter((c) => c.status === 'dry').length,
    pregnant: cows.filter((c) => c.pregnancy !== null).length,
    young: cows.filter((c) => c.status === 'young').length,
    breeds: new Set(cows.map((c) => c.breed)).size,
    left: allCows.length - cows.length,
  };
}

// The animals whose mother is this cow. An in-memory lookup over the herd
// that is already loaded, so it needs no query.
export function offspringOf(cow: CowData, herd: CowData[]): CowData[] {
  // (a cow whose data names herself as mother is not her own calf)
  return herd.filter((c) => c.motherEarTag === cow.earTag && c.id !== cow.id).sort((a, b) => a.earTag - b.earTag);
}

// The last events of a cow for the History card, newest first.
export type HistoryEvent =
  | { kind: 'service'; date: string; method: Method }
  | { kind: 'calved'; date: string; number: number }
  | { kind: 'born'; date: string; motherEarTag: number | null }
  | { kind: 'treated'; date: string; reason: string }
  | { kind: 'heat'; date: string }
  | { kind: 'left'; date: string; reason: LeftReason | null };

export function historyOf(cow: CowData, limit = 3): HistoryEvent[] {
  const events: HistoryEvent[] = [];
  for (const b of cow.breeding) events.push({ kind: 'service', date: b.date, method: b.method });
  for (const t of cow.treatments) events.push({ kind: 'treated', date: t.date, reason: t.reason });
  for (const date of cow.heats) events.push({ kind: 'heat', date });

  if (cow.leftOn) events.push({ kind: 'left', date: cow.leftOn, reason: cow.leftReason });

  // Calving number: the newest calving is no. calving_count, older ones count down.
  const calvingsNewestFirst = [...cow.calvings].sort((a, b) => b.localeCompare(a));
  calvingsNewestFirst.forEach((date, i) => {
    events.push({ kind: 'calved', date, number: Math.max(1, cow.calvingCount - i) });
  });

  // Birth is shown for young animals and for any cow born on this farm.
  if (cow.status === 'young' || cow.motherEarTag) {
    events.push({ kind: 'born', date: cow.birthDate, motherEarTag: cow.motherEarTag });
  }

  return events.sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit);
}
