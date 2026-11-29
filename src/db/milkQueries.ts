// Reading and writing milk entries, payments and settings.

import type { SQLiteDatabase } from 'expo-sqlite';
import type { MilkEntry, PaymentRow, Settings } from '../lib/milk';
import type { Period } from '../lib/periods';
import { loadSettings } from './settingsQueries';

export type MilkData = { settings: Settings; entries: MilkEntry[]; payments: PaymentRow[] };

export async function loadMilkData(db: SQLiteDatabase): Promise<MilkData> {
  const settings = await loadSettings(db);

  const entries = await db.getAllAsync<MilkEntry>('SELECT date, litres FROM milk_entries ORDER BY date');
  const rows = await db.getAllAsync<{
    period_start: string; period_end: string; litres: number; amount_eur: number; paid_on: string;
  }>('SELECT period_start, period_end, litres, amount_eur, paid_on FROM payments ORDER BY period_start');

  return {
    settings,
    entries,
    payments: rows.map((r) => ({
      periodStart: r.period_start,
      periodEnd: r.period_end,
      litres: r.litres,
      amountEur: r.amount_eur,
      paidOn: r.paid_on,
    })),
  };
}

// One row per day: saving again for the same date replaces the litres.
export async function saveMilkEntry(db: SQLiteDatabase, date: string, litres: number): Promise<void> {
  await db.runAsync(
    'INSERT INTO milk_entries (date, litres) VALUES (?, ?) ON CONFLICT(date) DO UPDATE SET litres = excluded.litres',
    date, litres,
  );
}

// Records (or corrects) what the dairy actually paid for a period.
export async function savePayment(
  db: SQLiteDatabase, period: Period, litres: number, amountEur: number, paidOn: string,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO payments (period_start, period_end, litres, amount_eur, paid_on) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(period_start) DO UPDATE SET
       period_end = excluded.period_end, litres = excluded.litres,
       amount_eur = excluded.amount_eur, paid_on = excluded.paid_on`,
    period.start, period.end, litres, amountEur, paidOn,
  );
}
