// Run with: npm run check:i18n
// Checks that Montenegrin (me.ts) and English (en.ts) have exactly the same
// keys, that nothing is empty, and that the plural and format rules work.

import { dictionaries, plural, setLanguage } from '../src/i18n';
import {
  formatDay, formatDayWithWeekday, formatEuro, formatHomeDate, formatInputNumber, formatNumber, formatPeriod,
} from '../src/lib/format';

let failures = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`}`);
}

// Every path to a text, e.g. "cows.note.heat". A function counts as one key.
function keysOf(value: unknown, prefix = ''): string[] {
  if (value === null || typeof value !== 'object') return [prefix];
  if (Array.isArray(value)) return [`${prefix}[${value.length}]`];
  return Object.entries(value).flatMap(([k, v]) => keysOf(v, prefix ? `${prefix}.${k}` : k));
}

const { me, en } = dictionaries;
const meKeys = keysOf(me);
const enKeys = keysOf(en);
check('same number of keys', meKeys.length, enKeys.length);
check('keys missing in me.ts', enKeys.filter((k) => !meKeys.includes(k)), []);
check('extra keys in me.ts', meKeys.filter((k) => !enKeys.includes(k)), []);

// No empty text.
function emptyTexts(value: unknown, prefix = ''): string[] {
  if (typeof value === 'string') return value.trim() === '' ? [prefix] : [];
  if (Array.isArray(value)) return value.flatMap((v, i) => emptyTexts(v, `${prefix}[${i}]`));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) => emptyTexts(v, prefix ? `${prefix}.${k}` : k));
  }
  return [];
}
check('no empty text in me.ts', emptyTexts(me), []);
check('no empty text in en.ts', emptyTexts(en), []);

check(
  '12 months, 12 long months, 7 weekdays',
  [me.dates.months.length, me.dates.monthsLong.length, me.dates.weekdays.length],
  [12, 12, 7],
);

// Plain texts that are still identical to English are probably not translated yet.
const SAME_IS_FINE = new Set([
  'breeds.Simmental', 'breeds.Holstein', 'cowDetail.noMother', 'milk.tank.litresUnit',
  'settings.languageNames.me', 'settings.languageNames.en', 'treatmentForm.reasonChips[0]', // Mastitis
]);
function sameText(a: unknown, b: unknown, prefix = ''): string[] {
  if (typeof a === 'string' && typeof b === 'string') return a === b && !SAME_IS_FINE.has(prefix) ? [prefix] : [];
  if (Array.isArray(a) && Array.isArray(b)) return a.flatMap((v, i) => sameText(v, b[i], `${prefix}[${i}]`));
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    return Object.entries(a).flatMap(([k, v]) =>
      sameText(v, (b as Record<string, unknown>)[k], prefix ? `${prefix}.${k}` : k));
  }
  return [];
}
check('texts still identical to English', sameText(me, en), []);

// ---- Plural forms (1 dan, 2 dana, 5 dana, 21 dan ...) ----
const form = (n: number) => plural(n, 'one', 'few', 'many');
check('1 -> one', form(1), 'one');
check('2, 3, 4 -> few', [form(2), form(3), form(4)], ['few', 'few', 'few']);
check('0, 5, 9, 10 -> many', [form(0), form(5), form(9), form(10)], ['many', 'many', 'many', 'many']);
check('11-14 -> many', [form(11), form(12), form(13), form(14)], ['many', 'many', 'many', 'many']);
check('21 -> one, 22, 24 -> few, 25 -> many', [form(21), form(22), form(24), form(25)], ['one', 'few', 'few', 'many']);
check('101 -> one, 111, 112 -> many, 122 -> few', [form(101), form(111), form(112), form(122)], ['one', 'many', 'many', 'few']);

// ---- Texts that use the plural rule ----
const inDays = me.cows.note.calvingIn;
for (const [n, word] of [[1, 'dan'], [2, 'dana'], [5, 'dana'], [11, 'dana'], [21, 'dan'], [22, 'dana'], [25, 'dana']] as const) {
  check(`me: calving in ${n} ${word}`, inDays(n).endsWith(`${n} ${word}`), true);
}
check(
  'me: 1 mjesec, 3 mjeseca, 8 mjeseci',
  [me.cows.age.months(1), me.cows.age.months(3), me.cows.age.months(8)],
  ['1 mjesec', '3 mjeseca', '8 mjeseci'],
);
check(
  'me: 1 godina, 4 godine, 5 godina',
  [me.cows.age.years(1), me.cows.age.years(4), me.cows.age.years(5)],
  ['1 godina', '4 godine', '5 godina'],
);

// ---- Numbers, money and dates in Montenegrin ----
setLanguage('me');
check('me: 3032 -> 3.032', formatNumber(3032), '3.032');
check('me: 2528.82 EUR -> 2.528,82 €', formatEuro(2528.82), '2.528,82 €');
check('me: about 1273 EUR -> 1.273 €', formatEuro(1273.44, 0), '1.273 €');
check('me: input 0,42 and 2528,82', [formatInputNumber(0.42), formatInputNumber(2528.82, 2), formatInputNumber(1)], ['0,42', '2528,82', '1']);
check('me: 9. nov', formatDay('2026-11-09', '2026-11-09'), '9. nov');
check('me: year shown for another year', formatDay('2027-01-03', '2026-11-09'), '3. jan 2027');
check('me: pon, 9. nov', formatHomeDate('2026-11-09'), 'pon, 9. nov');
check('me: pon 9. nov', formatDayWithWeekday('2026-11-09', '2026-11-09'), 'pon 9. nov');
check('me: 1-15. nov', formatPeriod({ start: '2026-11-01', end: '2026-11-15' }), '1-15. nov');

// ---- English must keep working ----
setLanguage('en');
check('en: input 0.42 and 2528.82', [formatInputNumber(0.42), formatInputNumber(2528.8, 2)], ['0.42', '2528.80']);
check('en: 3032 -> 3,032', formatNumber(3032), '3,032');
check('en: €2,528.82', formatEuro(2528.82), '€2,528.82');
check(
  'en: 9 Nov, Mon, 9 Nov, 1-15 Nov',
  [formatDay('2026-11-09', '2026-11-09'), formatHomeDate('2026-11-09'), formatPeriod({ start: '2026-11-01', end: '2026-11-15' })],
  ['9 Nov', 'Mon, 9 Nov', '1-15 Nov'],
);

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
