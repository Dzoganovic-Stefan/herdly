// The cow head of the app icon. These are the SAME paths as `cow` in
// src/components/Icon.tsx (24 x 24 box); scripts/check-config.ts compares the two
// files so they cannot drift apart. COW_STROKE is the same 2 px as in the
// tab bar (design system: stroke 1.9-2.2).
export const COW_PATHS: string[] = [
  'M7 8c0-2 1.5-3 5-3s5 1 5 3v6.5c0 2.5-2 4.5-5 4.5s-5-2-5-4.5V8z',
  'M7 8 3.5 6M17 8l3.5-2',
  'M9.5 11.5v.01M14.5 11.5v.01',
  'M9.5 16.5h5',
];
export const COW_STROKE = 2;
