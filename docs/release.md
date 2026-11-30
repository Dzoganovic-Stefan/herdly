# Release checklist

Things that behave differently in a real build than in Expo Go or in the Node checks. Do these on the first real APK, and again after upgrading Expo.

## Backup import must be re-tested on the first real APK

Expo Go and a standalone build do **not** share file permissions. In Expo Go the document picker copies the chosen file into Expo Go's own cache (`host.exp.exponent`), which the app's scoped `File` API may not read. In a standalone build the picker's cache is inside the app's own sandbox. So a result in one does not prove the other.

`pickBackup` (`src/lib/backupFiles.ts`) asks the picker NOT to copy the file (`copyToCacheDirectory: false`) and reads the returned `content://` URI through `expo-file-system/legacy`. Android gives the app read permission on that URI when the user picks it, so no cache folder is involved and nothing is deleted afterwards.

**History, so nobody repeats it.** With `copyToCacheDirectory: true` the file landed in Expo Go's own cache (`host.exp.exponent`) and BOTH the new `File` API (`Missing 'READ' permission`, `exists: false`) and the legacy API (`IOException: Location ... isn't readable`) refused it, although the file was valid. The import logic was never the problem.

**Import cannot be verified in Expo Go if the content:// read also fails there.** If it does, do not add more workarounds: it has to be tested on the first standalone build, where the app's sandbox is its own. Record the result of the Expo Go attempt here: (not yet recorded).

On the real APK:
1. Settings > Backup > "Save a copy of my data": share the file to yourself (message or mail).
2. Open that file from the messenger or Downloads and pick it with "Restore data from a copy". Confirm the dialog. The data must come back and the "before the restore" copy must appear.
3. Also pick a file that is not a backup (any photo or text file). It must be refused with a readable message, and "Send an error report" must appear.
4. Uninstall, reinstall the same APK (same signing key, see `docs/security-review.md` D2), restore the saved copy.

If step 2 fails, tap "Send an error report" and read `stage`, `error` and `uri scheme` in it.
