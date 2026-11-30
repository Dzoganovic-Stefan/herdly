// The phone-only part of backup: writing the file and handing it to the
// system share sheet. The app itself never goes online: the share sheet is
// Android/iOS sending the file where the user chooses (message, mail, Drive...).
// Everything that decides WHAT is in the file lives in src/db/backup.ts.

import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { backupFileName, buildBackup, serializeBackup, type BackupDb } from '../db/backup';
import { MAX_BACKUP_BYTES, parseBackup, type ParseResult } from '../db/backupImport';
import { t } from '../i18n';
import { todayIso } from './dates';

// The file name is "herdly-<date>.json"; anything else in the cache is not ours.
const OUR_FILES = /^herdly-.*\.json$/;

// Old backup files (also copies of picked files) would otherwise stay in the
// cache with the whole herd inside. Removed before every export.
function removeOldBackupFiles(): void {
  try {
    for (const item of Paths.cache.list()) {
      if (item instanceof File && OUR_FILES.test(item.name)) item.delete();
    }
  } catch {
    // Cleaning up is a courtesy; never block a backup because of it.
  }
}

// Opens the share sheet for a file. Throws 'share-unavailable' when the phone cannot share files.
async function shareJsonFile(file: File): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('share-unavailable');
  // Resolves when the share sheet closes (Android may resolve earlier), so a
  // cache file is deleted at the next export, not here: a share target may still be reading it.
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    UTI: 'public.json',
    dialogTitle: t.settings.backup.shareTitle,
  });
}

// Builds the backup, writes it to the app's cache and opens the share sheet.
// Returns the file name. "Last backup" is recorded only after the share sheet
// opened without an error (we cannot know what the user did in it).
export async function exportBackup(db: BackupDb): Promise<string> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('share-unavailable');

  const backup = await buildBackup(db);
  const fileName = backupFileName(todayIso());

  removeOldBackupFiles();
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  file.write(serializeBackup(backup));

  await shareJsonFile(file);
  writeLastExport(backup.header.exportedAt);
  return fileName;
}

// ---- Last export ------------------------------------------------------------------
// Kept in a small file, NOT in the database: restoring an old backup replaces
// the whole database, and that must not make "last backup" jump back in time.
const STATE_FILE = 'backup-state.json';

export function readLastExport(): string | null {
  try {
    const file = new File(Paths.document, STATE_FILE);
    if (!file.exists) return null;
    const value = JSON.parse(file.textSync()).lastExportedAt;
    return typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : null;
  } catch {
    return null; // unreadable state is the same as "never"
  }
}

function writeLastExport(exportedAt: string): void {
  try {
    const file = new File(Paths.document, STATE_FILE);
    file.create({ overwrite: true });
    file.write(JSON.stringify({ lastExportedAt: exportedAt }));
  } catch {
    // The backup itself worked; only the "N days ago" line stays old.
  }
}

// ---- Safety copy before a restore ---------------------------------------------------
// A full copy of what is on the phone, written right before an import replaces
// it. It lives in the app's DOCUMENT folder (the cache can be emptied by the
// system at any time), one file at a time: a newer one replaces the older one.
const SAFETY_FILE = /^herdly-before-restore-.*\.json$/;

function safetyCopies(): File[] {
  try {
    return Paths.document.list().filter((item): item is File => item instanceof File && SAFETY_FILE.test(item.name));
  } catch {
    return [];
  }
}

// Writes the safety copy and returns its file name. Throws when it cannot be
// written: the caller must then NOT go on with the import.
export async function saveSafetyCopy(db: BackupDb): Promise<string> {
  const backup = await buildBackup(db);
  const fileName = `herdly-before-restore-${todayIso()}.json`;
  const old = safetyCopies();

  const file = new File(Paths.document, fileName);
  file.create({ overwrite: true });
  file.write(serializeBackup(backup));
  // Written and present: only now remove the older one(s).
  if (!file.exists) throw new Error('safety-copy-missing');
  for (const item of old) {
    if (item.name !== fileName) { try { item.delete(); } catch { /* keep it */ } }
  }
  return fileName;
}

// Name of the safety copy that is on the phone, or null.
export function findSafetyCopy(): string | null {
  return safetyCopies()[0]?.name ?? null;
}

// Opens the share sheet for the safety copy.
export async function shareSafetyCopy(): Promise<void> {
  const file = safetyCopies()[0];
  if (!file) throw new Error('no-safety-copy');
  await shareJsonFile(file);
}

// Lets the user pick a file and checks it. Nothing is written to the database:
// that happens only after the user confirms (restoreBackup in src/db/backupImport.ts).
// Returns null when the user closes the picker without choosing.
export async function pickBackup(): Promise<ParseResult | null> {
  // '*/*' on purpose: a file sent through a messenger often arrives with the
  // wrong type (text/plain or octet-stream). parseBackup does the real checking.
  const picked = await DocumentPicker.getDocumentAsync({ type: '*/*', multiple: false, copyToCacheDirectory: true });
  if (picked.canceled) return null;
  const asset = picked.assets[0];
  if (asset.size != null && asset.size > MAX_BACKUP_BYTES) return { ok: false, problem: { code: 'too-big' } };

  const copy = new File(asset.uri);
  try {
    return parseBackup(await copy.text());
  } catch {
    return { ok: false, problem: { code: 'unreadable' } };
  } finally {
    // The picker's copy holds the whole herd; do not leave it in the cache.
    try { copy.delete(); } catch { /* already gone */ }
  }
}
