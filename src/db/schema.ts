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

  // Version 4: what the dairy owes, and the money actually received.
  // - milk_periods: one row per finished period. It stores the price per litre
  //   AT THAT TIME and the amount due, so a later price change never rewrites
  //   history.
  // - payments_received: money that arrived for a period. A period can have
  //   several (part payments). "Paid", "remaining" and the state are always
  //   calculated from these rows, never stored.
  // The old payments table is copied over (one period + one received payment
  // per old row) and then dropped. The old amount was what the dairy paid, so
  // it becomes the amount due too (the period counts as paid in full), and the
  // price is amount / litres.
  `
  CREATE TABLE milk_periods (
    period_start TEXT PRIMARY KEY,
    period_end TEXT NOT NULL,
    litres INTEGER NOT NULL,
    price_per_litre_eur REAL NOT NULL,
    amount_due_eur REAL NOT NULL
  );

  CREATE TABLE payments_received (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    period_start TEXT NOT NULL REFERENCES milk_periods(period_start) ON DELETE CASCADE,
    paid_on TEXT NOT NULL,
    amount_eur REAL NOT NULL CHECK (amount_eur > 0)
  );

  CREATE INDEX idx_payments_received_period ON payments_received(period_start);

  INSERT INTO milk_periods (period_start, period_end, litres, price_per_litre_eur, amount_due_eur)
  SELECT period_start, period_end, litres,
         CASE WHEN litres > 0 THEN ROUND(amount_eur / litres, 4)
              ELSE COALESCE((SELECT price_per_litre_eur FROM settings WHERE id = 1), 0.42) END,
         amount_eur
  FROM payments;

  INSERT INTO payments_received (period_start, paid_on, amount_eur)
  SELECT period_start, paid_on, amount_eur FROM payments WHERE amount_eur > 0;

  DROP TABLE payments;
  `,

  // Version 5: animals that have left the herd (sold, died, other) are kept,
  // not deleted, so their history and their calves' "mother" link survive.
  // Both columns are null while the animal is in the herd.
  `
  ALTER TABLE cows ADD COLUMN left_on TEXT;
  ALTER TABLE cows ADD COLUMN left_reason TEXT CHECK (left_reason IN ('sold', 'died', 'other'));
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
  'payments_received',
  'milk_periods',
  // 'settings' is not here: it is a single row that must always exist, and it
  // holds the chosen language. wipeAllData() resets its values instead.
];
