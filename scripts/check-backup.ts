// Run with: npm run check:backup
// Backup export and import, against real SQLite in Node (no phone needed):
//  - export a seeded database, import it into an empty one, and compare the two
//    table by table;
//  - the file starts with the header and has the right version numbers;
//  - the column list in src/db/backup.ts matches the real database (so a future
//    migration that adds a column cannot be forgotten);
//  - truncated, newer-schema, unrelated and hand-edited files are refused, and the
//    existing data is not touched;
//  - a failure halfway through an import rolls back;
//  - the database refuses every value that breaks a rule of migration 6 (RULES_V6),
//    the import refuses the same value first with a readable message, and nothing
//    the import accepts is ever refused by the database;
//  - fast-check: random damage to a good file never throws, and whatever the
//    checker accepts can really be written to the database.

import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import fc from 'fast-check';
import appConfig from '../app.json';
import {
  APP_SCHEMA_VERSION, BACKUP_TABLES, backupFileName, buildBackup, serializeBackup,
  type Backup, type BackupDb,
} from '../src/db/backup';
import {
  countsOfBackup, countsOfDatabase, parseBackup, restoreBackup, type BackupProblem,
} from '../src/db/backupImport';
import { migrate } from '../src/db/migrate';
import { MIGRATIONS, RULES_V6 } from '../src/db/schema';
import { seedSampleData } from '../src/db/seed';
import { dictionaries, setLanguage } from '../src/i18n';
import { describeError, diagnosticText, uriScheme, type PickDiagnostic } from '../src/lib/backupDiagnostic';
import { backupIsStale, daysSinceBackup, lastBackupText, problemText } from '../src/lib/backupText';
import { RULE_CASES, updateOf, type Breakage, type RuleCase } from './rule-cases';

function openTestDb(): BackupDb & { raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  return {
    raw,
    async execAsync(sql) { raw.exec(sql); },
    async runAsync(sql, ...p) { return raw.prepare(sql).run(...p); },
    async getFirstAsync<T>(sql: string, ...p: (string | number | null)[]) {
      return (raw.prepare(sql).get(...p) as T | undefined) ?? null;
    },
    async getAllAsync<T>(sql: string, ...p: (string | number | null)[]) {
      return raw.prepare(sql).all(...p) as T[];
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
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`}`);
}

const TODAY = '2026-11-09';

async function freshDb(seeded: boolean) {
  const db = openTestDb();
  await migrate(db);
  if (seeded) await seedSampleData(db, TODAY);
  return db;
}

// Every table, every column, every row, as it is stored. Two databases with the
// same snapshot hold the same data.
function snapshot(db: { raw: DatabaseSync }): Record<string, unknown[]> {
  const result: Record<string, unknown[]> = {};
  for (const table of BACKUP_TABLES) {
    result[table.name] = db.raw.prepare(`SELECT * FROM ${table.name} ORDER BY ${table.orderBy}`).all();
  }
  return result;
}

// A parsed copy of a good backup that a test can damage.
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const clone = (b: Backup): Json => JSON.parse(JSON.stringify(b));

function problemOf(text: string, schema?: number): BackupProblem | null {
  const r = parseBackup(text, schema);
  return r.ok ? null : r.problem;
}

async function main() {
  // ---- Export ----
  console.log('\n== export ==');
  const source = await freshDb(true);
  const backup = await buildBackup(source, new Date('2026-11-09T18:04:11.000Z'));
  const text = serializeBackup(backup);

  check('file starts with the header', text.startsWith('{\n "header": {'), true);
  check('header', backup.header, {
    app: 'herdly', formatVersion: 1, schemaVersion: MIGRATIONS.length,
    appVersion: appConfig.expo.version, exportedAt: '2026-11-09T18:04:11.000Z',
  });
  check('schemaVersion equals PRAGMA user_version',
    backup.header.schemaVersion, (source.raw.prepare('PRAGMA user_version').get() as { user_version: number }).user_version);
  check('APP_SCHEMA_VERSION', APP_SCHEMA_VERSION, MIGRATIONS.length);
  check('nine tables in the file', Object.keys(backup.tables),
    ['settings', 'milk_periods', 'cows', 'breeding_events', 'calvings', 'heat_events', 'treatments', 'milk_entries', 'payments_received']
      .sort((a, b) => BACKUP_TABLES.findIndex((t) => t.name === a) - BACKUP_TABLES.findIndex((t) => t.name === b)));
  check('file name carries the date', backupFileName('2026-11-30'), 'herdly-2026-11-30.json');

  // The list of columns in backup.ts must be exactly the real columns.
  for (const table of BACKUP_TABLES) {
    const real = (source.raw.prepare(`PRAGMA table_info(${table.name})`).all() as { name: string }[]).map((c) => c.name);
    check(`columns of ${table.name} match the database`, table.columns.map((c) => c.name).sort(), real.sort());
  }
  const realTables = (source.raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[])
    .map((r) => r.name).sort();
  check('every database table is in the backup', BACKUP_TABLES.map((t) => t.name).sort(), realTables);

  // ---- Round trip ----
  console.log('\n== import into an empty database ==');
  const parsed = parseBackup(text);
  check('the exported file is accepted', parsed.ok, true);
  if (!parsed.ok) { process.exit(1); }

  const target = await freshDb(false);
  const emptyBefore = snapshot(target);
  check('target has no cows before', (await countsOfDatabase(target)).cows, 0);
  await restoreBackup(target, parsed.backup);

  const a = snapshot(source);
  const b = snapshot(target);
  for (const table of BACKUP_TABLES) {
    check(`${table.name}: identical (${a[table.name].length} rows)`, b[table.name], a[table.name]);
  }
  check('46 cows arrived', (await countsOfDatabase(target)).cows, 46);
  check('exporting the imported database gives the same file', serializeBackup(await buildBackup(target, new Date('2026-11-09T18:04:11.000Z'))), text);
  check('counts of a backup', countsOfBackup(parsed.backup), await countsOfDatabase(source));
  check('empty database was really empty before', emptyBefore.cows, []);

  // AUTOINCREMENT carries on after the highest imported id (a new cow gets a new id).
  target.raw.prepare("INSERT INTO cows (ear_tag, breed, birth_date, status) VALUES (9999, 'Holstein', '2020-01-01', 'dry')").run();
  check('next id continues after the imported ones',
    (target.raw.prepare('SELECT MAX(id) AS m FROM cows').get() as { m: number }).m, 47);

  // ---- Replace, not merge ----
  console.log('\n== import REPLACES, never merges ==');
  const other = await freshDb(false);
  other.raw.prepare("INSERT INTO cows (ear_tag, breed, birth_date, status) VALUES (5555, 'Simmental', '2019-03-03', 'milking')").run();
  other.raw.prepare("INSERT INTO milk_entries (date, litres) VALUES ('2026-01-01', 77)").run();
  other.raw.prepare("UPDATE settings SET language = 'en', farm_name = 'Old farm'").run();
  await restoreBackup(other, parsed.backup);
  check('data of the old phone is gone, the file is all there', snapshot(other), a);

  // ---- The safety copy taken before an import can undo it ----
  console.log('\n== safety copy before an import ==');
  const phone = await freshDb(false);
  phone.raw.prepare("INSERT INTO cows (ear_tag, breed, birth_date, status) VALUES (7001, 'Holstein', '2021-05-05', 'milking')").run();
  phone.raw.prepare("INSERT INTO milk_entries (date, litres) VALUES ('2026-11-01', 310)").run();
  const phoneBefore = snapshot(phone);
  const safetyText = serializeBackup(await buildBackup(phone));   // what saveSafetyCopy writes
  await restoreBackup(phone, parsed.backup);
  check('after the import the phone holds the file, not the old data', snapshot(phone), a);
  const safety = parseBackup(safetyText);
  check('the safety copy is itself a valid backup', safety.ok, true);
  if (safety.ok) await restoreBackup(phone, safety.backup);
  check('restoring the safety copy brings back exactly what was lost', snapshot(phone), phoneBefore);

  // ---- An older backup must keep working (tripwire for new migrations) ----
  console.log('\n== backup made by schema version 5 ==');
  // scripts/fixtures/backup-v5.json was exported by the app at schema version 5
  // and is never regenerated. It must stay restorable by every later app version.
  // The day a migration adds a column, this check FAILS: that is the reminder to
  // write the upgrade step (docs/data-model.md, "Backups from older versions")
  // and to change what this check expects.
  const fixtureText = readFileSync('scripts/fixtures/backup-v5.json', 'utf8');
  const fixture = parseBackup(fixtureText);
  check('the version 5 file is accepted by this app', fixture.ok, true);
  check('it really is version 5', fixture.ok && fixture.backup.header.schemaVersion, 5);
  if (fixture.ok) {
    const fromOld = await freshDb(false);
    await restoreBackup(fromOld, fixture.backup);
    check('restoring it gives the same rows as the file', snapshot(fromOld), fixture.backup.tables);
    check('46 cows from the version 5 file', (await countsOfDatabase(fromOld)).cows, 46);
  }

  // ---- "Last copy" line ----
  console.log('\n== last copy line ==');
  check('days since: never', daysSinceBackup(null, '2026-11-30'), null);
  check('days since: today', daysSinceBackup('2026-11-30T08:00:00.000Z', '2026-11-30'), 0);
  check('days since: 3 days', daysSinceBackup('2026-11-27T12:00:00.000Z', '2026-11-30'), 3);
  check('days since: clock moved back is 0, not negative', daysSinceBackup('2026-12-05T12:00:00.000Z', '2026-11-30'), 0);
  check('days since: garbage is never', daysSinceBackup('yesterday', '2026-11-30'), null);
  check('stale: never', backupIsStale(null, '2026-11-30'), true);
  check('stale: 30 days is fine', backupIsStale('2026-10-31T12:00:00.000Z', '2026-11-30'), false);
  check('stale: 31 days is stale', backupIsStale('2026-10-30T12:00:00.000Z', '2026-11-30'), true);
  setLanguage('me');
  check('me: never', lastBackupText(null, '2026-11-30'), 'Kopija još nije napravljena.');
  check('me: today', lastBackupText('2026-11-30T08:00:00.000Z', '2026-11-30'), 'Posljednja kopija: danas');
  check('me: 1 day', lastBackupText('2026-11-29T12:00:00.000Z', '2026-11-30'), 'Posljednja kopija: prije 1 dan');
  check('me: 3 days', lastBackupText('2026-11-27T12:00:00.000Z', '2026-11-30'), 'Posljednja kopija: prije 3 dana');
  check('me: 12 days', lastBackupText('2026-11-18T12:00:00.000Z', '2026-11-30'), 'Posljednja kopija: prije 12 dana');
  setLanguage('en');
  check('en: 1 day', lastBackupText('2026-11-29T12:00:00.000Z', '2026-11-30'), 'Last copy: 1 day ago');
  check('en: 3 days', lastBackupText('2026-11-27T12:00:00.000Z', '2026-11-30'), 'Last copy: 3 days ago');
  setLanguage('me');

  // ---- Refused files leave the data alone ----
  console.log('\n== refused files change nothing ==');
  const victim = await freshDb(true);
  victim.raw.prepare("UPDATE cows SET group_name = 'keep me' WHERE ear_tag = 1001").run();
  const victimBefore = snapshot(victim);

  // What the screen does: parse, and only write when it is ok.
  async function tryImport(label: string, content: string, expected: BackupProblem['code'], schema?: number) {
    const r = parseBackup(content, schema);
    check(`${label}: refused as ${expected}`, r.ok ? 'accepted' : r.problem.code, expected);
    if (r.ok) await restoreBackup(victim, r.backup);
    check(`${label}: data untouched`, snapshot(victim), victimBefore);
    if (!r.ok) {
      // And the message can be shown in both languages.
      for (const lang of ['me', 'en'] as const) {
        setLanguage(lang);
        const msg = problemText(r.problem, APP_SCHEMA_VERSION);
        check(`${label}: message in ${lang}`, msg.length > 20 && !msg.includes('undefined'), true);
      }
      setLanguage('me');
    }
  }

  await tryImport('truncated in the middle', text.slice(0, Math.floor(text.length / 2)), 'not-json');
  await tryImport('truncated, only the first bytes', text.slice(0, 7), 'not-json');
  await tryImport('truncated one character short', text.slice(0, -1), 'not-json');
  await tryImport('empty file', '', 'not-json');
  await tryImport('plain text', 'hello, this is not a backup', 'not-json');

  const newer = clone(backup); newer.header.schemaVersion = APP_SCHEMA_VERSION + 1;
  await tryImport('newer schema version', JSON.stringify(newer), 'newer-schema');
  const older = clone(backup); older.header.schemaVersion = 4;
  await tryImport('schema version older than any export', JSON.stringify(older), 'unknown-format');
  const futureFormat = clone(backup); futureFormat.header.formatVersion = 2;
  await tryImport('unknown format version', JSON.stringify(futureFormat), 'unknown-format');

  await tryImport('unrelated JSON object', '{"name": "shopping list", "items": ["milk", "bread"]}', 'not-backup');
  await tryImport('JSON array', '[1, 2, 3]', 'not-backup');
  await tryImport('JSON string', '"herdly"', 'not-backup');
  await tryImport('JSON null', 'null', 'not-backup');
  await tryImport('JSON number', '42', 'not-backup');
  const otherApp = clone(backup); otherApp.header.app = 'notes';
  await tryImport('header from another app', JSON.stringify(otherApp), 'not-backup');
  const noHeader = clone(backup); delete noHeader.header;
  await tryImport('no header', JSON.stringify(noHeader), 'not-backup');
  const noTables = clone(backup); delete noTables.tables;
  await tryImport('no tables', JSON.stringify(noTables), 'not-backup');
  const badDate = clone(backup); badDate.header.exportedAt = 'yesterday';
  await tryImport('exportedAt is not a date', JSON.stringify(badDate), 'not-backup');

  // Hand-edited files: one wrong thing each.
  function edited(label: string, change: (b: Json) => void, expected: BackupProblem['code']) {
    const copy = clone(backup);
    change(copy);
    return tryImport(label, JSON.stringify(copy), expected);
  }
  await edited('a table is missing', (b) => { delete b.tables.treatments; }, 'bad-table');
  await edited('a table is not a list', (b) => { b.tables.calvings = {}; }, 'bad-table');
  await edited('two settings rows', (b) => { b.tables.settings.push({ ...b.tables.settings[0], id: 2 }); }, 'bad-table');
  await edited('no settings row', (b) => { b.tables.settings = []; }, 'bad-table');
  await edited('unknown breed', (b) => { b.tables.cows[0].breed = 'Jersey'; }, 'bad-row');
  await edited('negative litres', (b) => { b.tables.milk_entries[0].litres = -5; }, 'bad-row');
  await edited('litres above 9999', (b) => { b.tables.milk_entries[0].litres = 10000; }, 'bad-row');
  await edited('litres as text', (b) => { b.tables.milk_entries[0].litres = 'lots'; }, 'bad-row');
  await edited('fractional litres', (b) => { b.tables.milk_entries[0].litres = 12.5; }, 'bad-row');
  await edited('date that does not exist', (b) => { b.tables.cows[0].birth_date = '2026-02-30'; }, 'bad-row');
  await edited('date as garbage', (b) => { b.tables.heat_events[0].date = 'garbage'; }, 'bad-row');
  await edited('negative calving count', (b) => { b.tables.cows[0].calving_count = -1; }, 'bad-row');
  await edited('ear tag 0', (b) => { b.tables.cows[0].ear_tag = 0; }, 'bad-row');
  await edited('price 0', (b) => { b.tables.settings[0].price_per_litre_eur = 0; }, 'bad-row');
  await edited('negative price', (b) => { b.tables.settings[0].price_per_litre_eur = -3; }, 'bad-row');
  await edited('payment period 0 days', (b) => { b.tables.settings[0].payment_period_days = 0; }, 'bad-row');
  await edited('payment of 0 euro', (b) => { b.tables.payments_received[0].amount_eur = 0; }, 'bad-row');
  await edited('empty farm name', (b) => { b.tables.settings[0].farm_name = '   '; }, 'bad-row');
  await edited('unknown language', (b) => { b.tables.settings[0].language = 'de'; }, 'bad-row');
  await edited('a column is missing', (b) => { delete b.tables.cows[3].status; }, 'bad-row');
  await edited('an extra column', (b) => { b.tables.cows[3].colour = 'brown'; }, 'bad-row');
  await edited('a row that is not an object', (b) => { b.tables.calvings[0] = 7; }, 'bad-row');
  await edited('null where null is not allowed', (b) => { b.tables.cows[0].ear_tag = null; }, 'bad-row');
  await edited('confirmed_pregnant is 2', (b) => { b.tables.breeding_events[0].confirmed_pregnant = 2; }, 'bad-row');
  await edited('event of a cow that does not exist', (b) => { b.tables.treatments[0].cow_id = 9999; }, 'bad-link');
  await edited('payment of a period that does not exist', (b) => { b.tables.payments_received[0].period_start = '2020-01-01'; }, 'bad-link');
  await edited('two cows with one ear tag', (b) => { b.tables.cows[1].ear_tag = b.tables.cows[0].ear_tag; }, 'bad-link');
  await edited('two cows with one id', (b) => { b.tables.cows[1].id = b.tables.cows[0].id; }, 'bad-link');
  await edited('two milk entries on one day', (b) => { b.tables.milk_entries[1].date = b.tables.milk_entries[0].date; }, 'bad-link');
  await edited('a cow that is her own mother', (b) => { b.tables.cows[0].mother_ear_tag = b.tables.cows[0].ear_tag; }, 'bad-link');
  await edited('left date without a reason', (b) => { b.tables.cows[0].left_on = '2026-01-01'; b.tables.cows[0].left_reason = null; }, 'bad-link');
  await edited('period that ends before it starts', (b) => { b.tables.milk_periods[0].period_end = '2000-01-01'; }, 'bad-link');
  // JSON can say 1e999: JSON.parse turns it into Infinity.
  await tryImport('a number too big for a number', text.replace('"litres": 372', '"litres": 1e999'), 'bad-row');

  // An older file is fine as long as it is not NEWER: pretend the app is at version 6.
  const asOlder = parseBackup(text, APP_SCHEMA_VERSION + 1);
  check('a backup older than the app is accepted', asOlder.ok, true);
  check('a backup of the same version is accepted', parseBackup(text, APP_SCHEMA_VERSION).ok, true);

  // ---- The database enforces the rules itself (migration 6) ----
  console.log('\n== rules in the database (migration 6) ==');
  // The import checks first; the CHECKs are the second line. Both must say no to
  // the same values, and the import must never say yes where the database says no
  // (that would only show up as "Restoring failed", after the safety copy).
  const ruleNames = RULES_V6.map((r) => r.name);
  check('every rule has a case in scripts/rule-cases.ts', ruleNames.filter((n) => !(n in RULE_CASES)), []);
  check('every case belongs to a rule', Object.keys(RULE_CASES).filter((n) => !ruleNames.includes(n)), []);
  for (const r of RULES_V6) {
    const sql = (source.raw.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?").get(r.table) as { sql: string }).sql;
    if (!sql.includes(`CONSTRAINT ${r.name} CHECK`)) check(`${r.name} is a CHECK of ${r.table}`, false, true);
  }
  check('all rules are CHECKs of their tables', true, true);

  // Tries one change on the keyed row and undoes it. null = accepted.
  // Foreign keys are off only here: moving a key (milk_periods.period_start) would
  // trip them, and it is the CHECKs that are under test.
  function tryUpdate(raw: DatabaseSync, c: RuleCase, b: Breakage): string | null {
    const { sql, params } = updateOf(c, b);
    raw.exec('PRAGMA foreign_keys = OFF');
    raw.exec('BEGIN');
    try {
      const done = raw.prepare(sql).run(...params);
      return done.changes === 1 ? null : `changed ${done.changes} rows (the key row is missing)`;
    } catch (e) {
      return (e as Error).message;
    } finally {
      raw.exec('ROLLBACK');
      raw.exec('PRAGMA foreign_keys = ON');
    }
  }
  const applyTo = (file: Json, c: RuleCase, b: Breakage) => {
    const row = file.tables[c.table].find((r: Json) => r[c.key.column] === c.key.value);
    Object.assign(row, b);
  };
  const technical = /check|constraint|sqlite|undefined/i;

  const ruleDb = await freshDb(true);
  for (const rule of RULES_V6) {
    const c = RULE_CASES[rule.name];
    if (!c) continue; // already reported above
    const wrong: string[] = [];
    for (const bad of c.bad) {
      const label = JSON.stringify(bad);
      // 1. the database refuses it, and names this rule
      const message = tryUpdate(ruleDb.raw, c, bad);
      if (message === null || !message.includes(`CHECK constraint failed: ${rule.name}`)) wrong.push(`db: ${label} -> ${message ?? 'accepted'}`);
      // 2. the import refuses it first, with a sentence a person can read
      const file = clone(backup);
      applyTo(file, c, bad);
      const parsedBad = parseBackup(JSON.stringify(file));
      if (parsedBad.ok) { wrong.push(`import accepted ${label}`); continue; }
      for (const lang of ['me', 'en'] as const) {
        setLanguage(lang);
        const msg = problemText(parsedBad.problem, APP_SCHEMA_VERSION);
        if (msg.length < 20 || technical.test(msg)) wrong.push(`message (${lang}) for ${label}: ${msg}`);
      }
      setLanguage('me');
    }
    // Over-strict is a bug too: a legal value (0 litres!) must pass both.
    for (const good of c.good ?? []) {
      const label = JSON.stringify(good);
      const message = tryUpdate(ruleDb.raw, c, good);
      if (message !== null) wrong.push(`db refused the good value ${label}: ${message}`);
      const file = clone(backup);
      applyTo(file, c, good);
      const parsedGood = parseBackup(JSON.stringify(file));
      if (!parsedGood.ok) wrong.push(`import refused the good value ${label}: ${JSON.stringify(parsedGood.problem)}`);
    }
    check(`${rule.name}: ${c.bad.length} bad values refused by both, ${(c.good ?? []).length} good ones accepted by both`, wrong, []);
  }

  // Whatever the import accepts, the database must accept too. Every column of
  // every table gets every value from a list of awkward ones (one row of the real
  // file changed at a time). If the import says yes and the database says no, the
  // restore would fail with a raw SQLite error.
  const awkward: unknown[] = [
    null, 0, 1, -1, 0.5, 1.5, 12.5, 9999, 10000, 2_000_000_000, 'abc', '', ' ', 'sold', true,
    '2026-11-09', '2026-02-30', '2026-2-3', '2026-11-09 ', '2026-11-09T10:00:00', '0000-01-01', '1899-12-31', '2101-01-01',
  ];
  const scratch = await freshDb(false);
  const tooLoose: string[] = [];
  let tried = 0;
  let passedImport = 0;
  for (const table of BACKUP_TABLES) {
    for (const column of table.columns) {
      for (const value of awkward) {
        const file = clone(backup);
        file.tables[table.name][0][column.name] = value;
        tried++;
        const r = parseBackup(JSON.stringify(file));
        if (!r.ok) continue;
        passedImport++;
        try { await restoreBackup(scratch, r.backup); } catch (e) {
          tooLoose.push(`${table.name}.${column.name} = ${JSON.stringify(value)}: ${(e as Error).message}`);
        }
      }
    }
  }
  check(`import is never looser than the database (${tried} values tried, ${passedImport} passed the import)`, tooLoose, []);
  check('the awkward values really do get through the import sometimes', passedImport > 100, true);

  // The second line on its own: a file that skipped the checker (a bug) is stopped
  // by the database, in the middle of the write, and the old data stays.
  const skipped = clone(backup);
  skipped.tables.milk_entries[5].litres = -1;
  let refusal = '';
  try { await restoreBackup(victim, skipped); } catch (e) { refusal = (e as Error).message; }
  check('a negative day that skipped the checker is stopped by the database', refusal, 'CHECK constraint failed: milk_entries_litres_not_negative');
  check('...and the old data is exactly as before', snapshot(victim), victimBefore);

  // ---- A failure halfway rolls back ----
  console.log('\n== a failure while writing keeps the old data ==');
  // Pass the checker on purpose: this row is only refused by the database's own
  // CHECK constraint, in the middle of the write (cows come after settings).
  const poisoned = clone(backup);
  poisoned.tables.cows[30].breed = 'Jersey';
  let threw = false;
  try { await restoreBackup(victim, poisoned); } catch { threw = true; }
  check('the write failed', threw, true);
  check('old data is exactly as before the failed import', snapshot(victim), victimBefore);
  check('and it still works afterwards', (await countsOfDatabase(victim)).cows, 46);

  // ---- Random damage ----
  console.log('\n== random damage (fast-check) ==');
  // 1. Cutting the file anywhere never throws and is always refused.
  fc.assert(fc.property(fc.integer({ min: 0, max: text.length - 1 }), (cut) => {
    const r = parseBackup(text.slice(0, cut));
    return !r.ok;
  }), { numRuns: 300 });
  console.log('ok   every truncation of the file is refused, none throws');

  // 2. Overwriting one random value somewhere in the file with a random value.
  // Whatever the checker says, it must not throw; if it says yes, the database
  // must accept the data too.
  const paths: (string | number)[][] = [];
  (function walk(value: unknown, path: (string | number)[]) {
    if (value !== null && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) walk(v, [...path, Array.isArray(value) ? Number(k) : k]);
    } else paths.push(path);
  })(clone(backup), []);
  const anyValue = fc.oneof(
    fc.constant(null), fc.boolean(), fc.integer(), fc.double({ noNaN: true }), fc.string(),
    fc.constantFrom('', 'Holstein', '2026-02-30', '2026-11-09', 0, 1, -1, 9999, 10000, [], {}),
  );
  let accepted = 0;
  const target2 = await freshDb(false);
  const damage = fc.asyncProperty(fc.integer({ min: 0, max: paths.length - 1 }), anyValue, async (index, value) => {
    const copy = clone(backup);
    const path = paths[index];
    let node = copy;
    for (const key of path.slice(0, -1)) node = node[key];
    node[path[path.length - 1]] = value;
    const r = parseBackup(JSON.stringify(copy));
    if (r.ok) {
      accepted++;
      await restoreBackup(target2, r.backup); // must not throw
    }
    return true;
  });
  await fc.assert(damage, { numRuns: 1500 });
  console.log(`ok   1500 random single-value edits: never a crash (${accepted} still valid and written fine)`);

  // 3. Random JSON of any shape is never accepted by accident.
  fc.assert(fc.property(fc.jsonValue(), (value) => !parseBackup(JSON.stringify(value)).ok), { numRuns: 500 });
  console.log('ok   random JSON is never taken for a backup');

  // 3b. The text comes from a native file reader. Whatever it hands over, the
  // checker answers with a typed problem and never throws.
  for (const [label, value] of [['undefined', undefined], ['null', null], ['a number', 5], ['an object', {}], ['an array', []], ['bytes', new Uint8Array([123, 125])]] as [string, unknown][]) {
    let outcome = 'threw';
    try { const r = parseBackup(value as string); outcome = r.ok ? 'accepted' : r.problem.code; } catch { /* stays 'threw' */ }
    check(`parseBackup(${label}) is refused, never throws`, ['unreadable', 'not-json', 'not-backup'].includes(outcome), true);
  }
  check('parseBackup(undefined) is unreadable', (parseBackup(undefined as unknown as string) as { problem: BackupProblem }).problem.code, 'unreadable');
  check('a byte order mark in front is refused as not-json, not a crash', problemOf('\uFEFF' + text)?.code, 'not-json');
  check('200,000 nested brackets are refused, not a crash', problemOf('['.repeat(200000) + ']'.repeat(200000))?.code, 'not-backup');

  // 4. Garbage text never throws.
  fc.assert(fc.property(fc.string({ maxLength: 300 }), (s) => { parseBackup(s); return true; }), { numRuns: 500 });
  console.log('ok   random text never throws');

  // ---- The error report ----
  console.log('\n== error report ==');
  check('uri scheme content', uriScheme('content://com.android.providers/document/1'), 'content');
  check('uri scheme file', uriScheme('file:///data/user/0/app/cache/DocumentPicker/x.json'), 'file');
  check('uri scheme none', uriScheme('/data/x.json'), 'none');
  check('a thrown Error keeps name and message', describeError(new TypeError('boom')), { name: 'TypeError', message: 'boom' });
  check('a thrown string is kept too', describeError('plain'), { name: 'string', message: 'plain' });
  check('a thrown null does not crash', describeError(null), { name: 'object', message: 'null' });
  const sample: PickDiagnostic = {
    stage: 'read', error: { name: 'Error', message: 'Could not read' }, problem: 'unreadable', app: '1.0.0, schema 5', platform: 'android 34',
    asset: { name: 'herdly.json', uri: 'content://x/1', mimeType: 'application/json', size: 22354 },
    copy: { exists: true, size: 22354 }, reader: ['File.text(): failed (Error: x)', 'File.open(ReadOnly) + readBytes: ok'], textType: null, charsRead: null, preview: null, firstCharCodes: [],
  };
  const report = diagnosticText(sample);
  for (const needle of ['stage: read', 'Error: Could not read', 'problem code: unreadable', 'asset name: herdly.json', 'asset uri: content://x/1',
    'uri scheme: content (content://)', 'asset mimeType: application/json', 'asset size: 22354', 'reader: File.text(): failed (Error: x); File.open(ReadOnly) + readBytes: ok', 'characters read: (none)', 'first 100 characters: (none)']) {
    check(`report contains "${needle}"`, report.includes(needle), true);
  }
  const readOk = diagnosticText({ ...sample, stage: 'done', error: null, problem: null, textType: 'string', charsRead: 22354, preview: '\uFEFF{"header"', firstCharCodes: [65279, 123, 34] });
  check('report shows the first characters and their codes', readOk.includes('65279, 123, 34') && readOk.includes('header'), true);

  // ---- Language files ----
  check('both languages have the table names', Object.keys(dictionaries.me.settings.backup.tableNames).length, BACKUP_TABLES.length);

  if (failures === 0) console.log('\nAll backup checks passed.');
  else console.log(`\n${failures} FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main();
