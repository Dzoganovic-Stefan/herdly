// The phone-only part of the start-up safety net: the files on the phone and
// the share sheet. What is decided (copy first, restore on failure) lives in
// src/db/safeMigrate.ts; the report text lives in src/lib/startupDiagnostic.ts.

import {
  backupDatabaseAsync, defaultDatabaseDirectory, openDatabaseAsync, type SQLiteDatabase,
} from 'expo-sqlite';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import appConfig from '../../app.json';
import { APP_SCHEMA_VERSION } from '../db/backup';
import { safetyCopyName, type SafetyCopyStore } from '../db/safeMigrate';
import { t } from '../i18n';
import { shareFile } from './backupFiles';
import type { StartupContext } from './startupDiagnostic';

// defaultDatabaseDirectory is a plain path ("/data/user/0/<app>/files/SQLite"),
// the new file API wants a file:// address.
function databaseFolder(): Directory {
  return new Directory(`file://${defaultDatabaseDirectory}`);
}

// A file in the database folder, e.g. "herdly.db" or "herdly-before-v5.db".
function databaseFile(name: string): File {
  return new File(databaseFolder(), name);
}

// The files that belong to one copy: SQLite may leave a journal next to it.
function filesOfCopy(name: string): File[] {
  return [databaseFile(name), databaseFile(`${name}-journal`)];
}

function deleteIfThere(file: File): void {
  if (file.exists) file.delete();
}

// Copies are made and restored with SQLite's own backup function: it copies a
// consistent snapshot of the open database, which a plain file copy cannot
// promise while the database is open.
export function createPhoneCopyStore(sqlite: SQLiteDatabase): SafetyCopyStore {
  return {
    async save(fromVersion) {
      const name = safetyCopyName(fromVersion);
      filesOfCopy(name).forEach(deleteIfThere); // the older copy of this version, if any
      const copy = await openDatabaseAsync(name);
      try {
        await backupDatabaseAsync({ sourceDatabase: sqlite, destDatabase: copy });
        // Look into the copy: a copy that is not at the version we think is no copy.
        const row = await copy.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
        if (row?.user_version !== fromVersion) throw new Error(`the safety copy is at version ${row?.user_version}, expected ${fromVersion}`);
      } finally {
        await copy.closeAsync();
      }
    },

    async restore(fromVersion) {
      const copy = await openDatabaseAsync(safetyCopyName(fromVersion));
      try {
        await backupDatabaseAsync({ sourceDatabase: copy, destDatabase: sqlite });
      } finally {
        await copy.closeAsync();
      }
    },

    async removeOthers(keepVersion) {
      const mine = /^herdly-before-v(\d+)\.db(-journal)?$/;
      for (const item of databaseFolder().list()) {
        if (!(item instanceof File)) continue;
        const match = mine.exec(item.name);
        if (match && Number(match[1]) !== keepVersion) item.delete();
      }
    },
  };
}

// Facts for the report. Every part is guarded: collecting them must never be
// the reason the error screen fails to appear.
export function startupContext(databaseName: string): StartupContext {
  let databaseSize: number | null = null;
  try {
    databaseSize = databaseFile(databaseName).size ?? null;
  } catch {
    // report only
  }
  return {
    app: `${appConfig.expo.version}, schema ${APP_SCHEMA_VERSION}`,
    platform: `${Platform.OS} ${Platform.Version}`,
    time: new Date().toISOString(),
    databasePath: `${defaultDatabaseDirectory}/${databaseName}`,
    databaseSize,
  };
}

// Sends the database file itself through the share sheet. It is copied into the
// cache first so the share target never reads the live file; the copy is
// replaced at the next send. The file holds the whole herd: the screen says so.
export async function shareDatabaseFile(databaseName: string): Promise<void> {
  const copy = new File(Paths.cache, 'herdly-database.db');
  deleteIfThere(copy);
  await databaseFile(databaseName).copy(copy);
  await shareFile(copy, 'application/octet-stream', 'public.data', t.startup.shareTitle);
}
