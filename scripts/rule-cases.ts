// Shared by scripts/check-backup.ts and scripts/check-migration-safety.ts (not a
// check itself). For every rule in RULES_V6 (src/db/schema.ts) it says which
// values the rule must refuse (`bad`) and which it must let through (`good`).
//
//  - check-backup.ts proves the database refuses every `bad` one, and that the
//    backup import refuses it FIRST (the import is never looser than the database);
//  - check-migration-safety.ts puts a `bad` one into a version 5 database and
//    proves the update reports it instead of failing with a raw SQLite error.
//
// One row of the sample herd (seeded with today = 2026-11-09) is changed per
// case; `key` says which one. A breakage sets several columns when the rule
// is about a pair (left_on and left_reason).

export type Value = string | number | null;
export type Breakage = Record<string, Value>;
export type RuleCase = {
  table: string;
  key: { column: string; value: Value };
  bad: Breakage[];
  good?: Breakage[];
};

const col = (column: string, values: Value[]): Breakage[] => values.map((v) => ({ [column]: v }));

// Not a day, or not written the one way a day is stored.
export const NOT_A_DATE: Value[] = [
  '2026-02-30',            // right shape, no such day
  '2026-11-31',
  '2026-2-3',              // not zero-padded
  '20261109',
  '09.11.2026',
  '2026-11-09T10:00:00',   // has a time
  '2026-11-09 ',           // trailing space
  'garbage',
  '',
];

const dates = (table: string, key: RuleCase['key'], column: string, good: string): RuleCase => ({
  table, key, bad: col(column, NOT_A_DATE), good: col(column, [good]),
});

const COW = { column: 'ear_tag', value: 1001 };
const ID1 = { column: 'id', value: 1 };

export const RULE_CASES: Record<string, RuleCase> = {
  settings_price_per_litre_eur_above_zero: {
    table: 'settings', key: ID1,
    bad: col('price_per_litre_eur', [0, -0.42, 'abc']),
    good: col('price_per_litre_eur', [0.01, 0.55]),
  },

  cows_ear_tag_above_zero: {
    table: 'cows', key: COW,
    bad: col('ear_tag', [0, -5, 'abc', 1.5]),
    good: col('ear_tag', [1, 5001]),
  },
  cows_mother_ear_tag_above_zero: {
    table: 'cows', key: COW,
    bad: col('mother_ear_tag', [0, -1, 'abc']),
    good: col('mother_ear_tag', [null, 1002]),
  },
  cows_calving_count_not_negative: {
    table: 'cows', key: COW,
    bad: col('calving_count', [-1, 'abc', 1.5]),
    good: col('calving_count', [0, 7]),
  },
  cows_birth_date_is_date: dates('cows', COW, 'birth_date', '2020-02-29'),
  cows_left_on_is_date: {
    table: 'cows', key: COW,
    // The reason is set too, so only the date can be what is wrong.
    bad: NOT_A_DATE.map((d) => ({ left_on: d, left_reason: 'sold' })),
    good: [{ left_on: '2026-03-01', left_reason: 'sold' }],
  },
  cows_left_on_and_reason_together: {
    table: 'cows', key: COW,
    bad: [{ left_on: '2026-01-01' }, { left_reason: 'sold' }], // one without the other
    good: [{ left_on: '2026-01-01', left_reason: 'died' }],
  },

  breeding_events_date_is_date: dates('breeding_events', ID1, 'date', '2026-04-26'),
  breeding_events_expected_calving_date_is_date: dates('breeding_events', ID1, 'expected_calving_date', '2027-02-03'),
  calvings_date_is_date: dates('calvings', ID1, 'date', '2026-07-20'),
  heat_events_date_is_date: dates('heat_events', ID1, 'date', '2026-11-08'),
  treatments_date_is_date: dates('treatments', ID1, 'date', '2026-11-05'),
  treatments_withdrawal_ends_on_is_date: {
    table: 'treatments', key: ID1,
    bad: col('withdrawal_ends_on', NOT_A_DATE),
    good: col('withdrawal_ends_on', [null, '2026-11-12']), // null = no withdrawal
  },

  // 0 litres is a real day (the dairy did not collect): good, not bad.
  milk_entries_date_is_date: dates('milk_entries', ID1, 'date', '2026-01-01'),
  milk_entries_litres_not_negative: {
    table: 'milk_entries', key: ID1,
    bad: col('litres', [-1, 'lots', 12.5]),
    good: col('litres', [0, 1, 9999]),
  },

  milk_periods_period_start_is_date: {
    table: 'milk_periods', key: { column: 'period_start', value: '2026-10-16' },
    bad: col('period_start', NOT_A_DATE),
    // No `good`: moving the key would orphan the payments of the period.
  },
  milk_periods_period_end_is_date: dates('milk_periods', { column: 'period_start', value: '2026-10-16' }, 'period_end', '2026-10-20'),
  milk_periods_litres_not_negative: {
    table: 'milk_periods', key: { column: 'period_start', value: '2026-10-16' },
    bad: col('litres', [-1, 'lots', 12.5]),
    good: col('litres', [0, 6021]),
  },
  milk_periods_price_per_litre_eur_above_zero: {
    table: 'milk_periods', key: { column: 'period_start', value: '2026-10-16' },
    bad: col('price_per_litre_eur', [0, -0.42, 'abc']),
    good: col('price_per_litre_eur', [0.01, 0.42]),
  },
  milk_periods_amount_due_eur_not_negative: {
    table: 'milk_periods', key: { column: 'period_start', value: '2026-10-16' },
    bad: col('amount_due_eur', [-0.01, 'abc']),
    good: col('amount_due_eur', [0, 2528.82]),
  },

  // 2026-10-01 is the other period, so it exists and the link stays whole.
  payments_received_period_start_is_date: dates('payments_received', ID1, 'period_start', '2026-10-01'),
  payments_received_paid_on_is_date: dates('payments_received', ID1, 'paid_on', '2026-11-03'),
  payments_received_amount_eur_above_zero: {
    table: 'payments_received', key: ID1,
    bad: col('amount_eur', [0, -5, 'abc']),
    good: col('amount_eur', [0.01, 100]),
  },
};

// UPDATE of the keyed row, as SQL with parameters.
export function updateOf(c: RuleCase, breakage: Breakage): { sql: string; params: Value[] } {
  const columns = Object.keys(breakage);
  return {
    sql: `UPDATE ${c.table} SET ${columns.map((n) => `${n} = ?`).join(', ')} WHERE ${c.key.column} = ?`,
    params: [...columns.map((n) => breakage[n]), c.key.value],
  };
}
