// Run with: npm run check:calving
// Proves the full cycle served -> pregnant -> dry -> calved -> milking, and the
// mother / offspring links, on the sample herd. Needs only Node, not the phone.

import { DatabaseSync } from 'node:sqlite';
import { setLanguage } from '../src/i18n';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migrate } from '../src/db/migrate';
import { addCalving, addCow, addService, loadCows, setCowStatus } from '../src/db/queries';
import { seedSampleData } from '../src/db/seed';
import { attentionItems } from '../src/lib/attention';
import { noteText } from '../src/lib/cowText';
import { compareCows, deriveCow, herdCounts, historyOf, offspringOf, type CowView } from '../src/lib/cows';
import { historyText } from '../src/lib/cowText';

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
  const today = '2026-11-09';
  const db = openTestDb();
  const sql = db as unknown as SQLiteDatabase;
  await migrate(db);
  await seedSampleData(db, today);
  let cows = await load(db, today);
  const get = (tag: number) => cows.find((c) => c.earTag === tag)!;
  const reload = async (day = today) => { cows = await load(db, day); };

  // ---- Full cycle on #1001: not pregnant -> served -> dry -> calved -> milking ----
  check('#1001 starts milking, not pregnant', [get(1001).status, get(1001).pregnancy], ['milking', null]);
  const before = get(1001).calvingCount;
  await addService(sql, get(1001).id, '2026-11-01', 'ai');
  await reload();
  check('served -> pregnant', get(1001).pregnancy?.dueOn, '2027-08-11');
  await setCowStatus(sql, get(1001).id, 'dry');
  await reload();
  check('dry off -> status dry, still pregnant', [get(1001).status, get(1001).pregnancy !== null], ['dry', true]);

  // Past the due date the cow reads "late" for as long as nothing is recorded.
  const late = '2027-08-15';
  await reload(late);
  check('overdue before calving', noteText(get(1001).note, late), 'Calving 4 days overdue');

  await reload();
  await addCalving(sql, get(1001).id, today);
  await reload();
  check('calving -> milking', get(1001).status, 'milking');
  check('calving -> count +1', get(1001).calvingCount, before + 1);
  check('calving -> not pregnant', get(1001).pregnancy, null);
  check('calving -> note "Not pregnant"', noteText(get(1001).note, today), 'Not pregnant');
  await reload(late);
  check('no longer late later on', noteText(get(1001).note, late), 'Not pregnant');
  await reload();
  check('history says calved, no. N', historyText(historyOf(get(1001))[0]), `Calved, calving no. ${before + 1}`);

  // Back to milking from dry (a cow dried off without being pregnant).
  await setCowStatus(sql, get(1005).id, 'dry');
  await setCowStatus(sql, get(1005).id, 'milking');
  await reload();
  check('back to milking', get(1005).status, 'milking');

  // ---- The seeded #1042 (due in 4 days) drops out of the Home attention list ----
  check('#1042 is first in attention', attentionItems(cows)[0].cow.earTag, 1042);
  await addCalving(sql, get(1042).id, today);
  await reload();
  check('#1042 count 3 -> 4', get(1042).calvingCount, 4);
  check('#1042 leaves attention', attentionItems(cows).some((i) => i.cow.earTag === 1042), false);
  check('pregnant count 21 -> 20', herdCounts(cows).pregnant, 20);

  // ---- A young animal that calves becomes milking ----
  await addService(sql, get(1046).id, '2026-11-01', 'bull');
  await addCalving(sql, get(1046).id, today);
  await reload();
  check('young animal calves -> milking', [get(1046).status, get(1046).calvingCount], ['milking', 1]);

  // ---- The calf: young, 0 calvings, mother = the cow that calved ----
  await addCow(sql, {
    earTag: 1047, breed: get(1042).breed, status: 'young', birthDate: today, motherEarTag: 1042, calvingCount: 0,
  });
  await reload();
  check('calf is young, calvings 0', [get(1047).status, get(1047).calvingCount, get(1047).motherEarTag], ['young', 0, 1042]);
  check('calf note', noteText(get(1047).note, today), 'Mother #1042');
  check('#1042 offspring', offspringOf(get(1042), cows).map((c) => c.earTag), [1047]);

  // ---- Mother and offspring links on the sample herd ----
  check('#1011 offspring (sample)', offspringOf(get(1011), cows).map((c) => c.earTag), [1043]);
  check('#1043 mother found in herd', cows.find((c) => c.earTag === get(1043).motherEarTag)?.earTag, 1011);
  check('cow without calves has none', offspringOf(get(1001), cows), []);

  // ---- A cow born on the farm keeps her mother for life ----
  await addCow(sql, {
    earTag: 1048, breed: 'Holstein', status: 'milking', birthDate: '2023-01-10', motherEarTag: 1011, calvingCount: 1,
  });
  await reload();
  check('adult with mother: note shows mother', noteText(get(1048).note, today), 'Mother #1011');
  check('adult with mother: birth in history', historyOf(get(1048), 5).some((e) => e.kind === 'born' && e.motherEarTag === 1011), true);
  check('adult with mother is in #1011 offspring', offspringOf(get(1011), cows).map((c) => c.earTag), [1043, 1048]);
  // Priority: a pregnant adult with a mother shows the pregnancy, not the mother.
  await addService(sql, get(1048).id, today, 'ai');
  await reload();
  check('pregnancy beats mother in the note', noteText(get(1048).note, today).startsWith('Pregnant'), true);
  check('#1001 (no mother, not pregnant) note', noteText(get(1001).note, today), 'Not pregnant');

  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) FAILED.`);
  process.exit(failures === 0 ? 0 : 1);
}

main();
