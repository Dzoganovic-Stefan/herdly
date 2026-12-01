import { CHECKS_BEFORE } from './precheck';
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
    // Rows that break the rules this migration adds are reported (and the
    // migration does not start) instead of failing halfway with a raw SQLite error.
    const checkFirst = CHECKS_BEFORE[version + 1];
    if (checkFirst) await checkFirst(db);

    // SQLite's procedure for rebuilding a table (see rebuildTable in schema.ts):
    //  1. foreign keys OFF. This has to happen HERE, before the transaction:
    //     PRAGMA foreign_keys does nothing inside one. With them ON, dropping
    //     `cows` would cascade-delete every breeding event, calving, heat event
    //     and treatment (ON DELETE CASCADE).
    //  2. the whole migration in one transaction;
    //  3. PRAGMA foreign_key_check before committing: a row pointing at a
    //     parent that is gone rolls everything back;
    //  4. foreign keys ON again, also when the migration failed.
    // It is done for every migration, so a later rebuild cannot forget it.
    await db.execAsync('PRAGMA foreign_keys = OFF');
    try {
      await db.withTransactionAsync(async () => {
        await db.execAsync(migrations[version]);

        // Gives one row per broken link, or none. The first one is enough to say no.
        const broken = await db.getFirstAsync<{ table: string; rowid: number | null; parent: string }>(
          'PRAGMA foreign_key_check',
        );
        if (broken) {
          throw new Error(
            `migration ${version + 1} left a broken link: a row of ${broken.table} (row ${broken.rowid}) points at a missing row of ${broken.parent}`,
          );
        }

        // PRAGMA cannot take parameters, so the number is written into the text.
        await db.execAsync(`PRAGMA user_version = ${version + 1}`);
      });
    } finally {
      await db.execAsync('PRAGMA foreign_keys = ON');
    }
  }

  return current === 0;
}
