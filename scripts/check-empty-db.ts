// Run with: npm run check:empty-db
// A release build starts with an empty database. This loads the data of every
// screen against (a) a freshly migrated database and (b) the sample herd after
// "Počni od nule" (wipeAllData), and checks that no number is NaN, Infinity or
// -0, and that no text a screen would draw contains "NaN", "Infinity" or "-0".
// Needs only Node, not the phone.

import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { setLanguage } from '../src/i18n';
import { t } from '../src/i18n';
import { migrate } from '../src/db/migrate';
import { loadMilkData } from '../src/db/milkQueries';
import { loadCows } from '../src/db/queries';
import { seedSampleData, wipeAllData } from '../src/db/seed';
import { attentionItems } from '../src/lib/attention';
import { compareCows, deriveCow, herdCounts } from '../src/lib/cows';
import { formatDay, formatEuro, formatInputNumber, formatNumber, formatPeriod } from '../src/lib/format';
import {
  accountOf, daysOfPeriod, pastPeriods, roundCents, summarizePeriod, suggestedTankLitres,
} from '../src/lib/milk';
import { stateLine } from '../src/lib/paymentText';
import { periodOf } from '../src/lib/periods';

function openTestDb() {
  const raw = new DatabaseSync(':memory:');
  return {
    raw,
    async execAsync(sql: string) { raw.exec(sql); },
    async runAsync(sql: string, ...p: (string | number | null)[]) { return raw.prepare(sql).run(...p); },
    async getFirstAsync<T>(sql: string, ...p: (string | number | null)[]) { return (raw.prepare(sql).get(...p) as T | undefined) ?? null; },
    async getAllAsync(sql: string, ...p: (string | number | null)[]) { return raw.prepare(sql).all(...p); },
    async withTransactionAsync(task: () => Promise<void>) {
      raw.exec('BEGIN');
      try { await task(); raw.exec('COMMIT'); } catch (e) { raw.exec('ROLLBACK'); throw e; }
    },
  };
}

let failures = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`}`);
}

// Every number inside a value (objects, arrays, Maps) must be a normal number.
function badNumbers(value: unknown, path = 'value'): string[] {
  if (typeof value === 'number') {
    if (Number.isNaN(value)) return [`${path} is NaN`];
    if (!Number.isFinite(value)) return [`${path} is Infinity`];
    if (Object.is(value, -0)) return [`${path} is -0`];
    return [];
  }
  if (value instanceof Map) return [...value.entries()].flatMap(([k, v]) => badNumbers(v, `${path}[${k}]`));
  if (Array.isArray(value)) return value.flatMap((v, i) => badNumbers(v, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) => badNumbers(v, `${path}.${k}`));
  }
  return [];
}

// A text a screen draws must not contain these.
const badText = (text: string) => /NaN|Infinity|(^|[^\d.,])-0([^\d]|$)/.test(text);

async function scenario(label: string, db: ReturnType<typeof openTestDb>, today: string, price?: number) {
  const sql = db as unknown as SQLiteDatabase;

  // Cows: Cows list, Cow detail, Home tiles and attention list.
  const cows = (await loadCows(sql)).map((c) => deriveCow(c, today)).sort(compareCows);
  check(`${label}: no cows`, cows.length, 0);
  const counts = herdCounts(cows);
  check(`${label}: herd counts are all zero`, counts, { all: 0, milking: 0, dry: 0, pregnant: 0, young: 0, breeds: 0, left: 0 });
  check(`${label}: attention list is empty`, attentionItems(cows), []);

  // Milk: Home milk card, Milk screen (hero, tank, chart, breakdown, payments), period detail.
  const data = await loadMilkData(sql, today);
  const settings = price === undefined ? data.settings : { ...data.settings, pricePerLitreEur: price };
  const period = periodOf(today);
  const summary = summarizePeriod(data.entries, period, today, settings.pricePerLitreEur);
  const past = pastPeriods(data.entries, data.periods, period, settings.pricePerLitreEur);
  const tank = suggestedTankLitres(data.entries, today);

  check(`${label}: nothing logged`, [summary.loggedDays, summary.totalLitres, summary.averageLitres, summary.expectedLitres],
    [0, 0, 0, 0]);
  check(`${label}: no finished periods`, past, []);
  check(`${label}: tank starts at 0`, tank, 0);
  check(`${label}: no NaN / Infinity / -0 in the data`,
    badNumbers({ summary, past, tank, counts }), []);

  // The texts the screens build from those numbers (the Home milk card,
  // the period hero, the tank card, the chart and the breakdown header).
  const texts: string[] = [
    formatNumber(summary.totalLitres), formatEuro(summary.totalEur, 0), formatEuro(summary.totalEur),
    formatNumber(summary.expectedLitres), formatEuro(summary.expectedEur, 0),
    formatNumber(Math.round(summary.averageLitres)),
    t.home.milk.soFar(formatEuro(summary.totalEur, 0)),
    t.home.milk.delivered(summary.loggedDays, summary.days.length),
    t.home.milk.accessibleEmpty(summary.daysToPayday),
    t.milk.period.expected(formatNumber(summary.expectedLitres), formatEuro(summary.expectedEur, 0)),
    t.milk.period.accessibleEmpty(summary.daysToPayday),
    t.milk.period.daysToPayday(summary.daysToPayday), String(summary.daysToPayday),
    t.milk.tank.worth(formatEuro(tank * settings.pricePerLitreEur), formatEuro(settings.pricePerLitreEur)),
    t.milk.chart.average(Math.round(summary.averageLitres)),
    t.milk.chart.description(1, 15, 'x', summary.loggedDays, Math.round(summary.averageLitres)),
    t.milk.breakdown.headerLabel(formatNumber(0), 0, formatEuro(roundCents(0 * settings.pricePerLitreEur))),
    formatPeriod(period), formatDay(period.end, today),
    ...daysOfPeriod(period).map((d) => formatEuro(roundCents((summary.litresByDate.get(d) ?? 0) * settings.pricePerLitreEur))),
  ];
  check(`${label}: no NaN / Infinity / -0 in the texts`, texts.filter(badText), []);

  // The payment balance of a period nothing was paid for, and of broken inputs.
  const empty = accountOf(0, []);
  check(`${label}: account of nothing`, [empty.dueEur, empty.paidEur, empty.remainingEur, empty.surplusEur, empty.state],
    [0, 0, 0, 0, 'unpaid']);
  check(`${label}: account numbers are clean`, badNumbers(empty), []);
  const broken = accountOf(Number.NaN, [{ id: 1, paidOn: today, amountEur: Number.NaN }]);
  check(`${label}: NaN input gives a clean account`, badNumbers(broken), []);
  check(`${label}: tiny negative is not -0`, badNumbers(accountOf(-0.001, [])), []);
  const line = stateLine({
    period, litres: 0, pricePerLitreEur: 0, amountDueEur: 0, received: [], account: empty,
  }, today);
  check(`${label}: state line is clean`, badText(line), false);
}

async function main() {
  for (const language of ['en', 'me'] as const) {
    setLanguage(language);
    // Several days: start / middle / end of a period, a 31-day month end, a leap day.
    for (const today of ['2026-11-01', '2026-11-09', '2026-11-16', '2026-12-31', '2028-02-29']) {
      // (a) A release build: migrated, never seeded.
      const fresh = openTestDb();
      await migrate(fresh);
      await scenario(`${language} ${today} fresh`, fresh, today);

      // (b) "Počni od nule" in a development build: sample herd, then wiped.
      const wiped = openTestDb();
      await migrate(wiped);
      await seedSampleData(wiped, today);
      await wipeAllData(wiped);
      await scenario(`${language} ${today} wiped`, wiped, today);
    }
  }

  // A broken price (0, negative, NaN) must not turn any total into NaN.
  setLanguage('en');
  const db = openTestDb();
  await migrate(db);
  for (const price of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
    await scenario(`price ${price}`, db, '2026-11-09', price);
  }

  // Formatting helpers on their own.
  check('formatNumber(NaN)', formatNumber(Number.NaN), '0');
  check('formatNumber(Infinity)', formatNumber(Number.POSITIVE_INFINITY), '0');
  check('formatNumber(-0)', formatNumber(-0), '0');
  check('formatNumber(-0.004, 2)', formatNumber(-0.004, 2), '0.00');
  check('formatNumber(-3)', formatNumber(-3), '-3');
  check('formatEuro(-0)', formatEuro(-0), '€0.00');
  check('formatInputNumber(NaN, 2)', formatInputNumber(Number.NaN, 2), '0.00');

  // With one logged day of 0 litres (saved by mistake) nothing breaks either.
  const zero = summarizePeriod([{ date: '2026-11-09', litres: 0 }], periodOf('2026-11-09'), '2026-11-09', 0.42);
  check('one logged day of 0 litres is clean', badNumbers(zero), []);

  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) FAILED.`);
  process.exit(failures === 0 ? 0 : 1);
}

main();
