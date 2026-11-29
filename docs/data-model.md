# Data model

All data lives in a local SQLite database on the phone. Dates are stored as ISO strings (YYYY-MM-DD). Table and column names are English, and so are the stored values (`'Simmental'`, `'milking'`, `'ai'`); the app translates them only for display.

## Tables

- `settings` (single row, `id` = 1): `farm_name`, `dairy_name`, `price_per_litre_eur` (sample 0.42), `payment_period_days` (15), `language` (`'me'` Montenegrin, the default, or `'en'`). The row always exists: migration 2 inserts defaults on a fresh install (migration 3 adds `language` and renames the default names to "Moja farma" / "Moja mljekara"), the sample seed overwrites the four values with sample names, and "Start empty" restores the defaults. Neither touches `language`. Edited on the Settings tab.
- `cows`
  - `ear_tag` (integer, unique, shown as `#1042`)
  - `breed` ("Simmental" or "Holstein")
  - `birth_date`
  - `mother_ear_tag` (nullable, used for young animals)
  - `status`: `milking`, `dry` or `young`
  - `group_name` (nullable, for "which herd is this cow in", not shown in v4 yet)
  - `calving_count`
- `breeding_events`: `cow_id`, `date`, `method` (`ai` or `bull`), `expected_calving_date` (= date + 283 days), `confirmed_pregnant` (boolean)
- `calvings`: `cow_id`, `date`
- `heat_events`: `cow_id`, `date`
- `treatments`: `cow_id`, `date`, `reason`, `withdrawal_ends_on` (nullable)
- `milk_entries`: `date` (unique, one row per day), `litres` (whole tank)
- `payments`: `period_start`, `period_end`, `litres`, `amount_eur`, `paid_on`

## Derived values (do not store)

- Pregnant: a breeding event with `confirmed_pregnant` and no calving after it.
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

Past payments: 16-31 Oct, 6,021 L, EUR 2,528.82, paid 2 Nov; 1-15 Oct, 5,610 L, EUR 2,356.20, paid 17 Oct.

The seed script must be easy to delete once the family enters real data ("Reset sample data" and "Start empty" are in the Developer section of the Settings tab, shown in development builds only).
