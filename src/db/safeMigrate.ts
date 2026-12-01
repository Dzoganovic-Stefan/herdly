// Runs the migrations with a safety net (D6 in docs/security-review.md).
//
// Why it is needed: every migration runs in its own transaction, so ONE failing
// migration is rolled back by SQLite. But when two or more are pending (a
// family that skipped an update), the first can be committed and the second
// can fail: the database then sits between two versions, which the app was
// never written for. A copy taken before the first migration is the way back.
//
// This file holds the decisions only. WHERE the copy lives (files on the phone,
// or a temp folder in the check script) is behind SafetyCopyStore, so the same
// logic runs on the phone and in scripts/check-migration-safety.ts.

import { migrate, readVersion } from './migrate';
import { MIGRATIONS } from './schema';
import type { Db } from './types';

// Copies are named by the version they were taken at ("herdly-before-v5.db"
// holds the database as it was at version 5). One file per version is what
// keeps the good copy safe if a restore fails: the next start copies the
// half-migrated database under ANOTHER name instead of overwriting the good one.
export interface SafetyCopyStore {
  // Copies the database aside, replacing an older copy of the same version.
  // Rejects when the copy could not be made or does not look right.
  save(fromVersion: number): Promise<void>;
  // Puts the copy of that version back into the open database.
  restore(fromVersion: number): Promise<void>;
  // Deletes the copies of every other version ("one generation back is enough").
  removeOthers(keepVersion: number): Promise<void>;
}

export type CopyState = 'not-needed' | 'saved' | 'failed';
// 'not-needed' = the failed migration was rolled back by SQLite, the version is
// unchanged, so there was nothing to put back.
export type RestoreState = 'not-needed' | 'done' | 'failed';

// What a failed start-up migration knows. Turned into the screen and the
// report by src/lib/startupDiagnostic.ts.
export type MigrationFailureDetail = {
  stage: 'copy' | 'migrate';       // 'copy' = the safety copy failed, no migration was tried
  versionBefore: number;
  versionAfter: number | null;     // null = could not be read
  failedMigration: number | null;  // 1-based number of the migration that threw
  copy: CopyState;
  copyName: string | null;
  restore: RestoreState;
  restoreError: unknown;           // why the restore failed, else null
};

export class MigrationFailure extends Error {
  constructor(readonly original: unknown, readonly detail: MigrationFailureDetail) {
    super(original instanceof Error ? original.message : String(original));
    this.name = 'MigrationFailure';
  }
}

export function safetyCopyName(version: number): string {
  return `herdly-before-v${version}.db`;
}

// Same as migrate(), plus: copy first, restore on failure, keep one copy after
// success. Returns true when the database was brand new. Throws MigrationFailure.
export async function migrateSafely(
  db: Db,
  store: SafetyCopyStore,
  migrations: string[] = MIGRATIONS,
): Promise<boolean> {
  const before = await readVersion(db);

  // Nothing to run: no copy (it would only overwrite the last useful one).
  if (before >= migrations.length) return migrate(db, migrations);

  // Version 0 is a brand-new, empty database: nothing to protect, nothing to restore.
  const hasData = before > 0;
  const detail: MigrationFailureDetail = {
    stage: 'copy',
    versionBefore: before,
    versionAfter: null,
    failedMigration: null,
    copy: 'not-needed',
    copyName: null,
    restore: 'not-needed',
    restoreError: null,
  };

  if (hasData) {
    try {
      await store.save(before);
      detail.copy = 'saved';
      detail.copyName = safetyCopyName(before);
    } catch (e) {
      // No copy, no migration: the data stays exactly as it is.
      detail.copy = 'failed';
      detail.versionAfter = before;
      throw new MigrationFailure(e, detail);
    }
  }

  detail.stage = 'migrate';
  let isNew: boolean;
  try {
    isNew = await migrate(db, migrations);
  } catch (e) {
    await recover(db, store, detail, hasData);
    throw new MigrationFailure(e, detail);
  }

  // Success. The copy stays (it is the way back from a bad update); only the
  // copies of other versions go.
  if (hasData) {
    try {
      await store.removeOthers(before);
    } catch {
      // An old copy staying behind is harmless.
    }
  }
  return isNew;
}

// After a failed migration: find out where the database is and, if it moved,
// put the copy back. Fills in the detail; never throws.
async function recover(db: Db, store: SafetyCopyStore, detail: MigrationFailureDetail, hasData: boolean) {
  const before = detail.versionBefore;
  try {
    detail.versionAfter = await readVersion(db);
  } catch {
    detail.versionAfter = null; // the connection itself is in trouble: restore
  }
  detail.failedMigration = detail.versionAfter === null ? null : detail.versionAfter + 1;

  // Version unchanged: the failing migration was rolled back as a whole.
  if (detail.versionAfter === before || !hasData) return;

  try {
    await store.restore(before);
    detail.versionAfter = await readVersion(db);
    if (detail.versionAfter !== before) {
      throw new Error(`after the restore the version is ${detail.versionAfter}, expected ${before}`);
    }
    detail.restore = 'done';
  } catch (e) {
    detail.restore = 'failed';
    detail.restoreError = e;
  }
}
