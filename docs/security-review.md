# Security and robustness review

Date: 2026-11-29, before the first real build. Scope: dependencies, config, secrets, the SQL layer, and what happens to the data. Findings are grouped as **fix now** (done in this commit), **decide with the owner**, and **accept as-is**.

Short version: there is nothing here that endangers the farm from outside. The app has no network code, no accounts and no secrets. **The one real risk is data loss**: the whole herd, milk log and payment history live in one file on one phone, with no export. That is the first thing to fix (see "Data loss").

---

## 1. Fix now (done in this commit)

| What | Why | Change |
|---|---|---|
| Four Android permissions the app never uses | A default Expo build asks for `SYSTEM_ALERT_WINDOW` (draw over other apps), `VIBRATE`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`. The app uses none: no vibration, no files, no overlays (the database lives in the app's private folder, which needs no permission). Extra permissions scare people at install time and widen what a bug could do. | `android.blockedPermissions` in `app.json`. Checked with `expo prebuild`: the generated manifest now removes all four. |
| `.gitignore` only covered `.env*.local` | A plain `.env` or `.env.production` would have been committed. Same for Android signing keys. | Added `.env`, `.env.*`, `*.keystore`, `credentials.json`, `google-services.json`, `GoogleService-Info.plist`. (`*.jks`, `*.p12`, `*.key`, `*.pem` were already covered.) |

No app behaviour changed.

---

## 2. Decide with the owner

Ordered by importance.

### D1. Backup: build export and import (DONE 2026-11-30)
Built as proposed in "Proposed export" below, with these differences from the proposal:
- **Where**: Settings > Backup, in the release build (not behind `__DEV__`). Export is "Save a copy of my data"; import is "Restore data from a copy", set apart as "File to phone" with an outline button, away from the developer section.
- **File**: `{ "header": { app, formatVersion, schemaVersion, appVersion, exportedAt }, "tables": { ... } }`, named `herdly-<date>.json`. The header comes first.
- **No new permissions**: `expo-file-system`, `expo-sharing` and `expo-document-picker` use the system share sheet and file picker. The app does not go online; sharing is Android sending the file. (The `expo-sharing` config plugin that `expo install` added to `app.json` was removed again: it is only for *receiving* shares into the app, which we do not want.)
- **Import is validated by code, not by the database** (this is the D5 gap): header, schema version (newer refused, and anything below 5), shape of every row (exact columns, types, ranges, real dates, closed lists), uniqueness and links between tables, file size. Then one transaction. `scripts/check-backup.ts` (part of `npm run check:all`) covers a seeded round trip table by table, truncated / newer-schema / unrelated / hand-edited files with the data untouched, a write that fails halfway (rolled back), and random damage with fast-check.
- **Added afterwards (2026-11-30)**: a safety copy of the current data is written to the app's document folder right before an import replaces it (the import does not start if it cannot be written; the user is told the file name and gets a button to share it), and the Backup section shows "Last copy: N days ago" from the last successful export (stored outside the database so a restore cannot rewind it).
- **Not done** (from the proposal): the Home reminder after 30 days.
- **Old backups**: the policy for restoring backups from earlier schema versions, and what a column-adding migration needs, is in `docs/data-model.md` ("Backups from older versions"). A fixture of a real version 5 export is a tripwire in `check:backup`.
- **Privacy of the copies**: the safety copy sits in the app's private document folder and holds the whole herd, like the database itself; it is replaced by the next one.
- **Cache copies**: the exported file sits in the app's cache until the next export; the picker's copy of an imported file is deleted right after reading. Both are inside the app's private folder.
- Not tested on a real phone from here: export -> share -> uninstall -> reinstall -> import. Do that once before relying on it.

### D2. The Android app id and the signing key are permanent
`app.json` has no `android.package`. Expo invents one on the first build. Two facts matter for the data:
- A different package name is a **different app**: it starts with an empty database and the old one stays behind.
- An APK installs over the old one only if it is signed with the **same key**. With a different key Android refuses, and the only way out is to uninstall first, which **deletes the herd**.

Decision: choose the package name now (for example `com.<yourname>.herdly`) and write it in `app.json`. If builds are made with EAS, let EAS keep the keystore and download a copy of the credentials to somewhere safe (not into this repo). If you build locally, back up the `.keystore` file and its passwords outside the PC.

**Update 2026-11-30:** the package name is set to `com.dzoganovic.herdly` in `app.json` (Android and iOS). EAS holds the key; how to download a copy and what losing it means is in `docs/release.md` section 5. The development build has its own id, `com.dzoganovic.herdly.dev` (and its own key); only the key of the real id matters. Not yet done by you: the first build and the key download.

### D3. Android's own backup (`allowBackup`)
The build has `android:allowBackup="true"` (the Expo default). That means Google can back up the app's private folder (including the database) to the owner's Google account, and restore it onto a new phone. It is a free safety net, but it is **best-effort and I could not test it here**:
- it only runs if the phone has Google backup switched on, and on Wi-Fi while charging, roughly daily;
- restoring normally happens for apps installed from Google Play, **not for an APK installed by hand** (so for a family APK, assume no restore);
- the file may be copied while the app is writing.
Options: (a) keep it as an extra, never rely on it (recommended); (b) set it to `false` so the data never leaves the phone (more private, no safety net at all).

### D4. Should the release build be unable to reach the internet?
The manifest still requests `INTERNET`. The code makes no network calls (checked: no `fetch`, `XMLHttpRequest`, `WebSocket`, no `http(s)://` in `src/`; fonts are bundled; Expo updates are off). Removing the permission would make "works offline, nothing leaves the phone" true by construction, but it would also break development builds and the planned later sync. Recommendation: leave it until a decision on sync is made; revisit then.

**Update 2026-11-30:** decided as recommended, in a different form: INTERNET is removed in the `preview` and `production` EAS profiles only and kept in `development` (Metro needs it). What was checked and how to verify the built file: `docs/release.md` sections 2 and 6.

### D5. The database does not enforce everything the forms enforce: DONE (2026-12-01, migration 6)
Checked by writing bad rows straight into a fresh database (probe run, 2026-11-29). The CHECK constraints and foreign keys that exist all hold; the gaps are things only the forms guard:

| Table / column | Database accepts | Reachable from the UI? |
|---|---|---|
| `cows.calving_count` | negative numbers | No (digits only) |
| `cows.birth_date`, all `date` columns | any text, e.g. `garbage` | No (dates come from `parseDate` and steppers) |
| `cows.ear_tag` | 0 and negative | No (`parseEarTag`) |
| `cows.mother_ear_tag` | a tag that does not exist, or her own tag | Non-existent: **yes, by design** (the mother may have left or never been added). Own tag: blocked in the edit form only |
| `milk_entries.litres` | negative numbers, and text such as `lots` (SQLite stores it) | No (0-9999 whole litres) |
| `settings.price_per_litre_eur`, `payment_period_days` | -3, 0 | No (`parsePrice`, `parsePeriodDays`) |

Everything that is a closed list is enforced by the database: breed, status, method, left reason, language, one settings row, one milk entry per day, unique ear tags (also against animals that left), payment amount above 0, and foreign keys from every event table to `cows` and from payments to periods.

Adding the missing CHECKs needs a migration that rebuilds tables (SQLite cannot add a CHECK to an existing column). It is doable but touches every table holding real data, so I did not do it blind. Recommendation: do it together with the import (D1), because an import is the one write path that bypasses the forms, and the safest import is "insert inside the same constraints".

**Update 2026-11-30:** the import (D1) now validates every one of the gaps in this table itself (negative or text litres, bad dates, ear tag 0, price and period out of range, own-mother), so a backup file cannot bring bad values in. The database itself still does not enforce them for other write paths; the CHECK migration is still open.

**Update 2026-12-01:** migration 6 adds the CHECKs. Every gap in the table above is now a named CHECK in the database, except `payment_period_days` (still only the forms and the import guard it, 1 to 31). One decision differs from the table: `litres` may be **0**, because a day the dairy did not collect is a real logged day (`docs/screens.md`); only negatives and non-numbers are refused. The tables are rebuilt with foreign keys off, in one transaction, with `PRAGMA foreign_key_check` before the commit, because a rebuild with foreign keys on would cascade-delete every event and payment. Old rows that break a rule are reported by name and row before anything starts (nothing is changed). The import's rules are at least as strict as the CHECKs and a test fails if they are not. Details: `docs/data-model.md` ("Rules the database enforces"). Not covered by the Node tests: the same rebuild on expo-sqlite's SQLite build, see `docs/release.md`, item 9.

### D6. A failed update has no safety copy and no error screen: DONE (2026-12-01)
Each migration runs in a transaction, so a failing one rolls back. But with two migrations waiting, the first can be committed and the second can fail, which leaves the database between two versions; and if the start-up threw, the app stayed on a blank splash screen with no explanation.

Built: before any migration runs (and only when one is waiting and the database has data) the database is copied to `herdly-before-v<N>.db`; a failed migration is followed by a restore of that copy and a check that the version is back at N; the newest copy is kept after a success (one generation back); a failed copy stops the update before it starts. If the database cannot be opened or updated, the root layout shows a plain-language screen (four cases) with two buttons that send the error report (stack trace included) and the database file through the share sheet. Details: `docs/data-model.md` ("Start-up safety net"). Tested by `npm run check:migration-safety`; the phone-only part (backup function, files, share sheet) needs the manual test in `docs/release.md`, item 8.

Not covered: a database that is corrupt at the file level (the copy would be of a corrupt file; there is no integrity check at start-up), and the copy is lost with the app if it is uninstalled.

### D7. Foreign keys depend on one line being run at start-up
`PRAGMA foreign_keys = ON` is executed in `migrate()` at every start, on the one connection the app uses. SQLite does not keep this setting in the file. It is correct today; it would silently stop protecting if a second connection were ever opened. Worth a note in the code rather than a change. (Not touched.)

---

## 3. Accept as-is

- **`npm audit`: 5 moderate findings, none that matters here.**
  - `minimatch` (regular-expression slow-down on a crafted pattern) comes in through `expo` -> `@expo/fingerprint`. That is build tooling that runs on the PC; it is not in the app that goes onto the phone, and nobody can feed it a pattern.
  - `uuid` (missing bounds check when a buffer is supplied) comes in through `@expo/ngrok`, a dev-only tunnel (it is in `devDependencies`) used for `expo start --tunnel`. Also never shipped.
  - The suggested `npm audit fix --force` would install Expo 52, i.e. a **downgrade by six versions**: do not run it. There is no fix for `uuid` upstream. Re-run `npm audit` after each Expo upgrade.
- **`npx expo-doctor`: 20/20 checks passed.** Nothing to do.
- **`.npmrc` has `legacy-peer-deps=true`.** This hides peer-dependency warnings during install. Noise, but it also hides a real conflict if one appears; keep an eye on it when upgrading Expo.
- **No secrets anywhere.** No `.env`, key, token or password in the tree or in the git history (searched all commits for private-key headers, `api_key=`, `secret=`, AWS and GitHub token patterns: none).
- **SQL: every value that comes from a user or from data is a bound parameter** (`?`). Template literals inside SQL exist in four places, all constants only, none reachable from the UI:
  - `migrate.ts`: `PRAGMA user_version = ${version + 1}`: a number computed from the migration list (PRAGMA cannot take parameters).
  - `seed.ts`: `DELETE FROM ${table}`: the table name comes from the fixed list `ALL_TABLES_CHILDREN_FIRST`.
  - `seed.ts`: `VALUES (${cowId}, ...)`: `cowId` is the constant string `(SELECT id FROM cows WHERE ear_tag = ?)`; the actual ear tag is still bound as a parameter.
  - `milkQueries.ts`, `settingsQueries.ts`: multi-line statements with `?` only.
  Both seed paths and "Start empty" are developer tools: the buttons exist only when `__DEV__` is true, and the seed only runs in development builds, so a release build cannot wipe data from the UI.
- **Nothing in the app deletes a cow.** "Remove from herd" archives (`left_on`, `left_reason`); deleting a payment asks for confirmation. Accidental data loss through the UI is limited to the second.
- **Text fields of 10,000 characters and emoji** are stored and read back unchanged (property tests). They are only ever displayed, never used in a query.
- **`mother_ear_tag` has no foreign key on purpose**: the calf must keep "Mother #1011" after she has left, and ear tags are never reused.

---

## 4. Data loss (the main risk)

Where the data is: one SQLite file, `herdly.db`, in the app's private storage on the phone (`<app files>/SQLite/herdly.db`). There is no copy anywhere else: no export, no sync, no account.

| Event | What happens to the data | Notes |
|---|---|---|
| App updated normally | Kept | Same package name and same signing key required (see D2). |
| App uninstalled | **Lost** | Android deletes the private folder. A Google backup could restore it on reinstall, but not for a hand-installed APK (D3). |
| "Clear storage / clear data" in Android settings | **Lost** | Same as uninstall. Easy to do by mistake when a phone is slow. |
| Phone lost, stolen or broken | **Lost** | Unless Google backup had run and the app came from Google Play. |
| Phone replaced | **Lost** | Nothing is carried over by itself. Phone-to-phone transfer at setup may include it, not guaranteed for a hand-installed app. |
| Restore to a new device by Android | **Unreliable** | Allowed by the manifest (`allowBackup`), but untested; I would not promise it to the family. |
| Update signed with a different key | **Lost** | Android forces an uninstall first (D2). |
| Phone storage full / SQLite file corrupted | **Lost or partly lost** | No second copy, no integrity check at start. |
| A future migration fails | Kept: rolled back, or the pre-migration copy is put back; the error screen explains and lets the family send the report and the file | Built (D6). The copy is inside the app and is lost on uninstall. |

Who is hurt: a family that keeps the breeding history, withdrawal dates and the dairy's payments only in this app. Calving dates and payment history cannot be reconstructed from memory.

Conclusion: today a single mistake (or a lost phone) deletes everything, and there is nothing the family could do about it. This needs a way out of the phone before the first real use.

---

## 5. Proposed export and import (not built; plan and cost)

### What the user sees
Settings gets a section **Backup**:
- **Export data**: builds one file, `herdly-backup-2026-11-29.json`, and opens Android's share sheet (WhatsApp to oneself, email, Google Drive, Viber, a USB cable). The screen shows "Last backup: 12 Nov" or "Never".
- **Restore from backup**: pick a file, see "This backup has 46 cows, 412 milk days, 18 payments. It will REPLACE everything on this phone. Continue?", confirm, done.
- A line on Home when the last export is older than 30 days (or never): "Back up your data" linking to Settings. This is what makes it work in practice, because nothing can be uploaded automatically while the app is offline by design.

### The file
One JSON file, plain text the owner can open and read:
```
{ "app": "herdly", "format": 1, "schemaVersion": 5, "exportedAt": "...",
  "tables": { "settings": [...], "cows": [...], "breeding_events": [...], "calvings": [...],
              "heat_events": [...], "treatments": [...], "milk_entries": [...],
              "milk_periods": [...], "payments_received": [...] } }
```
All rows of all tables, exactly as stored (so archived animals and their history come too), with ids kept so the links between rows survive. About 1 MB for 5000 cows and 10 years of milk; a real farm is a few hundred KB.

### Import rules (the part that needs care)
1. Refuse anything that is not `app: herdly`, or has a `format` or `schemaVersion` newer than the app knows. An older `schemaVersion` is accepted and upgraded in code by the same migration steps.
2. Check types and sizes of every row before touching the database (a list of known columns, numbers are numbers, dates match `YYYY-MM-DD`, counts are not negative, text at most a sane length).
3. In **one transaction**: write an automatic safety export of the current data to the app's cache, delete all rows (same order as "Start empty"), insert the rows with foreign keys on. Any failure rolls the whole thing back and the phone keeps what it had. The tables' CHECK constraints and foreign keys are the last line of defence.
4. After success, reload every screen.
5. Replace-all only (no merge). Merging two herds is a different, much harder feature and not what a restore needs.

### Cost
| Item | Estimate |
|---|---|
| New packages | `expo-file-system`, `expo-sharing`, `expo-document-picker`: all first-party Expo, part of Expo Go (no custom build needed for testing), **no new Android permissions** (the picker and share sheet use Android's own system dialogs) |
| Code | about 300 lines: `src/db/backup.ts` (export, validate, import), a Settings section, a Home reminder, one setting for "last backup" |
| Strings | about 15, in `me.ts` and `en.ts` |
| Tests | `scripts/check-backup.ts`: seed the sample herd, export, wipe, import, assert every table is identical; also damaged files, a file from a newer app, a file with an unknown breed, a half-written file, and "failed import leaves the old data untouched". Fuzz the importer with `fast-check` like the other lib code |
| Work | one working day including tests, plus a half day to try it on the real phone (export, uninstall, reinstall, import) |
| Running cost | none (no server, no account, nothing leaves the phone unless the user shares the file) |
| Risk | Low for the app (it only reads, until the user confirms a restore). The risk to manage is the restore path, hence the safety export and the transaction |

**Cheaper alternative, not recommended:** share the raw `herdly.db` file (`expo-sqlite` can serialise the database). About 60 lines, but the import would accept a file nobody has checked (wrong version, damaged, or containing objects the app never creates), and the owner cannot open it in a text editor to see what is in it. The JSON route costs a few hours more and is the one I would trust to restore a farm.

**Later, if wanted (not part of the proposal):** a CSV of milk and payments for the accountant; optional encryption with a password; syncing to a cloud account once there is an account system.

### Order I would do things in
1. D2 (package name, keystore) before any APK is handed out.
2. D1 (export/import) before the family enters real data.
3. D5 + D6 together with the import work (D6 done 2026-12-01).
4. D3/D4 once the above exist, so the decision is made with a real backup in place.
