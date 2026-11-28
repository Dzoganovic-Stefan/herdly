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
