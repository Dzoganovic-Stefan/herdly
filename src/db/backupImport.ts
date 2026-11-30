// Backup import: check a file, then replace everything with it.
// The export and the list of columns are in src/db/backup.ts.
//
// Rules (see docs/data-model.md, "Backup file"):
// - the file REPLACES everything, no merging;
// - everything is checked BEFORE the database is touched, by code here, not by
//   the database (the schema does not yet enforce every rule the forms do);
// - the writing happens in one transaction, so a failure keeps the old data.

import {
  APP_SCHEMA_VERSION, BACKUP_APP_NAME, BACKUP_FORMAT_VERSION, BACKUP_TABLES,
  type Backup, type BackupRow, type TableName,
} from './backup';
import { ALL_TABLES_CHILDREN_FIRST } from './schema';
import type { Db } from './types';

// The oldest database version whose tables match BACKUP_TABLES (milk_periods and
// payments_received came with version 4, left_on/left_reason with version 5).
export const MIN_SCHEMA_VERSION = 5;

// A real farm is a few hundred KB. Anything far bigger is not our file, and
// reading it all into memory could freeze the phone.
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;
const MAX_ROWS_PER_TABLE = 200_000;

// Why a file was refused. The screen turns this into a readable sentence
// (src/lib/backupText.ts); `row` counts from 1, like a person would.
export type BackupProblem =
  | { code: 'unreadable' }   // the file could not be read (or what was read is not text)
  | { code: 'check-failed' } // the checker itself crashed: a bug, never a property of the file
  | { code: 'too-big' }
  | { code: 'not-json' }
  | { code: 'not-backup' }
  | { code: 'unknown-format' }
  | { code: 'newer-schema'; schemaVersion: number }
  | { code: 'bad-table'; table: TableName }
  | { code: 'bad-row'; table: TableName; row: number; column: string }
  | { code: 'bad-link'; table: TableName; row: number };

export type ParseResult = { ok: true; backup: Backup } | { ok: false; problem: BackupProblem };

const refuse = (problem: BackupProblem): ParseResult => ({ ok: false, problem });

type TableSpec = (typeof BACKUP_TABLES)[number];
type ColumnSpec = TableSpec['columns'][number];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
const hasOwn = (o: object, key: string) => Object.prototype.hasOwnProperty.call(o, key);

// "2026-02-30" has the right shape but is not a day: build the date and compare.
function isRealDate(text: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 1900 || y > 2100) return false;
  const check = new Date(Date.UTC(y, mo - 1, d));
  return check.getUTCFullYear() === y && check.getUTCMonth() === mo - 1 && check.getUTCDate() === d;
}

// Is this one value acceptable for this column?
function validValue(column: ColumnSpec, value: unknown): boolean {
  if (value === null) return !!column.nullable;
  switch (column.kind) {
    case 'int':
      return typeof value === 'number' && Number.isSafeInteger(value) && value >= column.min && value <= column.max;
    case 'real':
      return typeof value === 'number' && Number.isFinite(value) && value <= column.max
        && (column.minExclusive ? value > column.min : value >= column.min);
    case 'text': {
      if (typeof value !== 'string') return false;
      // [...value] counts whole characters (an emoji is one), like parseName.
      const length = [...value].length;
      return length <= column.maxLength && (!!column.allowEmpty || value.trim().length > 0);
    }
    case 'date':
      return typeof value === 'string' && isRealDate(value);
    case 'enum':
      return typeof value === 'string' && column.values.includes(value);
  }
}

// Checks the shape of one table: every row an object with exactly the known
// columns and a valid value in each. Returns the first problem, or null.
function checkTableShape(table: TableSpec, rows: unknown[]): BackupProblem | null {
  const known = new Set(table.columns.map((c) => c.name));
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!isPlainObject(row)) return { code: 'bad-row', table: table.name, row: i + 1, column: '' };
    // A column that is not on our list (hand-edited, or from another app) is refused too.
    const extra = Object.keys(row).find((k) => !known.has(k));
    if (extra !== undefined) return { code: 'bad-row', table: table.name, row: i + 1, column: extra };
    for (const column of table.columns) {
      if (!hasOwn(row, column.name) || !validValue(column, row[column.name])) {
        return { code: 'bad-row', table: table.name, row: i + 1, column: column.name };
      }
    }
  }
  return null;
}

// Index of the first value that already appeared earlier in the list, or -1.
function firstDuplicate(values: unknown[]): number {
  const seen = new Set<unknown>();
  for (let i = 0; i < values.length; i++) {
    if (seen.has(values[i])) return i;
    seen.add(values[i]);
  }
  return -1;
}

// Rules that involve more than one row or table: unique values, links between
// tables. The database would catch some of these on insert, but then the user
// would get a failure instead of a clear message, so they are checked up front.
function checkLinks(tables: Record<TableName, BackupRow[]>): BackupProblem | null {
  const mustBeUnique: [TableName, string][] = [
    ['cows', 'id'], ['cows', 'ear_tag'], ['breeding_events', 'id'], ['calvings', 'id'],
    ['heat_events', 'id'], ['treatments', 'id'], ['milk_entries', 'id'], ['milk_entries', 'date'],
    ['milk_periods', 'period_start'], ['payments_received', 'id'],
  ];
  for (const [name, column] of mustBeUnique) {
    const at = firstDuplicate(tables[name].map((r) => r[column]));
    if (at >= 0) return { code: 'bad-link', table: name, row: at + 1 };
  }

  for (let i = 0; i < tables.cows.length; i++) {
    const cow = tables.cows[i];
    // A cow cannot be her own mother; "left" needs both the date and the reason.
    if (cow.mother_ear_tag !== null && cow.mother_ear_tag === cow.ear_tag) return { code: 'bad-link', table: 'cows', row: i + 1 };
    if ((cow.left_on === null) !== (cow.left_reason === null)) return { code: 'bad-link', table: 'cows', row: i + 1 };
  }

  const cowIds = new Set(tables.cows.map((c) => c.id));
  const eventTables: TableName[] = ['breeding_events', 'calvings', 'heat_events', 'treatments'];
  for (const name of eventTables) {
    const at = tables[name].findIndex((r) => !cowIds.has(r.cow_id));
    if (at >= 0) return { code: 'bad-link', table: name, row: at + 1 };
  }

  const periodStarts = new Set(tables.milk_periods.map((p) => p.period_start));
  const orphan = tables.payments_received.findIndex((p) => !periodStarts.has(p.period_start));
  if (orphan >= 0) return { code: 'bad-link', table: 'payments_received', row: orphan + 1 };

  // ISO dates compare correctly as text.
  const backwards = tables.milk_periods.findIndex((p) => (p.period_end as string) < (p.period_start as string));
  if (backwards >= 0) return { code: 'bad-link', table: 'milk_periods', row: backwards + 1 };

  return null;
}

// Turns the text of a file into a checked Backup, or says why not. Never throws
// and never touches the database.
export function parseBackup(text: string, appSchemaVersion: number = APP_SCHEMA_VERSION): ParseResult {
  // The type says string, but the value comes from a native file reader. If it
  // ever is not one (undefined, null), that is an unreadable file, not a crash.
  if (typeof text !== 'string') return refuse({ code: 'unreadable' });
  if (text.length > MAX_BACKUP_BYTES) return refuse({ code: 'too-big' });

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    // A file cut off in the middle ends up here.
    return refuse({ code: 'not-json' });
  }

  // The header first: it decides whether we should even look at the rest.
  if (!isPlainObject(data) || !isPlainObject(data.header)) return refuse({ code: 'not-backup' });
  const h = data.header;
  if (h.app !== BACKUP_APP_NAME) return refuse({ code: 'not-backup' });
  if (h.formatVersion !== BACKUP_FORMAT_VERSION) return refuse({ code: 'unknown-format' });
  const schemaVersion = h.schemaVersion;
  if (typeof schemaVersion !== 'number' || !Number.isSafeInteger(schemaVersion) || schemaVersion < MIN_SCHEMA_VERSION) {
    return refuse({ code: 'unknown-format' });
  }
  // A backup from a newer app may have columns and rules we do not know.
  if (schemaVersion > appSchemaVersion) return refuse({ code: 'newer-schema', schemaVersion });
  if (typeof h.appVersion !== 'string' || typeof h.exportedAt !== 'string' || Number.isNaN(Date.parse(h.exportedAt))) {
    return refuse({ code: 'not-backup' });
  }

  if (!isPlainObject(data.tables)) return refuse({ code: 'not-backup' });
  const tables = {} as Record<TableName, BackupRow[]>;
  for (const table of BACKUP_TABLES) {
    const rows = hasOwn(data.tables, table.name) ? data.tables[table.name] : undefined;
    if (!Array.isArray(rows) || rows.length > MAX_ROWS_PER_TABLE) return refuse({ code: 'bad-table', table: table.name });
    // The settings row must exist exactly once: the app reads it at start-up.
    if (table.name === 'settings' && rows.length !== 1) return refuse({ code: 'bad-table', table: table.name });
    const problem = checkTableShape(table, rows);
    if (problem) return refuse(problem);
    tables[table.name] = rows as BackupRow[];
  }

  const linkProblem = checkLinks(tables);
  if (linkProblem) return refuse(linkProblem);

  return {
    ok: true,
    backup: {
      header: {
        app: BACKUP_APP_NAME,
        formatVersion: BACKUP_FORMAT_VERSION,
        schemaVersion,
        appVersion: h.appVersion,
        exportedAt: h.exportedAt,
      },
      tables,
    },
  };
}

// What the confirmation shows: how much is in a backup, or in the database now.
export type DataCounts = { cows: number; milkDays: number; payments: number };

export function countsOfBackup(backup: Backup): DataCounts {
  return {
    cows: backup.tables.cows.length,
    milkDays: backup.tables.milk_entries.length,
    payments: backup.tables.payments_received.length,
  };
}

export async function countsOfDatabase(db: Db): Promise<DataCounts> {
  // Table names are fixed strings below, never user input.
  const count = async (table: string) =>
    (await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`))?.n ?? 0;
  return {
    cows: await count('cows'),
    milkDays: await count('milk_entries'),
    payments: await count('payments_received'),
  };
}

// REPLACES everything with the (already checked) backup, in ONE transaction:
// if anything fails, SQLite rolls back and the old data is still there.
export async function restoreBackup(db: Db, backup: Backup): Promise<void> {
  await db.withTransactionAsync(async () => {
    // Children before parents, so the foreign keys never complain. The settings
    // row is deleted too: it is written back from the file (language included).
    for (const table of [...ALL_TABLES_CHILDREN_FIRST, 'settings']) {
      await db.execAsync(`DELETE FROM ${table}`);
    }
    // Restart the auto-increment counters; the inserts below carry their own ids.
    await db.execAsync('DELETE FROM sqlite_sequence');

    for (const table of BACKUP_TABLES) {
      const names = table.columns.map((c) => c.name);
      const sql = `INSERT INTO ${table.name} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`;
      for (const row of backup.tables[table.name]) {
        await db.runAsync(sql, ...names.map((n) => row[n]));
      }
    }
  });
}
