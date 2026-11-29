// Design tokens, copied exactly from docs/design-system.md.
// Use these instead of typing hex codes or font names in components.

export const colors = {
  background: '#FBF3EA', // screen background
  ink: '#2A1A0F', // main text
  muted: '#6B5444', // secondary text, inactive icons
  heading: '#5A2D0C', // screen titles, stepper symbols
  primary: '#7A3E12', // primary buttons, active tab, links
  hero: '#6B3410', // dark hero cards
  heroLabel: '#F6D7B5', // small labels on hero cards
  heroSub: '#FBE9D6', // secondary text on hero cards
  card: '#FFFAF4', // cards and tab bar
  cardBorder: '#EEDFCF', // card borders, tab bar top border
  divider: '#F1E3D3', // lines between list rows
  inputBorder: '#E3CDB5', // input and chip borders
  chipFill: '#F6E3CF', // neutral tag chip, plus button
  accent: '#D9822B', // today's bar and highlights
  accentSoft: '#E9A04F', // delivered-day segments on Home
  accentInk: '#9A4A12', // today's day label
  white: '#FFFFFF',
  dangerCardBg: '#FBEEEA', // cow health danger card
  dangerCardBorder: '#F1C9BE',
};

// Status pairs: background + text. Use for badges, chips and note lines.
export const status = {
  good: { bg: '#E2EEDD', text: '#2C5A29' }, // milking / saved
  danger: { bg: '#F7DCD5', text: '#8E2C1B' }, // withdrawal / not logged
  warning: { bg: '#FBE6CC', text: '#7A4410' }, // heat / young
  info: { bg: '#E1EBF4', text: '#24527A' }, // pregnant / calving
  neutral: { bg: '#E6E1DA', text: '#4A3F36' }, // dry
  cold: { bg: '#E3E4E6', text: '#3E4A56' }, // frost
};

// Font family names as registered by useFonts in src/app/_layout.tsx.
// In React Native each weight is its own font name (no fontWeight needed).
export const fonts = {
  heading: 'Fraunces_700Bold',
  headingSemi: 'Fraunces_600SemiBold',
  body: 'PlusJakartaSans_400Regular',
  bodyMedium: 'PlusJakartaSans_500Medium',
  bodySemi: 'PlusJakartaSans_600SemiBold',
  bodyBold: 'PlusJakartaSans_700Bold',
  bodyHeavy: 'PlusJakartaSans_800ExtraBold',
};

// Type sizes in px. Minimum is 12, never go below.
export const fontSizes = {
  screenTitle: 26, // mockups use 26-28
  cowTag: 40,
  sectionTitle: 18,
  cardTitle: 15,
  body: 14,
  label: 12,
  heroNumber: 34,
  statNumber: 22,
  countdown: 30,
};

// Spacing and shape.
export const layout = {
  screenPadding: 20,
  // Floating tab bar (see src/app/(tabs)/_layout.tsx)
  tabBarHeight: 64, // radius is half of this
  tabBarSideMargin: 16, // gap to the left and right screen edges
  tabBarMinBottom: 12, // gap below the bar when the phone has no bottom inset
  tabBarBreathing: 16, // extra space kept free above the bar in every screen
  tabPillWidth: 60,
  tabPillHeight: 36,
  minTouch: 44, // minimum touch target
  cardRadius: 20, // mockups use 18-22
  pillHeight: 50,
  pillRadius: 25,
  stepperSize: 52,
  stepperRadius: 16,
  tagChipRadius: 12,
  badgeRadius: 9,
  filterChipHeight: 44,
  filterChipRadius: 22,
};
