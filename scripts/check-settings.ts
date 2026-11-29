// Run with: npm run check:settings
// Checks the settings migration, saving and the input validation.

import { DatabaseSync } from 'node:sqlite';
import { migrate } from '../src/db/migrate';
import { DEFAULT_SETTINGS, MIGRATIONS } from '../src/db/schema';
import { resetSampleData, seedSampleData, wipeAllData } from '../src/db/seed';
import { loadLanguage, loadSettings, saveLanguage, saveSettings } from '../src/db/settingsQueries';
import type { Db } from '../src/db/types';
import { parseName, parsePeriodDays, parsePrice } from '../src/lib/settingsForm';

function openTestDb() {
  const raw = new DatabaseSync(':memory:');
  const db: Db & { raw: DatabaseSync } = {
    raw,
    async execAsync(sql) { raw.exec(sql); },
    async runAsync(sql, ...p) { return raw.prepare(sql).run(...p); },
    async getFirstAsync<T>(sql: string, ...p: (string | number | null)[]) {
      return (raw.prepare(sql).get(...p) as T | undefined) ?? null;
    },
    async withTransactionAsync(task) {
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

const rowCount = (db: { raw: DatabaseSync }) =>
  (db.raw.prepare('SELECT COUNT(*) n FROM settings').get() as { n: number }).n;

async function main() {
  // --- Fresh install (no seed, like a release build) ---
  const fresh = openTestDb();
  await migrate(fresh);
  check('fresh install has a settings row', rowCount(fresh), 1);
  check('fresh install loads the defaults', await loadSettings(fresh), DEFAULT_SETTINGS);

  // --- Migration 2 on a phone that is already on version 1 ---
  // Old phone: version 1 with the seed's settings row. Its values must survive.
  const old = openTestDb();
  old.raw.exec(MIGRATIONS[0]);
  old.raw.exec('PRAGMA user_version = 1');
  await old.runAsync(
    "INSERT INTO settings (id, farm_name, dairy_name, price_per_litre_eur, payment_period_days) VALUES (1, 'Sunny Acres Farm', 'Valley Dairy', 0.42, 15)",
  );
  await migrate(old);
  check('upgrade keeps the existing settings row', (await loadSettings(old)).farmName, 'Sunny Acres Farm');
  check('upgrade did not add a second row', rowCount(old), 1);
  // Old phone with no row at all (a v1 release build): migration 2 fills it in.
  const oldEmpty = openTestDb();
  oldEmpty.raw.exec(MIGRATIONS[0]);
  oldEmpty.raw.exec('PRAGMA user_version = 1');
  await migrate(oldEmpty);
  check('upgrade of an empty v1 database adds the defaults', await loadSettings(oldEmpty), DEFAULT_SETTINGS);
  check('database is at the latest version',
    (oldEmpty.raw.prepare('PRAGMA user_version').get() as { user_version: number }).user_version, MIGRATIONS.length);

  // --- Language ---
  check('default language is Montenegrin', await loadLanguage(fresh), 'me');
  check('old English default names became Montenegrin', (await loadSettings(fresh)).farmName, 'Moja farma');
  await saveLanguage(fresh, 'en');
  check('save then load language', await loadLanguage(fresh), 'en');
  check('saving the language keeps one row', rowCount(fresh), 1);
  const noRow = openTestDb();
  await migrate(noRow);
  noRow.raw.exec('DELETE FROM settings');
  await saveLanguage(noRow, 'en');
  check('saving the language works when the row is missing', await loadLanguage(noRow), 'en');

  // --- Save and load ---
  await saveSettings(fresh, { farmName: 'Green Hill', dairyName: 'Lake Dairy', pricePerLitreEur: 0.475, paymentPeriodDays: 10 });
  check('save then load', await loadSettings(fresh),
    { farmName: 'Green Hill', dairyName: 'Lake Dairy', pricePerLitreEur: 0.475, paymentPeriodDays: 10 });
  check('save keeps a single row', rowCount(fresh), 1);
  check('saving the form keeps the language', await loadLanguage(fresh), 'en');

  // --- Seed, reset and wipe keep exactly one settings row ---
  const dev = openTestDb();
  await migrate(dev);
  await seedSampleData(dev, '2026-11-09');
  check('seed on a migrated database works (one row)', rowCount(dev), 1);
  check('seed sets the sample farm', (await loadSettings(dev)).farmName, 'Sunny Acres Farm');
  await resetSampleData(dev, '2026-11-09');
  check('reset sample data keeps one row', rowCount(dev), 1);
  await wipeAllData(dev);
  check('start empty leaves the default settings row', await loadSettings(dev), DEFAULT_SETTINGS);
  check('start empty leaves one row', rowCount(dev), 1);
  await saveLanguage(dev, 'en');
  await resetSampleData(dev, '2026-11-09');
  check('reset sample data keeps the chosen language', await loadLanguage(dev), 'en');
  await wipeAllData(dev);
  check('start empty keeps the chosen language', await loadLanguage(dev), 'en');

  // --- Price validation ---
  check('price 0.42', parsePrice('0.42'), 0.42);
  check('price 0,42 (comma)', parsePrice('0,42'), 0.42);
  check('price " 1 " (spaces, whole number)', parsePrice(' 1 '), 1);
  check('price 0.475', parsePrice('0.475'), 0.475);
  for (const bad of ['', '0', '0.0', '-1', 'abc', '0.4.2', '0.4234', '12', '5.01', '1e3', '.5', '0.42 EUR']) {
    check(`price rejects "${bad}"`, parsePrice(bad), null);
  }

  // --- Period days validation ---
  check('days 15', parsePeriodDays('15'), 15);
  check('days 1', parsePeriodDays('1'), 1);
  check('days 31', parsePeriodDays('31'), 31);
  for (const bad of ['', '0', '32', '-5', '1.5', 'ten', '100']) {
    check(`days rejects "${bad}"`, parsePeriodDays(bad), null);
  }

  // --- Names ---
  check('name is trimmed', parseName('  Sunny Acres  '), 'Sunny Acres');
  check('empty name rejected', parseName('   '), null);
  check('61 characters rejected', parseName('x'.repeat(61)), null);
  check('60 characters accepted', parseName('x'.repeat(60)), 'x'.repeat(60));

  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) FAILED.`);
  process.exit(failures === 0 ? 0 : 1);
}

main();
