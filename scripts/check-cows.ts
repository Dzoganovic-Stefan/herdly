// Run with: npm run check:cows
// Loads the sample herd through the real loadCows() query, applies the rules
// from docs/screens.md and checks the results the mockups show.
// Needs only Node (uses its built-in SQLite), not the phone.

import { DatabaseSync } from 'node:sqlite';
import { setLanguage } from '../src/i18n';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migrate } from '../src/db/migrate';
import { addHeat, addService, addTreatment, loadCows } from '../src/db/queries';
import { seedSampleData } from '../src/db/seed';
import { attentionItems } from '../src/lib/attention';
import { ageText, noteText, noteTone } from '../src/lib/cowText';
import {
  compareCows, deriveCow, herdCounts, historyOf, matchesFilter, type CowView,
} from '../src/lib/cows';
import { addDays } from '../src/lib/dates';

// Minimal stand-in for expo-sqlite's database, backed by node:sqlite.
function openTestDb() {
  const raw = new DatabaseSync(':memory:');
  const db = {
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
  return db;
}

let failures = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`}`);
}

async function load(db: ReturnType<typeof openTestDb>, today: string): Promise<CowView[]> {
  const data = await loadCows(db as unknown as SQLiteDatabase);
  return data.map((c) => deriveCow(c, today)).sort(compareCows);
}

// These checks compare English text and English number formats.
setLanguage('en');

async function main() {
  const today = '2026-11-09'; // the mockup day
  const db = openTestDb();
  await migrate(db);
  await seedSampleData(db, today);
  const cows = await load(db, today);
  const byTag = (tag: number) => cows.find((c) => c.earTag === tag)!;

  const counts = herdCounts(cows);
  check('counts', counts, { all: 46, milking: 35, dry: 7, pregnant: 21, young: 4, breeds: 2, left: 0 });
  check('pregnant filter ignores milking/dry', cows.filter((c) => matchesFilter(c, 'pregnant')).length, 21);
  check('dry filter', cows.filter((c) => matchesFilter(c, 'dry')).length, 7);

  // Sort order: due within 7 days, withdrawal, heat, due within 30 days, rest by tag.
  check('first three rows (Home list)', cows.slice(0, 3).map((c) => c.earTag), [1042, 1017, 1028]);
  // Home "Needs attention": same order, max 3 rows, one kind per cow.
  const attention = attentionItems(cows);
  check('attention list kinds', attention.map((i) => [i.cow.earTag, i.kind]), [[1042, 'calving'], [1017, 'withdrawal'], [1028, 'heat']]);
  check('attention calving days', attention[0].daysToCalving, 4);
  check('attention limit', attentionItems(cows, 5).length, 5);
  check('quiet herd has empty list', attentionItems(cows.filter((c) => c.sortGroup === 4)).length, 0);
  check('then due within 30 days, soonest first', cows.slice(3, 6).map((c) => c.earTag), [1003, 1009, 1014]);
  const rest = cows.slice(6).map((c) => c.earTag);
  check('everyone else by ear tag', rest, [...rest].sort((a, b) => a - b));

  const text = (tag: number) => noteText(byTag(tag).note, today);
  check('#1042 note', text(1042), 'Calving in 4 days');
  check('#1042 tone', noteTone(byTag(1042).note), 'info');
  check('#1017 note', text(1017), 'Milk out of tank until 11 Nov');
  check('#1017 tone', noteTone(byTag(1017).note), 'danger');
  check('#1028 note', text(1028), 'Heat expected today');
  check('#1028 tone', noteTone(byTag(1028).note), 'warning');
  check('#1002 (pregnant, far) note', text(1002).startsWith('Pregnant · due '), true);
  check('#1001 note', text(1001), 'Not pregnant');
  check('#1043 (young) note', text(1043), 'Mother #1011');

  check('#1042 age', ageText(byTag(1042), today), '4 years');
  check('#1043 age', ageText(byTag(1043), today), '5 months');
  check('#1042 pregnancy', [byTag(1042).pregnancy?.method, byTag(1042).pregnancy?.daysToCalving], ['bull', 4]);
  check('#1042 history has calving no. 3', historyOf(byTag(1042)).some((e) => e.kind === 'calved' && e.number === 3), true);
  check('#1043 history shows birth', historyOf(byTag(1043)).some((e) => e.kind === 'born' && e.motherEarTag === 1011), true);

  // Withdrawal ends today: still in withdrawal. Next day: out.
  check('withdrawal still on last day', deriveCow((await load(db, '2026-11-11')).find((c) => c.earTag === 1017)!, '2026-11-11').withdrawalEndsOn, '2026-11-11');
  check('withdrawal over the day after', (await load(db, '2026-11-12')).find((c) => c.earTag === 1017)!.withdrawalEndsOn, null);

  // The write functions: service sets pregnancy, treatment sets withdrawal, heat shows today.
  const id1001 = byTag(1001).id;
  await addService(db as unknown as SQLiteDatabase, id1001, today, 'ai');
  let after = await load(db, today);
  const c1001 = after.find((c) => c.earTag === 1001)!;
  check('service sets due date +283', c1001.pregnancy?.dueOn, addDays(today, 283));
  check('service method saved', c1001.pregnancy?.method, 'ai');
  check('pregnant count is now 22', herdCounts(after).pregnant, 22);

  await addTreatment(db as unknown as SQLiteDatabase, id1001, today, 'Mastitis', addDays(today, 3));
  after = await load(db, today);
  check('treatment starts withdrawal', after.find((c) => c.earTag === 1001)!.withdrawalEndsOn, addDays(today, 3));
  await addTreatment(db as unknown as SQLiteDatabase, byTag(1002).id, today, 'Hoof', null);
  check('treatment without withdrawal', (await load(db, today)).find((c) => c.earTag === 1002)!.withdrawalEndsOn, null);

  await addHeat(db as unknown as SQLiteDatabase, byTag(1005).id, today);
  check('heat today shows', (await load(db, today)).find((c) => c.earTag === 1005)!.heatToday, true);

  // After a new calving, the cow is no longer pregnant.
  db.raw.prepare('INSERT INTO calvings (cow_id, date) VALUES (?, ?)').run(byTag(1042).id, addDays(today, 5));
  check('calved cow is not pregnant', (await load(db, addDays(today, 6))).find((c) => c.earTag === 1042)!.pregnancy, null);

  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) FAILED.`);
  process.exit(failures === 0 ? 0 : 1);
}

main();
