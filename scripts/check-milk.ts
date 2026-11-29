// Run with: npm run check:milk
// Checks the milk and payment rules against the sample data, using the
// numbers shown in the mockups (3,032 L, EUR 1,273, 6 days to payday, ...).

import { DatabaseSync } from 'node:sqlite';
import { setLanguage } from '../src/i18n';
import type { SQLiteDatabase } from 'expo-sqlite';
import { loadMilkData, saveMilkEntry, savePayment } from '../src/db/milkQueries';
import { migrate } from '../src/db/migrate';
import { seedSampleData } from '../src/db/seed';
import { formatEuro, formatNumber, formatPeriod } from '../src/lib/format';
import { pastPeriods, summarizePeriod, suggestedTankLitres } from '../src/lib/milk';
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

  let data = await loadMilkData(sqlite);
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

  const past = pastPeriods(data.entries, data.payments, period, price);
  check('two past periods', past.map((p) => formatPeriod(p.period)), ['16-31 Oct', '1-15 Oct']);
  check('past litres', past.map((p) => p.litres), [6021, 5610]);
  check('past amounts', past.map((p) => formatEuro(p.amountEur)), ['€2,528.82', '€2,356.20']);
  check('paid dates', past.map((p) => p.payment?.paidOn), ['2026-11-02', '2026-10-17']);

  // Saving today's tank: first insert, then update the same day.
  await saveMilkEntry(sqlite, today, 380);
  data = await loadMilkData(sqlite);
  s = summarizePeriod(data.entries, period, today, price);
  check('saved today', [s.todayLogged, s.totalLitres, s.loggedDays], [true, 3412, 9]);
  check('tank now starts at the saved value', suggestedTankLitres(data.entries, today), 380);
  await saveMilkEntry(sqlite, today, 400);
  data = await loadMilkData(sqlite);
  s = summarizePeriod(data.entries, period, today, price);
  check('update replaces, no duplicate', [s.totalLitres, s.loggedDays], [3432, 9]);
  check('expected after logging today (6 days left)', s.expectedLitres, Math.round(3432 + (3432 / 9) * 6));

  // Finished period not yet paid: shows up with the calculated amount, then can be recorded.
  const later = '2026-11-17'; // 1-15 Nov is over
  const afterPast = pastPeriods(data.entries, data.payments, periodOf(later), price);
  check('finished period listed unpaid', [formatPeriod(afterPast[0].period), afterPast[0].payment, afterPast[0].litres], ['1-15 Nov', null, 3432]);
  check('unpaid amount is calculated', afterPast[0].amountEur, 1441.44);
  await savePayment(sqlite, afterPast[0].period, afterPast[0].litres, 1440, '2026-11-17');
  data = await loadMilkData(sqlite);
  const paid = pastPeriods(data.entries, data.payments, periodOf(later), price)[0];
  check('recorded payment overrides calculated', [paid.amountEur, paid.payment?.paidOn], [1440, '2026-11-17']);
  await savePayment(sqlite, afterPast[0].period, afterPast[0].litres, 1441.5, '2026-11-18');
  data = await loadMilkData(sqlite);
  check('payment edit updates the same row', [data.payments.length, data.payments.find((p) => p.periodStart === '2026-11-01')?.amountEur], [3, 1441.5]);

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
