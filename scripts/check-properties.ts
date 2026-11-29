// Run with: npm run check:properties
// Property-based tests: instead of a few hand-picked examples, fast-check
// generates hundreds of random (and nasty) inputs for each rule and tries to
// break it. When a property fails, fast-check shrinks the input to the
// smallest one that still fails and prints it as "counterexample".
//
// The rules every property below is built on:
//  - a function never returns NaN, Infinity, -0 or a negative count,
//  - it never throws on input a user could actually produce,
//  - totals equal the sum of their parts.
//
// Needs only Node (uses its built-in SQLite), not the phone.
// The clock tests run in several time zones, including ones whose daylight
// saving change happens at midnight.

import { DatabaseSync } from 'node:sqlite';
import fc from 'fast-check';
import type { SQLiteDatabase } from 'expo-sqlite';
import { setLanguage } from '../src/i18n';
import { migrate } from '../src/db/migrate';
import { loadMilkData } from '../src/db/milkQueries';
import { addCow, addTreatment, earTagProblem, loadCows } from '../src/db/queries';
import { loadSettings, saveSettings } from '../src/db/settingsQueries';
import { attentionItems } from '../src/lib/attention';
import { ageText, historyText, noteText } from '../src/lib/cowText';
import {
  ageOf, compareCows, deriveCow, herdCounts, historyOf, matchesFilter, offspringOf,
  type CowData, type CowView, type Filter,
} from '../src/lib/cows';
import { addDays, addMonths, daysBetween, fromIso, monthsBetween, parseDate, toIso } from '../src/lib/dates';
import { formatDay, formatEuro, formatNumber } from '../src/lib/format';
import {
  parseAmount, parseCalvings, parseEarTag, parseLitres, parseMotherTag, typeAmount, typeCalvings,
  typeEarTag, typeLitres, MAX_LITRES,
} from '../src/lib/inputs';
import {
  accountOf, daysOfPeriod, pastPeriods, roundCents, suggestedTankLitres, summarizePeriod,
  type MilkEntry, type PeriodRecord, type ReceivedPayment,
} from '../src/lib/milk';
import { stateLine } from '../src/lib/paymentText';
import { periodOf, previousPeriod } from '../src/lib/periods';
import { parseName, parsePeriodDays, parsePrice } from '../src/lib/settingsForm';

setLanguage('en');

// ---------------------------------------------------------------- helpers

let failures = 0;
const failed: string[] = [];

// Runs one property. `test` returns true, or a short text saying what is wrong
// (or throws). On failure the smallest failing input is printed.
function property<T>(name: string, arbitrary: fc.Arbitrary<T>, test: (value: T) => true | string, runs = 300) {
  const result = fc.check(
    fc.property(arbitrary, (value) => {
      const outcome = test(value);
      if (outcome !== true) throw new Error(outcome);
    }),
    { numRuns: runs },
  );
  if (!result.failed) {
    console.log(`ok   ${name}`);
    return;
  }
  failures++;
  failed.push(name);
  const why = result.errorInstance instanceof Error ? result.errorInstance.message : String(result.errorInstance);
  const input = fc.stringify(result.counterexample?.[0]);
  console.log(`FAIL ${name}\n       smallest input: ${input.length > 400 ? `${input.slice(0, 400)}… (${input.length} characters)` : input}\n       why: ${why.slice(0, 300)}`);
}

// A plain example (same style as the other check scripts).
function check(name: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) { failures++; failed.push(name); }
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
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([k, v]) => badNumbers(v, `${path}.${k}`));
  return [];
}
const clean = (value: unknown): true | string => {
  const bad = badNumbers(value);
  return bad.length === 0 ? true : bad.slice(0, 3).join('; ');
};
// "-0" or "-0.00" is bad; "-0.01" is an ordinary negative number.
const badText = (text: string) => /NaN|Infinity|(^|[^\d.,])-0([.,]0+)?([^\d.,]|$)/.test(text);

const cents = (eur: number) => Math.round(eur * 100);

// ---------------------------------------------------------------- generators

const FIRST_DAY = '1990-01-01';
// Any date from 1990 to 2035: the phone's clock may be wrong in either direction.
const isoDate = fc.integer({ min: 0, max: 16_800 }).map((n) => addDays(FIRST_DAY, n));
// A date near a fixed "today", for events that happen around now.
const nearDate = (today: string) => fc.integer({ min: -1500, max: 400 }).map((n) => addDays(today, n));

const method = fc.constantFrom('ai' as const, 'bull' as const);
const reasonText = fc.oneof(
  fc.string({ maxLength: 40 }),
  fc.constant('😀'.repeat(5000)),
  fc.constant('x'.repeat(10_000)),
  fc.constant('Ćirilica Ђ ž č ć đ 🐄 \u0000 \n'),
);

// One animal with deliberately messy data: duplicate and missing mothers, a
// cow that is her own mother, dates in the future, a calving before the birth,
// a withdrawal that ends before the treatment started.
const cowData = (today: string) =>
  fc.record({
    id: fc.integer({ min: 1, max: 1_000_000 }),
    earTag: fc.integer({ min: 1, max: 40 }), // small range: the same tag shows up twice
    breed: fc.constantFrom('Simmental' as const, 'Holstein' as const),
    birthDate: fc.oneof(isoDate, nearDate(today)),
    motherEarTag: fc.option(fc.integer({ min: 0, max: 45 }), { nil: null }),
    status: fc.constantFrom('milking' as const, 'dry' as const, 'young' as const),
    calvingCount: fc.integer({ min: 0, max: 30 }),
    leftOn: fc.option(nearDate(today), { nil: null }),
    leftReason: fc.option(fc.constantFrom('sold' as const, 'died' as const, 'other' as const), { nil: null }),
    breeding: fc.array(
      fc.record({
        date: fc.oneof(isoDate, nearDate(today)),
        method,
        expectedCalvingDate: fc.oneof(isoDate, nearDate(today)),
        confirmed: fc.boolean(),
      }),
      { maxLength: 3 },
    ),
    calvings: fc.array(fc.oneof(isoDate, nearDate(today)), { maxLength: 4 }),
    heats: fc.array(fc.oneof(isoDate, nearDate(today)), { maxLength: 3 }),
    treatments: fc.array(
      fc.record({
        date: nearDate(today),
        reason: reasonText,
        withdrawalEndsOn: fc.option(nearDate(today), { nil: null }),
      }),
      { maxLength: 3 },
    ),
  }) as fc.Arbitrary<CowData>;

const herd = (today: string) => fc.array(cowData(today), { maxLength: 25 });
const todays = fc.oneof(isoDate, fc.constantFrom('1990-01-01', '2035-12-31', '2028-02-29', '2026-03-29', '2026-10-25'));
const todayAndHerd = todays.chain((today) => fc.tuple(fc.constant(today), herd(today)));

const received = fc.array(
  fc.record({
    id: fc.integer({ min: 1, max: 1000 }),
    paidOn: isoDate,
    amountEur: fc.integer({ min: 1, max: 5_000_000 }).map((c) => c / 100), // 0.01 .. 50,000.00
  }),
  { maxLength: 40 },
) as fc.Arbitrary<ReceivedPayment[]>;

// The prices people could have: 0, 0.001, 5, ordinary, and a few absurd ones.
const price = fc.oneof(
  fc.constantFrom(0, 0.001, 0.42, 5, 99, 1e9),
  fc.integer({ min: 0, max: 5000 }).map((n) => n / 1000),
);

// Milk entries: one per day (the database allows only one), any litres from 0 to 99999.
const litres = fc.oneof(fc.constantFrom(0, 1, 9999, 99_999), fc.integer({ min: 0, max: 99_999 }));
const milkEntries = (today: string) =>
  fc.uniqueArray(fc.integer({ min: -4000, max: 40 }), { maxLength: 120 }).chain((offsets) =>
    fc.tuple(...offsets.map((o) => litres.map((l): MilkEntry => ({ date: addDays(today, o), litres: l })))),
  );

// ---------------------------------------------------------------- 1. Number fields

function numberFields() {
  console.log('\n== Number fields (ear tag, litres, price, calvings) ==');

  property('ear tag: typed text gives null or a whole number from 1 to 999,999,999',
    fc.string({ maxLength: 40 }),
    (text) => {
      const tag = parseEarTag(typeEarTag(text));
      return tag === null || (Number.isSafeInteger(tag) && tag >= 1 && tag <= 999_999_999)
        ? true : `got ${tag}`;
    });
  check('ear tag "0" is refused', parseEarTag(typeEarTag('0')), null);
  check('ear tag "-5" loses its minus sign', parseEarTag(typeEarTag('-5')), 5);
  check('ear tag "0007" is tag 7', parseEarTag(typeEarTag('0007')), 7);
  check('ear tag of 20 digits is cut to 9', typeEarTag('12345678901234567890'), '123456789');
  check('ear tag empty is refused', parseEarTag(''), null);

  property('mother field: empty = no mother, otherwise a real ear tag (never 0)',
    fc.string({ maxLength: 12 }).map(typeEarTag),
    (text) => {
      const m = parseMotherTag(text);
      if (text === '') return m === null ? true : 'empty text must mean no mother';
      if (m === null) return Number(text) === 0 ? true : `"${text}" was refused`; // "0" / "000" = no mother
      return m >= 1 ? true : `"${text}" became ${m}`;
    });

  property('litres: typed text gives null or a whole number from 0 to 9999',
    fc.string({ maxLength: 20 }),
    (text) => {
      const n = parseLitres(typeLitres(text));
      return n === null || (Number.isInteger(n) && n >= 0 && n <= MAX_LITRES && !Object.is(n, -0)) ? true : `got ${n}`;
    });
  property('litres: a decimal typed into the whole-number field is never read 10x too big',
    fc.tuple(fc.integer({ min: 0, max: 999 }), fc.integer({ min: 0, max: 99 }), fc.constantFrom('.', ',')),
    ([whole, fraction, separator]) => {
      const typed = `${whole}${separator}${fraction}`;
      const n = parseLitres(typeLitres(typed));
      const value = Number(`${whole}.${fraction}`);
      return n === null || Math.abs(n - value) <= 1 ? true : `"${typed}" became ${n} litres`;
    });
  check('litres 99999 is cut to 4 digits', parseLitres(typeLitres('99999')), 9999);
  check('litres negative text', parseLitres(typeLitres('-40')), 40);

  property('payment amount: null or a number above 0 with at most 2 decimals',
    fc.oneof(fc.string({ maxLength: 15 }), fc.stringMatching(/^[0-9.,]{0,12}$/)),
    (text) => {
      const a = parseAmount(typeAmount(text));
      if (a === null) return true;
      return Number.isFinite(a) && a > 0 && Math.abs(a * 100 - Math.round(a * 100)) < 1e-6 ? true : `got ${a}`;
    });
  check('amount "0" refused', parseAmount('0'), null);
  check('amount "0,00" refused', parseAmount('0,00'), null);
  check('amount "500,5"', parseAmount('500,5'), 500.5);
  check('amount "1.2.3" refused', parseAmount('1.2.3'), null);

  property('price: null or more than 0 and at most 5',
    fc.oneof(fc.string({ maxLength: 12 }), fc.stringMatching(/^[0-9.,]{0,8}$/)),
    (text) => {
      const p = parsePrice(text);
      return p === null || (Number.isFinite(p) && p > 0 && p <= 5) ? true : `got ${p}`;
    });
  check('price 0 refused', parsePrice('0'), null);
  check('price 0.001', parsePrice('0.001'), 0.001);
  check('price 5', parsePrice('5'), 5);
  check('price 5.001 refused', parsePrice('5.001'), null);
  check('price "0,42"', parsePrice('0,42'), 0.42);
  check('price "0.42"', parsePrice('0.42'), 0.42);
  check('price "1.2.3" refused', parsePrice('1.2.3'), null);
  check('price empty refused', parsePrice(''), null);

  property('payment period days: null or a whole number from 1 to 31',
    fc.string({ maxLength: 6 }),
    (text) => {
      const d = parsePeriodDays(text);
      return d === null || (Number.isInteger(d) && d >= 1 && d <= 31) ? true : `got ${d}`;
    });

  property('calvings field: a whole number from 0 to 99',
    fc.string({ maxLength: 10 }),
    (text) => {
      const n = parseCalvings(typeCalvings(text));
      return Number.isInteger(n) && n >= 0 && n <= 99 && !Object.is(n, -0) ? true : `got ${n}`;
    });
}

// ---------------------------------------------------------------- 2. Text fields

function textFields() {
  console.log('\n== Text fields (farm name, dairy name, treatment reason) ==');

  property('name: null, or 1 to 60 characters (an emoji is one character) without outer spaces',
    fc.oneof(
      fc.string({ maxLength: 80 }),
      fc.string({ unit: 'grapheme', maxLength: 80 }),
      fc.integer({ min: 0, max: 80 }).map((n) => '😀'.repeat(n)),
      fc.constant('😀'.repeat(10_000)),
    ),
    (text) => {
      const name = parseName(text);
      const length = [...text.trim()].length;
      if (name === null) return length >= 1 && length <= 60 ? `"${text.slice(0, 20)}" is ${length} characters but was refused` : true;
      return length >= 1 && length <= 60 && name === text.trim() ? true : 'accepted a bad name';
    });
  check('10000 characters refused', parseName('x'.repeat(10_000)), null);
  check('60 emoji accepted', parseName('😀'.repeat(60)) !== null, true);

  // The text is only ever shown and stored, never calculated with. Check that
  // it comes back out of the database unchanged and that drawing it does not break.
  property('treatment reason: any text is shown without breaking',
    reasonText,
    (reason) => {
      const line = historyText({ kind: 'treated', date: '2026-11-09', reason });
      return line.includes(reason.slice(1)) ? true : 'reason lost';
    }, 50);
}

// ---------------------------------------------------------------- 3. Dates and the phone's clock

function dates() {
  console.log('\n== Dates and the phone\'s clock ==');

  property('typed date: null, or a real date that reads back the same',
    fc.tuple(fc.integer({ min: 0, max: 99 }), fc.integer({ min: 0, max: 99 }), fc.integer({ min: 0, max: 9999 })),
    ([d, m, y]) => {
      const iso = parseDate(String(d), String(m), String(y));
      if (iso === null) return true;
      const back = fromIso(iso);
      return back.getFullYear() === y && back.getMonth() === m - 1 && back.getDate() === d ? true : `${d}.${m}.${y} became ${iso}`;
    }, 1000);
  check('31 February refused', parseDate('31', '2', '2026'), null);
  check('29 February 2026 (not a leap year) refused', parseDate('29', '2', '2026'), null);
  check('29 February 2028 accepted', parseDate('29', '2', '2028'), '2028-02-29');
  check('29 February 1900 style century refused', parseDate('29', '2', '2100'), null);
  check('day 0 refused', parseDate('0', '5', '2026'), null);
  check('empty day refused', parseDate('', '5', '2026'), null);

  property('typed date: every real date 1990-2100 is accepted',
    fc.integer({ min: 0, max: 40_000 }),
    (n) => {
      const iso = addDays(FIRST_DAY, n);
      const [y, m, d] = iso.split('-').map(Number);
      return parseDate(String(d), String(m), String(y)) === iso ? true : `${iso} refused`;
    }, 500);

  property('addDays / daysBetween agree for any day count, also across daylight saving',
    fc.tuple(isoDate, fc.integer({ min: -4000, max: 4000 })),
    ([iso, n]) => {
      const there = addDays(iso, n);
      return daysBetween(iso, there) === n && daysBetween(there, iso) === -n ? true : `${iso} + ${n} = ${there}, ${daysBetween(iso, there)} days apart`;
    }, 1000);
  property('toIso(fromIso(x)) is x',
    isoDate,
    (iso) => (toIso(fromIso(iso)) === iso ? true : `${iso} -> ${toIso(fromIso(iso))}`), 1000);
  property('addMonths never leaves a valid date',
    fc.tuple(isoDate, fc.integer({ min: -240, max: 240 })),
    ([iso, n]) => /^\d{4}-\d\d-\d\d$/.test(addMonths(iso, n)) ? true : `${iso} + ${n} months = ${addMonths(iso, n)}`);

  // Payment periods: 1-15 and 16-end of month.
  property('period: contains the day, starts on the 1st or 16th, ends on the 15th or the last day',
    isoDate,
    (iso) => {
      const p = periodOf(iso);
      if (!(p.start <= iso && iso <= p.end)) return `${iso} not inside ${p.start}..${p.end}`;
      const startDay = Number(p.start.slice(8));
      const lastDay = new Date(Number(p.end.slice(0, 4)), Number(p.end.slice(5, 7)), 0).getDate();
      const endDay = Number(p.end.slice(8));
      if (startDay === 1 && endDay !== 15) return `first half ends on ${endDay}`;
      if (startDay === 16 && endDay !== lastDay) return `second half ends on ${endDay}, month has ${lastDay}`;
      if (startDay !== 1 && startDay !== 16) return `starts on ${startDay}`;
      const length = daysOfPeriod(p).length;
      const expected = startDay === 1 ? 15 : lastDay - 15;
      return length === expected ? true : `${length} days instead of ${expected}`;
    }, 1000);
  property('period: the previous period ends the day before this one starts, and they never overlap',
    isoDate,
    (iso) => {
      const p = periodOf(iso);
      const before = previousPeriod(p);
      return addDays(before.end, 1) === p.start && before.end < p.start ? true : `${before.end} then ${p.start}`;
    }, 1000);
  for (const [name, day, length] of [
    ['16-31 (31-day month)', '2026-10-20', 16], ['16-30 (30-day month)', '2026-11-20', 15],
    ['February 16-28', '2026-02-20', 13], ['February 16-29 (leap year)', '2028-02-20', 14],
  ] as const) {
    const p = periodOf(day);
    check(`period ${name}`, [daysOfPeriod(p).length, p.end.slice(8)], [length, String(15 + length)]);
  }

  property('age: never negative, never NaN, even for a birth date in the future or a clock set to 1990 / 2035',
    fc.tuple(isoDate, isoDate, fc.constantFrom('milking' as const, 'young' as const)),
    ([birth, today, status]) => {
      const cow = { birthDate: birth, status } as CowData;
      const age = ageOf(cow, today);
      const months = monthsBetween(birth, today);
      if (!Number.isInteger(age.n) || age.n < 0 || !Number.isInteger(months) || months < 0) return `age ${age.n}, months ${months}`;
      return badText(ageText(cow, today)) ? 'bad age text' : true;
    }, 1000);

  property('days to calving: a whole number, even when the service is in the future or the clock is 1990 / 2035',
    fc.tuple(isoDate, isoDate),
    ([today, service]) => {
      const due = addDays(service, 283);
      const cow = deriveCow({
        id: 1, earTag: 1, breed: 'Holstein', birthDate: addDays(service, -900), motherEarTag: null, status: 'milking',
        calvingCount: 1, leftOn: null, leftReason: null, calvings: [], heats: [], treatments: [],
        breeding: [{ date: service, method: 'ai', expectedCalvingDate: due, confirmed: true }],
      }, today);
      return clean(cow.pregnancy) === true && cow.pregnancy?.daysToCalving === daysBetween(today, due)
        ? true : `daysToCalving ${cow.pregnancy?.daysToCalving}`;
    }, 500);

  // Daylight saving: the day count of a period and of its countdown must not shift.
  for (const zone of ['Europe/Podgorica', 'America/Sao_Paulo', 'America/Havana', 'Asia/Beirut', 'Australia/Lord_Howe']) {
    process.env.TZ = zone;
    property(`clock in ${zone}: days, periods and round trips stay exact (1990-2035)`,
      fc.tuple(isoDate, fc.integer({ min: -400, max: 400 })),
      ([iso, n]) => {
        const there = addDays(iso, n);
        if (daysBetween(iso, there) !== n) return `${iso} + ${n}: ${daysBetween(iso, there)}`;
        if (toIso(fromIso(there)) !== there) return `${there} does not round-trip`;
        const p = periodOf(iso);
        const days = daysOfPeriod(p);
        if (days.length < 13 || days.length > 16) return `period of ${days.length} days`;
        for (let i = 1; i < days.length; i++) if (daysBetween(days[i - 1], days[i]) !== 1) return `gap before ${days[i]}`;
        const left = daysBetween(iso, p.end);
        return left >= 0 && left <= 15 ? true : `${left} days to payday`;
      }, 400);
  }
  process.env.TZ = 'Europe/Podgorica';
  // The periods that contain the real 2026 changes (29 March and 25 October).
  for (const day of ['2026-03-20', '2026-10-20']) {
    const p = periodOf(day);
    check(`period ${p.start}..${p.end} crosses daylight saving: every day once`, daysOfPeriod(p).length, 16);
  }
}

// ---------------------------------------------------------------- 4. Cows, mothers, counts

function cows() {
  console.log('\n== Cows: derived values, mother links, counts ==');

  property('deriveCow: no NaN / Infinity / -0, every text builds, whatever the dates',
    todayAndHerd,
    ([today, list]) => {
      for (const data of list) {
        const cow = deriveCow(data, today);
        const bad = clean({ p: cow.pregnancy, g: cow.sortGroup });
        if (bad !== true) return bad;
        if (badText(noteText(cow.note, today)) || badText(ageText(cow, today))) return `bad text for ${JSON.stringify(cow.note)}`;
        for (const event of historyOf(cow, 50)) {
          if (event.kind === 'calved' && event.number < 1) return `calving number ${event.number}`;
          // (the treatment reason is the user's own text, so it may contain anything)
          if (event.kind !== 'treated' && badText(historyText(event))) return 'bad history text';
        }
        if (cow.withdrawalEndsOn !== null && cow.withdrawalEndsOn < today) return 'withdrawal already over but still set';
      }
      return true;
    });

  property('history: newest first, never longer than asked',
    todayAndHerd,
    ([today, list]) => {
      for (const data of list) {
        const events = historyOf(deriveCow(data, today), 3);
        if (events.length > 3) return 'too long';
        for (let i = 1; i < events.length; i++) if (events[i - 1].date < events[i].date) return 'not newest first';
      }
      return true;
    });

  property('sorting the herd: a consistent order, whatever order it arrives in',
    todayAndHerd.map(([today, list]) => [today, list.map((c, i) => ({ ...c, earTag: i + 1 }))] as const),
    ([today, list]) => {
      const views = list.map((c) => deriveCow(c, today));
      const a = [...views].sort(compareCows).map((c) => c.earTag);
      const b = [...views].reverse().sort(compareCows).map((c) => c.earTag);
      return JSON.stringify(a) === JSON.stringify(b) ? true : 'order depends on input order';
    });

  property('herd counts: groups add up to the herd, nobody is counted twice, animals that left are apart',
    todayAndHerd,
    ([today, list]) => {
      const views = list.map((c) => deriveCow(c, today));
      const counts = herdCounts(views);
      const away = views.filter((c) => c.leftOn !== null).length;
      if (clean(counts) !== true) return clean(counts);
      if (counts.milking + counts.dry + counts.young !== counts.all) return `${counts.milking}+${counts.dry}+${counts.young} != ${counts.all}`;
      if (counts.all + counts.left !== views.length || counts.left !== away) return 'in herd + left != total';
      if (counts.pregnant > counts.all) return 'more pregnant than cows';
      for (const filter of ['all', 'milking', 'dry', 'pregnant', 'young', 'left'] as Filter[]) {
        const shown = views.filter((c) => matchesFilter(c, filter)).length;
        const wanted = filter === 'left' ? counts.left : counts[filter];
        if (shown !== wanted) return `filter ${filter} lists ${shown}, counts say ${wanted}`;
      }
      return true;
    });

  property('attention list: at most 3, one row per cow, nobody who left',
    todayAndHerd,
    ([today, list]) => {
      const views = list.map((c) => deriveCow(c, today)).sort(compareCows);
      const items = attentionItems(views);
      const tags = items.map((i) => i.cow.id);
      if (items.length > 3 || new Set(tags).size !== tags.length) return 'too many or repeated';
      if (items.some((i) => i.cow.leftOn !== null)) return 'a cow that left is listed';
      return clean(items.map((i) => i.daysToCalving));
    });

  // Mother links: missing mother, own mother, two cows each other's mother.
  property('offspring lookup: finishes, and lists only animals that name her as mother (never herself)',
    todayAndHerd,
    ([today, list]) => {
      const views = list.map((c) => deriveCow(c, today));
      for (const cow of views) {
        const kids = offspringOf(cow, views);
        if (kids.some((k) => k.motherEarTag !== cow.earTag)) return 'a calf of someone else';
        if (kids.some((k) => k.id === cow.id)) return `#${cow.earTag} is listed as her own calf`;
      }
      return true;
    });
  check('own mother: not her own calf',
    offspringOf({ id: 1, earTag: 7, motherEarTag: 7 } as CowData, [{ id: 1, earTag: 7, motherEarTag: 7 } as CowData]).length, 0);
  check('two cows each other\'s mother: one calf each',
    [offspringOf({ id: 1, earTag: 1, motherEarTag: 2 } as CowData, [{ id: 1, earTag: 1, motherEarTag: 2 }, { id: 2, earTag: 2, motherEarTag: 1 }] as CowData[]).length,
      offspringOf({ id: 2, earTag: 2, motherEarTag: 1 } as CowData, [{ id: 1, earTag: 1, motherEarTag: 2 }, { id: 2, earTag: 2, motherEarTag: 1 }] as CowData[]).length],
    [1, 1]);
}

// ---------------------------------------------------------------- 5. Milk and payments

function milk() {
  console.log('\n== Milk, totals and payments ==');

  const today = '2026-11-09';
  property('current period: no NaN / Infinity / -0, and the totals are the sum of the days',
    fc.tuple(milkEntries(today), price, todays),
    ([entries, p, clock]) => {
      const entriesNow = entries.map((e) => ({ ...e, date: addDays(clock, daysBetween(today, e.date)) }));
      const period = periodOf(clock);
      const s = summarizePeriod(entriesNow, period, clock, p);
      const bad = clean(s);
      if (bad !== true) return bad;
      const inside = entriesNow.filter((e) => e.date >= period.start && e.date <= period.end);
      const sum = inside.reduce((a, e) => a + e.litres, 0);
      if (s.totalLitres !== sum) return `total ${s.totalLitres}, days add up to ${sum}`;
      if (s.loggedDays !== inside.length || s.loggedDays > s.days.length) return `logged days ${s.loggedDays}`;
      if (s.loggedDays === 0 && (s.averageLitres !== 0 || s.expectedLitres !== 0)) return 'average of nothing is not 0';
      if (s.expectedLitres < s.totalLitres) return 'expected is below what is already logged';
      if (Math.abs(s.totalEur - s.totalLitres * p) > 1e-6 * Math.max(1, s.totalEur)) return 'money does not match litres x price';
      return s.daysToPayday >= 0 && s.daysToPayday <= 15 ? true : `${s.daysToPayday} days to payday`;
    });

  property('today\'s tank starts inside the allowed range (0-9999), whatever was saved before',
    fc.tuple(milkEntries(today)),
    ([entries]) => {
      const n = suggestedTankLitres(entries, today);
      return Number.isInteger(n) && n >= 0 && n <= MAX_LITRES ? true : `starts at ${n}`;
    });

  property('payment account: paid = sum of payments, paid - due = surplus - remaining, in whole cents',
    fc.tuple(fc.integer({ min: 0, max: 100_000_000 }).map((c) => c / 100), received),
    ([due, payments]) => {
      const a = accountOf(due, payments);
      const bad = clean(a);
      if (bad !== true) return bad;
      const paid = payments.reduce((sum, p) => sum + cents(p.amountEur), 0);
      if (cents(a.paidEur) !== paid) return `paid ${a.paidEur}, payments add up to ${paid / 100}`;
      if (cents(a.dueEur) !== cents(due)) return 'due changed';
      if (cents(a.paidEur) - cents(a.dueEur) !== cents(a.surplusEur) - cents(a.remainingEur)) return 'paid - due != surplus - remaining';
      if (a.remainingEur > 0 && a.surplusEur > 0) return 'both owed and surplus';
      const expected = paid <= 0 ? 'unpaid' : paid >= cents(due) ? 'paid' : 'partial';
      return a.state === expected ? true : `state ${a.state}, expected ${expected}`;
    }, 1000);
  check('paid more than due: surplus, nothing remaining', ((a) => [a.remainingEur, a.surplusEur, a.state])(accountOf(100, [{ id: 1, paidOn: '2026-11-01', amountEur: 150.5 }])), [0, 50.5, 'paid']);
  check('paid nothing: unpaid', accountOf(100, []).state, 'unpaid');
  check('100 payments of 0.01 add up to exactly 1.00', accountOf(1, Array.from({ length: 100 }, (_, i) => ({ id: i, paidOn: '2026-11-01', amountEur: 0.01 }))).state, 'paid');

  property('payment history: periods add up to the milk entries; a price change never rewrites a saved period',
    fc.tuple(milkEntries(today), price, price, fc.array(fc.integer({ min: 0, max: 12 }), { maxLength: 4 })),
    ([entries, oldPrice, newPrice, saveWhich]) => {
      const current = periodOf(today);
      const upToNow = entries.filter((e) => e.date <= current.end);
      // Some finished periods were saved earlier with the old price.
      const records: PeriodRecord[] = [];
      let p = previousPeriod(current);
      const wanted = new Set(saveWhich);
      for (let i = 0; i < 13; i++, p = previousPeriod(p)) {
        if (!wanted.has(i)) continue;
        const l = upToNow.filter((e) => e.date >= p.start && e.date <= p.end).reduce((a, e) => a + e.litres, 0);
        if (l > 0) records.push({ period: p, litres: l, pricePerLitreEur: oldPrice, amountDueEur: roundCents(l * oldPrice), received: [] });
      }
      const list = pastPeriods(upToNow, records, current, newPrice, 1000);
      const bad = clean(list);
      if (bad !== true) return bad;
      // The days of a saved period are not re-read, so only check the sum for the unsaved ones.
      for (const item of list) {
        const saved = records.find((r) => r.period.start === item.period.start);
        const own = upToNow.filter((e) => e.date >= item.period.start && e.date <= item.period.end).reduce((a, e) => a + e.litres, 0);
        if (item.litres !== own) return `period ${item.period.start}: ${item.litres} L, entries add up to ${own}`;
        if (saved && item.amountDueEur !== saved.amountDueEur) return 'a saved period changed with the new price';
        if (!saved && item.amountDueEur !== roundCents(own * (Number.isFinite(newPrice) && newPrice > 0 ? newPrice : 0))) return 'unsaved period not at the new price';
      }
      const inPast = list.reduce((a, i) => a + i.litres, 0);
      const inCurrent = upToNow.filter((e) => e.date >= current.start).reduce((a, e) => a + e.litres, 0);
      const all = upToNow.reduce((a, e) => a + e.litres, 0);
      return inPast + inCurrent === all ? true : `past ${inPast} + current ${inCurrent} != all ${all}`;
    }, 200);

  property('payment line of a period: clean text even when the payment is dated before the period',
    fc.tuple(isoDate, received, fc.integer({ min: 0, max: 100_000_000 }).map((c) => c / 100)),
    ([clock, payments, due]) => {
      const period = periodOf(clock);
      const record = { period, litres: 100, pricePerLitreEur: 0.4, amountDueEur: due, received: payments };
      const line = stateLine({ ...record, account: accountOf(due, payments) }, clock);
      return badText(line) ? `bad text: ${line}` : true;
    });

  // By design the total is litres x price (it must match the amount due that is
  // saved and paid against), not the sum of the rounded rows. With a 3-decimal
  // price the rows can therefore differ from it, by at most half a cent per row.
  property('breakdown rows add up to the total shown, within half a cent per row',
    fc.tuple(fc.array(litres, { minLength: 1, maxLength: 16 }), price),
    ([list, p]) => {
      const total = roundCents(list.reduce((a, l) => a + l, 0) * (Number.isFinite(p) ? p : 0));
      const rows = list.reduce((a, l) => a + roundCents(l * p), 0);
      return Math.abs(total - rows) <= 0.005 * list.length + 1e-6 ? true : `total ${total}, rows add up to ${roundCents(rows)}`;
    });

  property('format helpers never print NaN / Infinity / -0',
    fc.oneof(fc.double({ noDefaultInfinity: false, noNaN: false }), fc.constantFrom(-0, -0.001, 1e21, -1e21)),
    (n) => {
      const out = [formatNumber(n), formatNumber(n, 2), formatEuro(n), formatEuro(n, 0)];
      return out.some(badText) ? `printed ${out.join(' | ')}` : true;
    }, 1000);
}

// ---------------------------------------------------------------- 6. Database: same tag twice, long text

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
type TestDb = ReturnType<typeof openTestDb>;
const sql = (d: TestDb) => d as unknown as SQLiteDatabase;

async function database() {
  console.log('\n== Database: the same ear tag twice, emoji and 10000 characters ==');
  const db = openTestDb();
  await migrate(db);
  const base = { breed: 'Holstein' as const, status: 'milking' as const, birthDate: '2020-01-01', motherEarTag: null, calvingCount: 0 };

  await addCow(sql(db), { ...base, earTag: 1042 });
  check('the same tag twice: the check says taken', await earTagProblem(sql(db), 1042), 'taken');
  let second = 'saved';
  try { await addCow(sql(db), { ...base, earTag: 1042 }); } catch { second = 'refused'; }
  check('the same tag twice: the database refuses it', second, 'refused');
  check('only one cow with that tag', (await loadCows(sql(db))).length, 1);

  const long = '😀 farm '.repeat(1500); // about 10000 characters with emoji
  await saveSettings(db, { farmName: long, dairyName: '🐄'.repeat(5000), pricePerLitreEur: 0.42, paymentPeriodDays: 15 });
  const settings = await loadSettings(db);
  check('farm name comes back unchanged', settings.farmName === long, true);
  check('dairy name comes back unchanged', settings.dairyName === '🐄'.repeat(5000), true);
  const data = await loadMilkData(sql(db), '2026-11-09');
  check('milk data still loads with huge names', data.settings.farmName.length, long.length);

  const cowId = (await loadCows(sql(db)))[0].id;
  await addTreatment(sql(db), cowId, '2026-11-01', 'x'.repeat(10_000), null);
  await addTreatment(sql(db), cowId, '2026-11-02', '😀'.repeat(5000), '2026-10-01'); // withdrawal ends before it started
  const loaded = (await loadCows(sql(db)))[0];
  check('treatment reason of 10000 characters is kept', loaded.treatments.some((x) => x.reason.length === 10_000), true);
  const view = deriveCow(loaded, '2026-11-09');
  check('withdrawal that ended before it started does not count', view.withdrawalEndsOn, null);
  check('history text with a huge reason builds', historyOf(view).every((e) => typeof historyText(e) === 'string'), true);
}

// ---------------------------------------------------------------- 7. Scale

async function scale() {
  console.log('\n== Scale: 5000 cows and 10 years of milk (times on this computer; a phone is several times slower) ==');
  const today = '2026-11-09';
  const db = openTestDb();
  await migrate(db);

  const t0 = performance.now();
  db.raw.exec('BEGIN');
  const addCowRow = db.raw.prepare('INSERT INTO cows (ear_tag, breed, birth_date, mother_ear_tag, status, calving_count) VALUES (?, ?, ?, ?, ?, ?)');
  const addCalving = db.raw.prepare('INSERT INTO calvings (cow_id, date) VALUES (?, ?)');
  const addService = db.raw.prepare('INSERT INTO breeding_events (cow_id, date, method, expected_calving_date, confirmed_pregnant) VALUES (?, ?, ?, ?, 1)');
  const addHeat = db.raw.prepare('INSERT INTO heat_events (cow_id, date) VALUES (?, ?)');
  const addTreat = db.raw.prepare('INSERT INTO treatments (cow_id, date, reason, withdrawal_ends_on) VALUES (?, ?, ?, ?)');
  for (let i = 1; i <= 5000; i++) {
    const status = i % 9 === 0 ? 'young' : i % 5 === 0 ? 'dry' : 'milking';
    const id = Number(addCowRow.run(1000 + i, i % 2 ? 'Simmental' : 'Holstein', addDays(today, -365 * (2 + (i % 8))), i > 10 && i % 3 === 0 ? 1000 + (i % 10) + 1 : null, status, i % 6).lastInsertRowid);
    for (let c = 0; c < 4; c++) addCalving.run(id, addDays(today, -300 * (c + 1)));
    for (let s = 0; s < 4; s++) addService.run(id, addDays(today, -280 * s - (i % 120)), s % 2 ? 'ai' : 'bull', addDays(today, -280 * s - (i % 120) + 283));
    for (let h = 0; h < 4; h++) addHeat.run(id, addDays(today, -21 * h));
    for (let x = 0; x < 3; x++) addTreat.run(id, addDays(today, -40 * x), 'Mastitis', x === 0 && i % 7 === 0 ? addDays(today, 3) : null);
  }
  const addMilk = db.raw.prepare('INSERT INTO milk_entries (date, litres) VALUES (?, ?)');
  for (let d = 0; d < 3653; d++) addMilk.run(addDays(today, -d), 300 + (d % 90));
  db.raw.exec('COMMIT');
  console.log(`     (filling the test database: ${Math.round(performance.now() - t0)} ms)`);

  const timed = async <T>(label: string, run: () => Promise<T> | T): Promise<T> => {
    const start = performance.now();
    const result = await run();
    console.log(`     ${label}: ${Math.round(performance.now() - start)} ms`);
    return result;
  };

  const data = await timed('Cows list: load 5000 cows with all their events', () => loadCows(sql(db)));
  const views = await timed('Cows list: work out every cow and sort', () => data.map((c) => deriveCow(c, today)).sort(compareCows));
  await timed('Cows list: counts + a filter + a search', () => {
    herdCounts(views);
    return views.filter((c) => matchesFilter(c, 'pregnant') && String(c.earTag).includes('42'));
  });
  await timed('Home: attention list', () => attentionItems(views));
  await timed('Cow detail: mother lookup + calves of one cow', () => offspringOf(views[0], views));
  const milkData = await timed('Milk screen: first load (saves 120 finished periods)', () => loadMilkData(sql(db), today));
  await timed('Milk screen: load again', () => loadMilkData(sql(db), today));
  await timed('Milk screen: this period + payment list', () => {
    const period = periodOf(today);
    summarizePeriod(milkData.entries, period, today, 0.42);
    return pastPeriods(milkData.entries, milkData.periods, period, 0.42);
  });

  check('5000 cows loaded', data.length, 5000);
  check('no NaN / Infinity / -0 at scale', clean(herdCounts(views)), true);
  check('counts add up at scale', ((c) => c.milking + c.dry + c.young === c.all)(herdCounts(views)), true);
  check('about 10 years of finished periods saved', milkData.periods.length >= 119, true);
}

// ---------------------------------------------------------------- run

async function main() {
  process.env.TZ = 'Europe/Podgorica'; // a zone with daylight saving, so those days are really tested
  numberFields();
  textFields();
  dates();
  cows();
  milk();
  await database();
  await scale();

  if (failures === 0) {
    console.log('\nAll properties hold.');
  } else {
    console.log(`\n${failures} FAILED:\n - ${failed.join('\n - ')}`);
  }
  process.exit(failures === 0 ? 0 : 1);
}

main();
