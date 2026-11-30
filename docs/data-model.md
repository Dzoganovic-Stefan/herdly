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
- `milk_entries`: `date` (unique, one row per day), `litres` (whole tank)
- `milk_periods` (what the dairy owes): one row per finished period with milk entries. `period_start` (unique), `period_end`, `litres`, `price_per_litre_eur` (the price AT THAT TIME) and `amount_due_eur` (= litres x price, rounded to cents). The row is saved the first time the period is seen after it ended (when the Milk screen or Home loads, and just before a new price is saved in Settings), so changing the price later never changes old periods.
- `payments_received` (money that actually arrived): `period_start` (links to `milk_periods`), `paid_on`, `amount_eur` (> 0). A period can have several rows (part payments). Rows can be edited and removed.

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

## Backup file

Settings > Backup writes the whole database as one JSON file, `herdly-2026-11-30.json` (the date is the farm's local day). Code: `src/db/backup.ts` (what is in the file) and `src/lib/backupFiles.ts` (writing it and the share sheet).

```
{ "header": { "app": "herdly", "formatVersion": 1, "schemaVersion": 5,
              "appVersion": "1.0.0", "exportedAt": "2026-11-30T18:04:11.000Z" },
  "tables": { "settings": [...], "cows": [...], "milk_periods": [...], "breeding_events": [...],
              "calvings": [...], "heat_events": [...], "treatments": [...],
              "milk_entries": [...], "payments_received": [...] } }
```

- `formatVersion` is the layout of this JSON; `schemaVersion` is `PRAGMA user_version` of the database it came from (5 today); `appVersion` is the version in `app.json`.
- Every table is written with every column, rows ordered by id (`milk_periods` by `period_start`), ids kept so the links between rows survive. Animals that have left are included.
- `BACKUP_TABLES` in `src/db/backup.ts` lists the columns and the rules for each. **When a migration adds or changes a column, update that list too**; `npm run check:backup` compares it with the real database.

### Import

Settings > Backup > "Restore data from a copy" **replaces everything**; there is no merge (two herds have no obvious right answer, and merging would quietly corrupt data). Code: `src/db/backupImport.ts`.

1. **Header**: must exist, `app` must be `herdly`, `formatVersion` must be 1, `schemaVersion` must be a whole number from 5 (the first version with all nine tables) up to this app's version. A **newer** schema version is refused: a backup from a future app cannot be trusted. An older one is accepted.
2. **Shape**: every table must be present and a list; `settings` has exactly one row; every row is an object with exactly the listed columns (a missing or extra column is refused) and each value passes the rules in `BACKUP_TABLES` (whole numbers in range, e.g. litres 0-9999; prices above 0; real calendar dates between 1900 and 2100; closed lists such as breed, status, method, language; text length in characters, names not empty). The database is NOT relied on for this.
3. **Links**: ids, ear tags, milk days and period starts are unique; every breeding, calving, heat and treatment row points at a cow in the file; every payment points at a period in the file; no cow is her own mother; `left_on` and `left_reason` are both set or both empty; a period does not end before it starts.
4. **Write**: one transaction. All tables are emptied (children first, `settings` last), the auto-increment counters are reset, and every row is inserted with its original id. If anything fails, SQLite rolls back and the old data is untouched.
5. Files over 20 MB or 200,000 rows in one table are refused unread/unchecked.

When a migration changes a table, update `BACKUP_TABLES`, and decide how a backup of the previous version fills the new column (today only `schemaVersion` 5 exists, so every accepted file has every column).

