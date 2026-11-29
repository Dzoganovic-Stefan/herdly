// Run with: npm run check:herd-changes
// Proves editing a cow, unique ear tags (also against animals that left) and
// archiving animals that leave, on the sample herd. Needs only Node.

import { DatabaseSync } from 'node:sqlite';
import { setLanguage } from '../src/i18n';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migrate } from '../src/db/migrate';
import { addCow, earTagProblem, loadCows, removeFromHerd, updateCow } from '../src/db/queries';
import { MIGRATIONS } from '../src/db/schema';
import { seedSampleData } from '../src/db/seed';
import { attentionItems } from '../src/lib/attention';
import { leftReasonText, noteText } from '../src/lib/cowText';
import {
  compareCows, deriveCow, hasLeft, herdCounts, historyOf, matchesFilter, offspringOf, type CowView,
} from '../src/lib/cows';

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
type TestDb = ReturnType<typeof openTestDb>;
const asSql = (d: TestDb) => d as unknown as SQLiteDatabase;

let failures = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`}`);
}

async function load(db: TestDb, today: string): Promise<CowView[]> {
  const data = await loadCows(asSql(db));
  return data.map((c) => deriveCow(c, today)).sort(compareCows);
}

setLanguage('en');

async function main() {
  const today = '2026-11-09';

  // ---- Migration 5 on a phone that already has data (version 4) ----
  const old = openTestDb();
  for (let i = 0; i < 4; i++) old.raw.exec(MIGRATIONS[i]);
  old.raw.exec('PRAGMA user_version = 4');
  old.raw.exec("INSERT INTO cows (ear_tag, breed, birth_date, status) VALUES (1, 'Holstein', '2020-01-01', 'milking')");
  await migrate(old);
  const migrated = old.raw.prepare('SELECT left_on, left_reason FROM cows').get() as { left_on: null; left_reason: null };
  check('migration 5 keeps old cows, left_* are null', [migrated.left_on, migrated.left_reason], [null, null]);
  check('migration 5 sets the version',
    (old.raw.prepare('PRAGMA user_version').get() as { user_version: number }).user_version, MIGRATIONS.length);
  check('a bad reason is rejected', (() => {
    try { old.raw.exec("UPDATE cows SET left_reason = 'x'"); return 'accepted'; } catch { return 'rejected'; }
  })(), 'rejected');

  const db = openTestDb();
  await migrate(db);
  await seedSampleData(db, today);
  let herd = await load(db, today);
  const get = (tag: number) => herd.find((c) => c.earTag === tag)!;
  const reload = async () => { herd = await load(db, today); };

  // ---- Unique ear tags ----
  check('tag in use', await earTagProblem(asSql(db), 1011), 'taken');
  check('free tag', await earTagProblem(asSql(db), 1999), null);
  check('a cow may keep her own tag', await earTagProblem(asSql(db), 1011, get(1011).id), null);
  check('another cow cannot take it', await earTagProblem(asSql(db), 1011, get(1012).id), 'taken');

  // ---- Edit: every field ----
  await updateCow(asSql(db), get(1012).id, {
    earTag: 1012, breed: 'Holstein', status: 'dry', birthDate: '2019-05-06', motherEarTag: 1001, calvingCount: 4,
  });
  await reload();
  const c1012 = get(1012);
  check('edit saves all fields',
    [c1012.breed, c1012.status, c1012.birthDate, c1012.motherEarTag, c1012.calvingCount],
    ['Holstein', 'dry', '2019-05-06', 1001, 4]);

  // ---- A mistyped ear tag is fixed and the calves follow ----
  // #1011 was typed wrong and is really #1111: her calf #1043 must follow.
  const m = get(1011);
  await updateCow(asSql(db), m.id, {
    earTag: 1111, breed: m.breed, status: m.status, birthDate: m.birthDate,
    motherEarTag: m.motherEarTag, calvingCount: m.calvingCount,
  });
  await reload();
  check('ear tag changed', [herd.some((c) => c.earTag === 1111), herd.some((c) => c.earTag === 1011)], [true, false]);
  check('calf follows the new tag', get(1043).motherEarTag, 1111);
  check('offspring found under the new tag', offspringOf(get(1111), herd).map((c) => c.earTag), [1043]);
  check('other calves untouched', get(1044).motherEarTag, 1005);

  // ---- Remove from herd ----
  const before = herdCounts(herd);
  check('before: 46 animals, 21 pregnant, 0 left', [before.all, before.pregnant, before.left], [46, 21, 0]);
  check('#1042 is first in attention', attentionItems(herd.filter((c) => !hasLeft(c)))[0].cow.earTag, 1042);

  await removeFromHerd(asSql(db), get(1042).id, '2026-11-08', 'sold'); // pregnant, due in 4 days
  await removeFromHerd(asSql(db), get(1111).id, '2026-11-05', 'died'); // mother of calf #1043
  await reload();
  const after = herdCounts(herd);
  check('counts leave out animals that left', [after.all, after.pregnant, after.left], [44, 20, 2]);
  check('milking filter ignores them',
    herd.filter((c) => matchesFilter(c, 'milking')).length, before.milking - 2);
  check('left filter lists them', herd.filter((c) => matchesFilter(c, 'left')).map((c) => c.earTag), [1042, 1111]);
  check('"all" filter hides them', herd.filter((c) => matchesFilter(c, 'all')).length, 44);
  check('attention list skips #1042 (even when given everyone)',
    attentionItems(herd).some((i) => i.cow.earTag === 1042), false);
  check('rows are kept (archived, not deleted)', herd.length, 46);

  // ---- History is kept; the left animal says so ----
  check('left note', noteText(get(1042).note, today), 'Left the herd · Sold 8 Nov');
  check('reason text', leftReasonText(get(1111).leftReason), 'Died');
  check('history shows the departure first', historyOf(get(1042))[0].kind, 'left');
  check('her calvings are still there', get(1042).calvings.length > 0, true);

  // ---- A calf keeps its mother after she left ----
  check('calf note still shows the mother', noteText(get(1043).note, today), 'Mother #1111');
  const mother = herd.find((c) => c.earTag === get(1043).motherEarTag);
  check('the mother can still be found', [mother?.earTag, mother?.leftOn], [1111, '2026-11-05']);
  check('her calves are still listed', offspringOf(mother!, herd).map((c) => c.earTag), [1043]);

  // ---- Ear tags of animals that left are not reused ----
  check('tag of a sold animal is blocked', await earTagProblem(asSql(db), 1042), 'left');
  check('editing another cow to that tag is blocked', await earTagProblem(asSql(db), 1042, get(1001).id), 'left');
  let duplicate = 'saved';
  try {
    await addCow(asSql(db), {
      earTag: 1042, breed: 'Simmental', status: 'milking', birthDate: today, motherEarTag: null, calvingCount: 0,
    });
  } catch { duplicate = 'database refused'; }
  check('the database itself refuses a reused tag', duplicate, 'database refused');

  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) FAILED.`);
  process.exit(failures === 0 ? 0 : 1);
}

main();
