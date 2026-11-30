// Sentences for the backup screens, built from plain data (no UI), so the
// check script can test them in both languages.

import type { Backup } from '../db/backup';
import { countsOfBackup, type BackupProblem, type DataCounts } from '../db/backupImport';
import { t } from '../i18n';
import { daysBetween, toIso } from './dates';
import { formatDay } from './format';

// "46 krava, 45 dana mlijeka, 2 isplate"
export function countsText(counts: DataCounts): string {
  return t.settings.backup.counts(counts.cows, counts.milkDays, counts.payments);
}

// The day a backup was made, in the farm's local time ("12. nov").
export function backupDay(backup: Backup, today: string): string {
  return formatDay(toIso(new Date(backup.header.exportedAt)), today);
}

// The warning shown before everything is replaced: what is lost, what comes instead.
export function confirmBody(current: DataCounts, backup: Backup, today: string): string {
  return t.settings.backup.confirmBody(countsText(current), countsText(countsOfBackup(backup)), backupDay(backup, today));
}

// Why a file was refused, in a full sentence, plus "nothing was changed".
export function problemText(problem: BackupProblem, appSchemaVersion: number): string {
  const p = t.settings.backup.problems;
  let reason: string;
  switch (problem.code) {
    case 'unreadable': reason = p.unreadable; break;
    case 'check-failed': reason = p.checkFailed; break;
    case 'too-big': reason = p.tooBig; break;
    case 'not-json': reason = p.notJson; break;
    case 'not-backup': reason = p.notBackup; break;
    case 'unknown-format': reason = p.unknownFormat; break;
    case 'newer-schema': reason = p.newerSchema(problem.schemaVersion, appSchemaVersion); break;
    case 'bad-table': reason = p.badTable(t.settings.backup.tableNames[problem.table]); break;
    case 'bad-row': reason = p.badRow(t.settings.backup.tableNames[problem.table], problem.row); break;
    case 'bad-link': reason = p.badLink(t.settings.backup.tableNames[problem.table], problem.row); break;
  }
  return `${reason} ${t.settings.backup.refusedSuffix}`;
}

// Whole days since the last successful export (never negative, even if the
// phone's clock was moved back), or null when there was none.
export function daysSinceBackup(lastExportedAt: string | null, today: string): number | null {
  if (!lastExportedAt) return null;
  const then = new Date(lastExportedAt);
  if (Number.isNaN(then.getTime())) return null;
  return Math.max(0, daysBetween(toIso(then), today));
}

// "Last copy: 3 days ago" / "No copy has been made yet."
export function lastBackupText(lastExportedAt: string | null, today: string): string {
  const days = daysSinceBackup(lastExportedAt, today);
  const b = t.settings.backup;
  if (days === null) return b.lastNever;
  return days === 0 ? b.lastToday : b.lastDaysAgo(days);
}

// A backup older than this (or none) is shown in red.
export const BACKUP_STALE_DAYS = 30;
export function backupIsStale(lastExportedAt: string | null, today: string): boolean {
  const days = daysSinceBackup(lastExportedAt, today);
  return days === null || days > BACKUP_STALE_DAYS;
}
