// Montenegrin has three plural forms (English has two):
//   one:  1, 21, 31 ...  (but not 11)        -> 1 dan, 21 dan
//   few:  2-4, 22-24 ... (but not 12-14)     -> 2 dana, 23 dana
//   many: everything else (0, 5-20, 25-30 ...) -> 5 dana, 12 dana
// Example: plural(n, 'dan', 'dana', 'dana').
export function plural<T>(n: number, one: T, few: T, many: T): T {
  const abs = Math.abs(Math.trunc(n));
  const last = abs % 10;
  const lastTwo = abs % 100;
  if (last === 1 && lastTwo !== 11) return one;
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return few;
  return many;
}
