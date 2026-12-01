import { MIGRATIONS } from './schema';
import type { Db } from './types';

// The version the database file is at (PRAGMA user_version). 0 = brand new.
export async function readVersion(db: Db): Promise<number> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  return row?.user_version ?? 0;
}

// Brings the database up to the latest schema.
// Returns true when the database was brand new (version 0 before this call).
// `migrations` is the list to apply; the app always uses the real MIGRATIONS,
// only scripts/check-migration-safety.ts passes a list with a broken entry.
//
// Used at start-up through migrateSafely (src/db/safeMigrate.ts), which takes a
// safety copy first. Call this one directly only where there is no data to lose.
export async function migrate(db: Db, migrations: string[] = MIGRATIONS): Promise<boolean> {
  const current = await readVersion(db);

  await db.execAsync('PRAGMA foreign_keys = ON');

  for (let version = current; version < migrations.length; version++) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(migrations[version]);
      // PRAGMA cannot take parameters, so the number is written into the text.
      await db.execAsync(`PRAGMA user_version = ${version + 1}`);
    });
  }

  return current === 0;
}
