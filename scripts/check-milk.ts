// Run with: npm run check:milk
// Checks the milk and payment rules against the sample data, using the
// numbers shown in the mockups (3,032 L, EUR 1,273, 6 days to payday, ...).

import { DatabaseSync } from 'node:sqlite';
import { setLanguage } from '../src/i18n';
import type { SQLiteDatabase } from 'expo-sqlite';
import {
  addReceivedPayment, deleteReceivedPayment, loadMilkData, saveMilkEntry, snapshotFinishedPeriods, updateReceivedPayment,
} from '../src/db/milkQueries';
import { saveSettings } from '../src/db/settingsQueries';
import { migrate } from '../src/db/migrate';
import { MIGRATIONS } from '../src/db/schema';
import { seedSampleData } from '../src/db/seed';
import { formatEuro, formatNumber, formatPeriod } from '../src/lib/format';
import { accountOf, pastPeriods, summarizePeriod, suggestedTankLitres } from '../src/lib/milk';
import { periodOf } from '../src/lib/periods';

function openTestDb() {
  const raw = new DatabaseSync(':memory:');
  return {
    raw,
    async execAsync(sql: string) { raw.exec(sql); },
    async runAsync(sql: string, ...p: (string | number | null)[]) { return raw.prepare(sql).run(...p); },
    async getFirstAsync<T>(sql: string, ...p: (string | number | null)[]) { return (raw.prepare(sql).get(...p) as T | undefined) ?? null; },
    async getAllAsync(sql: string, ...p: (string | number | null)[]) { return raw.prepare(sql).all(...p); },
    async withTransactionAsync(task: () => Promise<void>) {
      raw.exec('BEGIN');
      try { await task(); raw.exec('COMMIT'); } catch (e) { raw.exec('ROLLBACK'); throw e; }
    },
  };
}

let failures = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`}`);
}

// These checks compare English text and English number formats.
setLanguage('en');

async function main() {
  const today = '2026-11-09'; // the mockup day
  const db = openTestDb();
  const sqlite = db as unknown as SQLiteDatabase;
  await migrate(db);
  await seedSampleData(db, today);

  let data = await loadMilkData(sqlite, today);
  const price = data.settings.pricePerLitreEur;
  const period = periodOf(today);
  let s = summarizePeriod(data.entries, period, today, price);

  check('settings', [data.settings.dairyName, price, data.settings.paymentPeriodDays], ['Valley Dairy', 0.42, 15]);
  check('period label', formatPeriod(period), '1-15 Nov');
  check('3,032 L so far', formatNumber(s.totalLitres), '3,032');
  check('about EUR 1,273', formatEuro(s.totalEur, 0), '€1,273');
  check('6 days to payday', s.daysToPayday, 6);
  check('8 days logged', s.loggedDays, 8);
  check('average 379', Math.round(s.averageLitres), 379);
  check('15 chart days', s.days.length, 15);
  check('today not logged', s.todayLogged, false);
  check('expected = total + average x 7 days', s.expectedLitres, Math.round(3032 + (3032 / 8) * 7));
  check('tank starts at yesterday (383)', suggestedTankLitres(data.entries, today), 383);

  const past = pastPeriods(data.entries, data.periods, period, price);
  check('two past periods', past.map((p) => formatPeriod(p.period)), ['16-31 Oct', '1-15 Oct']);
  check('past litres', past.map((p) => p.litres), [6021, 5610]);
  check('past amounts due', past.map((p) => formatEuro(p.amountDueEur)), ['€2,528.82', '€2,356.20']);
  check('past price is stored per period', past.map((p) => p.pricePerLitreEur), [0.42, 0.42]);
  check('sample periods are paid in full', past.map((p) => p.account.state), ['paid', 'paid']);
  check('paid dates', past.map((p) => p.received.map((r) => r.paidOn)), [['2026-11-02'], ['2026-10-17']]);

  // Saving today's tank: first insert, then update the same day.
  await saveMilkEntry(sqlite, today, 380);
  data = await loadMilkData(sqlite, today);
  s = summarizePeriod(data.entries, period, today, price);
  check('saved today', [s.todayLogged, s.totalLitres, s.loggedDays], [true, 3412, 9]);
  check('tank now starts at the saved value', suggestedTankLitres(data.entries, today), 380);
  await saveMilkEntry(sqlite, today, 400);
  data = await loadMilkData(sqlite, today);
  s = summarizePeriod(data.entries, period, today, price);
  check('update replaces, no duplicate', [s.totalLitres, s.loggedDays], [3432, 9]);
  check('expected after logging today (6 days left)', s.expectedLitres, Math.round(3432 + (3432 / 9) * 6));

  // ---- A logged day of 0 litres is a LOGGED day ----
  // A day the dairy did not collect is real data and different from a day nobody
  // wrote down: it counts as delivered-days-logged, it pulls the average down and
  // the forecast uses that average. The database accepts 0 (migration 6 refuses
  // only negatives and non-numbers).
  {
    const zeroDb = openTestDb();
    const zero = zeroDb as unknown as SQLiteDatabase;
    await migrate(zeroDb);
    await seedSampleData(zeroDb, today);
    const base = await loadMilkData(zero, today);
    const without = summarizePeriod(base.entries, period, today, price); // 8 logged days, today not logged

    await saveMilkEntry(zero, today, 0);
    const zd = await loadMilkData(zero, today);
    const withZero = summarizePeriod(zd.entries, period, today, price);
    check('0 litres is stored as 0', zd.entries.find((e) => e.date === today)?.litres, 0);
    check('today counts as logged', [withZero.todayLogged, without.todayLogged], [true, false]);
    check('the "X of 15 days" count goes up by one', [without.loggedDays, withZero.loggedDays], [8, 9]);
    check('the total does not change', withZero.totalLitres, without.totalLitres);
    check('the average per logged day goes down (3032 / 9), it is not skipped',
      [withZero.averageLitres, withZero.averageLitres < without.averageLitres], [3032 / 9, true]);
    check('the forecast uses that average for the 6 days left',
      [withZero.expectedLitres, withZero.expectedLitres < without.expectedLitres], [Math.round(3032 + (3032 / 9) * 6), true]);
    check('the tank starts from the saved 0, not from yesterday', suggestedTankLitres(zd.entries, today), 0);
    check('the day is in the chart and the day-by-day list', [withZero.litresByDate.has(today), withZero.litresByDate.get(today)], [true, 0]);

    await saveMilkEntry(zero, today, 380);
    const back = summarizePeriod((await loadMilkData(zero, today)).entries, period, today, price);
    check('saving again replaces the 0 (still one row for the day)', [back.loggedDays, back.totalLitres], [9, 3412]);

    // A period of only zeros owes nothing, so it gets no record (as before).
    for (const table of ['payments_received', 'milk_periods', 'milk_entries']) await zero.runAsync(`DELETE FROM ${table}`);
    await saveMilkEntry(zero, '2026-10-05', 0);
    await snapshotFinishedPeriods(zero, '2026-11-09', price);
    check('a finished period with only 0-litre days owes nothing: no period row',
      (zeroDb.raw.prepare("SELECT COUNT(*) AS n FROM milk_periods WHERE period_start = '2026-10-01'").get() as { n: number }).n, 0);

    // The second line: a negative is refused by the database, with CHECK's own name.
    let refused = '';
    try { await saveMilkEntry(zero, today, -1); } catch (e) { refused = (e as Error).message; }
    check('a negative day is refused by the database', refused, 'CHECK constraint failed: milk_entries_litres_not_negative');
  }

  // ---- A finished period that is not saved yet gets its own record ----
  const later = '2026-11-17'; // 1-15 Nov is over
  data = await loadMilkData(sqlite, later);
  const nov1 = data.periods.find((p) => p.period.start === '2026-11-01');
  check('finished period is saved on load', [nov1?.litres, nov1?.pricePerLitreEur, nov1?.amountDueEur], [3432, 0.42, 1441.44]);
  const listed = () => pastPeriods(data.entries, data.periods, periodOf(later), price)[0];
  check('no payments yet: unpaid', [listed().account.state, listed().account.remainingEur, listed().account.paidEur], ['unpaid', 1441.44, 0]);

  // Partial: 500 received, 941.44 still owed.
  await addReceivedPayment(sqlite, '2026-11-01', '2026-11-17', 500);
  data = await loadMilkData(sqlite, later);
  check('partial', [listed().account.state, listed().account.paidEur, listed().account.remainingEur], ['partial', 500, 941.44]);

  // Exact: the rest arrives in a second payment.
  await addReceivedPayment(sqlite, '2026-11-01', '2026-11-20', 941.44);
  data = await loadMilkData(sqlite, later);
  check('two payments add up to exactly paid', [listed().account.state, listed().account.remainingEur, listed().account.surplusEur], ['paid', 0, 0]);
  check('payments are listed with date and amount', listed().received.map((r) => [r.paidOn, r.amountEur]), [['2026-11-17', 500], ['2026-11-20', 941.44]]);

  // Overpaid: surplus is shown, remaining never goes negative.
  await addReceivedPayment(sqlite, '2026-11-01', '2026-11-21', 10);
  data = await loadMilkData(sqlite, later);
  check('overpaid: settled with surplus', [listed().account.state, listed().account.remainingEur, listed().account.surplusEur], ['paid', 0, 10]);

  // Edit and remove.
  const extra = listed().received.find((r) => r.amountEur === 10);
  await updateReceivedPayment(sqlite, extra!.id, '2026-11-22', 4.5);
  data = await loadMilkData(sqlite, later);
  check('edit a payment', [listed().account.surplusEur, listed().received.find((r) => r.id === extra!.id)?.paidOn], [4.5, '2026-11-22']);
  await deleteReceivedPayment(sqlite, extra!.id);
  data = await loadMilkData(sqlite, later);
  check('remove the extra payment: exactly paid again', [listed().account.state, listed().account.surplusEur], ['paid', 0]);
  for (const r of listed().received) await deleteReceivedPayment(sqlite, r.id);
  data = await loadMilkData(sqlite, later);
  check('remove all payments: unpaid again (un-marking works)', [listed().account.state, listed().account.remainingEur], ['unpaid', 1441.44]);

  // Rounding: 0.1 + 0.2 must settle 0.3, and a cent short stays partial.
  check('0.10 + 0.20 settles 0.30', accountOf(0.3, [{ id: 1, paidOn: 'x', amountEur: 0.1 }, { id: 2, paidOn: 'x', amountEur: 0.2 }]).state, 'paid');
  check('a cent short is partial', accountOf(100, [{ id: 1, paidOn: 'x', amountEur: 99.99 }]).state, 'partial');

  // ---- A price change must not rewrite history ----
  await saveMilkEntry(sqlite, '2026-11-20', 400); // in 16-30 Nov
  const afterNov = '2026-12-02';
  // Same order as the Settings screen: keep the old price first, then save the new one.
  await snapshotFinishedPeriods(sqlite, afterNov, price);
  await saveSettings(sqlite, { farmName: 'Sunny Acres Farm', dairyName: 'Valley Dairy', pricePerLitreEur: 0.5, paymentPeriodDays: 15 });
  await saveMilkEntry(sqlite, '2026-12-05', 300); // in 1-15 Dec, under the new price
  const afterDec = '2026-12-17';
  data = await loadMilkData(sqlite, afterDec);
  const history = pastPeriods(data.entries, data.periods, periodOf(afterDec), data.settings.pricePerLitreEur);
  check('price change: newest period uses the new price', [formatPeriod(history[0].period), history[0].pricePerLitreEur, history[0].amountDueEur], ['1-15 Dec', 0.5, 150]);
  check('price change: older periods keep their price', history.slice(1).map((p) => p.pricePerLitreEur), [0.42, 0.42, 0.42, 0.42]);
  check('price change: old amounts due did not change', history.slice(1).map((p) => p.amountDueEur), [168, 1441.44, 2528.82, 2356.2]);

  // Old periods still add up with a payment: partial against the price of that time.
  await addReceivedPayment(sqlite, '2026-11-16', '2026-12-03', 100);
  data = await loadMilkData(sqlite, afterDec);
  const nov2 = pastPeriods(data.entries, data.periods, periodOf(afterDec), 0.5)[1];
  check('payment against an old period uses its own due amount', [nov2.account.dueEur, nov2.account.remainingEur], [168, 68]);

  // ---- Migrating a version 3 database: payments rows become periods + received payments ----
  const old = openTestDb();
  for (let i = 0; i < 3; i++) old.raw.exec(MIGRATIONS[i]);
  old.raw.exec('PRAGMA user_version = 3');
  old.raw.exec("INSERT INTO payments (period_start, period_end, litres, amount_eur, paid_on) VALUES ('2026-10-16', '2026-10-31', 6021, 2528.82, '2026-11-02')");
  old.raw.exec("INSERT INTO payments (period_start, period_end, litres, amount_eur, paid_on) VALUES ('2026-10-01', '2026-10-15', 5610, 2356.2, '2026-10-17')");
  await migrate(old);
  const oldData = await loadMilkData(old as unknown as SQLiteDatabase, '2026-11-09');
  check('migration keeps both periods', oldData.periods.map((p) => [p.period.start, p.litres, p.amountDueEur]), [['2026-10-01', 5610, 2356.2], ['2026-10-16', 6021, 2528.82]]);
  check('migration: price = amount / litres', oldData.periods.map((p) => p.pricePerLitreEur), [0.42, 0.42]);
  check('migration: one received payment each', oldData.periods.map((p) => p.received.map((r) => [r.paidOn, r.amountEur])), [[['2026-10-17', 2356.2]], [['2026-11-02', 2528.82]]]);
  check('migration: old table is gone', (old.raw.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name = 'payments'").get() as { n: number }).n, 0);

  // Second half of a month has 15 or 16 days; February's has 13 or 14.
  check('31-day month second half', summarizePeriod([], periodOf('2026-10-20'), '2026-10-20', price).days.length, 16);
  check('28-day month second half', summarizePeriod([], periodOf('2027-02-20'), '2027-02-20', price).days.length, 13);

  // Spec: expected = total + average x days not yet logged (a forgotten past day counts too).
  const gap = summarizePeriod([{ date: '2026-11-01', litres: 400 }, { date: '2026-11-03', litres: 400 }], period, '2026-11-04', price);
  check('forecast counts every unlogged day', gap.expectedLitres, 400 + 400 + 400 * 13);

  // Empty database: no crash, zero values.
  const empty = summarizePeriod([], period, today, price);
  check('no data: zero average and forecast', [empty.averageLitres, empty.expectedLitres, empty.loggedDays], [0, 0, 0]);
  check('no data: no past periods', pastPeriods([], [], period, price), []);
  check('no data: tank starts at 0', suggestedTankLitres([], today), 0);

  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) FAILED.`);
  process.exit(failures === 0 ? 0 : 1);
}

main();
