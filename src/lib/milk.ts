// Milk and payment rules from docs/data-model.md and docs/screens.md.
// Plain functions, no UI and no database, so they are easy to test.

import { addDays, daysBetween } from './dates';
import { previousPeriod, type Period } from './periods';

export type MilkEntry = { date: string; litres: number };

export type PaymentRow = {
  periodStart: string;
  periodEnd: string;
  litres: number;
  amountEur: number;
  paidOn: string;
};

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

export const roundCents = (value: number) => Math.round(value * 100) / 100;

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
  const days = daysOfPeriod(period);
  const litresByDate = new Map<string, number>();
  for (const e of entries) {
    if (e.date >= period.start && e.date <= period.end) litresByDate.set(e.date, e.litres);
  }

  const loggedDays = litresByDate.size;
  const totalLitres = [...litresByDate.values()].reduce((a, b) => a + b, 0);
  const averageLitres = loggedDays > 0 ? totalLitres / loggedDays : 0;

  // Expected = total so far + average x days still to come. "Still to come"
  // means today (if not logged yet) and the days after it. A past day that was
  // skipped is not counted: that milk is not coming back.
  const daysToCome = days.filter((d) => d >= today && !litresByDate.has(d)).length;
  const expectedLitres = Math.round(totalLitres + averageLitres * daysToCome);

  return {
    period,
    days,
    litresByDate,
    loggedDays,
    totalLitres,
    averageLitres,
    totalEur: totalLitres * pricePerLitre,
    daysToPayday: daysBetween(today, period.end),
    todayLogged: litresByDate.has(today),
    expectedLitres,
    expectedEur: expectedLitres * pricePerLitre,
  };
}

// Where the "today's tank" stepper starts: today's saved value if there is
// one, otherwise the most recent earlier day (usually yesterday).
export function suggestedTankLitres(entries: MilkEntry[], today: string): number {
  const todays = entries.find((e) => e.date === today);
  if (todays) return todays.litres;
  const earlier = entries.filter((e) => e.date < today).sort((a, b) => b.date.localeCompare(a.date))[0];
  return earlier ? earlier.litres : 0;
}

export type PastPeriod = {
  period: Period;
  litres: number;
  calculatedEur: number; // litres x price
  payment: PaymentRow | null; // null = dairy has not paid (or not recorded yet)
  amountEur: number; // what was actually paid, or the calculated amount if unpaid
};

// Finished periods, newest first, for the Payments list. Litres come from the
// milk entries; the amount is the recorded payment if there is one.
export function pastPeriods(
  entries: MilkEntry[], payments: PaymentRow[], current: Period, pricePerLitre: number, limit = 8,
): PastPeriod[] {
  const dates = [...entries.map((e) => e.date), ...payments.map((p) => p.periodStart)];
  if (dates.length === 0) return [];
  const earliest = dates.sort()[0];

  const result: PastPeriod[] = [];
  let period = previousPeriod(current);
  while (period.end >= earliest && result.length < limit) {
    const payment = payments.find((p) => p.periodStart === period.start) ?? null;
    const fromEntries = entries
      .filter((e) => e.date >= period.start && e.date <= period.end)
      .reduce((sum, e) => sum + e.litres, 0);
    const litres = fromEntries > 0 ? fromEntries : payment?.litres ?? 0;
    const calculatedEur = roundCents(litres * pricePerLitre);

    // Skip empty periods nobody was paid for.
    if (litres > 0 || payment) {
      result.push({ period, litres, calculatedEur, payment, amountEur: payment?.amountEur ?? calculatedEur });
    }
    period = previousPeriod(period);
  }
  return result;
}
