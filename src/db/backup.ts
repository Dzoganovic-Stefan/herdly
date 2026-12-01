// Backup: the whole database as one JSON file, and back again.
// What the user sees is described in docs/screens.md (Settings); the file
// layout is in docs/data-model.md ("Backup file").
//
// This file has no phone-specific code (no files, no share sheet), so the
// check script can run it in plain Node. The phone part is src/lib/backupFiles.ts.
//
// IMPORTANT for whoever adds a migration: add the new column or the new CHECK
// to BACKUP_TABLES below. `npm run check:backup` compares the columns with the
// real database, and for every rule in RULES_V6 (src/db/schema.ts) proves that a
// value the database refuses is refused here first. The import's rules may be
// STRICTER than the database's (ranges, 1900-2100), never looser: a row the
// import lets through and the database refuses would only show up as a failed
// restore, after the safety copy was already taken.

import appConfig from '../../app.json';
import { MIGRATIONS } from './schema';
import type { Db } from './types';

// Our small Db interface plus "give me every row". expo-sqlite has it.
export interface BackupDb extends Db {
  getAllAsync<T>(sql: string, ...params: (string | number | null)[]): Promise<T[]>;
}

// Bump this when the JSON layout itself changes (not when the database does:
// that is `schemaVersion`).
export const BACKUP_FORMAT_VERSION = 1;
export const BACKUP_APP_NAME = 'herdly';

// The database version this build of the app writes and understands.
export const APP_SCHEMA_VERSION = MIGRATIONS.length;

// ---- What a row looks like, per table ----------------------------------------
// One entry per column. The same list drives the export (which columns to
// read) and the import (what a valid row is), so they cannot drift apart.

type Column = { name: string; nullable?: boolean } & (
  | { kind: 'int'; min: number; max: number }
  | { kind: 'real'; min: number; max: number; minExclusive?: boolean }
  | { kind: 'text'; maxLength: number; allowEmpty?: boolean }
  | { kind: 'date' }
  | { kind: 'enum'; values: string[] }
);

export type TableName =
  | 'settings' | 'cows' | 'breeding_events' | 'calvings' | 'heat_events'
  | 'treatments' | 'milk_entries' | 'milk_periods' | 'payments_received';

const id: Column = { name: 'id', kind: 'int', min: 1, max: 2_000_000_000 };
const cowId: Column = { name: 'cow_id', kind: 'int', min: 1, max: 2_000_000_000 };
const date = (name: string, nullable = false): Column => ({ name, kind: 'date', nullable });

// In the order rows must be inserted (parents before children).
export const BACKUP_TABLES: { name: TableName; columns: Column[]; orderBy: string }[] = [
  {
    name: 'settings',
    orderBy: 'id',
    columns: [
      { name: 'id', kind: 'int', min: 1, max: 1 }, // the single settings row
      { name: 'farm_name', kind: 'text', maxLength: 60 },
      { name: 'dairy_name', kind: 'text', maxLength: 60 },
      { name: 'price_per_litre_eur', kind: 'real', min: 0, max: 5, minExclusive: true },
      { name: 'payment_period_days', kind: 'int', min: 1, max: 31 },
      { name: 'language', kind: 'enum', values: ['me', 'en'] },
    ],
  },
  {
    name: 'cows',
    orderBy: 'id',
    columns: [
      id,
      { name: 'ear_tag', kind: 'int', min: 1, max: 999_999_999 },
      { name: 'breed', kind: 'enum', values: ['Simmental', 'Holstein'] },
      date('birth_date'),
      { name: 'mother_ear_tag', kind: 'int', min: 1, max: 999_999_999, nullable: true },
      { name: 'status', kind: 'enum', values: ['milking', 'dry', 'young'] },
      { name: 'group_name', kind: 'text', maxLength: 60, nullable: true, allowEmpty: true },
      { name: 'calving_count', kind: 'int', min: 0, max: 999 },
      date('left_on', true),
      { name: 'left_reason', kind: 'enum', values: ['sold', 'died', 'other'], nullable: true },
    ],
  },
  {
    name: 'milk_periods',
    orderBy: 'period_start',
    columns: [
      date('period_start'),
      date('period_end'),
      { name: 'litres', kind: 'int', min: 0, max: 1_000_000 },
      { name: 'price_per_litre_eur', kind: 'real', min: 0, max: 1000, minExclusive: true }, // CHECK: above 0
      { name: 'amount_due_eur', kind: 'real', min: 0, max: 100_000_000 },
    ],
  },
  {
    name: 'breeding_events',
    orderBy: 'id',
    columns: [
      id, cowId, date('date'),
      { name: 'method', kind: 'enum', values: ['ai', 'bull'] },
      date('expected_calving_date'),
      { name: 'confirmed_pregnant', kind: 'int', min: 0, max: 1 },
    ],
  },
  { name: 'calvings', orderBy: 'id', columns: [id, cowId, date('date')] },
  { name: 'heat_events', orderBy: 'id', columns: [id, cowId, date('date')] },
  {
    name: 'treatments',
    orderBy: 'id',
    columns: [
      id, cowId, date('date'),
      { name: 'reason', kind: 'text', maxLength: 200 },
      date('withdrawal_ends_on', true),
    ],
  },
  {
    name: 'milk_entries',
    orderBy: 'id',
    columns: [id, date('date'), { name: 'litres', kind: 'int', min: 0, max: 9999 }],
  },
  {
    name: 'payments_received',
    orderBy: 'id',
    columns: [
      id, date('period_start'), date('paid_on'),
      { name: 'amount_eur', kind: 'real', min: 0, max: 100_000_000, minExclusive: true },
    ],
  },
];

// ---- The file ------------------------------------------------------------------

export type BackupHeader = {
  app: string;            // always "herdly": tells our file from any other JSON
  formatVersion: number;  // layout of this JSON file
  schemaVersion: number;  // PRAGMA user_version of the database it came from
  appVersion: string;     // version in app.json
  exportedAt: string;     // full timestamp, e.g. 2026-11-30T18:04:11.000Z
};

export type BackupRow = Record<string, string | number | null>;

export type Backup = {
  header: BackupHeader;
  tables: Record<TableName, BackupRow[]>;
};

// herdly-2026-11-30.json: the date (the farm's local day) tells backups apart.
export function backupFileName(today: string): string {
  return `herdly-${today}.json`;
}

// Reads every table into one object. Done inside a transaction so all nine
// tables come from the same moment.
export async function buildBackup(db: BackupDb, now: Date = new Date()): Promise<Backup> {
  const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const tables = {} as Record<TableName, BackupRow[]>;

  await db.withTransactionAsync(async () => {
    for (const table of BACKUP_TABLES) {
      const columns = table.columns.map((c) => c.name).join(', ');
      // Table and column names come from the fixed list above, never from a user.
      tables[table.name] = await db.getAllAsync<BackupRow>(
        `SELECT ${columns} FROM ${table.name} ORDER BY ${table.orderBy}`,
      );
    }
  });

  return {
    header: {
      app: BACKUP_APP_NAME,
      formatVersion: BACKUP_FORMAT_VERSION,
      schemaVersion: version?.user_version ?? APP_SCHEMA_VERSION,
      appVersion: appConfig.expo.version,
      exportedAt: now.toISOString(),
    },
    tables,
  };
}

// Pretty-printed on purpose: the owner can open the file in any text editor.
export function serializeBackup(backup: Backup): string {
  return JSON.stringify(backup, null, 1);
}
