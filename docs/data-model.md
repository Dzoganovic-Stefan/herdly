# Data model

All data lives in a local SQLite database on the phone. Dates are stored as ISO strings (YYYY-MM-DD). Table and column names are English, and so are the stored values (`'Simmental'`, `'milking'`, `'ai'`); the app translates them only for display.

## Tables

- `settings` (single row, `id` = 1): `farm_name`, `dairy_name`, `price_per_litre_eur` (sample 0.42), `payment_period_days` (15), `language` (`'me'` Montenegrin, the default, or `'en'`). The row always exists: migration 2 inserts defaults on a fresh install (migration 3 adds `language` and renames the default names to "Moja farma" / "Moja mljekara"), the sample seed overwrites the four values with sample names, and "Start empty" restores the defaults. Neither touches `language`. Edited on the Settings tab.
- `cows`
  - `ear_tag` (integer, unique, shown as `#1042`)
  - `breed` ("Simmental" or "Holstein")
  - `birth_date`
  - `mother_ear_tag` (nullable; kept for life for animals born on the farm, not only while young)
  - `status`: `milking`, `dry` or `young`
  - `group_name` (nullable, for "which herd is this cow in", not shown in v4 yet)
  - `calving_count`
  - `left_on` (date, nullable) and `left_reason` (`sold`, `died` or `other`, nullable): set by "Remove from herd". Both null = in the herd. A cow is never deleted: the row, its events and the calves' `mother_ear_tag` stay. Added in migration 5.
  - `ear_tag` is unique across ALL rows, including animals that have left: ear tags are not reused on a real farm. Changing an ear tag also moves `mother_ear_tag` of her calves to the new tag (one transaction).
- `breeding_events`: `cow_id`, `date`, `method` (`ai` or `bull`), `expected_calving_date` (= date + 283 days), `confirmed_pregnant` (boolean)
- `calvings`: `cow_id`, `date`
- `heat_events`: `cow_id`, `date`
- `treatments`: `cow_id`, `date`, `reason`, `withdrawal_ends_on` (nullable)
- `milk_entries`: `date` (unique, one row per day), `litres` (whole tank, 0 or more: 0 = the dairy did not collect, which is a logged day)
- `milk_periods` (what the dairy owes): one row per finished period with milk entries. `period_start` (unique), `period_end`, `litres`, `price_per_litre_eur` (the price AT THAT TIME) and `amount_due_eur` (= litres x price, rounded to cents). The row is saved the first time the period is seen after it ended (when the Milk screen or Home loads, and just before a new price is saved in Settings), so changing the price later never changes old periods.
- `payments_received` (money that actually arrived): `period_start` (links to `milk_periods`), `paid_on`, `amount_eur` (> 0). A period can have several rows (part payments). Rows can be edited and removed.

## Rules the database enforces (migration 6)

Until migration 6 only the forms and the backup import checked these; a bad value written any other way went straight into a table. Now every rule is a named `CHECK` (the name appears in SQLite's message). The list lives in one place, `RULES_V6` in `src/db/schema.ts`, and drives the CHECKs, the pre-check and the tests.

- **Litres**: `milk_entries.litres` and `milk_periods.litres` are whole numbers, **0 or more**. 0 is allowed on purpose: a day the dairy did not collect is a logged day (it counts in "X of 15 days", pulls the average down and is used by the forecast), different from a day nobody wrote down. Negative numbers and text such as `lots` are refused.
- **Counts and tags**: `cows.calving_count` is a whole number, 0 or more. `cows.ear_tag` is a whole number above 0, and so is `mother_ear_tag` when it is set.
- **Money**: `settings.price_per_litre_eur` and `milk_periods.price_per_litre_eur` are above 0. `payments_received.amount_eur` is above 0. `milk_periods.amount_due_eur` is 0 or more (a tiny amount can round to 0.00).
- **Dates**: every date column (`birth_date`, `left_on`, all event dates, `expected_calving_date`, `withdrawal_ends_on`, `milk_entries.date`, both ends of a period, `paid_on`, and the `period_start` of a payment) is a real day written `YYYY-MM-DD`. The nullable ones may also be empty. `2026-02-30`, `2026-2-3` and `garbage` are refused.
- **Left**: `left_on` and `left_reason` are both set or both empty.
- The numeric rules also check the type (`typeof`), because SQLite lets text into a number column and `'lots' > 0` is true. The date rules compare with `IS`, not `=`: a CHECK that comes out NULL passes, and `date('2026-2-3')` is NULL.
- **Not covered:** `settings.payment_period_days` (the forms and the import check 1 to 31; the database does not).

**How migration 6 runs.** SQLite cannot add a CHECK to an existing table, so all nine tables are rebuilt (new table, copy with the same ids, drop, rename), and the five indexes are created again. The children of `cows` and `milk_periods` have `ON DELETE CASCADE`, so dropping a parent with foreign keys on would delete every breeding event, calving, heat event, treatment and payment. `migrate()` therefore follows SQLite's documented procedure for every migration: `PRAGMA foreign_keys = OFF` before the transaction starts (the pragma does nothing inside one), the whole migration in one transaction, `PRAGMA foreign_key_check` before the commit (any broken link rolls everything back), and foreign keys back ON afterwards, also after a failure. The `AUTOINCREMENT` counters are carried over, so an id that was used is never handed out again.

**Old data is checked first.** Right before migration 6 starts, `src/db/precheck.ts` runs every rule as a query on the existing rows. If any row breaks a rule, the migration does not start and nothing is changed or deleted (a wrong date or a negative price cannot be guessed back). The start-up error screen shows a fifth case ("the update did not start because some saved entries do not follow the new rules, nothing was changed") and the error report lists each rule, how many rows break it and the first five rows, named by ear tag, date or period (`row 12: ear_tag=1001, birth_date='2020-02-30'`). After the entries are fixed, the next start goes through. There is no in-app repair yet: the family would need to send the report to the developer. The forms never produce such rows, so this is for a database that was changed some other way.

## Derived values (do not store)

- Period account, from `milk_periods` + `payments_received`: paid = sum of the received payments; remaining = due - paid (never below 0); surplus = paid - due when positive. State: **unpaid** (paid is 0), **partial** (0 < paid < due), **paid in full** (paid >= due; an overpayment counts as settled and the surplus is shown as a note). Compared in whole cents so rounding never decides the state.
- Pregnant: a breeding event with `confirmed_pregnant` and no calving after it. Recording a calving (`addCalving`) inserts the `calvings` row, adds 1 to `calving_count` and sets `status` to `milking`, all in one transaction.
- In the herd: `left_on` is null. Lists, filter counts, Home tiles and the attention list use only these. Animals that have left appear only under the Cows filter "Left".
- Offspring: the animals whose `mother_ear_tag` equals this cow's ear tag (computed in memory from the loaded herd, not stored).
- Days to calving: `expected_calving_date` minus today.
- In withdrawal: any treatment with `withdrawal_ends_on` greater than or equal to today.
- Heat expected today: a heat event dated today (the mockup shows it as a reminder; a later version can predict it from the 21-day cycle).
- Age: from `birth_date`. Young animals show months ("5 months"), adult cows show years ("4 years").
- Current period: 1-15 or 16-end of month. Days to payday = period end date minus today. Litres so far = sum of `milk_entries` in the period. Money so far = litres x price per litre.
- Herd counts on Home and Cows are always computed from `cows`, never hard-coded.

## Seed data (sample herd for development)

Create 46 cows with ear tags 1001 to 1046, about 35 milking, 7 dry, 4 young, 21 pregnant, mixed Simmental and Holstein, with sensible birth dates, mothers for young animals, and a mix of AI and bull services. Three special cows must exist because the mockups show them:

- `#1042`: pregnant by bull, calving in 4 days
- `#1017`: treated for mastitis on 6 Nov, milk withdrawal until 11 Nov
- `#1028`: not pregnant, heat expected today

Milk entries for 1 to 8 Nov: 372, 380, 368, 391, 385, 379, 374, 383 litres (total 3,032 L, about EUR 1,273 at 0.42). Today (9 Nov) is not logged.

Past periods (each at EUR 0.42, due in full and received in one payment): 16-31 Oct, 6,021 L, EUR 2,528.82, paid 2 Nov; 1-15 Oct, 5,610 L, EUR 2,356.20, paid 17 Oct.

Migration 4 replaced the old `payments` table (one row per period, "paid" just because a row existed): each old row became one `milk_periods` row (due = the old amount, price = amount / litres) plus one `payments_received` row (the old amount and `paid_on`).

The seed script must be easy to delete once the family enters real data ("Reset sample data" and "Start empty" are in the Developer section of the Settings tab, shown in development builds only).

## Start-up safety net (migration copy and error screen)

Code: `src/db/safeMigrate.ts` (the decisions), `src/db/init.ts` (the start-up steps), `src/lib/startupFiles.ts` (the files on the phone), `src/lib/startupDiagnostic.ts` (the report text) and `src/components/StartupErrorScreen.tsx`.

- **When a copy is taken:** only when the database has data (`user_version` 1 or more) AND at least one migration is waiting. A start with nothing to migrate takes no copy (it would overwrite the last useful one). A brand-new database (version 0) has nothing to protect and gets none.
- **What the copy is:** a second database file next to `herdly.db`, `herdly-before-v<N>.db`, where N is the version the database was at. It is made with SQLite's backup function (a consistent snapshot of the open database) and checked (its `user_version` must be N). It lives in the app's SQLite folder, so it is as safe as the database itself, and no safer: uninstalling the app deletes both.
- **If the copy cannot be made** (for example the phone is full), no migration is tried: the data stays exactly as it was and the error screen is shown.
- **If a migration fails:** each migration is its own transaction, so SQLite rolls the failing one back. When the version is unchanged, nothing else is needed. When it moved (two migrations were waiting, the first was committed, the second failed), the copy is put back, and the version is read again to prove it is N. Then the error screen is shown. The next start tries again (the same failure shows the same screen).
- **If the restore fails too:** the good copy is NOT overwritten at the next start, because the half-migrated database is copied under its own version number (`herdly-before-v<N+1>.db`). The error screen then tells the family not to delete the app, and to send the data file.
- **After a success:** the copy stays and the copies of other versions are deleted: one generation back.
- **The error screen:** shown instead of the app when the database cannot be opened or updated. It says in plain words which of five situations it is (old data kept, update never started, old data NOT recovered, unknown, and: the update did not start because saved entries break the new rules, see "Rules the database enforces") and has two buttons: the error report as text (the same text share the backup import report uses) and the database file (the same share sheet the backup uses). The report has the stack trace and, for the rules case, the rows that break them; the screen has neither. Report format: `startupText()`, same "name: value" lines as the import report, in English.
- **Not restorable by the app yet:** the copy is only a safety net for the developer and for a future "restore" button. Nothing in the app reads `herdly-before-v<N>.db` back after a restart except the failed-migration path above.
- **Tested by:** `npm run check:migration-safety` (deliberately failing migrations against the seeded herd; Node only, so the phone's own copy/restore through expo-sqlite is tested by hand, see `docs/release.md`).

## Backup file

Settings > Backup writes the whole database as one JSON file, `herdly-2026-11-30.json` (the date is the farm's local day). Code: `src/db/backup.ts` (what is in the file) and `src/lib/backupFiles.ts` (writing it and the share sheet).

```
{ "header": { "app": "herdly", "formatVersion": 1, "schemaVersion": 6,
              "appVersion": "1.0.0", "exportedAt": "2026-11-30T18:04:11.000Z" },
  "tables": { "settings": [...], "cows": [...], "milk_periods": [...], "breeding_events": [...],
              "calvings": [...], "heat_events": [...], "treatments": [...],
              "milk_entries": [...], "payments_received": [...] } }
```

- `formatVersion` is the layout of this JSON; `schemaVersion` is `PRAGMA user_version` of the database it came from (6 today); `appVersion` is the version in `app.json`.
- Every table is written with every column, rows ordered by id (`milk_periods` by `period_start`), ids kept so the links between rows survive. Animals that have left are included.
- `BACKUP_TABLES` in `src/db/backup.ts` lists the columns and the rules for each. **When a migration adds or changes a column or a CHECK, update that list too**; `npm run check:backup` compares the columns with the real database and, for every rule of `RULES_V6`, proves that the import refuses what the database refuses (and accepts what it accepts, 0 litres included).

### Import

Settings > Backup > "Restore data from a copy" **replaces everything**; there is no merge (two herds have no obvious right answer, and merging would quietly corrupt data). Code: `src/db/backupImport.ts`.

1. **Header**: must exist, `app` must be `herdly`, `formatVersion` must be 1, `schemaVersion` must be a whole number from 5 (the first version with all nine tables) up to this app's version. A **newer** schema version is refused: a backup from a future app cannot be trusted. An older one is accepted.
2. **Shape**: every table must be present and a list; `settings` has exactly one row; every row is an object with exactly the listed columns (a missing or extra column is refused) and each value passes the rules in `BACKUP_TABLES` (whole numbers in range, e.g. litres 0-9999; prices above 0; real calendar dates between 1900 and 2100; closed lists such as breed, status, method, language; text length in characters, names not empty). The database's CHECKs (migration 6) are a second line, not the first: a bad value is refused here with a readable message, never as a raw SQLite error. The import may be stricter than the database (ranges, 1900 to 2100), never looser; `npm run check:backup` tries every column of every table with awkward values and fails if the import accepts something the database refuses.
3. **Links**: ids, ear tags, milk days and period starts are unique; every breeding, calving, heat and treatment row points at a cow in the file; every payment points at a period in the file; no cow is her own mother; `left_on` and `left_reason` are both set or both empty; a period does not end before it starts.
4. **Safety copy first**: right before the write the app saves a full backup of what is on the phone now to `herdly-before-restore-<date>.json` in the app's document folder (not the cache, which the system may empty). If that copy cannot be written, the import does not start. Only the newest one is kept. It is a normal backup file and can be restored or shared like any other. It is lost if the app is uninstalled, so the screen tells the user to send it somewhere if they may need it.
5. **Write**: one transaction. All tables are emptied (children first, `settings` last), the auto-increment counters are reset, and every row is inserted with its original id. If anything fails, SQLite rolls back and the old data is untouched.
6. Files over 20 MB or 200,000 rows in one table are refused without being checked.

(Older backups: see the next section.)

### Last copy date

"Last copy: 3 days ago" on the Backup section comes from the last export whose share sheet opened without an error (we cannot know what the user then did with it). It is kept in `backup-state.json` in the app's document folder, **not in the database**: a restore replaces the whole database, and restoring an old backup must not make "last copy" jump back in time. Red when there was none or it is more than 30 days old. The safety copy before a restore does not count as a backup.

### Backups from older versions (policy)

What happens today: a backup is accepted when its `schemaVersion` is from 5 up to this app's version, and its rows are checked against the CURRENT `BACKUP_TABLES` and inserted as they are. That is correct only while no migration has changed the columns:

- A migration that only adds constraints (migration 6) keeps every column. Version 5 files still restore (`scripts/fixtures/backup-v5.json` is restored, and also run through migration 6 itself, in `check:backup` and `check:migration-safety`). The one danger: the import's own rules must be **at least as strict as the new CHECKs**. If a file holds a value the database refuses, the insert fails inside the transaction, everything rolls back, and the user only sees "Restoring failed" (after the safety copy was taken). So every new CHECK must also go into `BACKUP_TABLES`, and a test fails if it does not. Migration 6 needed exactly one change there: the price of a `milk_periods` row must be above 0, where the import used to accept 0. A v5 file with such a price is now refused with a readable message; the database would have refused it anyway.
- A migration that **adds, renames or drops a column** breaks every older backup: the exact-columns check refuses it, with a misleading "wrong entry in row 1". Old backups are exactly what a family uses after a disaster, so this must never happen silently.

**Policy**
1. Every backup from `MIN_SCHEMA_VERSION` (5) up to the current version stays restorable. `MIN_SCHEMA_VERSION` is never raised as a side effect of a migration. Dropping support for old backups is the owner's decision, made on purpose and written in the release notes.
2. A backup from a NEWER schema version is always refused (unchanged).
3. The mechanism is an **upgrade step per migration**, applied to the parsed JSON before the normal checks: step N turns the tables of a version N-1 file into the shape of version N (same default, same rename, same calculation as the SQL migration), steps run in order from the file's version to the current one, and then the unchanged strict validation runs on the upgraded rows. So an upgraded file gets no looser treatment than a current one, and a restored file always ends up in the current shape.
4. The commit that adds a migration must also: update `BACKUP_TABLES` (columns and every new constraint), add its upgrade step (an empty step with a comment for constraint-only migrations, so the decision is visible; the mechanism is not built yet, so migration 6, which keeps every column, has none), and update the checks below.
5. Tripwires (`npm run check:backup`): the column list is compared with the real database; `scripts/fixtures/backup-v5.json` (a real version 5 export, never regenerated) must still be accepted and restored. The day a column is added, the fixture check fails, which is the reminder. When a version has an upgrade step, its fixture check compares the upgraded rows with what the real migrations produce (see "What it takes to build the upgrade" below).

**What it takes to build the upgrade (not built yet, there is nothing to upgrade)**
- In `parseBackup`: after the header check, if `schemaVersion < appSchemaVersion`, run `BACKUP_UPGRADES[v+1] ... BACKUP_UPGRADES[app]` on a copy of `data.tables`, set the returned header's `schemaVersion` to the current one, then validate as now. About 30 lines.
- Per column-changing migration: one pure function, usually 5 to 15 lines (add the column with its default to every row of a table, or rename a key, or drop it).
- A fixture file per old version (the current one is `backup-v5.json`) and one check per step. The strongest check: load the old fixture into a database migrated only up to that old version, run the real remaining migrations, export with the current code, and compare with the upgraded fixture. That proves the upgrade step does exactly what the SQL migration does. About 40 lines once, then a fixture per version.
- Total: roughly half a day for the mechanism and its test harness, then 15 to 30 minutes per later migration.
- Alternative: no hand-written steps. Restore the old file into a temporary in-memory database created at the OLD schema, run the real migrations on it, and read the rows back out. No duplicated logic, but it needs the old column lists frozen per version (a copy of `BACKUP_TABLES` for each), old-schema validation, and a risk that a data migration chokes on invalid rows. Heavier; only worth it if there will be many column-changing migrations.
