// Date helpers. The database stores dates as ISO strings "YYYY-MM-DD".
// We always work with local dates (the farm's own calendar day), never UTC,
// so "today" does not jump at the wrong hour.

export function toIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function fromIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayIso(): string {
  return toIso(new Date());
}

// Add (or subtract, with a negative number) whole days to an ISO date.
export function addDays(iso: string, days: number): string {
  const date = fromIso(iso);
  date.setDate(date.getDate() + days);
  return toIso(date);
}

// Whole days from a to b (positive when b is later).
export function daysBetween(a: string, b: string): number {
  const ms = fromIso(b).getTime() - fromIso(a).getTime();
  // Math.round because daylight saving makes some days 23 or 25 hours long.
  return Math.round(ms / 86_400_000);
}

export function addMonths(iso: string, months: number): string {
  const date = fromIso(iso);
  date.setMonth(date.getMonth() + months);
  return toIso(date);
}

// Builds an ISO date from typed day, month and year. Returns null when the
// date does not exist (e.g. 31 Feb) or is clearly a typo.
export function parseDate(day: string, month: string, year: string): string | null {
  const d = Number(day);
  const m = Number(month);
  const y = Number(year);
  if (![d, m, y].every(Number.isInteger) || y < 1990 || y > 2100) return null;
  const date = new Date(y, m - 1, d);
  // JavaScript rolls 31 Feb over into March, so check that nothing moved.
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  return toIso(date);
}

// Whole months from a past date to today (a month counts when the day of month is reached).
export function monthsBetween(from: string, to: string): number {
  const a = fromIso(from);
  const b = fromIso(to);
  let months = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
  if (b.getDate() < a.getDate()) months--;
  return Math.max(0, months);
}
