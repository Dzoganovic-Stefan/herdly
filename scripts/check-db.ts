// Run with: npm run check:db
// Creates an in-memory SQLite database in Node, runs the real migration and
// seed code, and checks the numbers from docs/data-model.md.
// It cannot test the phone itself, but it proves the SQL and the sample data.

import { DatabaseSync } from 'node:sqlite';
import { migrate } from '../src/db/migrate';
import { resetSampleData, seedSampleData } from '../src/db/seed';
import type { Db } from '../src/db/types';
import { addDays, toIso } from '../src/lib/dates';
import { periodOf } from '../src/lib/periods';

// Adapter: makes node:sqlite look like expo-sqlite's database object.
function openTestDb(): Db & { raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  return {
    raw,
    async execAsync(sql) { raw.exec(sql); },
    async runAsync(sql, ...params) { return raw.prepare(sql).run(...params); },
    async getFirstAsync<T>(sql: string, ...params: (string | number | null)[]) {
      return (raw.prepare(sql).get(...params) as T | undefined) ?? null;
    },
    async withTransactionAsync(task) {
      raw.exec('BEGIN');
      try { await task(); raw.exec('COMMIT'); } catch (e) { raw.exec('ROLLBACK'); throw e; }
    },
  };
}

let failures = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  expected ${expected}, got ${actual}`}`);
}

function one<T>(db: { raw: DatabaseSync }, sql: string, ...p: (string | number)[]): T {
  return db.raw.prepare(sql).get(...p) as T;
}
const count = (db: { raw: DatabaseSync }, sql: string, ...p: (string | number)[]) =>
  one<{ n: number }>(db, sql, ...p).n;

async function checkFor(today: string) {
  console.log(`\n== today = ${today} ==`);
  const db = openTestDb();
  check('new database reports true', await migrate(db), true);
  check('second migrate is a no-op (false)', await migrate(db), false);
  await seedSampleData(db, today);

  check('46 cows', count(db, 'SELECT COUNT(*) n FROM cows'), 46);
  check('35 milking', count(db, "SELECT COUNT(*) n FROM cows WHERE status='milking'"), 35);
  check('7 dry', count(db, "SELECT COUNT(*) n FROM cows WHERE status='dry'"), 7);
  check('4 young', count(db, "SELECT COUNT(*) n FROM cows WHERE status='young'"), 4);
  check('two breeds', count(db, 'SELECT COUNT(DISTINCT breed) n FROM cows'), 2);
  check('young have mothers', count(db, "SELECT COUNT(*) n FROM cows WHERE status='young' AND mother_ear_tag IS NOT NULL"), 4);

  // Pregnant = confirmed breeding event with no calving after it (data-model.md).
  const pregnant = `SELECT COUNT(DISTINCT b.cow_id) n FROM breeding_events b
    WHERE b.confirmed_pregnant = 1
    AND NOT EXISTS (SELECT 1 FROM calvings c WHERE c.cow_id = b.cow_id AND c.date > b.date)`;
  check('21 pregnant', count(db, pregnant), 21);
  check('AI and bull both used', count(db, 'SELECT COUNT(DISTINCT method) n FROM breeding_events'), 2);

  const due = one<{ d: string; m: string }>(db,
    `SELECT b.expected_calving_date d, b.method m FROM breeding_events b JOIN cows c ON c.id=b.cow_id WHERE c.ear_tag=1042`);
  check('#1042 due in 4 days', due.d, addDays(today, 4));
  check('#1042 by bull', due.m, 'bull');
  check('only #1042 due within 7 days', count(db, 'SELECT COUNT(*) n FROM breeding_events WHERE expected_calving_date <= ?', addDays(today, 7)), 1);
  check('#1017 in withdrawal', count(db,
    `SELECT COUNT(*) n FROM treatments t JOIN cows c ON c.id=t.cow_id WHERE c.ear_tag=1017 AND t.withdrawal_ends_on >= ?`, today), 1);
  check('only one cow in withdrawal', count(db, 'SELECT COUNT(DISTINCT cow_id) n FROM treatments WHERE withdrawal_ends_on >= ?', today), 1);
  check('#1028 heat today', count(db,
    `SELECT COUNT(*) n FROM heat_events h JOIN cows c ON c.id=h.cow_id WHERE c.ear_tag=1028 AND h.date = ?`, today), 1);
  check('#1028 not pregnant', count(db,
    `SELECT COUNT(*) n FROM breeding_events b JOIN cows c ON c.id=b.cow_id WHERE c.ear_tag=1028`), 0);

  const period = periodOf(today);
  check('today not logged', count(db, 'SELECT COUNT(*) n FROM milk_entries WHERE date = ?', today), 0);
  const sofar = one<{ s: number | null }>(db, 'SELECT SUM(litres) s FROM milk_entries WHERE date >= ? AND date <= ?', period.start, period.end).s;
  console.log(`     litres so far this period (${period.start}..${period.end}): ${sofar}`);

  check('2 finished periods saved', count(db, 'SELECT COUNT(*) n FROM milk_periods'), 2);
  check('2 payments received', count(db, 'SELECT COUNT(*) n FROM payments_received'), 2);
  const pays = db.raw.prepare('SELECT * FROM milk_periods ORDER BY period_start DESC').all() as
    { period_start: string; period_end: string; litres: number; amount_due_eur: number }[];
  for (const p of pays) {
    const sum = one<{ s: number }>(db, 'SELECT SUM(litres) s FROM milk_entries WHERE date >= ? AND date <= ?', p.period_start, p.period_end).s;
    check(`milk entries add up for ${p.period_start}..${p.period_end}`, sum, p.litres);
    const paid = one<{ s: number }>(db, 'SELECT SUM(amount_eur) s FROM payments_received WHERE period_start = ?', p.period_start).s;
    check(`sample period ${p.period_start} is paid exactly`, paid, p.amount_due_eur);
  }
  check('amounts 2528.82 and 2356.2', pays.map((p) => p.amount_due_eur), [2528.82, 2356.2]);

  check('foreign keys valid', db.raw.prepare('PRAGMA foreign_key_check').all().length, 0);

  // Reset must work on a database that already has data.
  await resetSampleData(db, today);
  check('reset gives 46 cows again', count(db, 'SELECT COUNT(*) n FROM cows'), 46);
}

async function main() {
  // The mockup date: Mon 9 Nov 2026 must reproduce the mockup numbers exactly.
  await checkFor('2026-11-09');
  const db = openTestDb();
  await migrate(db);
  await seedSampleData(db, '2026-11-09');
  check('mockup: 3,032 L so far', one<{ s: number }>(db, "SELECT SUM(litres) s FROM milk_entries WHERE date >= '2026-11-01' AND date <= '2026-11-15'").s, 3032);

  // Real today, and a few awkward dates (period boundaries, short month, year change).
  await checkFor(toIso(new Date()));
  for (const d of ['2026-11-01', '2026-11-16', '2027-01-03', '2027-03-16']) await checkFor(d);

  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) FAILED.`);
  process.exit(failures === 0 ? 0 : 1);
}

main();
