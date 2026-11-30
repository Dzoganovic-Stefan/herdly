// The phone-only part of backup: writing the file and handing it to the
// system share sheet. The app itself never goes online: the share sheet is
// Android/iOS sending the file where the user chooses (message, mail, Drive...).
// Everything that decides WHAT is in the file lives in src/db/backup.ts.

import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { backupFileName, buildBackup, serializeBackup, type BackupDb } from '../db/backup';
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

// Builds the backup, writes it to the app's cache and opens the share sheet.
// Returns the file name. Throws 'share-unavailable' when the phone cannot share files.
export async function exportBackup(db: BackupDb): Promise<string> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('share-unavailable');

  const backup = await buildBackup(db);
  const fileName = backupFileName(todayIso());

  removeOldBackupFiles();
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  file.write(serializeBackup(backup));

  // Resolves when the share sheet closes (Android may resolve earlier), so the
  // file is deleted at the next export, not here: a share target may still be reading it.
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    UTI: 'public.json',
    dialogTitle: t.settings.backup.shareTitle,
  });
  return fileName;
}
