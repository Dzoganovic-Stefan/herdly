import type { SQLiteDatabase } from 'expo-sqlite';
import { setLanguage } from '../i18n';
import { migrate } from './migrate';
import { seedSampleData } from './seed';
import { loadLanguage } from './settingsQueries';

export const DATABASE_NAME = 'herdly.db';

// Passed to <SQLiteProvider onInit={...}> in the root layout. Runs once when
// the app opens the database, before any screen is shown.
export async function initDatabase(db: SQLiteDatabase): Promise<void> {
  const isNewDatabase = await migrate(db);

  // Sample herd only while developing (Expo Go counts as development) and only
  // on a brand-new database. So deleting cows later never brings it back, and
  // a release build for the family starts empty.
  if (__DEV__ && isNewDatabase) {
    await seedSampleData(db);
  }

  // Use the saved language from the very first screen.
  setLanguage(await loadLanguage(db));
}
