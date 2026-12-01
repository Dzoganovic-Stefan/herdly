// Run with: npm run check:config
// The release setup is only configuration, so a typo would not show until a
// build is on the family's phone. This reads app.json, app.config.js, eas.json
// and .gitignore and checks the promises made in docs/release.md:
//  - the real app id is com.dzoganovic.herdly (permanent, see docs/release.md),
//    used by preview and production only; development is a separate app
//    (com.dzoganovic.herdly.dev, own name, own database);
//  - the development app has its own icons, different from the real ones;
//  - INTERNET is removed in preview and production, and ONLY there;
//  - nothing in src/ talks to the network (the reason removing INTERNET is safe);
//  - signing keys cannot be committed;
//  - a brand-new database in a release build is migrated, has the default
//    settings row, and no sample herd.
// It checks the intent. The manifest of the BUILT file must still be checked
// by hand (docs/release.md, "Verify the permissions in the built file").

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { initDatabaseWith } from '../src/db/init';
import { MIGRATIONS, DEFAULT_SETTINGS } from '../src/db/schema';
import type { SafetyCopyStore } from '../src/db/safeMigrate';

// A new database and an up-to-date one have nothing to copy: any call fails the test.
const noCopyExpected: SafetyCopyStore = {
  async save() { throw new Error('no safety copy was expected here'); },
  async restore() { throw new Error('no restore was expected here'); },
  async removeOthers() { throw new Error('no cleanup was expected here'); },
};
const noContext = () => ({ app: 'test', platform: 'node', time: '', databasePath: null, databaseSize: null });
const initDatabase = (db: unknown) => initDatabaseWith(db as never, noCopyExpected, noContext);

let failures = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`}`);
}

const INTERNET = 'android.permission.INTERNET';
const read = (path: string) => readFileSync(path, 'utf8');
const read1 = (path: string) => readFileSync(path); // raw bytes, for the icons
const appJson = JSON.parse(read('app.json')).expo;
const eas = JSON.parse(read('eas.json'));

// app.config.js is plain CommonJS; run it the way Expo does.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const makeConfig = require('../app.config.js') as (ctx: { config: typeof appJson }) => typeof appJson;
function configWith(variant: string | undefined) {
  const before = process.env.HERDLY_VARIANT;
  if (variant === undefined) delete process.env.HERDLY_VARIANT;
  else process.env.HERDLY_VARIANT = variant;
  try { return makeConfig({ config: appJson }); }
  finally { if (before === undefined) delete process.env.HERDLY_VARIANT; else process.env.HERDLY_VARIANT = before; }
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sourceFiles(path) : /\.(ts|tsx|js|jsx)$/.test(name) ? [path] : [];
  });
}

// An in-memory database with the same small interface the app code uses.
function openTestDb() {
  const raw = new DatabaseSync(':memory:');
  return {
    raw,
    async execAsync(sql: string) { raw.exec(sql); },
    async runAsync(sql: string, ...p: (string | number | null)[]) { return raw.prepare(sql).run(...p); },
    async getFirstAsync<T>(sql: string, ...p: (string | number | null)[]) { return (raw.prepare(sql).get(...p) as T | undefined) ?? null; },
    async withTransactionAsync(task: () => Promise<void>) {
      raw.exec('BEGIN');
      try { await task(); raw.exec('COMMIT'); } catch (e) { raw.exec('ROLLBACK'); throw e; }
    },
  };
}

async function main() {
  const REAL = 'com.dzoganovic.herdly';
  console.log('\n== identity ==');
  check('app.json holds the real android.package', appJson.android.package, REAL);
  check('app.json holds the real ios.bundleIdentifier', appJson.ios.bundleIdentifier, REAL);
  check('no hand-written versionCode (EAS counts it, see eas.json)', appJson.android.versionCode, undefined);
  check('Android backup is switched on, written out (not left to a default)', appJson.android.allowBackup, true);

  const release = configWith('release');
  const dev = configWith('development');
  check('release: android.package is the real one', release.android.package, REAL);
  check('release: ios.bundleIdentifier is the real one', release.ios.bundleIdentifier, REAL);
  check('release: name', release.name, 'Herdly');
  check('release: scheme', release.scheme, 'herdly');
  check('development: android.package ends in .dev', dev.android.package, `${REAL}.dev`);
  check('development: ios.bundleIdentifier ends in .dev', dev.ios.bundleIdentifier, `${REAL}.dev`);
  check('development: its own name', dev.name, 'Herdly Dev');
  check('development: its own link scheme', dev.scheme, 'herdly-dev');
  check('the two ids differ', release.android.package !== dev.android.package, true);
  // Safe side: nothing set, or a typo, must never produce the real id.
  check('no variable set: development id', configWith(undefined).android.package, `${REAL}.dev`);
  check('a typo ("relase") is development, not the real app', configWith('relase').android.package, `${REAL}.dev`);
  check('"1" is not "release" either', configWith('1').android.package, `${REAL}.dev`);

  console.log('\n== eas.json profiles ==');
  const { development, preview, production } = eas.build;
  check('development: dev client', development.developmentClient, true);
  check('development: internal APK', [development.distribution, development.android.buildType], ['internal', 'apk']);
  check('development: variant', development.env?.HERDLY_VARIANT, 'development');
  check('preview: internal APK', [preview.distribution, preview.android.buildType], ['internal', 'apk']);
  check('preview: release variant (real id, no INTERNET)', preview.env?.HERDLY_VARIANT, 'release');
  check('preview: not a dev client', preview.developmentClient, undefined);
  check('production: app bundle', production.android.buildType, 'app-bundle');
  check('production: release variant (real id, no INTERNET)', production.env?.HERDLY_VARIANT, 'release');
  check('preview and production count the version up', [preview.autoIncrement, production.autoIncrement], [true, true]);
  check('version numbers are kept by EAS', eas.cli.appVersionSource, 'remote');
  check('the old HERDLY_BLOCK_INTERNET variable is gone from eas.json', JSON.stringify(eas).includes('HERDLY_BLOCK_INTERNET'), false);
  // What each profile really produces, going through eas.json's own env.
  check('preview builds the real id', configWith(preview.env.HERDLY_VARIANT).android.package, REAL);
  check('production builds the real id', configWith(production.env.HERDLY_VARIANT).android.package, REAL);
  check('development builds the .dev id', configWith(development.env.HERDLY_VARIANT).android.package, `${REAL}.dev`);

  console.log('\n== icons: the development app must not look like the real one ==');
  const iconFiles = (c: typeof appJson): string[] => [
    c.icon, c.android.adaptiveIcon.foregroundImage, c.android.adaptiveIcon.backgroundImage, c.android.adaptiveIcon.monochromeImage,
  ];
  const realIcons = iconFiles(release), devIcons = iconFiles(dev);
  check('preview/production keep the real icons from app.json', realIcons, iconFiles(appJson));
  check('the development icon files all exist', devIcons.every((f) => existsSync(f)), true);
  check('every development icon is a different file from the real one', devIcons.map((f, i) => f !== realIcons[i]), [true, true, true, true]);
  check('...and has different content (not a copy)', devIcons.map((f, i) => read1(f).equals(read1(realIcons[i]))), [false, false, false, false]);

  console.log('\n== permissions (the intent) ==');
  const without = dev.android.blockedPermissions as string[];
  const withBlock = release.android.blockedPermissions as string[];
  check('development keeps INTERNET', without.includes(INTERNET), false);
  check('preview/production remove INTERNET', withBlock.includes(INTERNET), true);
  for (const permission of appJson.android.blockedPermissions as string[]) {
    check(`${permission} is removed in both`, without.includes(permission) && withBlock.includes(permission), true);
  }
  check('only INTERNET differs between the two', withBlock.filter((p) => !without.includes(p)), [INTERNET]);
  const strip = (c: typeof appJson) => ({ ...c, name: 0, scheme: 0, icon: 0, ios: { ...c.ios, bundleIdentifier: 0 }, android: { ...c.android, package: 0, blockedPermissions: 0, adaptiveIcon: 0 } });
  check('everything else in the config is untouched (release)', strip(release), strip(appJson));
  check('everything else in the config is untouched (development)', strip(dev), strip(appJson));

  console.log('\n== the app does not need the network ==');
  const online = /\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|axios|https?:\/\//;
  const offenders = sourceFiles('src').filter((f) => online.test(read(f)));
  check('no network calls or web addresses in src/', offenders, []);
  const layout = read('src/app/_layout.tsx');
  check('fonts come from bundled font packages', /from '@expo-google-fonts\/fraunces'/.test(layout) && /from '@expo-google-fonts\/plus-jakarta-sans'/.test(layout), true);
  const pkg = JSON.parse(read('package.json'));
  check('no over-the-air updates package', pkg.dependencies['expo-updates'], undefined);

  console.log('\n== signing keys cannot be committed ==');
  const ignore = read('.gitignore').split(/\r?\n/);
  for (const pattern of ['*.keystore', '*.jks', 'credentials.json', '.env', '.env.*']) {
    check(`.gitignore has ${pattern}`, ignore.includes(pattern), true);
  }

  console.log('\n== first launch of a release build on a brand-new database ==');
  const g = globalThis as { __DEV__?: boolean };
  const releaseDb = openTestDb();
  g.__DEV__ = false; // a preview or production build
  await initDatabase(releaseDb as never);
  const count = (db: ReturnType<typeof openTestDb>, table: string) =>
    (db.raw.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
  check('every migration applied', (releaseDb.raw.prepare('PRAGMA user_version').get() as { user_version: number }).user_version, MIGRATIONS.length);
  check('no sample cows', count(releaseDb, 'cows'), 0);
  check('no sample milk', count(releaseDb, 'milk_entries'), 0);
  check('no sample payments', count(releaseDb, 'milk_periods') + count(releaseDb, 'payments_received'), 0);
  check('default settings row exists', releaseDb.raw.prepare('SELECT * FROM settings').all(), [{
    id: 1, farm_name: DEFAULT_SETTINGS.farmName, dairy_name: DEFAULT_SETTINGS.dairyName,
    price_per_litre_eur: DEFAULT_SETTINGS.pricePerLitreEur, payment_period_days: DEFAULT_SETTINGS.paymentPeriodDays, language: 'me',
  }]);
  // Starting it a second time must change nothing.
  await initDatabase(releaseDb as never);
  check('a second start changes nothing', count(releaseDb, 'cows') + count(releaseDb, 'settings'), 1);

  g.__DEV__ = true; // a development build
  const devDb = openTestDb();
  await initDatabase(devDb as never);
  check('(development build only) the sample herd is created', count(devDb, 'cows'), 46);
  delete g.__DEV__;

  // The only places that can create or wipe sample data.
  const callers = sourceFiles('src')
    .filter((f) => /seedSampleData|resetSampleData|wipeAllData/.test(read(f).replace(/\/\/.*$/gm, ''))) // comments do not count
    .map((f) => f.replace(/\\/g, '/')).sort();
  check('sample data is touched only in db/seed, db/init and settings', callers,
    ['src/app/(tabs)/settings.tsx', 'src/db/init.ts', 'src/db/seed.ts']);
  const settingsScreen = read('src/app/(tabs)/settings.tsx');
  const devBlock = settingsScreen.slice(settingsScreen.indexOf('{__DEV__ && ('));
  check('the buttons that wipe data are inside the __DEV__ block', /resetSampleData[\s\S]*wipeAllData/.test(devBlock), true);
  check('...and nowhere before it', /resetSampleData|wipeAllData/.test(settingsScreen.slice(0, settingsScreen.indexOf('{__DEV__ && (')).replace(/import[^\n]*\n/g, '')), false);

  if (failures === 0) console.log('\nAll config checks passed.');
  else console.log(`\n${failures} FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main();
