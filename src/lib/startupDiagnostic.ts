// What went wrong when the app could not open or update its database, and the
// plain-text report about it. Same format as the backup import report
// (src/lib/backupDiagnostic.ts): English on purpose, "name: value" lines, NOT
// in the i18n files, because it is sent to the developer through the share sheet.
// Stack traces go into this report only, never on the screen.
//
// No phone code here (no expo imports), so scripts/check-migration-safety.ts can test it.

import { DataRulesError, type DataProblem } from '../db/precheck';
import { MigrationFailure, type CopyState, type RestoreState } from '../db/safeMigrate';
import { describeError } from './backupDiagnostic';

// Where start-up stopped: 'open' = the file could not be opened, 'copy' = the
// safety copy could not be made, 'migrate' = a migration failed, 'init' = the
// database was fine but the first read/write after it failed.
export type StartupStage = 'open' | 'copy' | 'migrate' | 'init';

// What the person on the screen needs to know:
//  bad-data      - the update did not start: some saved rows break a rule the update
//                  adds (src/db/precheck.ts). Nothing was changed.
//  old-data-kept - the update failed, the data is back at the old version
//  untouched     - the update did not start (or there was no data yet)
//  at-risk       - the update failed AND the old data could not be put back
//  unknown       - the file could not be opened at all; nothing is known
export type StartupCase = 'bad-data' | 'old-data-kept' | 'untouched' | 'at-risk' | 'unknown';

// Facts only the phone knows, collected by src/lib/startupFiles.ts.
export type StartupContext = {
  app: string;                  // e.g. "1.0.0, schema 5"
  platform: string;             // e.g. "android 34"
  time: string;                 // ISO date and time
  databasePath: string | null;
  databaseSize: number | null;
};

export type StartupDiagnostic = StartupContext & {
  stage: StartupStage;
  error: { name: string; message: string };
  stack: string | null;
  versionExpected: number;      // what this app version needs
  versionBefore: number | null; // the file's version before the migration (null = not known)
  versionAfter: number | null;
  failedMigration: number | null;
  copy: CopyState | null;
  copyName: string | null;
  restore: RestoreState | null;
  restoreError: { name: string; message: string } | null;
  dataProblems: DataProblem[];  // rows breaking the new rules; empty for every other failure
};

// Thrown out of initDatabase / SQLiteProvider; the root layout catches it and
// shows the error screen.
export class StartupError extends Error {
  constructor(readonly diagnostic: StartupDiagnostic) {
    super(diagnostic.error.message);
    this.name = 'StartupError';
  }
}

function stackOf(e: unknown): string | null {
  return e instanceof Error && typeof e.stack === 'string' ? e.stack : null;
}

// Turns whatever was thrown into a StartupError. `stage` is used when the error
// does not say it itself (a MigrationFailure knows its own stage).
export function toStartupError(
  e: unknown,
  stage: StartupStage,
  versionExpected: number,
  context: StartupContext,
): StartupError {
  if (e instanceof StartupError) return e;

  if (e instanceof MigrationFailure) {
    const d = e.detail;
    return new StartupError({
      ...context,
      stage: d.stage,
      error: describeError(e.original),
      stack: stackOf(e.original),
      versionExpected,
      versionBefore: d.versionBefore,
      versionAfter: d.versionAfter,
      failedMigration: d.failedMigration,
      copy: d.copy,
      copyName: d.copyName,
      restore: d.restore,
      restoreError: d.restoreError === null ? null : describeError(d.restoreError),
      dataProblems: e.original instanceof DataRulesError ? e.original.problems : [],
    });
  }

  return new StartupError({
    ...context,
    stage,
    error: describeError(e),
    stack: stackOf(e),
    versionExpected,
    versionBefore: null,
    versionAfter: null,
    failedMigration: null,
    copy: null,
    copyName: null,
    restore: null,
    restoreError: null,
    dataProblems: [],
  });
}

export function startupCase(d: StartupDiagnostic): StartupCase {
  if (d.stage === 'copy') return 'untouched';
  if (d.stage === 'migrate') {
    if (d.restore === 'failed') return 'at-risk';
    if (d.dataProblems.length > 0) return 'bad-data';
    if (d.copy === 'not-needed') return 'untouched'; // a new, empty database
    return 'old-data-kept';
  }
  return 'unknown';
}

const STAGE_TEXT: Record<StartupStage, string> = {
  open: 'the database file could not be opened',
  copy: 'the safety copy before the update could not be made, so no migration was tried',
  migrate: 'a migration failed',
  init: 'the database opened, but the first read or write failed',
};

const COPY_TEXT: Record<CopyState, string> = {
  'not-needed': 'not needed (new, empty database)',
  saved: 'saved',
  failed: 'FAILED',
};

const RESTORE_TEXT: Record<RestoreState, string> = {
  'not-needed': 'not needed (the failed migration was rolled back, the version did not change)',
  done: 'done (the copy was put back)',
  failed: 'FAILED (the database may be between two versions; keep the safety copy)',
};

// One block per broken rule, so the owner can find and fix each row.
function dataProblemLines(problems: DataProblem[]): string[] {
  if (problems.length === 0) return [];
  const lines = [`rows that break the new rules (nothing was changed): ${problems.length} rule(s)`];
  for (const p of problems) {
    lines.push(`- ${p.table}: ${p.text} (${p.rule}), ${p.count} row(s)`);
    for (const example of p.examples) lines.push(`    ${example}`);
    if (p.count > p.examples.length) lines.push(`    ... and ${p.count - p.examples.length} more`);
  }
  return lines;
}

export function startupText(d: StartupDiagnostic): string {
  const unknown = '(unknown)';
  const lines = [
    'Herdly start-up report',
    `app: ${d.app}`,
    `platform: ${d.platform}`,
    `time: ${d.time}`,
    `stage: ${d.stage} (${STAGE_TEXT[d.stage]})`,
    `case shown to the user: ${startupCase(d)}`,
    `error: ${d.error.name}: ${d.error.message}`,
    `version the app needs: ${d.versionExpected}`,
    `database version before: ${d.versionBefore ?? unknown}`,
    `database version now: ${d.versionAfter ?? unknown}`,
    `failed migration: ${d.failedMigration ?? '(none or unknown)'}`,
    `safety copy: ${d.copy ? COPY_TEXT[d.copy] : '(not reached)'}${d.copyName ? ` as ${d.copyName}` : ''}`,
    `restore: ${d.restore ? RESTORE_TEXT[d.restore] : '(not reached)'}`,
    `restore error: ${d.restoreError ? `${d.restoreError.name}: ${d.restoreError.message}` : '(none)'}`,
    `database file: ${d.databasePath ?? unknown}`,
    `database size: ${d.databaseSize ?? unknown}`,
    ...dataProblemLines(d.dataProblems),
    `stack:\n${d.stack ?? '(none)'}`,
  ];
  return lines.join('\n');
}
