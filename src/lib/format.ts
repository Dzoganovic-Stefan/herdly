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
