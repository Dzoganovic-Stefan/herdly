# Release guide

How Herdly goes from this repository to an app on a phone, what was decided, and what Expo Go cannot prove. State on 2026-12-01: the EAS project is linked (`extra.eas.projectId` in `app.json`) and a development build has been made and run on a phone. No preview or production build exists yet, no keystore copy has been downloaded, nothing was published. The commands are for the owner to run.

## 1. Identity (permanent)

The real app has the id **`com.dzoganovic.herdly`** (`android.package` and `ios.bundleIdentifier` in `app.json`). It is used by the **preview** and **production** builds.

A different package name is a different app to Android: it gets its own empty database and the old app stays installed next to it. Never change the real id after the family has real data.

The **development** build is a separate app on purpose: **`com.dzoganovic.herdly.dev`**, named "Herdly Dev" (own link scheme `herdly-dev`). `app.config.js` derives it from `app.json`; `eas.json` sets `HERDLY_VARIANT` per profile. Why:

- The development build seeds the **sample herd** on a brand-new database and carries the **wipe buttons** ("Reset sample data", "Start empty"), because `__DEV__` is true in it.
- When all three profiles shared one id, they installed over each other and shared one database. A preview APK put over a development build would have kept the sample herd, and a development build could have wiped the real herd.
- With separate ids the development and preview builds sit side by side on one phone, each with its own database, its own name ("Herdly Dev") and its own icon: the same artwork in blue (red and blue swapped) with a dark "DEV" bar. The icons are `assets/dev/*.png`, made from the real ones by `npx tsx scripts/make-dev-icons.ts` (run it again only when the real icons change; `app.config.js` picks them for the `.dev` app, and `check:config` asserts they differ). A development build cannot touch real farm data: Android keeps the two apps' storage apart.
- The real id needs the explicit value `HERDLY_VARIANT=release`. If the variable is missing or mistyped, `app.config.js` produces the `.dev` id, so the mistake lands on the safe side. A local `npx expo start --dev-client` or `expo prebuild` with nothing set is also the `.dev` app, which matches the installed development build. `npm run check:config` tests all of this.
- The development build still behaves like a real installed app for files and permissions (its own package, its own sandbox), which is what Expo Go could not give.

Data does not move between the two apps by itself. To try real-looking data in the development build, use Settings > Backup (save a copy in one, restore it in the other).

## 2. The three profiles (`eas.json`)

| Profile | Output | App id | App name | Dev client | INTERNET permission | Use |
|---|---|---|---|---|---|---|
| `development` | APK | `com.dzoganovic.herdly.dev` | Herdly Dev | yes (fast refresh, error overlay, talks to Metro on the PC) | **kept** (Metro needs it) | Day to day, on your own phone. Sample data, wipe buttons. Never on the family's phone |
| `preview` | APK | `com.dzoganovic.herdly` | Herdly | no | **removed** | Final checks and the family |
| `production` | AAB | `com.dzoganovic.herdly` | Herdly | no | **removed** | Google Play, if it ever happens |

How it works: `eas.json` sets `HERDLY_VARIANT=release` for `preview` and `production` and `HERDLY_VARIANT=development` for `development`. For `release`, `app.config.js` keeps the real id and adds `android.permission.INTERNET` to `android.blockedPermissions` (together with the four permissions that are blocked everywhere). Anything else gets the `.dev` id, name and icons and keeps INTERNET. `npm run check:config` tests this.

Android's own backup (`allowBackup`) is left enabled, and written out as `true` in `app.json` instead of trusting a default (the bare Android template says `false`; Expo's config plugin overrides it with the value from `app.json`, and `check:config` checks the value). It is a second safety net, not the main one; the real backup is Settings > Backup.

## 3. Build and install

One-time, on your PC (these create the account link; nothing was done for you):

```
npx eas-cli login
npx eas-cli init            # creates the project on expo.dev and writes extra.eas.projectId into app.json: commit that
```

Build (each takes a while and runs in the cloud):

```
npx eas-cli build --profile development --platform android
npx eas-cli build --profile preview --platform android
npx eas-cli build --profile production --platform android
```

The first Android build asks whether EAS should generate a keystore: answer **yes** (see section 5), then **download a copy at once**.

Install an APK:

- Easiest: open the build page link (or scan its QR code) on the phone, download the APK, open it, allow "install from this source" when Android asks.
- Or from the PC with the phone connected and USB debugging on: `adb install -r herdly.apk` (`-r` replaces the installed app and keeps its data).

Development build, every day: install the development APK once (it appears as "Herdly Dev", next to the real "Herdly" if that is installed too), then on the PC run `npx expo start --dev-client` and open the app on the phone (same Wi-Fi, or `--tunnel`). You only rebuild the APK when native things change (a new library, a change in `app.json` or `app.config.js`).

## 4. Bump the version

- `version` in `app.json` is what people see (`1.0.0` to `1.0.1`). It is also written into backup files as `appVersion`. Change it by hand for every release.
- `versionCode` (the number Android compares to decide "is this an update?") is **counted by EAS** (`appVersionSource: remote`, `autoIncrement` on preview and production). Do not write it in `app.json`. An APK installs over the old one only if its versionCode is higher, and EAS makes sure it is.
- Show the counter with `npx eas-cli build:version:get -p android`; set it with `npx eas-cli build:version:set -p android` (only to fix a mistake, never lower it).
- If the database changes, add a migration (see `src/db/schema.ts` and the policy for older backups in `docs/data-model.md`). Release notes should say so.

## 5. The signing key

Every Android app is signed with a key. EAS generates it on the first build and **holds it**. EAS keeps **one keystore per application id**. So `com.dzoganovic.herdly` has one key, shared by the preview APK and the production AAB, and `com.dzoganovic.herdly.dev` gets a **separate** key of its own on the first development build. Only the key of `com.dzoganovic.herdly` matters: it is the one the family's data depends on. The `.dev` key can be lost without consequence (reinstall the development build; it only holds sample data), and there is no need to keep a copy of it.

**Download a copy and keep it off this PC** (a password manager's file storage, plus a USB stick somewhere else):

```
npx eas-cli credentials --platform android
```

Choose the **production** profile (that is the real id; do not take the development one), then "Keystore: Manage everything needed to build your project", then "Download existing keystore". It saves a `.jks` file and shows the keystore password, key alias and key password. Keep the file and the three values together. Do not put any of it in this repository (`.gitignore` blocks `*.keystore`, `*.jks`, `credentials.json`, `.env*`; `npm run check:config` checks that these lines stay).

**Why it matters.** Android installs an update over an installed app only if both have the same signing key. An APK signed with a different key is refused. The only way out is to **uninstall the app first, and uninstalling deletes the database**: the family would lose every cow, calving, milk day and payment, unless they had saved a copy with Settings > Backup beforehand. A lost key cannot be recovered or reset by anyone, EAS included, if you no longer have EAS's copy. (If the app ever goes on Google Play, Play App Signing changes this: Google holds the real key and EAS's key becomes an "upload key" that can be reset. Not set up.)

The package name (section 1) and the key are the two permanent facts of this app.

## 6. What was checked about the network and permissions

Removing INTERNET is only safe if the app never needs the network. Checked:

- **Fonts are bundled, not fetched.** `src/app/_layout.tsx` imports Fraunces and Plus Jakarta Sans from `@expo-google-fonts/*`. Each export is a `require('./Font.ttf')`, so Metro packs the font files into the app. `useFonts` loads them from the app, with no URL.
- **No network code in `src/`.** No `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `axios`, and no `http://` or `https://` text. `npm run check:config` fails if one appears.
- **No `expo-updates`** (no over-the-air updates), so nothing downloads JavaScript at start. No analytics, accounts or sync libraries are installed.
- **The libraries that touch files or sharing** (`expo-file-system`, `expo-document-picker`, `expo-sharing`, `expo-sqlite`) use the system file picker, the share sheet and local storage. Sharing is Android sending the file; the app itself sends nothing.
- **The development client is debug-only.** `expo-dev-launcher` and `expo-dev-menu` are marked `debugOnly`, so they are not compiled into preview or production builds. They are the part that needs the network.
- Android's generated manifest, with the libraries' own permissions merged in, only exists after a build. What was checked without building is the intent: `npx expo config` gives `android.package`, `ios.bundleIdentifier` and the blocked-permission list for `HERDLY_VARIANT=release` and for development. A local `expo prebuild` into a scratch copy was tried to look at the generated source manifest, but it did not finish here, so **no generated manifest was inspected**. The built file must be checked by you.

### Verify the permissions in the BUILT file

`app.json` is the intent. The real manifest is created at build time and libraries merge their own permissions in. Look at the finished APK or AAB:

APK (needs the Android SDK build-tools or cmdline-tools on the PC):
```
aapt2 dump permissions herdly.apk
apkanalyzer manifest permissions herdly.apk
aapt2 dump xmltree --file AndroidManifest.xml herdly.apk        # look for android:allowBackup="true"
```
AAB (needs `bundletool.jar` from github.com/google/bundletool):
```
java -jar bundletool.jar dump manifest --bundle=herdly.aab
```
Installed on the phone (USB debugging on):
```
adb shell dumpsys package com.dzoganovic.herdly        # the development build is com.dzoganovic.herdly.dev
```
and read the lists under `requested permissions:` and `install permissions:`. (Android's Settings > Apps > Permissions page does not show INTERNET, because it is not a permission the user grants; use the commands above.)

Run the checks below on the built file of the **preview** or **production** build (the real id). Expected in **preview** and **production**: no `INTERNET`, `SYSTEM_ALERT_WINDOW`, `VIBRATE`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`. Whatever else is listed is a library's doing: write the list down here after the first build and compare it on later builds.

Tools: the owner's PC has no `adb`, `aapt2` or Java installed (checked 2026-12-01). The shortest route is only `adb` (Google's platform-tools, `winget install Google.PlatformTools`): install the APK with `adb install -r`, then `adb shell dumpsys package com.dzoganovic.herdly` shows the merged permissions without `aapt2` or Java.

Built-file permission list of the first preview build: (not recorded yet).

In **development** `INTERNET` must be present (and so are a few debug ones); that is correct.

## 7. The path to a first launch (confirmed in code)

`npm run check:config` runs the real start-up code (`initDatabaseWith` in `src/db/init.ts`, which `initDatabase` calls) on a brand-new database with `__DEV__` false, the way a preview or production build does:

- every migration (`MIGRATIONS`, now 6) is applied in order and `PRAGMA user_version` ends at the number of migrations;
- the settings row exists with the defaults (farm "Moja farma", dairy "Moja mljekara", EUR 0.42, 15 days, language Montenegrin);
- there are no cows, no milk entries and no payments: the sample seed only runs when `__DEV__` is true and the database is new (`src/db/init.ts`);
- starting a second time changes nothing;
- the buttons that wipe data or recreate the sample herd exist only inside the `__DEV__` block of the Settings screen, and the only files that call the seed or wipe functions are `db/seed.ts`, `db/init.ts` and `settings.tsx`.

`npm run check:empty-db` separately loads every screen's data on an empty database and checks nothing shows `NaN`, `Infinity` or `-0`. `docs/screens.md` ("Empty states") says what each screen shows with an empty herd.

## 8. Must be re-tested on a real build

Expo Go cannot prove these, and Node cannot either. Do them on the first **preview** APK, and again after upgrading Expo or changing a native library, with two exceptions: items 8 and 9 are done on a **development** build (`.dev`) instead, because they need a debuggable app or only have to be proven once (each item says why). Tick them off here.

1. **Backup export.** Settings > Backup > "Save a copy of my data". The share sheet opens, the file `herdly-<date>.json` can be sent to yourself and opened as text, "Last copy: today" shows.
2. **Picking a file and importing it** (see the history below: Expo Go blocked reading the picked file). **Verified on the development build (`.dev`), reported by the owner 2026-12-01: the picked `content://` URI is read with the new File API. Repeat once on the preview APK (different package, different signing key).** Open the saved file with "Restore data from a copy", confirm, the data comes back, the language and settings come from the file, the "copy from before the restore" button appears and shares.
3. **Refusing a bad file.** Pick a photo or any non-backup file: a readable red message, nothing changed, "Send an error report" appears and its text names `stage`, `error` and `uri scheme`.
4. **No INTERNET permission** in the built file (section 6), in preview and in production.
5. **First launch on an empty database with all migrations.** Fresh install of the preview APK on a phone that never had Herdly: Home shows the "No cows yet" card, Settings shows the default names, Cows and Milk have their empty states, nothing is a sample.
6. **An update over an installed app keeps the data** (the real app, `com.dzoganovic.herdly`: preview over preview). Enter a cow, bump the version, build preview again, install it over the old one with `adb install -r` or the download. The cow is still there. This is also the test for the signing key (section 5).
7. **Uninstall, reinstall, restore.** Save a copy, uninstall, install, restore from the copy: everything is back.
8. **The safety copy taken before a migration (D6).** Built; `npm run check:migration-safety` tests the logic in Node, but the copy and restore go through expo-sqlite's backup function and the share sheet, which only a phone can test. Do it once on a **development build** (the file check needs a debuggable app, see the first bullet), and again whenever `src/lib/startupFiles.ts` changes:
   - **Not verified yet. Do it on a DEVELOPMENT build (`.dev`), not on a preview APK.** `run-as` and Device Explorer only work on debuggable apps, and the preview APK is not debuggable, so the file check below is impossible there. The code path is the same.
   - Use a throwaway install, never the family's phone. Install a build with data in it (a few cows, some milk). Add a test migration to the end of `MIGRATIONS` (for example `ALTER TABLE cows ADD COLUMN test_note TEXT;`), build, install over the old one. The app opens, the cows are there, and `herdly-before-v<N>.db` exists (Android Studio Device Explorer, or `adb shell run-as com.dzoganovic.herdly.dev ls files/SQLite`).
   - Failure path: make that test migration fail on purpose (a broken statement as a second new entry after a good one). The app must show the "Herdly cannot open your data" screen, not a splash; after closing and reopening, the cows must still be there with the old version (the first, good migration undone). Both buttons must open a share sheet; the file sent by "Send the data file" must open in a SQLite viewer and show the cows.

9. **Migration 6 (the table rebuild) on a phone with data.** **Verified on the development build over the seeded herd, reported by the owner 2026-12-01 (the engine is the same expo-sqlite build in every profile, so it need not be repeated on the preview APK). Still open: the optional failure path (bad row).** `npm run check:migration-safety` proves it on SQLite in Node (no child row lost, ids, links, indexes and id counters kept). The phone uses expo-sqlite's own SQLite build, so do it once on a throwaway install, never the family's phone:
   - Install a build that is still at migration 5 and enter data: a few cows with a calving, a breeding, a treatment and a heat, some milk days (one of them 0 litres), a payment. Note the numbers on Home, Cows and Milk.
   - Install the new build over it. The app opens, and every number is the same: cows, their events (open one cow and look at the history), milk days, the payment and the period's state. If the events or the payment are gone, foreign keys were still on during the rebuild: stop and do not ship.
   - Try to save 0 litres on the Milk tab: it works, and the day counts as logged. Restore a backup made before the update (`backup-v5.json`-style): it works.
   - Failure path (optional): on a throwaway install at migration 5, write a bad row straight into the file (a milk day with `-3` litres, with a SQLite tool) and install the new build. The app must show the "update did not start because some saved entries do not follow the new rules" screen, and "Send the error report" must list the row. Nothing may be changed.

10. **Name and icon.** The preview app is called **Herdly**, with the real icon (not the blue "DEV" one), and sits next to "Herdly Dev" on the phone. Opening each shows its own data: nothing from one appears in the other.
11. **Entering data by hand on the preview APK.** On an empty database: add a cow (tag, breed, group, birth date), edit her, add a heat, a service, a calving and a treatment; on the Milk tab log today's tank, and a day of 0 litres. Close the app completely and open it again: everything is still there, and Home, Cows and Milk agree.
12. **Language, including after a restart.** Switch to English in Settings and look at every tab and a cow; switch back. With one language chosen, close the app completely and reopen it: the language is still the chosen one from the first screen on.
13. **No network at all.** With Wi-Fi and mobile data both off (airplane mode), do the first launch, items 11 and 12, and a backup export. Nothing may wait, fail or ask for a connection.

### History of the import problem in Expo Go (so nobody repeats it)

Expo Go and a standalone build do **not** share file permissions. A standalone build can read what the user picks through its own sandbox and Android's grant on the picked URI.

1. `copyToCacheDirectory: true`: the file landed in Expo Go's own cache (`host.exp.exponent`) and BOTH the new `File` API (`Missing 'READ' permission`, `exists: false`) and the legacy API (`IOException: ... isn't readable`) refused it, although the file was valid.
2. `copyToCacheDirectory: false` read with the LEGACY API: `IOException: Unsupported scheme for location 'content://...'`. The legacy module does not accept `content://` URIs. Do not use it for the picked file.
3. `copyToCacheDirectory: false` with the new `File` API (`file.text()`, then `file.open(FileMode.ReadOnly)` and `readBytes`): the current code in `pickBackup` (`src/lib/backupFiles.ts`). Result in Expo Go: (not recorded). Result in the development build (`.dev`): works, reported by the owner 2026-12-01.

The import logic was never the problem. **If step 3 also fails in Expo Go, import cannot be verified in Expo Go**: do not add more workarounds, test it on the first development or preview build, where the app's sandbox is its own. The development client (`com.dzoganovic.herdly.dev`) is a real app with its own package name and sandbox, so it is also a valid place to test this, before any preview build.
