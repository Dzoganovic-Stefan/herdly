// Checking what the user typed on the Settings screen. Plain functions, no UI,
// so scripts/check-settings.ts can test them.
// Each function returns the clean value, or null when the text is not valid.

// Price per litre: 0.42 or 0,42 (many phones show a comma on the keypad).
// Up to 3 decimals, more than 0 and at most 5 EUR (a typo guard).
export function parsePrice(text: string): number | null {
  const clean = text.trim().replace(',', '.');
  if (!/^\d{1,2}(\.\d{1,3})?$/.test(clean)) return null;
  const value = Number(clean);
  return value > 0 && value <= 5 ? value : null;
}

// Whole number of days, 1 to 31.
export function parsePeriodDays(text: string): number | null {
  const clean = text.trim();
  if (!/^\d{1,2}$/.test(clean)) return null;
  const value = Number(clean);
  return value >= 1 && value <= 31 ? value : null;
}

// Farm and dairy names: not empty, at most 60 characters.
export function parseName(text: string): string | null {
  const clean = text.trim();
  // [...clean] counts whole characters: an emoji is one, not two.
  const length = [...clean].length;
  return length >= 1 && length <= 60 ? clean : null;
}
