// Reading and writing milk entries, what is owed per period, and the payments received.

import type { SQLiteDatabase } from 'expo-sqlite';
import { toIso } from '../lib/dates';
import { roundCents, type MilkEntry, type PeriodRecord, type ReceivedPayment, type Settings } from '../lib/milk';
import { periodOf, previousPeriod, type Period } from '../lib/periods';
import { loadSettings } from './settingsQueries';

export type MilkData = { settings: Settings; entries: MilkEntry[]; periods: PeriodRecord[] };

export async function loadMilkData(db: SQLiteDatabase, today: string = toIso(new Date())): Promise<MilkData> {
  const settings = await loadSettings(db);

  // Finished periods are saved with the price of the day (see below) before we read them.
  await snapshotFinishedPeriods(db, today, settings.pricePerLitreEur);

  const entries = await db.getAllAsync<MilkEntry>('SELECT date, litres FROM milk_entries ORDER BY date');

  const rows = await db.getAllAsync<{
    period_start: string; period_end: string; litres: number; price_per_litre_eur: number; amount_due_eur: number;
  }>('SELECT * FROM milk_periods ORDER BY period_start');
  const received = await db.getAllAsync<{
    id: number; period_start: string; paid_on: string; amount_eur: number;
  }>('SELECT id, period_start, paid_on, amount_eur FROM payments_received ORDER BY paid_on, id');

  const periods: PeriodRecord[] = rows.map((r) => ({
    period: { start: r.period_start, end: r.period_end },
    litres: r.litres,
    pricePerLitreEur: r.price_per_litre_eur,
    amountDueEur: r.amount_due_eur,
    received: received
      .filter((p) => p.period_start === r.period_start)
      .map((p): ReceivedPayment => ({ id: p.id, paidOn: p.paid_on, amountEur: p.amount_eur })),
  }));

  return { settings, entries, periods };
}

// One row per day: saving again for the same date replaces the litres.
export async function saveMilkEntry(db: SQLiteDatabase, date: string, litres: number): Promise<void> {
  await db.runAsync(
    'INSERT INTO milk_entries (date, litres) VALUES (?, ?) ON CONFLICT(date) DO UPDATE SET litres = excluded.litres',
    date, litres,
  );
}

// Saves every finished period that has milk entries but no milk_periods row yet:
// its litres, the price per litre and the amount due, as they are now. After
// this the period keeps these numbers even if the price is changed later.
// Safe to call as often as you like (it only adds missing rows). The Settings
// screen calls it before a new price is saved, so the old price is kept for
// periods that ended under it.
export async function snapshotFinishedPeriods(
  db: SQLiteDatabase, today: string, pricePerLitre: number,
): Promise<void> {
  const first = await db.getFirstAsync<{ first: string | null }>('SELECT MIN(date) AS first FROM milk_entries');
  if (!first?.first) return;

  // Walk back from the last finished period to the first entry.
  const known = await db.getAllAsync<{ period_start: string }>('SELECT period_start FROM milk_periods');
  const knownStarts = new Set(known.map((k) => k.period_start));
  const missing: Period[] = [];
  let period = previousPeriod(periodOf(today));
  while (period.end >= first.first) {
    if (!knownStarts.has(period.start)) missing.push(period);
    period = previousPeriod(period);
  }

  for (const p of missing) {
    const sum = await db.getFirstAsync<{ litres: number | null }>(
      'SELECT SUM(litres) AS litres FROM milk_entries WHERE date >= ? AND date <= ?', p.start, p.end,
    );
    const litres = sum?.litres ?? 0;
    if (litres <= 0) continue; // nothing was delivered, so nothing is owed
    await db.runAsync(
      `INSERT OR IGNORE INTO milk_periods (period_start, period_end, litres, price_per_litre_eur, amount_due_eur)
       VALUES (?, ?, ?, ?, ?)`,
      p.start, p.end, litres, pricePerLitre, roundCents(litres * pricePerLitre),
    );
  }
}

// ---- Payments received (a period can have several) ----

export async function addReceivedPayment(
  db: SQLiteDatabase, periodStart: string, paidOn: string, amountEur: number,
): Promise<void> {
  await db.runAsync(
    'INSERT INTO payments_received (period_start, paid_on, amount_eur) VALUES (?, ?, ?)',
    periodStart, paidOn, amountEur,
  );
}

export async function updateReceivedPayment(
  db: SQLiteDatabase, id: number, paidOn: string, amountEur: number,
): Promise<void> {
  await db.runAsync('UPDATE payments_received SET paid_on = ?, amount_eur = ? WHERE id = ?', paidOn, amountEur, id);
}

export async function deleteReceivedPayment(db: SQLiteDatabase, id: number): Promise<void> {
  await db.runAsync('DELETE FROM payments_received WHERE id = ?', id);
}
