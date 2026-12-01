// Database schema. See docs/data-model.md for what each table means.
//
// Migrations: the database remembers its version in `PRAGMA user_version`.
// To change the schema later, never edit an old entry. Add a new one to the
// end of MIGRATIONS (like Flyway/Liquibase scripts in Java).

// ---- Rules the database enforces itself (migration 6) -------------------------
//
// One list drives three things, so they cannot drift apart:
//   1. the CHECK constraints written into the rebuilt tables (migration 6 below);
//   2. the pre-check that reports old rows breaking a rule BEFORE the rebuild
//      (src/db/precheck.ts), so a real phone gets a readable list, not a raw
//      "CHECK constraint failed";
//   3. the tests that prove the backup import is at least as strict
//      (scripts/check-backup.ts).
// FROZEN: this list is what migration 6 did. A later rule goes into a later
// migration with its own list, never in here.
export type Rule = {
  table: string;
  name: string;      // becomes the name of the CHECK, so SQLite's message says which rule broke
  columns: string[]; // the columns the rule looks at (shown in the report)
  sql: string;       // must be true (or NULL) for every row, exactly as a CHECK reads it
  text: string;      // the rule in plain English (report only)
};

// A date must be a real day written as YYYY-MM-DD. date() gives back its input
// in that form only for such text: '2026-02-30' becomes '2026-03-02' and
// '2026-2-3' becomes NULL. It is compared with IS, not =, on purpose: a CHECK
// that comes out NULL PASSES, and NULL = 'garbage' is NULL, so with = every
// text date() cannot read would have been let through.
const dateRule = (table: string, column: string, label: string, nullable = false): Rule => ({
  table,
  name: `${table}_${column}_is_date`,
  columns: [column],
  sql: `${nullable ? `${column} IS NULL OR ` : ''}(typeof(${column}) = 'text' AND date(${column}) IS ${column})`,
  text: `${label} must be a real date written YYYY-MM-DD`,
});

// typeof() is there because SQLite lets text such as 'lots' into a number
// column, and 'lots' > 0 is true.
const isInteger = (c: string) => `typeof(${c}) = 'integer'`;
const isNumber = (c: string) => `typeof(${c}) IN ('integer', 'real')`;

export const RULES_V6: Rule[] = [
  {
    table: 'settings', name: 'settings_price_per_litre_eur_above_zero', columns: ['price_per_litre_eur'],
    sql: `${isNumber('price_per_litre_eur')} AND price_per_litre_eur > 0`,
    text: 'the price per litre must be above 0',
  },

  {
    table: 'cows', name: 'cows_ear_tag_above_zero', columns: ['ear_tag'],
    sql: `${isInteger('ear_tag')} AND ear_tag > 0`,
    text: 'the ear tag must be a whole number above 0',
  },
  {
    table: 'cows', name: 'cows_mother_ear_tag_above_zero', columns: ['ear_tag', 'mother_ear_tag'],
    sql: `mother_ear_tag IS NULL OR (${isInteger('mother_ear_tag')} AND mother_ear_tag > 0)`,
    text: "the mother's ear tag must be empty or a whole number above 0",
  },
  {
    table: 'cows', name: 'cows_calving_count_not_negative', columns: ['ear_tag', 'calving_count'],
    sql: `${isInteger('calving_count')} AND calving_count >= 0`,
    text: 'the calving count must be a whole number, 0 or more',
  },
  dateRule('cows', 'birth_date', 'the birth date'),
  dateRule('cows', 'left_on', 'the date the animal left', true),
  {
    table: 'cows', name: 'cows_left_on_and_reason_together', columns: ['ear_tag', 'left_on', 'left_reason'],
    sql: `(left_on IS NULL) = (left_reason IS NULL)`,
    text: 'the date the animal left and the reason must be both filled in or both empty',
  },

  dateRule('breeding_events', 'date', 'the breeding date'),
  dateRule('breeding_events', 'expected_calving_date', 'the expected calving date'),
  dateRule('calvings', 'date', 'the calving date'),
  dateRule('heat_events', 'date', 'the heat date'),
  dateRule('treatments', 'date', 'the treatment date'),
  dateRule('treatments', 'withdrawal_ends_on', 'the end of the milk withdrawal', true),

  // 0 litres is allowed on purpose: a day the dairy did not collect is a real,
  // logged day (docs/screens.md). Only a negative or a non-number is refused.
  dateRule('milk_entries', 'date', 'the milk day'),
  {
    table: 'milk_entries', name: 'milk_entries_litres_not_negative', columns: ['date', 'litres'],
    sql: `${isInteger('litres')} AND litres >= 0`,
    text: 'the litres must be a whole number, 0 or more',
  },

  dateRule('milk_periods', 'period_start', 'the start of the period'),
  dateRule('milk_periods', 'period_end', 'the end of the period'),
  {
    table: 'milk_periods', name: 'milk_periods_litres_not_negative', columns: ['period_start', 'litres'],
    sql: `${isInteger('litres')} AND litres >= 0`,
    text: 'the litres must be a whole number, 0 or more',
  },
  {
    table: 'milk_periods', name: 'milk_periods_price_per_litre_eur_above_zero', columns: ['period_start', 'price_per_litre_eur'],
    sql: `${isNumber('price_per_litre_eur')} AND price_per_litre_eur > 0`,
    text: 'the price per litre must be above 0',
  },
  {
    table: 'milk_periods', name: 'milk_periods_amount_due_eur_not_negative', columns: ['period_start', 'amount_due_eur'],
    sql: `${isNumber('amount_due_eur')} AND amount_due_eur >= 0`,
    text: 'the amount due must be 0 or more',
  },

  dateRule('payments_received', 'period_start', 'the period start'),
  dateRule('payments_received', 'paid_on', 'the payment date'),
  {
    table: 'payments_received', name: 'payments_received_amount_eur_above_zero', columns: ['paid_on', 'amount_eur'],
    sql: `${isNumber('amount_eur')} AND amount_eur > 0`,
    text: 'a payment must be above 0',
  },
];

// `CONSTRAINT <name> CHECK (<sql>)` for one rule of the list above.
function rule(name: string): string {
  const found = RULES_V6.find((r) => r.name === name);
  if (!found) throw new Error(`no such rule: ${name}`);
  return `CONSTRAINT ${found.name} CHECK (${found.sql})`;
}

// The documented SQLite way to change a table (SQLite docs, ALTER TABLE, the
// section "Making Other Kinds Of Table Schema Changes"): create the new table, copy the
// rows with their ids, drop the old one, rename the new one. The caller (migrate)
// has switched foreign keys OFF and runs this inside ONE transaction; with them
// ON, the DROP below would cascade-delete every child row.
//
// `columns` is every column of the table, in order. `autoincrement` tables also
// keep their counter, so an id that was once used is never handed out again.
function rebuildTable(table: string, columns: string[], body: string, autoincrement: boolean): string {
  const list = columns.join(', ');
  return `
  CREATE TABLE ${table}_new (
${body}
  );
  INSERT INTO ${table}_new (${list}) SELECT ${list} FROM ${table};
${autoincrement ? `  DELETE FROM sqlite_sequence WHERE name = '${table}_new';
  INSERT INTO sqlite_sequence (name, seq) SELECT '${table}_new', seq FROM sqlite_sequence WHERE name = '${table}';
` : ''}  DROP TABLE ${table};
  ALTER TABLE ${table}_new RENAME TO ${table};
`;
}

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

  // Version 6: the database enforces the rules the forms already follow (RULES_V6
  // above). Until now only the forms and the backup import checked them; a bad
  // value written any other way went straight into the table.
  // SQLite cannot add a CHECK to an existing table, so every table that gets one
  // is rebuilt (rebuildTable). The columns, the old CHECKs, the ids and the
  // foreign keys stay exactly as they were; the new CHECKs are added.
  // The indexes belong to the old tables and went with them, so they are
  // created again at the end.
  // migrate() switches foreign keys OFF around this migration and runs
  // PRAGMA foreign_key_check before committing. Without that, dropping `cows`
  // would delete every breeding event, calving, heat event and treatment.
  // The old data is checked first by src/db/precheck.ts, which reports rows
  // that break a rule instead of letting the INSERT ... SELECT fail.
  rebuildTable('settings',
    ['id', 'farm_name', 'dairy_name', 'price_per_litre_eur', 'payment_period_days', 'language'],
    `    id INTEGER PRIMARY KEY CHECK (id = 1),          -- single row only
    farm_name TEXT NOT NULL,
    dairy_name TEXT NOT NULL,
    price_per_litre_eur REAL NOT NULL,
    payment_period_days INTEGER NOT NULL,
    language TEXT NOT NULL DEFAULT 'me' CHECK (language IN ('me', 'en')),
    ${rule('settings_price_per_litre_eur_above_zero')}`,
    false)
  + rebuildTable('cows',
    ['id', 'ear_tag', 'breed', 'birth_date', 'mother_ear_tag', 'status', 'group_name', 'calving_count', 'left_on', 'left_reason'],
    `    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ear_tag INTEGER NOT NULL UNIQUE,
    breed TEXT NOT NULL CHECK (breed IN ('Simmental', 'Holstein')),
    birth_date TEXT NOT NULL,                       -- YYYY-MM-DD
    mother_ear_tag INTEGER,                         -- used for young animals
    status TEXT NOT NULL CHECK (status IN ('milking', 'dry', 'young')),
    group_name TEXT,                                -- not shown in the app yet
    calving_count INTEGER NOT NULL DEFAULT 0,
    left_on TEXT,
    left_reason TEXT CHECK (left_reason IN ('sold', 'died', 'other')),
    ${rule('cows_ear_tag_above_zero')},
    ${rule('cows_mother_ear_tag_above_zero')},
    ${rule('cows_calving_count_not_negative')},
    ${rule('cows_birth_date_is_date')},
    ${rule('cows_left_on_is_date')},
    ${rule('cows_left_on_and_reason_together')}`,
    true)
  + rebuildTable('breeding_events',
    ['id', 'cow_id', 'date', 'method', 'expected_calving_date', 'confirmed_pregnant'],
    `    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cow_id INTEGER NOT NULL REFERENCES cows(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    method TEXT NOT NULL CHECK (method IN ('ai', 'bull')),
    expected_calving_date TEXT NOT NULL,            -- date + 283 days
    confirmed_pregnant INTEGER NOT NULL DEFAULT 0,  -- 0 or 1 (SQLite has no boolean)
    ${rule('breeding_events_date_is_date')},
    ${rule('breeding_events_expected_calving_date_is_date')}`,
    true)
  + rebuildTable('calvings', ['id', 'cow_id', 'date'],
    `    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cow_id INTEGER NOT NULL REFERENCES cows(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    ${rule('calvings_date_is_date')}`,
    true)
  + rebuildTable('heat_events', ['id', 'cow_id', 'date'],
    `    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cow_id INTEGER NOT NULL REFERENCES cows(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    ${rule('heat_events_date_is_date')}`,
    true)
  + rebuildTable('treatments', ['id', 'cow_id', 'date', 'reason', 'withdrawal_ends_on'],
    `    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cow_id INTEGER NOT NULL REFERENCES cows(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    reason TEXT NOT NULL,
    withdrawal_ends_on TEXT,                        -- null = no milk withdrawal
    ${rule('treatments_date_is_date')},
    ${rule('treatments_withdrawal_ends_on_is_date')}`,
    true)
  + rebuildTable('milk_entries', ['id', 'date', 'litres'],
    `    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL UNIQUE,                      -- one row per day
    litres INTEGER NOT NULL,                        -- whole tank; 0 = the dairy did not collect
    ${rule('milk_entries_date_is_date')},
    ${rule('milk_entries_litres_not_negative')}`,
    true)
  + rebuildTable('milk_periods', ['period_start', 'period_end', 'litres', 'price_per_litre_eur', 'amount_due_eur'],
    `    period_start TEXT PRIMARY KEY,
    period_end TEXT NOT NULL,
    litres INTEGER NOT NULL,
    price_per_litre_eur REAL NOT NULL,
    amount_due_eur REAL NOT NULL,
    ${rule('milk_periods_period_start_is_date')},
    ${rule('milk_periods_period_end_is_date')},
    ${rule('milk_periods_litres_not_negative')},
    ${rule('milk_periods_price_per_litre_eur_above_zero')},
    ${rule('milk_periods_amount_due_eur_not_negative')}`,
    false)
  + rebuildTable('payments_received', ['id', 'period_start', 'paid_on', 'amount_eur'],
    `    id INTEGER PRIMARY KEY AUTOINCREMENT,
    period_start TEXT NOT NULL REFERENCES milk_periods(period_start) ON DELETE CASCADE,
    paid_on TEXT NOT NULL,
    amount_eur REAL NOT NULL,
    ${rule('payments_received_period_start_is_date')},
    ${rule('payments_received_paid_on_is_date')},
    ${rule('payments_received_amount_eur_above_zero')}`,
    true)
  + `
  CREATE INDEX idx_breeding_cow ON breeding_events(cow_id);
  CREATE INDEX idx_calvings_cow ON calvings(cow_id);
  CREATE INDEX idx_heat_cow ON heat_events(cow_id);
  CREATE INDEX idx_treatments_cow ON treatments(cow_id);
  CREATE INDEX idx_payments_received_period ON payments_received(period_start);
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
