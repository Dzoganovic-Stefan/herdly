// All UI text lives here, never in components, so Montenegrin can be added
// later as a second file (e.g. src/i18n/me.ts) with the same shape.
// Screens add their own sections to this object as they are built.

export const en = {
  tabs: {
    home: 'Home',
    cows: 'Cows',
    milk: 'Milk',
  },
  // Placeholder text shown until each screen is built (build order steps 3-5).
  placeholder: {
    home: 'Home screen coming soon',
    cows: 'Cows screen coming soon',
    milk: 'Milk screen coming soon',
  },
};

export type Strings = typeof en;

// Only English for now. When a second language exists, pick it here.
export const t: Strings = en;
