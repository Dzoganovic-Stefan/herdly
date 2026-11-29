# Herdly

Mobile app for a small family dairy farm (20-70 cows, two breeds: Simmental and Holstein). It tracks the herd and the daily milk tank. Users are the family; more people may be added later.

Read these docs before writing code:

- `docs/product.md` - who it is for, what is in scope, priorities
- `docs/design-system.md` - colors, fonts, sizes, components (exact values from the mockups)
- `docs/screens.md` - every screen: layout, states, rules, sample data
- `docs/data-model.md` - entities, derived values, seed data

## Rules for working in this repo

- All file names, folder names, identifiers, comments, commit messages and docs are in English. (The owner chats in Serbian/Montenegrin, but the code base is English only.)
- The app must work with no internet. There is no connection in the barn. Everything is stored on the phone first; any sync comes later.
- UI text lives in one place (`src/i18n/en.ts`), never hard-coded in components, so Montenegrin can be added later. UI language for now is English. Currency is euro.
- Minimum text size is 12 px. Minimum touch target is 44 px. Keep the earthy, warm look from `docs/design-system.md`; do not restyle it.
- The owner can read and edit code (Java is the main language, basic React). Prefer plain, readable code over clever abstractions. Explain non-obvious choices in short comments.

## Tech stack (default, chosen by Claude; change it if there is a good reason and tell the owner)

- Expo (React Native) with TypeScript
- `expo-router` for navigation (4 bottom tabs: Home, Cows, Milk, Settings)
- `expo-sqlite` for local storage (offline first)
- Fonts: Fraunces and Plus Jakarta Sans via `@expo-google-fonts`

## Build order

1. Project setup, theme (design tokens), fonts, bottom tab bar, i18n file
2. Database schema, seed script with the sample herd from `docs/data-model.md`
3. Cows screen (list, search, filters) and Cow detail
4. Milk screen (log today's tank, chart, payments)
5. Home screen (reads from the same data)
6. Settings screen (fourth tab: farm name, dairy name, price per litre, payment period; developer tools in dev builds only)

Not in scope yet: land/acres, finance, inventory, weather forecast, accounts/login, cloud sync.

## Source of the design

The mockups were made in Claude Design (artifact "Farm App Mockups", screens `V4Home`, `V4Cows`, `V4Milk`). Earlier rounds (v1 to v3) are old; ignore them. All sample names and numbers in the mockups are sample data.
