import { MIGRATIONS } from './schema';
import type { Db } from './types';

// Brings the database up to the latest schema.
// Returns true when the database was brand new (version 0 before this call).
export async function migrate(db: Db): Promise<boolean> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;

  await db.execAsync('PRAGMA foreign_keys = ON');

  for (let version = current; version < MIGRATIONS.length; version++) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(MIGRATIONS[version]);
      // PRAGMA cannot take parameters, so the number is written into the text.
      await db.execAsync(`PRAGMA user_version = ${version + 1}`);
    });
  }

  return current === 0;
}
