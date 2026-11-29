// What the user types into number fields, as plain functions (no UI), so the
// same rules are used by the forms and by the check scripts.
// "type..." functions clean the text while it is typed; "parse..." functions
// turn the finished text into a number, or null when it is not valid.

export const digitsOnly = (text: string) => text.replace(/\D/g, '');

// Ear tag field: digits only, at most 9.
export const typeEarTag = (text: string) => digitsOnly(text).slice(0, 9);

// A positive whole number, or null.
export function parseEarTag(text: string): number | null {
  const tag = Number(text);
  if (!text || !Number.isInteger(tag) || tag <= 0) return null;
  return tag;
}

// The optional mother field of the cow form: empty means no mother. "0" or "000"
// is not an ear tag, so it also means no mother (it used to be saved as tag 0).
export const parseMotherTag = (text: string): number | null => parseEarTag(text);

// "Calvings so far" field: digits only, at most 2; empty means 0.
export const typeCalvings = (text: string) => digitsOnly(text).slice(0, 2);
export const parseCalvings = (text: string): number => Number(text || '0');

// Today's tank: whole litres, 0 to 9999.
export const MAX_LITRES = 9999;
export const clampLitres = (n: number) => Math.max(0, Math.min(MAX_LITRES, n));
export const typeLitres = (text: string) => digitsOnly(text).slice(0, 4);
export function parseLitres(text: string): number | null {
  const n = parseInt(text, 10);
  return Number.isNaN(n) ? null : clampLitres(n);
}

// Payment amount: "500,00" and "500.00" both work; at most 2 decimals, more than 0.
export const typeAmount = (text: string) => text.replace(/[^0-9.,]/g, '').slice(0, 10);
export function parseAmount(text: string): number | null {
  const normalized = text.replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const value = Number(normalized);
  return value > 0 ? value : null;
}
