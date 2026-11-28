import { addDays, fromIso, toIso } from './dates';

// Payment periods: the 1st to the 15th, and the 16th to the end of the month.
export type Period = { start: string; end: string };

export function periodOf(iso: string): Period {
  const date = fromIso(iso);
  const y = date.getFullYear();
  const m = date.getMonth();
  if (date.getDate() <= 15) {
    return { start: toIso(new Date(y, m, 1)), end: toIso(new Date(y, m, 15)) };
  }
  // Day 0 of next month = last day of this month.
  return { start: toIso(new Date(y, m, 16)), end: toIso(new Date(y, m + 1, 0)) };
}

export function previousPeriod(period: Period): Period {
  return periodOf(addDays(period.start, -1));
}
