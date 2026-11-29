// Milk and payment rules from docs/data-model.md and docs/screens.md.
// Plain functions, no UI and no database, so they are easy to test.

import { addDays, daysBetween } from './dates';
import { clampLitres } from './inputs';
import { previousPeriod, type Period } from './periods';

export type MilkEntry = { date: string; litres: number };

export type Settings = {
  farmName: string;
  dairyName: string;
  pricePerLitreEur: number;
  paymentPeriodDays: number;
};

export function daysOfPeriod(period: Period): string[] {
  const days: string[] = [];
  for (let day = period.start; day <= period.end; day = addDays(day, 1)) days.push(day);
  return days;
}

// `|| 0` turns NaN and -0 into a plain 0, so no screen can show them.
export const roundCents = (value: number) => Math.round(value * 100) / 100 || 0;

export type PeriodSummary = {
  period: Period;
  days: string[]; // every day of the period
  litresByDate: Map<string, number>;
  loggedDays: number;
  totalLitres: number;
  averageLitres: number; // per logged day, 0 when nothing is logged
  totalEur: number;
  daysToPayday: number;
  todayLogged: boolean;
  expectedLitres: number;
  expectedEur: number;
};

// Everything the Milk hero card and chart need for the current period.
export function summarizePeriod(
  entries: MilkEntry[], period: Period, today: string, pricePerLitre: number,
): PeriodSummary {
  // A broken price (NaN, negative) must not poison every total.
  const price = Number.isFinite(pricePerLitre) && pricePerLitre > 0 ? pricePerLitre : 0;
  const days = daysOfPeriod(period);
  const litresByDate = new Map<string, number>();
  for (const e of entries) {
    if (e.date >= period.start && e.date <= period.end) litresByDate.set(e.date, e.litres);
  }

  const loggedDays = litresByDate.size;
  const totalLitres = [...litresByDate.values()].reduce((a, b) => a + b, 0);
  const averageLitres = loggedDays > 0 ? totalLitres / loggedDays : 0;

  // Expected = total so far + average x days not yet logged (docs/screens.md).
  // Every unlogged day of the period counts, including a past day that was forgotten.
  const daysNotLogged = days.length - loggedDays;
  const expectedLitres = Math.round(totalLitres + averageLitres * daysNotLogged);

  return {
    period,
    days,
    litresByDate,
    loggedDays,
    totalLitres,
    averageLitres,
    totalEur: totalLitres * price,
    daysToPayday: daysBetween(today, period.end),
    todayLogged: litresByDate.has(today),
    expectedLitres,
    expectedEur: expectedLitres * price,
  };
}

// Where the "today's tank" stepper starts: today's saved value if there is
// one, otherwise the most recent earlier day (usually yesterday).
export function suggestedTankLitres(entries: MilkEntry[], today: string): number {
  const todays = entries.find((e) => e.date === today);
  if (todays) return clampLitres(todays.litres);
  const earlier = entries.filter((e) => e.date < today).sort((a, b) => b.date.localeCompare(a.date))[0];
  return earlier ? clampLitres(earlier.litres) : 0;
}

// One payment that arrived for a period (a period can have several).
export type ReceivedPayment = { id: number; paidOn: string; amountEur: number };

// What is owed for a finished period, with the money received so far.
// The price is the price per litre AT THAT TIME: changing the price in
// Settings later does not change old periods.
export type PeriodRecord = {
  period: Period;
  litres: number;
  pricePerLitreEur: number;
  amountDueEur: number;
  received: ReceivedPayment[];
};

export type PeriodState = 'unpaid' | 'partial' | 'paid';

// Derived, never stored (docs/data-model.md):
// paid = sum of received payments, remaining = due - paid (never negative),
// state: unpaid (nothing received) / partial (some, but less than due) / paid (due or more).
export type PeriodAccount = {
  dueEur: number;
  paidEur: number;
  remainingEur: number;
  surplusEur: number; // received more than due; 0 otherwise
  state: PeriodState;
};

// `|| 0`: NaN or -0 count as 0 cents.
const toCents = (eur: number) => Math.round(eur * 100) || 0;

// Works in whole cents so 0.1 + 0.2 style rounding never decides the state.
export function accountOf(dueEur: number, received: ReceivedPayment[]): PeriodAccount {
  const due = toCents(dueEur);
  const paid = received.reduce((sum, p) => sum + toCents(p.amountEur), 0);
  return {
    dueEur: due / 100,
    paidEur: paid / 100,
    remainingEur: Math.max(0, due - paid) / 100 || 0,
    surplusEur: Math.max(0, paid - due) / 100 || 0,
    state: paid <= 0 ? 'unpaid' : paid >= due ? 'paid' : 'partial',
  };
}

export type PastPeriod = PeriodRecord & { account: PeriodAccount };

// Finished periods, newest first, for the Payments list. A period that was
// already saved keeps its own litres and price. One that has not been saved yet
// (the app was not opened since it ended) is calculated from the milk entries
// at the current price; the database layer saves it on the next load.
export function pastPeriods(
  entries: MilkEntry[], records: PeriodRecord[], current: Period, pricePerLitre: number, limit = 8,
): PastPeriod[] {
  const price = Number.isFinite(pricePerLitre) && pricePerLitre > 0 ? pricePerLitre : 0;
  const dates = [...entries.map((e) => e.date), ...records.map((r) => r.period.start)];
  if (dates.length === 0) return [];
  const earliest = dates.sort()[0];

  const result: PastPeriod[] = [];
  let period = previousPeriod(current);
  while (period.end >= earliest && result.length < limit) {
    const saved = records.find((r) => r.period.start === period.start);
    const litres = saved
      ? saved.litres
      : entries.filter((e) => e.date >= period.start && e.date <= period.end).reduce((sum, e) => sum + e.litres, 0);

    // Skip empty periods nobody was paid for.
    if (litres > 0 || saved) {
      const record: PeriodRecord = saved ?? {
        period, litres, pricePerLitreEur: price,
        amountDueEur: roundCents(litres * price), received: [],
      };
      result.push({ ...record, account: accountOf(record.amountDueEur, record.received) });
    }
    period = previousPeriod(period);
  }
  return result;
}
