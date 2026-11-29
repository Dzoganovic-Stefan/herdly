import { t } from '../i18n';
import { fromIso } from './dates';

// Dates and numbers follow the active language (src/i18n): the order of the
// parts, the punctuation and the separators come from the dictionary.

// "13 Nov" / "13. nov" - the year is added only when it differs from the current one.
export function formatDay(iso: string, today: string): string {
  const date = fromIso(iso);
  const month = t.dates.months[date.getMonth()];
  return date.getFullYear() === fromIso(today).getFullYear()
    ? t.dates.dayMonth(date.getDate(), month)
    : t.dates.dayMonthYear(date.getDate(), month, date.getFullYear());
}

// "Mon 9 Nov"
export function formatDayWithWeekday(iso: string, today: string): string {
  return t.dates.weekdayDate(t.dates.weekdays[fromIso(iso).getDay()], formatDay(iso, today));
}

// "Mon, 9 Nov" (under the Home title; never shows the year).
export function formatHomeDate(iso: string): string {
  const date = fromIso(iso);
  return t.dates.homeDate(t.dates.weekdays[date.getDay()], date.getDate(), t.dates.months[date.getMonth()]);
}

// "1-15 Nov" (a payment period never spans two months).
export function formatPeriod(period: { start: string; end: string }): string {
  const start = fromIso(period.start);
  const end = fromIso(period.end);
  return t.dates.period(start.getDate(), end.getDate(), t.dates.months[end.getMonth()]);
}

// Numbers with the language's separators: 3032 -> "3,032" (English) or "3.032" (Montenegrin).
// Written by hand because Intl is not reliable on every phone.
// Never prints "NaN", "Infinity" or "-0": a number that is not finite counts as 0,
// and a tiny negative that rounds to zero is written as plain 0.
export function formatNumber(value: number, decimals = 0): string {
  const { thousandsSeparator, decimalSeparator } = t.numbers;
  const text = (Number.isFinite(value) ? value : 0).toFixed(decimals).replace(/^-(0(\.0+)?)$/, '$1');
  const [whole, fraction] = text.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, thousandsSeparator);
  return fraction ? `${grouped}${decimalSeparator}${fraction}` : grouped;
}

// Euro amounts. Pass decimals = 2 for exact money, 0 for "about" figures.
export function formatEuro(value: number, decimals = 2): string {
  return t.numbers.euro(formatNumber(value, decimals));
}

// A number as it is typed into an input field: the active language's decimal
// separator, no thousands separator ("0,42" or "2528,82" in Montenegrin).
// Pass `decimals` for a fixed count (money); leave it out to keep the number as is.
export function formatInputNumber(value: number, decimals?: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const text = decimals === undefined ? String(safe) : safe.toFixed(decimals);
  return text.replace('.', t.numbers.decimalSeparator);
}
