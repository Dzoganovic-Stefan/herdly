import { t } from '../i18n/en';
import { fromIso } from './dates';

// "13 Nov" - the year is added only when it differs from the current one.
export function formatDay(iso: string, today: string): string {
  const date = fromIso(iso);
  const base = `${date.getDate()} ${t.dates.months[date.getMonth()]}`;
  return date.getFullYear() === fromIso(today).getFullYear() ? base : `${base} ${date.getFullYear()}`;
}

// "Mon 9 Nov"
export function formatDayWithWeekday(iso: string, today: string): string {
  return `${t.dates.weekdays[fromIso(iso).getDay()]} ${formatDay(iso, today)}`;
}

// "Mon, 9 Nov" (under the Home title; never shows the year).
export function formatHomeDate(iso: string): string {
  const date = fromIso(iso);
  return `${t.dates.weekdays[date.getDay()]}, ${date.getDate()} ${t.dates.months[date.getMonth()]}`;
}

// "1-15 Nov" (a payment period never spans two months).
export function formatPeriod(period: { start: string; end: string }): string {
  const start = fromIso(period.start);
  const end = fromIso(period.end);
  return `${start.getDate()}-${end.getDate()} ${t.dates.months[end.getMonth()]}`;
}

// Numbers with a comma between thousands: 3032 -> "3,032".
// Written by hand because Intl is not reliable on every phone.
export function formatNumber(value: number, decimals = 0): string {
  const [whole, fraction] = value.toFixed(decimals).split('.');
  const withCommas = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return fraction ? `${withCommas}.${fraction}` : withCommas;
}

// Euro amounts. Pass decimals = 2 for exact money, 0 for "about" figures.
export function formatEuro(value: number, decimals = 2): string {
  return `€${formatNumber(value, decimals)}`;
}
