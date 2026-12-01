// The phone-only part of backup: writing the file and handing it to the
// system share sheet. The app itself never goes online: the share sheet is
// Android/iOS sending the file where the user chooses (message, mail, Drive...).
// Everything that decides WHAT is in the file lives in src/db/backup.ts.

import * as DocumentPicker from 'expo-document-picker';
import { File, FileMode, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import appConfig from '../../app.json';
import { APP_SCHEMA_VERSION, backupFileName, buildBackup, serializeBackup, type BackupDb } from '../db/backup';
import { MAX_BACKUP_BYTES, parseBackup, type ParseResult } from '../db/backupImport';
import { t } from '../i18n';
import { describeError, diagnosticText, type PickDiagnostic } from './backupDiagnostic';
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
// Also used by the start-up error screen (src/lib/startupFiles.ts) to send the database file.
export async function shareFile(file: File, mimeType: string, uti: string, dialogTitle: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('share-unavailable');
  // Resolves when the share sheet closes (Android may resolve earlier), so a
  // cache file is deleted at the next export, not here: a share target may still be reading it.
  await Sharing.shareAsync(file.uri, { mimeType, UTI: uti, dialogTitle });
}

function shareJsonFile(file: File): Promise<void> {
  return shareFile(file, 'application/json', 'public.json', t.settings.backup.shareTitle);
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

// What pickBackup returns: the answer, and the report about how it came about.
export type PickOutcome = { result: ParseResult; diagnostic: PickDiagnostic };

// Reads a picked file (a content:// URI) as text with the NEW File API.
// 1st try: file.text(). If that fails, 2nd try: open the file explicitly
// READ-ONLY and read through the handle. For content:// URIs ReadOnly is the
// default and ReadWrite is not supported, so we ask for it by name.
// `notes` says which API did the reading (or how each attempt ended); it goes
// into the error report. Throws only when both attempts failed.
async function readPickedFile(file: File, notes: string[]): Promise<string> {
  let firstError: unknown;
  try {
    const text = await file.text();
    notes.push('File.text(): ok');
    return text;
  } catch (e) {
    firstError = e;
    const d = describeError(e);
    notes.push(`File.text(): failed (${d.name}: ${d.message})`);
  }

  if (typeof TextDecoder === 'undefined') {
    notes.push('File.open(ReadOnly): not tried (no TextDecoder in this runtime)');
    throw firstError;
  }
  let handle: ReturnType<File['open']> | null = null;
  try {
    handle = file.open(FileMode.ReadOnly);
    // Read in pieces and stop one byte past the limit, so a huge file cannot fill the memory.
    const pieces: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const piece = await handle.readBytes(64 * 1024);
      if (piece.length === 0) break;
      pieces.push(piece);
      total += piece.length;
      if (total > MAX_BACKUP_BYTES) throw new Error('file is larger than the allowed size');
    }
    const bytes = new Uint8Array(total);
    let at = 0;
    for (const piece of pieces) { bytes.set(piece, at); at += piece.length; }
    notes.push('File.open(ReadOnly) + readBytes: ok');
    return new TextDecoder('utf-8').decode(bytes);
  } catch (e) {
    const d = describeError(e);
    notes.push(`File.open(ReadOnly) + readBytes: failed (${d.name}: ${d.message})`);
    throw e;
  } finally {
    // Closes OUR handle only. The file itself belongs to the user and is never deleted.
    try { handle?.close(); } catch { /* already closed */ }
  }
}

// Lets the user pick a file and checks it. Nothing is written to the database:
// that happens only after the user confirms (restoreBackup in src/db/backupImport.ts).
// Returns null when the user closes the picker without choosing.
//
// HOW THE PICKED FILE IS READ (do not "simplify" this; each part was needed):
// - copyToCacheDirectory is FALSE. When the user picks a document, Android gives
//   this process read permission on the content:// URI. Copying into the cache
//   throws that grant away and leaves a plain file in a folder that Expo Go
//   (host.exp.exponent) does not let us read, in the new AND the legacy file API.
// - The read uses the NEW File API, which keeps content:// URIs. The LEGACY file
//   API does not accept them ("Unsupported scheme for location"), so it is not used.
// - Nothing is copied, so nothing is deleted: the URI is the user's own document.
// Import must be re-tested on every first real build (docs/release.md).
//
// Two separate steps, so a failure says which one it was:
//   1. READ  the picked file into text   -> failure = 'unreadable'
//   2. PARSE the text with parseBackup   -> a crash = 'check-failed'
// (parseBackup is meant never to throw; if it does, that is its own bug.)
// The caught error is kept, logged and put in the report, never thrown away.
export async function pickBackup(): Promise<PickOutcome | null> {
  // '*/*' on purpose: a file sent through a messenger often arrives with the
  // wrong type (text/plain or octet-stream). parseBackup does the real checking.
  const picked = await DocumentPicker.getDocumentAsync({ type: '*/*', multiple: false, copyToCacheDirectory: false });
  if (picked.canceled) return null;
  const asset = picked.assets[0];

  const diagnostic: PickDiagnostic = {
    stage: 'read',
    error: null,
    problem: null,
    app: `${appConfig.expo.version}, schema ${APP_SCHEMA_VERSION}`,
    platform: `${Platform.OS} ${Platform.Version}`,
    asset: { name: asset.name, uri: asset.uri, mimeType: asset.mimeType ?? null, size: asset.size ?? null },
    copy: { exists: null, size: null },
    reader: [],
    textType: null,
    charsRead: null,
    preview: null,
    firstCharCodes: [],
  };
  const finish = (result: ParseResult): PickOutcome => {
    diagnostic.problem = result.ok ? null : result.problem.code;
    if (!result.ok) console.warn(`[backup import] refused (${diagnostic.problem})\n${diagnosticText(diagnostic)}`);
    return { result, diagnostic };
  };

  if (asset.size != null && asset.size > MAX_BACKUP_BYTES) {
    diagnostic.stage = 'done';
    return finish({ ok: false, problem: { code: 'too-big' } });
  }

  // No cleanup anywhere below: asset.uri is the user's own document, not a copy of ours.
  const file = new File(asset.uri);
  // What the app sees of the file. Only for the report; must never break the import.
  try { diagnostic.copy = { exists: file.exists, size: file.size ?? null }; } catch { /* report only */ }

  // Step 1: read.
  let text: unknown;
  try {
    text = await readPickedFile(file, diagnostic.reader);
  } catch (e) {
    diagnostic.error = describeError(e);
    return finish({ ok: false, problem: { code: 'unreadable' } });
  }
  diagnostic.textType = text === null ? 'null' : typeof text;
  if (typeof text !== 'string') {
    diagnostic.error = { name: 'NotText', message: `the reader returned ${diagnostic.textType}, not a string` };
    return finish({ ok: false, problem: { code: 'unreadable' } });
  }
  diagnostic.charsRead = text.length;
  diagnostic.preview = text.slice(0, 100);
  diagnostic.firstCharCodes = [0, 1, 2].filter((i) => i < text.length).map((i) => text.charCodeAt(i));

  // Step 2: parse and check.
  diagnostic.stage = 'parse';
  let result: ParseResult;
  try {
    result = parseBackup(text);
  } catch (e) {
    diagnostic.error = describeError(e);
    return finish({ ok: false, problem: { code: 'check-failed' } });
  }
  diagnostic.stage = 'done';
  return finish(result);
}
