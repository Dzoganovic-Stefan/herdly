// What happens when the app opens the database: migrate (with a safety copy),
// seed the sample herd in development, load the language. Separate from
// src/db/index.ts because that file is wired to the phone's files, and this
// one must run in Node too (scripts/check-config.ts runs a first launch).

import { setLanguage } from '../i18n';
import { toStartupError, type StartupContext } from '../lib/startupDiagnostic';
import { APP_SCHEMA_VERSION } from './backup';
import { migrateSafely, type SafetyCopyStore } from './safeMigrate';
import { seedSampleData } from './seed';
import { loadLanguage } from './settingsQueries';
import type { Db } from './types';

// If anything here fails it throws a StartupError, which the root layout turns
// into the "could not open your data" screen (src/components/StartupErrorScreen.tsx).
// A bare throw would leave the family on a dead splash screen.
export async function initDatabaseWith(
  db: Db,
  store: SafetyCopyStore,
  contextOf: () => StartupContext, // read only when something failed
): Promise<void> {
  let isNewDatabase = false;
  try {
    // Takes a safety copy first when there is a migration to run; puts it back if one fails.
    isNewDatabase = await migrateSafely(db, store);
  } catch (e) {
    throw toStartupError(e, 'migrate', APP_SCHEMA_VERSION, contextOf());
  }

  try {
    // Sample herd only while developing (Expo Go counts as development) and only
    // on a brand-new database. So deleting cows later never brings it back, and
    // a release build for the family starts empty.
    if (__DEV__ && isNewDatabase) {
      await seedSampleData(db);
    }

    // Use the saved language from the very first screen.
    setLanguage(await loadLanguage(db));
  } catch (e) {
    throw toStartupError(e, 'init', APP_SCHEMA_VERSION, contextOf());
  }
}
