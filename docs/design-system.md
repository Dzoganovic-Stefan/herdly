# Design system (from the v4 mockups)

Mockup canvas: 390 x 844 px phone screen. Content padding 20 px left and right, 20 px top. The bottom tab bar floats (see below).

## Fonts

- Headings and big numbers: Fraunces, weight 600/700
- Everything else: Plus Jakarta Sans, weights 400, 500, 600, 700, 800

Type sizes used: screen title 26-28 (Fraunces 700), cow tag title 40, section title 18 (700), card title 15 (700), body 13-14, label/caption 12 (never smaller), hero number 34 (800, letter-spacing -0.02em), small stat number 22 (800), countdown numbers 30-32 (Fraunces 700). Small uppercase labels: 12 px, weight 800, letter-spacing 0.08em.

## Colors

| Token | Hex | Use |
|---|---|---|
| background | #FBF3EA | screen background |
| ink | #2A1A0F | main text |
| muted | #6B5444 | secondary text, inactive icons |
| heading | #5A2D0C | screen titles, stepper symbols |
| primary | #7A3E12 | primary buttons, active tab, links |
| hero | #6B3410 | dark hero cards (milk, breeding countdown) |
| hero-label | #F6D7B5 | small labels on hero cards |
| hero-sub | #FBE9D6 | secondary text on hero cards |
| card | #FFFAF4 | cards and tab bar |
| card-border | #EEDFCF | card borders, tab bar top border |
| divider | #F1E3D3 | lines between list rows |
| input-border | #E3CDB5 | input and chip borders |
| chip-fill | #F6E3CF | neutral tag chip, plus button |
| accent | #D9822B | today's bar and highlights |
| accent-soft | #E9A04F | delivered-day segments on Home |
| accent-ink | #9A4A12 | today's day label |

Status pairs (background / text):

| Meaning | Background | Text |
|---|---|---|
| good / milking / saved | #E2EEDD | #2C5A29 |
| danger / withdrawal / not logged | #F7DCD5 | #8E2C1B |
| warning / heat / young | #FBE6CC | #7A4410 |
| info / pregnant / calving | #E1EBF4 | #24527A |
| neutral / dry | #E6E1DA | #4A3F36 |
| cold / frost | #E3E4E6 | #3E4A56 |

Danger card variant (cow health): background #FBEEEA, border #F1C9BE.

## Shape

- Cards: radius 18-22, 1 px border (card-border), background card
- Pills and primary buttons: height 50, radius 25
- Round add button: 52 x 52
- Stepper buttons (+/-): 52 x 52, radius 16
- Tag chip (ear tag): radius 12, width 54-60, weight 800
- Status badge: radius 8-10, 12 px text, weight 800
- Filter chip: height 44, radius 22, 1.5 px border; selected = primary fill with white text and light count
- Search field: height 50, radius 25, 1.5 px border

## Components

- **Bottom tab bar**: floating, fully rounded, icons only (no visible labels). 4 equal slots (Home, Cows, Milk, Settings). Bar is 64 px tall (radius 32), `card` fill with a 1 px `card-border`, 16 px from the left and right edges, and above the bottom safe-area inset (at least 12 px from the screen bottom). A soft shadow (ink, 12% opacity, 4 px down, 12 px blur, elevation 8 on Android) makes it read as floating, because card and background colours are close. Active tab: a 60 x 36 pill (fully round) filled `chip-fill` around a 24 px icon in `primary`. Inactive: no pill, icon in `muted`. The whole slot is the touch target (at least 44 px). Every tab has an accessibility label from `t.tabs.*` so screen readers still announce it. The bar sits on top of the screens and reserves no space, so every screen adds `useTabBarSpace()` (bar height + bottom gap + 16 px) as bottom padding; sheets are full-screen modals and cover the bar.
- **Hero card** (dark brown): small uppercase label, big number, supporting line, optional right-side stat.
- **Stat tile**: card with big number (22, weight 800) and 12 px label. 4 across with 8 px gap.
- **List row**: min height 62-66, tag chip left, two text lines in the middle, badge and chevron on the right, 1 px divider between rows.
- **Status badge**: small colored pill using the status pairs.
- **Back button**: 44 px tall pill with chevron and label ("All cows").
- **Bar chart** (milk): 15 columns, 64 px tall plot, max scale 420 L, bars primary color, today's bar accent, days without data are dashed outlines (today's dashed in accent). Day numbers under bars, today's in bold accent-ink.

Icons are simple 24 px line icons (stroke 1.9-2.2, round caps): home, cow head, milk bottle, plus, search, chevron, check, back chevron, frost snowflake.
