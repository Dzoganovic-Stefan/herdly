// Run with: npm run check:migration-safety
// A migration that fails on the family's phone must not cost them the herd
// (D6 in docs/security-review.md). This runs deliberately failing migrations
// against a database that holds the sample herd and checks, after each one,
// that the data is intact and the version is the old one, and that the report
// and the case shown on the error screen say the right thing.
// It also covers migration 6, the rebuild of every table to add CHECK rules:
// no child row is lost (foreign keys are off during the rebuild), ids, links and
// indexes survive, and rows that break the new rules are reported in words
// before anything is touched.
// Needs only Node, not the phone. The phone's own copy/restore code
// (createPhoneCopyStore in src/lib/startupFiles.ts) uses expo-sqlite's backup
// function and can only be tested on a phone: see docs/release.md.

import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { BACKUP_TABLES } from '../src/db/backup';
import { parseBackup, restoreBackup } from '../src/db/backupImport';
import { migrate } from '../src/db/migrate';
import { DataRulesError } from '../src/db/precheck';
import { MIGRATIONS, RULES_V6 } from '../src/db/schema';
import { MigrationFailure, migrateSafely, safetyCopyName, type SafetyCopyStore } from '../src/db/safeMigrate';
import { seedSampleData } from '../src/db/seed';
import { StartupError, startupCase, startupText, toStartupError, type StartupContext } from '../src/lib/startupDiagnostic';
import { RULE_CASES, updateOf } from './rule-cases';

let failures = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`}`);
}

const folder = mkdtempSync(join(tmpdir(), 'herdly-migration-check-'));
let counter = 0;
const handles: DatabaseSync[] = []; // closed at the end: Windows cannot delete an open file
function open(path: string): DatabaseSync { const h = new DatabaseSync(path); handles.push(h); return h; }

// A database in a real file (a copy of a file is what the phone makes), with
// the same four functions the app's Db interface has. `raw` can be replaced:
// restoring a copy closes the file, puts the copy in its place and reopens it.
function openFileDb() {
  const path = join(folder, `db-${++counter}.db`);
  const db = {
    path,
    raw: open(path),
        async execAsync(sql: string) { db.raw.exec(sql); },
    async runAsync(sql: string, ...p: (string | number | null)[]) { return db.raw.prepare(sql).run(...p); },
    async getFirstAsync<T>(sql: string, ...p: (string | number | null)[]) { return (db.raw.prepare(sql).get(...p) as T | undefined) ?? null; },
    async withTransactionAsync(task: () => Promise<void>) {
      db.raw.exec('BEGIN');
      try { await task(); db.raw.exec('COMMIT'); } catch (e) { db.raw.exec('ROLLBACK'); throw e; }
    },
  };
  return db;
}
type FileDb = ReturnType<typeof openFileDb>;

// Everything that matters about a database: version, schema and every row.
function snapshotOf(raw: DatabaseSync): string {
  const version = (raw.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
  const objects = raw.prepare("SELECT name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name").all() as { name: string; sql: string }[];
  const tables = raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all() as { name: string }[];
  const rows = tables.map((t) => [t.name, raw.prepare(`SELECT * FROM "${t.name}" ORDER BY rowid`).all()]);
  return JSON.stringify({ version, objects, rows });
}
const versionOf = (db: FileDb) => (db.raw.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
const columnsOf = (db: FileDb, table: string) => (db.raw.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);

// The copies live in their own folder, like the phone keeps them next to the database.
// `fail` makes one step throw, to prove what happens when the net itself breaks.
function fileStore(db: FileDb, fail: { save?: boolean; restore?: boolean } = {}) {
  const dir = join(folder, `copies-${counter}`);
  const calls = { save: 0, restore: 0 };
  const copyPath = (v: number) => join(dir, safetyCopyName(v));
  const store: SafetyCopyStore = {
    async save(v) {
      calls.save++;
      if (fail.save) throw new Error('disk full (deliberate)');
      rmSync(copyPath(v), { force: true });
      mkdirSync(dir, { recursive: true });
      db.raw.exec(`VACUUM INTO '${copyPath(v).replace(/'/g, "''")}'`);
    },
    async restore(v) {
      calls.restore++;
      if (fail.restore) throw new Error('could not write the database (deliberate)');
      db.raw.close();
      copyFileSync(copyPath(v), db.path);
      rmSync(`${db.path}-journal`, { force: true });
      db.raw = open(db.path);
    },
    async removeOthers(keep) {
      if (!existsSync(dir)) return;
      for (const name of readdirSync(dir)) if (name !== safetyCopyName(keep)) rmSync(join(dir, name));
    },
  };
  const copies = () => (existsSync(dir) ? readdirSync(dir).sort() : []);
  const copySnapshot = (v: number) => { const c = open(copyPath(v)); const s = snapshotOf(c); c.close(); return s; };
  return { store, calls, copies, copySnapshot };
}

// A database at the current version with the sample herd in it.
async function seededDb(): Promise<FileDb> {
  const db = openFileDb();
  await migrate(db);
  await seedSampleData(db);
  return db;
}

// Deliberately broken migrations. The first statements really change things, so
// a rollback has something to undo; the last one fails (a UNIQUE constraint).
const GOOD = `ALTER TABLE cows ADD COLUMN notes TEXT; UPDATE cows SET notes = 'migrated';`;
// Fails whatever is in the tables, so it also fails on an empty database.
const BROKEN = `ALTER TABLE cows ADD COLUMN extra TEXT; INSERT INTO no_such_table VALUES (1);`;
const BAD = `ALTER TABLE cows ADD COLUMN extra TEXT; UPDATE cows SET extra = 'half'; UPDATE cows SET ear_tag = 1;`;
const N = MIGRATIONS.length;

const context: StartupContext = {
  app: '1.0.0, schema test', platform: 'node', time: '2026-12-01T10:00:00.000Z', databasePath: '/x/herdly.db', databaseSize: 1,
};
const asDiagnostic = (e: unknown) => toStartupError(e, 'migrate', N, context).diagnostic;

async function run() {
  console.log('--- one failing migration (SQLite rolls it back)');
  {
    const db = await seededDb();
    const before = snapshotOf(db.raw);
    const files = fileStore(db);
    let failure: unknown;
    try { await migrateSafely(db, files.store, [...MIGRATIONS, BAD]); } catch (e) { failure = e; }
    check('it throws a MigrationFailure', failure instanceof MigrationFailure, true);
    const d = (failure as MigrationFailure).detail;
    check('stage is migrate, a copy was saved first', [d.stage, d.copy, d.copyName], ['migrate', 'saved', safetyCopyName(N)]);
    check('nothing needed restoring', d.restore, 'not-needed');
    check('the failed migration is named', d.failedMigration, N + 1);
    check('version unchanged', versionOf(db), N);
    check('data and schema identical to before', snapshotOf(db.raw), before);
    check('the failed migration left no column behind', columnsOf(db, 'cows').includes('extra'), false);
    check('the copy exists and holds the same data', files.copySnapshot(N), before);
    check('the diagnostic says old data is kept', startupCase(asDiagnostic(failure)), 'old-data-kept');
  }

  console.log('--- two pending, the second fails (the dangerous case)');
  {
    const list = [...MIGRATIONS, GOOD, BAD];
    // Proof that the test is meaningful: the plain migrate() leaves the database between two versions.
    const plain = await seededDb();
    const original = snapshotOf(plain.raw);
    let plainFailed = false;
    try { await migrate(plain, list); } catch { plainFailed = true; }
    check('plain migrate() fails', plainFailed, true);
    check('...and leaves the database half-migrated', [versionOf(plain), columnsOf(plain, 'cows').includes('notes')], [N + 1, true]);

    const db = await seededDb();
    check('same starting data', snapshotOf(db.raw), original);
    const files = fileStore(db);
    let failure: unknown;
    try { await migrateSafely(db, files.store, list); } catch (e) { failure = e; }
    const d = (failure as MigrationFailure).detail;
    check('the copy was restored', [d.copy, d.restore, d.restoreError], ['saved', 'done', null]);
    check('the failed migration is named', d.failedMigration, N + 2);
    check('version back at the old one', versionOf(db), N);
    check('data and schema identical to before', snapshotOf(db.raw), original);
    check('the half-applied column is gone', columnsOf(db, 'cows').includes('notes'), false);
    const diagnostic = asDiagnostic(failure);
    check('the diagnostic says old data is kept', startupCase(diagnostic), 'old-data-kept');
    const text = startupText(diagnostic);
    check('the report names the stage, versions and copy', [
      text.includes('stage: migrate'), text.includes(`database version before: ${N}`),
      text.includes(`database version now: ${N}`), text.includes(`as ${safetyCopyName(N)}`),
      text.includes('restore: done'),
    ], [true, true, true, true, true]);
    check('the report carries the stack', /stack:\n.+/s.test(text) && text.includes('at '), true);
    check('the report keeps the error text', text.includes('UNIQUE constraint failed'), true);
  }

  console.log('--- the restore itself fails: the good copy must survive the next start');
  {
    const db = await seededDb();
    const original = snapshotOf(db.raw);
    const list = [...MIGRATIONS, GOOD, BAD];
    const broken = fileStore(db, { restore: true });
    let failure: unknown;
    try { await migrateSafely(db, broken.store, list); } catch (e) { failure = e; }
    const d = (failure as MigrationFailure).detail;
    check('restore reported as failed, with its reason', [d.restore, String(d.restoreError).includes('deliberate')], ['failed', true]);
    check('the database is left half-migrated', versionOf(db), N + 1);
    check('the diagnostic says the data is at risk', startupCase(asDiagnostic(failure)), 'at-risk');

    // Next start: same folder, the database is now at N + 1. The new copy must not replace the good one.
    const again = fileStore(db);
    try { await migrateSafely(db, again.store, list); } catch { /* fails again, restore works this time */ }
    check('the copy of the original data is still there, untouched', again.copies().includes(safetyCopyName(N)), true);
    check('...and still holds the original data', again.copySnapshot(N), original);
  }

  console.log('--- the safety copy cannot be made: no migration is tried');
  {
    const db = await seededDb();
    const before = snapshotOf(db.raw);
    const files = fileStore(db, { save: true });
    let failure: unknown;
    try { await migrateSafely(db, files.store, [...MIGRATIONS, GOOD]); } catch (e) { failure = e; }
    const d = (failure as MigrationFailure).detail;
    check('stage is copy, copy failed', [d.stage, d.copy, d.restore], ['copy', 'failed', 'not-needed']);
    check('even a GOOD migration did not run', [versionOf(db), columnsOf(db, 'cows').includes('notes')], [N, false]);
    check('data identical to before', snapshotOf(db.raw), before);
    check('the diagnostic says nothing was touched', startupCase(asDiagnostic(failure)), 'untouched');
  }

  console.log('--- nothing to migrate: no copy');
  {
    const db = await seededDb();
    const files = fileStore(db);
    const isNew = await migrateSafely(db, files.store);
    check('returns false, no copy taken', [isNew, files.calls.save, files.copies()], [false, 0, []]);
  }

  console.log('--- a successful migration keeps one copy, one generation back');
  {
    const db = await seededDb();
    const before = snapshotOf(db.raw);
    const files = fileStore(db);
    await migrateSafely(db, files.store, [...MIGRATIONS, GOOD]);
    check('migrated', [versionOf(db), columnsOf(db, 'cows').includes('notes')], [N + 1, true]);
    check('one copy, taken before the migration', files.copies(), [safetyCopyName(N)]);
    check('it holds the data from before', files.copySnapshot(N), before);

    const middle = snapshotOf(db.raw);
    await migrateSafely(db, files.store, [...MIGRATIONS, GOOD, `ALTER TABLE cows ADD COLUMN more TEXT;`]);
    check('next migration: the older copy is gone, the newest is kept', files.copies(), [safetyCopyName(N + 1)]);
    check('the kept copy holds the data from just before that migration', files.copySnapshot(N + 1), middle);
  }

  console.log('--- a brand-new database has nothing to protect');
  {
    const fresh = openFileDb();
    const files = fileStore(fresh);
    check('new database: true, no copy', [await migrateSafely(fresh, files.store), files.calls.save, versionOf(fresh)], [true, 0, N]);

    const failing = openFileDb();
    const f2 = fileStore(failing);
    let failure: unknown;
    try { await migrateSafely(failing, f2.store, [...MIGRATIONS, BROKEN]); } catch (e) { failure = e; }
    const d = (failure as MigrationFailure).detail;
    check('failing on a new database: no copy, no restore', [d.copy, d.restore, f2.calls.save, f2.calls.restore], ['not-needed', 'not-needed', 0, 0]);
    check('the diagnostic says nothing was touched', startupCase(asDiagnostic(failure)), 'untouched');
  }

  // ---------------------------------------------------------------------------
  // Migration 6: every table is rebuilt to get its CHECK rules.
  // ---------------------------------------------------------------------------
  const V5 = MIGRATIONS.slice(0, 5);
  const TODAY = '2026-11-09';
  const CHILD_TABLES = ['breeding_events', 'calvings', 'heat_events', 'treatments', 'payments_received'];
  const ALL = BACKUP_TABLES.map((t) => t.name as string);
  const countOf = (db: FileDb, table: string) => (db.raw.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;

  // A version 5 database with the sample herd (what a family phone looks like before the update).
  async function seededV5(): Promise<FileDb> {
    const db = openFileDb();
    await migrate(db, V5);
    await seedSampleData(db, TODAY);
    return db;
  }

  // Every row of every table, in the order of its own key.
  function rowsOf(db: FileDb): Record<string, unknown[]> {
    const result: Record<string, unknown[]> = {};
    for (const t of BACKUP_TABLES) result[t.name] = db.raw.prepare(`SELECT * FROM ${t.name} ORDER BY ${t.orderBy}`).all();
    return result;
  }
  // Everything about the shape that a rebuild must not change: columns, links,
  // unique keys, named indexes, and the AUTOINCREMENT counters.
  function shapeOf(db: FileDb) {
    const all = (sql: string) => db.raw.prepare(sql).all() as Record<string, unknown>[];
    return {
      columns: ALL.map((t) => all(`PRAGMA table_info(${t})`)),
      links: ALL.map((t) => all(`PRAGMA foreign_key_list(${t})`)),
      keys: ALL.map((t) => all(`PRAGMA index_list(${t})`).map((i) => [i.name, i.unique, i.origin, i.partial])),
      indexes: all("SELECT name, tbl_name, sql FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL ORDER BY name"),
      counters: Object.fromEntries(all('SELECT name, seq FROM sqlite_sequence ORDER BY name').map((r) => [r.name, r.seq])),
    };
  }

  console.log('--- migration 6: the rebuild loses nothing');
  {
    const db = await seededV5();
    // Burn some ids, so the counters are higher than the highest row: a rebuild
    // that only copied the rows would hand an id out a second time.
    db.raw.exec(`INSERT INTO cows (ear_tag, breed, birth_date, status) VALUES (9001, 'Holstein', '2020-01-01', 'dry');
                 DELETE FROM cows WHERE ear_tag = 9001;
                 INSERT INTO milk_entries (date, litres) VALUES ('2026-11-09', 0);
                 INSERT INTO milk_entries (date, litres) VALUES ('2026-11-10', 5);
                 DELETE FROM milk_entries WHERE date = '2026-11-10';`);
    const before = { rows: rowsOf(db), shape: shapeOf(db) };
    const children = Object.fromEntries(CHILD_TABLES.map((t) => [t, countOf(db, t)]));
    check('the starting point has child rows to lose', CHILD_TABLES.every((t) => children[t] > 0), true);
    check('...and counters above the highest id', [before.shape.counters.cows, before.shape.counters.milk_entries], [47, 41]);

    check('migrate() runs migration 6, reports "not new"', await migrate(db), false);
    check('version is 6', versionOf(db), 6);
    const after = { rows: rowsOf(db), shape: shapeOf(db) };

    for (const table of ALL) check(`${table}: every row identical (${before.rows[table].length} rows)`, after.rows[table], before.rows[table]);
    check('breeding events, calvings, heat events, treatments, payments: none lost',
      Object.fromEntries(CHILD_TABLES.map((t) => [t, countOf(db, t)])), children);
    check('a logged day of 0 litres survived', db.raw.prepare("SELECT litres FROM milk_entries WHERE date = '2026-11-09'").get(), { litres: 0 });
    check('columns, types, defaults, primary keys unchanged', after.shape.columns, before.shape.columns);
    check('foreign keys unchanged (still point at cows / milk_periods, still CASCADE)', after.shape.links, before.shape.links);
    check('unique keys unchanged', after.shape.keys, before.shape.keys);
    check('every index is back, same name, table and definition', after.shape.indexes, before.shape.indexes);
    check('there are 5 named indexes', after.shape.indexes.length, 5);
    check('id counters carried over (an id is never handed out twice)', after.shape.counters, before.shape.counters);

    check('foreign_key_check finds nothing', db.raw.prepare('PRAGMA foreign_key_check').all(), []);
    check('foreign keys are ON again afterwards', db.raw.prepare('PRAGMA foreign_keys').get(), { foreign_keys: 1 });
    db.raw.prepare("INSERT INTO cows (ear_tag, breed, birth_date, status) VALUES (9002, 'Holstein', '2020-01-01', 'dry')").run();
    check('the next cow gets id 48, not a reused one', (db.raw.prepare('SELECT id FROM cows WHERE ear_tag = 9002').get() as { id: number }).id, 48);

    // The links still work: refused for a cow that is not there, and CASCADE when a cow goes.
    let refused = '';
    try { db.raw.prepare("INSERT INTO calvings (cow_id, date) VALUES (99999, '2026-01-01')").run(); } catch (e) { refused = (e as Error).message; }
    check('a calving of a cow that does not exist is refused', refused, 'FOREIGN KEY constraint failed');
    const calvingsOfFirst = (db.raw.prepare('SELECT COUNT(*) AS n FROM calvings WHERE cow_id = 1').get() as { n: number }).n;
    db.raw.prepare('DELETE FROM cows WHERE id = 1').run();
    check('deleting a cow still deletes her events (CASCADE)',
      [calvingsOfFirst > 0, (db.raw.prepare('SELECT COUNT(*) AS n FROM calvings WHERE cow_id = 1').get() as { n: number }).n], [true, 0]);
  }

  console.log('--- migration 6: the same SQL with foreign keys ON would have deleted the children');
  {
    // Proof that the safeguard in migrate() is doing the work: run migration 6's
    // own SQL the careless way (foreign keys on, as migrate() used to leave them).
    const db = await seededV5();
    const before = Object.fromEntries(CHILD_TABLES.map((t) => [t, countOf(db, t)]));
    db.raw.exec('PRAGMA foreign_keys = ON');
    let outcome = 'ran';
    try {
      db.raw.exec('BEGIN');
      db.raw.exec(MIGRATIONS[5]);
      db.raw.exec('COMMIT');
    } catch (e) {
      outcome = (e as Error).message;
      try { db.raw.exec('ROLLBACK'); } catch { /* nothing open */ }
    }
    const lost = Object.fromEntries(CHILD_TABLES.map((t) => [t, before[t] - countOf(db, t)]));
    console.log(`     careless run: ${outcome === 'ran' ? `rows lost ${JSON.stringify(lost)}` : `died: ${outcome}`}`);
    check('careless run: every child table lost all its rows (or the migration died trying)',
      outcome !== 'ran' || CHILD_TABLES.every((t) => lost[t] === before[t]), true);
  }

  console.log('--- migration 6: a real version 5 backup file goes through it unchanged');
  {
    const fixture = parseBackup(readFileSync('scripts/fixtures/backup-v5.json', 'utf8'));
    check('the version 5 fixture is accepted', fixture.ok, true);
    if (fixture.ok) {
      const db = openFileDb();
      await migrate(db, V5);
      await restoreBackup(db, fixture.backup);
      check('fixture loaded into a version 5 database', [versionOf(db), countOf(db, 'cows')], [5, 46]);
      await migrate(db);
      check('migrated to 6', versionOf(db), 6);
      for (const t of BACKUP_TABLES) {
        const columns = t.columns.map((c) => c.name).join(', ');
        check(`${t.name}: same rows as the file (${fixture.backup.tables[t.name].length})`,
          db.raw.prepare(`SELECT ${columns} FROM ${t.name} ORDER BY ${t.orderBy}`).all(), fixture.backup.tables[t.name]);
      }
      check('foreign_key_check finds nothing', db.raw.prepare('PRAGMA foreign_key_check').all(), []);
    }
  }

  console.log('--- migrate(): a migration that leaves a broken link is rolled back');
  {
    // Foreign keys are off during a migration, so SQLite itself would accept this
    // row. PRAGMA foreign_key_check before the commit is what catches it.
    const DANGLING = `INSERT INTO calvings (cow_id, date) VALUES (99999, '2026-01-01');`;
    const db = await seededV5();
    await migrate(db);
    const before = snapshotOf(db.raw);
    let failure = '';
    try { await migrate(db, [...MIGRATIONS, DANGLING]); } catch (e) { failure = (e as Error).message; }
    check('it is refused, with a sentence', failure.includes('left a broken link') && failure.includes('calvings'), true);
    check('nothing was kept: version, schema and rows as before', snapshotOf(db.raw), before);
    check('foreign keys are ON again after a failed migration', db.raw.prepare('PRAGMA foreign_keys').get(), { foreign_keys: 1 });

    let failed = false;
    try { await migrate(db, [...MIGRATIONS, BAD]); } catch { failed = true; }
    check('...also after a migration that throws', [failed, db.raw.prepare('PRAGMA foreign_keys').get()], [true, { foreign_keys: 1 }]);
  }

  console.log('--- migration 6: rows that break a rule are reported, nothing is changed');
  {
    const covered: string[] = [];
    for (const rule of RULES_V6) {
      const c = RULE_CASES[rule.name];
      const db = await seededV5();
      // The first bad value that a version 5 database let in (it did not check these).
      // Foreign keys are off while planting: a bad period_start would otherwise be
      // stopped by the link to its payments, which is not what is being tested.
      let planted = false;
      db.raw.exec('PRAGMA foreign_keys = OFF');
      for (const bad of c.bad) {
        const { sql, params } = updateOf(c, bad);
        try { db.raw.prepare(sql).run(...params); planted = true; break; } catch { /* version 5 refused it already */ }
      }
      db.raw.exec('PRAGMA foreign_keys = ON');
      if (!planted) { check(`${rule.name}: version 5 let a bad value in`, false, true); continue; }
      covered.push(rule.name);

      const before = snapshotOf(db.raw);
      let error: unknown;
      try { await migrate(db); } catch (e) { error = e; }
      const problems = error instanceof DataRulesError ? error.problems : [];
      const mine = problems.find((p) => p.rule === rule.name);
      check(`${rule.name}: reported by name, with the row`,
        [error instanceof DataRulesError, mine?.table, (mine?.count ?? 0) >= 1, (mine?.examples.length ?? 0) >= 1, (mine?.text.length ?? 0) > 0],
        [true, rule.table, true, true, true]);
      check(`${rule.name}: not a raw SQLite message`, /constraint failed|SQLITE/i.test((error as Error)?.message ?? ''), false);
      check(`${rule.name}: nothing changed (version, schema, every row)`, snapshotOf(db.raw), before);
    }
    check('every rule was exercised', covered, RULES_V6.map((r) => r.name));
  }

  console.log('--- migration 6 through the start-up path: report, then fixed data goes through');
  {
    const db = await seededV5();
    db.raw.exec(`UPDATE milk_entries SET litres = -3 WHERE date = '2026-11-02';
                 UPDATE cows SET birth_date = '2020-02-30' WHERE ear_tag = 1001;
                 UPDATE cows SET birth_date = 'garbage' WHERE ear_tag = 1002;`);
    const before = snapshotOf(db.raw);
    const files = fileStore(db);
    let failure: unknown;
    try { await migrateSafely(db, files.store); } catch (e) { failure = e; }
    check('the update stops with a MigrationFailure', failure instanceof MigrationFailure, true);
    const d = (failure as MigrationFailure).detail;
    check('the copy was taken first; nothing needed restoring', [d.copy, d.restore, d.versionBefore, d.versionAfter], ['saved', 'not-needed', 5, 5]);
    check('data and schema identical to before', snapshotOf(db.raw), before);

    const diagnostic = asDiagnostic(failure);
    check('the screen says: the update did not start because of the data', startupCase(diagnostic), 'bad-data');
    check('two rules, three rows',
      diagnostic.dataProblems.map((p) => [p.rule, p.count]),
      [['cows_birth_date_is_date', 2], ['milk_entries_litres_not_negative', 1]]);
    const text = startupText(diagnostic);
    for (const needle of [
      'cows: the birth date must be a real date written YYYY-MM-DD (cows_birth_date_is_date), 2 row(s)',
      'ear_tag=1001', "birth_date='2020-02-30'", "birth_date='garbage'",
      'milk_entries: the litres must be a whole number, 0 or more (milk_entries_litres_not_negative), 1 row(s)',
      'date=\'2026-11-02\', litres=-3', 'nothing was changed',
    ]) {
      check(`the report says: ${needle}`, text.includes(needle), true);
    }

    // The family (or the developer) fixes the three entries; the next start goes through.
    db.raw.exec(`UPDATE milk_entries SET litres = 3 WHERE date = '2026-11-02';
                 UPDATE cows SET birth_date = '2020-02-29' WHERE ear_tag = 1001;
                 UPDATE cows SET birth_date = '2020-03-01' WHERE ear_tag = 1002;`);
    const again = fileStore(db);
    check('after the fix the update runs', [await migrateSafely(db, again.store), versionOf(db)], [false, 6]);
    check('...and nothing was lost', [countOf(db, 'cows'), countOf(db, 'breeding_events'), countOf(db, 'payments_received')], [46, 21, 2]);
  }

  console.log('--- errors that are not migrations');
  {
    const e = toStartupError(new Error('unable to open database file'), 'open', N, context);
    check('open failure: a StartupError, case unknown', [e instanceof StartupError, startupCase(e.diagnostic)], [true, 'unknown']);
    check('it is not wrapped twice', toStartupError(e, 'init', N, context), e);
    check('a thrown string is described, not lost', toStartupError('boom', 'init', N, context).diagnostic.error, { name: 'string', message: 'boom' });
    check('the report works with nothing known', startupText(e.diagnostic).includes('database version before: (unknown)'), true);
  }
}

run()
  .catch((e) => { failures++; console.error(e); })
  .finally(() => {
    for (const h of handles) { try { h.close(); } catch { /* already closed */ } }
    rmSync(folder, { recursive: true, force: true });
    console.log(failures === 0 ? '\nAll migration safety checks passed.' : `\n${failures} check(s) FAILED.`);
    process.exit(failures === 0 ? 0 : 1);
  });
