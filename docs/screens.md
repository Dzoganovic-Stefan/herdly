# Screens

Four bottom tabs: Home, Cows, Milk, Settings. Settings was added after the mockups (it is not in V4). The text in this file is English. The app ships in Montenegrin (default) and English, switchable in Settings; Montenegrin writes numbers as `3.032` and `2.528,82 €` and dates as `9. nov`, `pon, 9. nov`, `1-15. nov`. All numbers and names below are sample data; the real app reads everything from the local database (see `data-model.md`). Dates in the mockups assume "today" is Mon 9 Nov 2026.

## 1. Home ("Front page")

Top to bottom:

1. **Header**
   - Title "Good morning" (Fraunces 26). Under it: farm name and date, e.g. "Sunny Acres Farm · Mon, 9 Nov" (farm name is a setting).
   - Right: green pill "Saved offline" with a check icon (data is stored on the phone, syncs when online).
2. **Milk hero card** (dark brown, tapping opens Milk)
   - Label: "Milk · payday 15 Nov". Right chip: "Today not logged" (danger colors) when today's tank is missing, otherwise a green "Logged" chip.
   - Big number: litres so far this period (e.g. "3,032 L"). Line under it: "so far this period · about €1,273" (litres x price per litre).
   - Right side: big number of days to payday ("6") with "days to payday".
   - Strip of 15 small segments (one per day of the period): delivered days accent-soft, today card color, future days translucent white.
   - Footer line: "8 of 15 days delivered · tap to log today's tank".
3. **Herd tiles** (tapping opens Cows): four tiles - Cows (total), Milking (green number), Dry, Pregnant (blue number).
4. **Needs attention**: section title with a "All cows" link on the right. A card with up to 3 rows, each row = ear tag chip + title + subtitle, tapping opens that cow:
   - Blue chip, "Calving in 4 days", "Due 13 Nov · bull · move to calving pen"
   - Red chip, "Keep milk out of the tank", "Treatment withdrawal until 11 Nov"
   - Amber chip, "Heat expected today", "Call the vet for AI, or use the bull"
   The list is built from the same rules as the Cows screen (see below), most urgent first.
5. **Weather card** (static in v4): snowflake icon tile, "Frost tonight, down to -2 degrees", "Check the water troughs in the morning", current temperature "7 degrees" on the right. Real weather is a later feature; keep the card but it can be hidden until weather exists.

## 2. Cows

### List view

- Header: title "Cows", summary line "46 cows · 35 milking · 2 breeds" (computed). Round primary "+" button on the right (add a cow, label "Add a cow").
- Search field, numeric keyboard, placeholder "Search by ear tag, e.g. 1042". Only digits are accepted.
- Filter chips with counts: All, Milking, Dry, Pregnant, Young, Left. One selected at a time (default All). Pregnant counts cows regardless of milking/dry status. All, the other counts, the herd tiles on Home and the attention list leave out animals that have left. **Left** is the archive: sold, died or other, with the date. Its rows show "Left the herd · Sold 8 Nov" and a badge with the reason, and open like any cow.
- Scrollable list card. Each row: ear tag chip (`#1042`), then "Breed · age" (e.g. "Simmental · 4 years" or "5 months" for young), then a colored note line, then a status badge (Milking green, Dry neutral, Young amber) and a chevron.
- Empty states (see also "Empty states" at the end): empty herd = a card "No cows yet" with a short text and an "Add a cow" button, and the summary line reads "No cows yet"; a search with no match = "No cow with that tag in this group."; a group with no cows = "No cows in this group."; the Left list with nobody = "No animal has left the herd."

Note line rules (first match wins) and tag chip colors:

| Condition | Note text | Colors |
|---|---|---|
| has left the herd | "Left the herd · {reason} {date}" | neutral |
| in milk withdrawal | "Milk out of tank until {date}" | red |
| heat expected today | "Heat expected today" | amber |
| pregnant and due in 30 days or less | "Calving in {n} days" | blue |
| pregnant | "Pregnant · due {date}" | neutral |
| young (calf/heifer) | "Mother #{tag}" | neutral |
| otherwise, born on the farm (has a mother ear tag) | "Mother #{tag}" | neutral |
| otherwise | "Not pregnant" | neutral |

Sort order: due within 7 days first, then withdrawal, then heat, then due within 30 days (soonest first), then everyone else by ear tag.

Tapping a row opens the cow detail (replaces the list; back button returns to the list with filter and search kept).

### Cow detail

- Back pill "All cows".
- Big "Ear tag" label and `#1042` (Fraunces 40), status badge on the right.
- Info tiles: Breed, Age, and Calvings (not shown for young animals, who have none).
- **Left the herd**: an animal that has left shows a banner "Left the herd" with the date and reason, no Breeding or Health card, and only the "Edit cow" button. Its history stays, with "Left the herd (sold)" on top. A calf whose mother has left still shows "Mother #1011"; the mother's chip opens her detail, with "Left the herd" next to it.
- **Family card**: shown when the animal has a mother ear tag, is young, or has calves. Row "Mother": her ear tag as a tappable chip (plain number if she is not in the app, "—" if unknown). Row "Calves": the animals whose `mother_ear_tag` is this cow, as tappable chips (looked up in the loaded herd). A cow born on the farm keeps showing her mother for life, whatever her status. Tapping a chip opens that animal.
- **Breeding card**:
  - Pregnant: dark hero card. Title "Pregnant · insemination (AI)" or "Pregnant · bull"; line "Served {date} · due {date}"; big countdown number with "days to calving" on the right. Due date = service date + 283 days.
  - Young: neutral card, "Too young to breed", "First service at about 15 months".
  - Heat expected: amber card, "Heat expected today", "Last calving {date} · call the vet or use the bull".
  - Otherwise: neutral card, "Not pregnant", "Watch for heat in the next 3 weeks".
- **Health card**: normal = "Healthy" in green, "No treatments in the last 30 days". Withdrawal = red-tinted card, "Keep her milk out of the tank", "Withdrawal period ends 11 Nov, in 2 days".
- **History**: last 3 events (the birth event is listed for young animals and any cow with a mother ear tag), each with a date on the left and text on the right (e.g. "Inseminated (AI) by the vet", "Served by the bull", "Calved, calving no. 3", "Born to #1011", "Treated for mastitis by the vet").
- Buttons: "Heat or service" (primary), "Record calving" (only while pregnant), "Add treatment" (outline), and "Dry off" (milking cow) or "Back to milking" (dry cow). In the mockup they do nothing; build the forms:
  - Heat or service: date, method (AI or bull). Saving a service sets pregnancy with expected calving date +283 days.
  - Add treatment: date, what for, withdrawal end date (optional).
  - Record calving: date (default today, not before the day after the service). Saving ends the pregnancy (she reads "Not pregnant", leaves the Home attention list), adds 1 to calvings, sets her status to milking (also for a young animal) and adds "Calved, calving no. N" to History. Then the **calf form** opens: ear tag, breed (mother's), birth date (the calving date), mother = the cow that calved, status young, calvings 0. The ear tag is often unknown, so "Not now" skips it and the calf can be added later with "Add a cow".
  - Edit cow: the same form as "Add a cow" (ear tag, breed, birth date, mother, group, calvings), filled in. The mother field is always there, because a cow born on the farm keeps her mother. The ear tag must be unique, also against animals that have left ("This ear tag belonged to an animal that has left the herd. Ear tags are not reused."). Changing the ear tag moves her calves to the new tag.
  - Remove from herd: reason (sold / died / other) and date (default today, not before her birth). She is archived, not deleted.
  - Dry off / Back to milking change only the status. Real cycle: served -> pregnant -> dry (about two months before calving) -> calved -> milking.

## 3. Milk

- Header: title "Milk"; subtitle "{dairy name} collects daily · paid every 15 days".
- **Period hero card**: label "This period · 1-15 Nov"; big total litres; "so far · about €{total x price}"; right box "6 days to payday". Bottom row: "Expected by 15 Nov" and "about {litres} L · €{amount}", where expected litres = total so far + (average per logged day x days not yet logged).
- **Today's tank card**: title "Today's tank · Mon 9 Nov"; chip "Not logged yet" (red) or "Saved" (green).
  - Stepper: "-" button (outline), big litres value, "+" button (soft fill). Each tap changes 5 L. Under the number: "worth €{amount} at €0.42 per litre". Starting value is yesterday's litres (sample: 380).
  - Button: "Save today's tank"; after saving it reads "Update today's tank".
  - Allow typing an exact value too (tap the number), the stepper alone is slow for big corrections.
- **Litres per day chart**: title and "average {n} L a day". 15 columns for the 15 days of the period (see design system for bar styles). Provide an accessible text description (e.g. "Litres collected each day from 1 to 15 November. 8 days logged, average 379 litres.").
- **Day by day** (under the chart, collapsed): a card whose header shows the title and the period totals ("3,032 L · €1,273"); tap it to open one row per day of the period with the date, the litres logged and what they are worth at the price. Days with no entry show a dash (not 0) and are not counted. A total row closes the list (total litres and total litres x price). The same component is used on the period detail screen for a past period.
- **Payments**: list of finished periods, newest first. Each row: "16-31 Oct · 6,021 L", a state line and an amount on the right (see `data-model.md` for the states):
  - Not paid: "Not paid yet", the amount still owed on the right in warning colour.
  - Partly paid: "Paid €500.00 of €1,441.44", the remaining amount on the right in warning colour.
  - Paid in full: "Paid 2 Nov" (date of the last payment; "· €10.00 extra" after an overpayment), the amount received on the right in green.
  Tap a row to open the period.

### 3b. Period detail (Milk tab, second screen)

Opened from a Payments row (route `/milk/{period start}`). Back button "Payments" returns to the Milk screen. Tapping the Milk tab always shows the main Milk screen, never a leftover period (same rule as Cows).

- Title: the range ("1-15 Nov") and a badge: "Not paid", "Partly paid" or "Paid in full".
- Three info tiles: Litres, Price per litre (the price saved with this period, not today's), Amount due.
- Summary line: "Due €1,441.44 · received €500.00 · remaining €941.44" (settled: "Due … · received … · settled"; an overpayment adds "The dairy paid €10.00 more than the amount due.").
- **Payments received**: list with the date and amount of each payment (green). Tap one to edit it or remove it (removing asks to confirm). Empty state "Nothing received yet."
- **Add payment** button: opens a sheet with the amount (prefilled with what is still owed, using the language's decimal separator; a comma is accepted) and the date (not before the end of the period, not in the future).
- **Day by day**: the collapsible list from the Milk screen for this period, priced with the period's own price.

## 4. Settings

Fourth tab, after Milk (gear icon). Title "Settings", subtitle "Used on the Home and Milk screens".

- **Language**: two chips at the top, "Crnogorski" and "English". The choice is saved at once (no Save button) and every screen switches immediately, without restarting the app. Default is Montenegrin.
- **Fields** (all stored in the `settings` table, see `data-model.md`):
  - Farm name (shown on Home) and Dairy name (shown on Milk): required, up to 60 characters.
  - Price per litre (EUR): decimals allowed, `0.42` or `0,42`, more than 0 and at most 5, up to 3 decimals.
  - Payment period (days): whole number from 1 to 31. It is only shown as text on the Milk screen; periods are still 1-15 and 16-end of month.
- **Save settings** button (primary pill). Invalid fields show a red message under the field and nothing is saved. After a successful save a green "Saved" line appears. The form is reloaded from the database each time the tab opens, so unsaved edits are dropped.
- **Backup** section, under the form and above Developer. It is in the release build too (not behind `__DEV__`), because it is what protects the family's data. A short note says all data is only on this phone. **"Sa telefona u fajl" / "Phone to file"**: the button "Save a copy of my data" writes `herdly-<date>.json` to the app's cache and opens the system share sheet (message, mail, Drive...). The app itself sends nothing; the share sheet is the OS. It changes nothing on the phone. A line under the button says the copy was made, or that it failed. Above the buttons a line shows "Last copy: 3 days ago" ("Posljednja kopija: prije 3 dana"), or "No copy has been made yet"; it turns red when there was none or the last one is over 30 days old. The date comes from the last export whose share sheet opened without an error.
  **"Iz fajla na telefon" / "File to phone"** (below, with its own heading and an outline button): "Restore data from a copy" opens the system file picker. The file is checked completely first. A refused file shows a red message with the reason (damaged or cut off, not a Herdly copy, made by a newer app, a wrong entry in a named table and row) and always ends with "Nothing on the phone was changed". A good file opens a confirmation that says plainly what is lost and what replaces it: "Everything on this phone will be DELETED: 46 cows, 45 days of milk, 2 payments. It will be replaced by the copy made on 12 Nov: ... This cannot be undone." The dialog also says that, just before replacing, the app saves a copy of the current data inside the app. Buttons: Cancel / "Delete and restore" (red). Then, in order: the safety copy `herdly-before-restore-<date>.json` is written (if that fails nothing is restored and the red message says so); everything is replaced in one transaction. On success the language and settings come from the file and a green line says "Data restored from the copy of 12 Nov. What was on the phone before is saved inside the app as herdly-before-restore-2026-11-30.json. To keep it, send it with the button below." A button "Send the copy of the data from before the restore" (outline, with a note about the file name) then stays in the import block for as long as that file exists, also after the app is restarted, and opens the share sheet. The other tabs reload when opened. It is a full replace, never a merge. It is kept apart from the dangerous developer button "Start empty" (different section, different place on the screen, and the developer section does not exist in the release build).
- **Developer** section at the bottom: "Reset sample data" and "Start empty". Each asks for confirmation first. Shown only in development builds (`__DEV__`); the release build for the family does not contain it.
- A fresh install already has a settings row with defaults (farm "Moja farma", dairy "Moja mljekara", EUR 0.42, 15 days, language Montenegrin), created by migrations 2 and 3.

## Empty states (a release build starts with an empty database)

The seed only runs in development builds, so the family's first start has no cows, no milk and no payments. Every screen must read sensibly then, and never show `NaN`, `Infinity` or `-0` (`scripts/check-empty-db.ts` checks this, in both languages, on a fresh and on a wiped database).

- **Home, no cows**: the herd tiles and the "Needs attention" list are replaced by one card, "No cows yet" / "Add your first cow in the Cows tab...", with an "Add a cow" button that opens the Cows tab. (Four zeros and "Nothing needs attention today" would say nothing.) With cows, "Nothing needs attention today." stays.
- **Home milk card, nothing logged this period**: the big litres number and the euro line are replaced by "No milk logged yet" / "Tap to log today's tank". The days-to-payday number, the day strip and the red "Today not logged" chip stay. The "0 of 15 days delivered" footer is left out.
- **Milk, period hero, nothing logged**: "No milk logged yet" / "Log today's tank below" instead of the big number; the "Expected by ..." forecast row is hidden (it would be 0 L).
- **Milk, tank card**: starts at 0 L with "worth €0.00". Saving 0 is allowed (a day the dairy did not collect).
- **Milk, chart**: no "average 0 L a day"; a line says the bars appear as the tank is logged. The dashed empty columns stay.
- **Milk, day by day**: the header says "Nothing logged yet" and does not open (no row of dashes and zeros).
- **Milk, payments**: "No finished periods yet. When a period ends, what the dairy owes you shows up here."
- **Numbers**: a number that is not finite is shown as 0 and a tiny negative that rounds to zero is shown as plain 0. A price that is not above 0 counts as 0, so totals stay 0 instead of NaN. Averages divide only when at least one day is logged. Remaining and surplus amounts are never negative and never `-0`.
- **Cow detail, period detail**: an unknown ear tag or period shows "This cow was not found." / "This period was not found." with the back button. Sheets that need a cow or a period (calving, calf, payment) cannot open without one.

## Navigation

Bottom tab bar on every screen; Home hero card goes to Milk, herd tiles and attention rows go to Cows.

Tapping the Cows tab always shows the list, never a cow left open earlier. The back button inside a cow returns to the list with the search text and filter unchanged.
