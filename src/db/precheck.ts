// Looks at the data a migration is about to put new rules on, BEFORE the
// migration changes anything. A row that breaks a rule would make the rebuild's
// INSERT ... SELECT fail with a raw "CHECK constraint failed"; this reports which
// rows they are, in words, and the migration does not start.
//
// Nothing is repaired or deleted here: a zero-litre day, a wrong date or a
// negative price cannot be guessed back into the right value, and the family's
// data is not ours to change quietly. The update stops, the data stays exactly
// as it is, and the start-up error screen carries the list in its report.
//
// Today only migration 6 has rules (RULES_V6 in src/db/schema.ts).

import { RULES_V6, type Rule } from './schema';
import type { Db } from './types';

// One rule that some rows break.
export type DataProblem = {
  table: string;
  rule: string;       // the CHECK's name
  text: string;       // the rule in plain English
  count: number;      // how many rows break it
  examples: string[]; // the first few rows, e.g. "row 12: ear_tag=1042, calving_count=-1"
};

// Thrown by the pre-check. `problems` is never empty.
export class DataRulesError extends Error {
  constructor(readonly problems: DataProblem[]) {
    const rows = problems.reduce((sum, p) => sum + p.count, 0);
    super(`${rows} saved row(s) break ${problems.length} rule(s) the update puts on the data: ${problems.map((p) => p.rule).join(', ')}`);
    this.name = 'DataRulesError';
  }
}

const EXAMPLES_PER_RULE = 5;

// What tells a person WHICH row it is, shown first in every example (the row
// number alone means nothing to them). An event is named by its cow's ear tag.
const WHO: Record<string, { alias: string; expr: string }> = {
  cows: { alias: 'ear_tag', expr: 'ear_tag' },
  breeding_events: { alias: 'cow_ear_tag', expr: '(SELECT ear_tag FROM cows WHERE cows.id = cow_id)' },
  calvings: { alias: 'cow_ear_tag', expr: '(SELECT ear_tag FROM cows WHERE cows.id = cow_id)' },
  heat_events: { alias: 'cow_ear_tag', expr: '(SELECT ear_tag FROM cows WHERE cows.id = cow_id)' },
  treatments: { alias: 'cow_ear_tag', expr: '(SELECT ear_tag FROM cows WHERE cows.id = cow_id)' },
  milk_entries: { alias: 'date', expr: 'date' },
  milk_periods: { alias: 'period_start', expr: 'period_start' },
  payments_received: { alias: 'period_start', expr: 'period_start' },
};

// A rule is broken by a row when its CHECK is false. WHERE NOT (...) picks exactly
// those: a CHECK that comes out NULL lets the row through, and NOT (NULL) is NULL,
// so such a row is not picked either.
async function problemOf(db: Db, rule: Rule): Promise<DataProblem | null> {
  const broken = `FROM ${rule.table} WHERE NOT (${rule.sql})`;
  const total = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n ${broken}`);
  const count = total?.n ?? 0;
  if (count === 0) return null;

  // What each example shows: who the row is, then the columns the rule looks at.
  // quote() writes a value the way SQL would ('abc' with quotes, a number plain,
  // NULL), so a text value that is not a number can be told apart in the report.
  const who = WHO[rule.table];
  const shown = [
    ...(who ? [{ name: who.alias, expr: who.expr }] : []),
    ...rule.columns.filter((c) => c !== who?.alias).map((c) => ({ name: c, expr: c })),
  ];
  const select = shown.map((c) => `quote(${c.expr}) AS ${c.name}`).join(', ');
  const examples: string[] = [];
  for (let i = 0; i < Math.min(count, EXAMPLES_PER_RULE); i++) {
    // Db has no "all rows" call (only the phone's database does), so one row at a time.
    const row = await db.getFirstAsync<Record<string, string> & { row_id: number }>(
      `SELECT rowid AS row_id, ${select} ${broken} ORDER BY rowid LIMIT 1 OFFSET ?`, i,
    );
    if (row) examples.push(`row ${row.row_id}: ${shown.map((c) => `${c.name}=${row[c.name]}`).join(', ')}`);
  }
  return { table: rule.table, rule: rule.name, text: rule.text, count, examples };
}

// Throws DataRulesError when any row breaks a rule. Changes nothing.
export async function checkRows(db: Db, rules: Rule[]): Promise<void> {
  const problems: DataProblem[] = [];
  for (const rule of rules) {
    const problem = await problemOf(db, rule);
    if (problem) problems.push(problem);
  }
  if (problems.length > 0) throw new DataRulesError(problems);
}

// Run by migrate() right before the migration that has this version number.
export const CHECKS_BEFORE: Record<number, (db: Db) => Promise<void>> = {
  6: (db) => checkRows(db, RULES_V6),
};
