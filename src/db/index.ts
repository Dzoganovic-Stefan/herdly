import type { SQLiteDatabase } from 'expo-sqlite';
import { toStartupError } from '../lib/startupDiagnostic';
import { createPhoneCopyStore, startupContext } from '../lib/startupFiles';
import { APP_SCHEMA_VERSION } from './backup';
import { initDatabaseWith } from './init';

export const DATABASE_NAME = 'herdly.db';

// Passed to <SQLiteProvider onInit={...}> in the root layout. Runs once when
// the app opens the database, before any screen is shown. The steps are in
// src/db/init.ts; this only connects them to the phone's files.
export function initDatabase(db: SQLiteDatabase): Promise<void> {
  return initDatabaseWith(db, createPhoneCopyStore(db), () => startupContext(DATABASE_NAME));
}

// Passed to <SQLiteProvider onError={...}>: runs when the database file could
// not be opened at all. Throwing here hands the problem to StartupErrorBoundary.
// (A module-level function on purpose: the provider restarts if the prop changes.)
export function failStartup(e: Error): never {
  throw toStartupError(e, 'open', APP_SCHEMA_VERSION, startupContext(DATABASE_NAME));
}
