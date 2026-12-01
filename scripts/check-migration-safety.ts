// Run with: npm run check:migration-safety
// A migration that fails on the family's phone must not cost them the herd
// (D6 in docs/security-review.md). This runs deliberately failing migrations
// against a database that holds the sample herd and checks, after each one,
// that the data is intact and the version is the old one, and that the report
// and the case shown on the error screen say the right thing.
// Needs only Node, not the phone. The phone's own copy/restore code
// (createPhoneCopyStore in src/lib/startupFiles.ts) uses expo-sqlite's backup
// function and can only be tested on a phone: see docs/release.md.

import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { migrate } from '../src/db/migrate';
import { MIGRATIONS } from '../src/db/schema';
import { MigrationFailure, migrateSafely, safetyCopyName, type SafetyCopyStore } from '../src/db/safeMigrate';
import { seedSampleData } from '../src/db/seed';
import { StartupError, startupCase, startupText, toStartupError, type StartupContext } from '../src/lib/startupDiagnostic';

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
