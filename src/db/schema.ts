// Database schema. See docs/data-model.md for what each table means.
//
// Migrations: the database remembers its version in `PRAGMA user_version`.
// To change the schema later, never edit an old entry. Add a new one to the
// end of MIGRATIONS (like Flyway/Liquibase scripts in Java).

export const MIGRATIONS: string[] = [
  // Version 1: first schema
  `
  CREATE TABLE settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),          -- single row only
    farm_name TEXT NOT NULL,
    dairy_name TEXT NOT NULL,
    price_per_litre_eur REAL NOT NULL,
    payment_period_days INTEGER NOT NULL
  );

  CREATE TABLE cows (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ear_tag INTEGER NOT NULL UNIQUE,
    breed TEXT NOT NULL CHECK (breed IN ('Simmental', 'Holstein')),
    birth_date TEXT NOT NULL,                       -- YYYY-MM-DD
    mother_ear_tag INTEGER,                         -- used for young animals
    status TEXT NOT NULL CHECK (status IN ('milking', 'dry', 'young')),
    group_name TEXT,                                -- not shown in the app yet
    calving_count INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE breeding_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cow_id INTEGER NOT NULL REFERENCES cows(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    method TEXT NOT NULL CHECK (method IN ('ai', 'bull')),
    expected_calving_date TEXT NOT NULL,            -- date + 283 days
    confirmed_pregnant INTEGER NOT NULL DEFAULT 0   -- 0 or 1 (SQLite has no boolean)
  );

  CREATE TABLE calvings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cow_id INTEGER NOT NULL REFERENCES cows(id) ON DELETE CASCADE,
    date TEXT NOT NULL
  );

  CREATE TABLE heat_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cow_id INTEGER NOT NULL REFERENCES cows(id) ON DELETE CASCADE,
    date TEXT NOT NULL
  );

  CREATE TABLE treatments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cow_id INTEGER NOT NULL REFERENCES cows(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    reason TEXT NOT NULL,
    withdrawal_ends_on TEXT                         -- null = no milk withdrawal
  );

  CREATE TABLE milk_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL UNIQUE,                      -- one row per day
    litres INTEGER NOT NULL                         -- whole tank
  );

  CREATE TABLE payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    period_start TEXT NOT NULL UNIQUE,
    period_end TEXT NOT NULL,
    litres INTEGER NOT NULL,
    amount_eur REAL NOT NULL,
    paid_on TEXT NOT NULL
  );

  CREATE INDEX idx_breeding_cow ON breeding_events(cow_id);
  CREATE INDEX idx_calvings_cow ON calvings(cow_id);
  CREATE INDEX idx_heat_cow ON heat_events(cow_id);
  CREATE INDEX idx_treatments_cow ON treatments(cow_id);
  `,

  // Version 2: default settings row. A fresh install has no row (only the dev
  // seed wrote it), so the app silently used invented values. INSERT OR IGNORE
  // keeps an existing row (a phone that already ran the seed) untouched.
  // (Version 3 renames these two default names to Montenegrin.)
  `
  INSERT OR IGNORE INTO settings (id, farm_name, dairy_name, price_per_litre_eur, payment_period_days)
  VALUES (1, 'My farm', 'My dairy', 0.42, 15);
  `,

  // Version 3: app language ('me' = Montenegrin, 'en' = English), default
  // Montenegrin. Names that are still the English defaults from version 2 become
  // the Montenegrin defaults; anything the user typed is left alone.
  `
  ALTER TABLE settings ADD COLUMN language TEXT NOT NULL DEFAULT 'me' CHECK (language IN ('me', 'en'));
  UPDATE settings SET farm_name = 'Moja farma', dairy_name = 'Moja mljekara'
    WHERE farm_name = 'My farm' AND dairy_name = 'My dairy';
  `,
];

// What the settings row holds on a fresh install (migrations 2 and 3). Used
// by "Start empty", which wipes the farm data but must leave usable settings.
// (The language is not part of this: "Start empty" keeps the chosen language.)
export const DEFAULT_SETTINGS = {
  farmName: 'Moja farma',
  dairyName: 'Moja mljekara',
  pricePerLitreEur: 0.42,
  paymentPeriodDays: 15,
};

// Tables in the order they can be emptied safely (children before cows).
export const ALL_TABLES_CHILDREN_FIRST = [
  'breeding_events',
  'calvings',
  'heat_events',
  'treatments',
  'cows',
  'milk_entries',
  'payments',
  // 'settings' is not here: it is a single row that must always exist, and it
  // holds the chosen language. wipeAllData() resets its values instead.
];
