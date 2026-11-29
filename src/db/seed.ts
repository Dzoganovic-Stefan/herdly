// Sample data for development, so screens have something to show.
// Everything is calculated from "today", so the three special cows from the
// mockups always match the situation: #1042 calves in 4 days, #1017 is in
// milk withdrawal, #1028 is in heat today.
//
// To get rid of the sample data: call resetSampleData() to re-create it, or
// wipeAllData() to start with an empty farm (see src/db/index.ts).

import { addDays, addMonths, toIso } from '../lib/dates';
import { periodOf, previousPeriod, type Period } from '../lib/periods';
import { ALL_TABLES_CHILDREN_FIRST, DEFAULT_SETTINGS } from './schema';
import type { Breed, CowStatus, Db, Method } from './types';

const PREGNANCY_DAYS = 283;

// Creates the settings row or updates its four values. Does not touch the language.
const UPSERT_SETTINGS = `INSERT INTO settings (id, farm_name, dairy_name, price_per_litre_eur, payment_period_days)
  VALUES (1, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    farm_name = excluded.farm_name, dairy_name = excluded.dairy_name,
    price_per_litre_eur = excluded.price_per_litre_eur,
    payment_period_days = excluded.payment_period_days`;

type SampleCow = {
  earTag: number;
  breed: Breed;
  birthDate: string;
  motherEarTag: number | null;
  status: CowStatus;
  calvingCount: number;
};

export type SampleData = {
  cows: SampleCow[];
  breeding: { earTag: number; date: string; method: Method; expectedCalving: string }[];
  calvings: { earTag: number; date: string }[];
  heats: { earTag: number; date: string }[];
  treatments: { earTag: number; date: string; reason: string; withdrawalEndsOn: string | null }[];
  milk: { date: string; litres: number }[];
  payments: { period: Period; litres: number; amountEur: number; paidOn: string }[];
};

// ---- The herd, defined by ear tag so it is easy to read and change ----

// Young animals: age in months and mother's ear tag.
const YOUNG: Record<number, { months: number; mother: number }> = {
  1043: { months: 5, mother: 1011 },
  1044: { months: 8, mother: 1005 },
  1045: { months: 11, mother: 1024 },
  1046: { months: 14, mother: 1006 },
};

// Pregnant cows and how many days until calving. 7 dry + 14 milking = 21.
// Every other adult cow (1001-1042) is milking and not pregnant.
const DRY_DUE_IN_DAYS: Record<number, number> = {
  1003: 12, 1009: 20, 1014: 28, 1021: 41, 1027: 55, 1034: 63, 1039: 70,
};
const MILKING_DUE_IN_DAYS: Record<number, number> = {
  1042: 4, // mockup: calving in 4 days, bull service
  1002: 85, 1006: 100, 1008: 118, 1010: 135, 1013: 150, 1019: 170, 1024: 190,
  1030: 205, 1032: 220, 1036: 238, 1038: 250, 1040: 262, 1041: 270,
};

// Daily tank litres of 1-8 Nov in the mockups, reused for the current period.
const SAMPLE_LITRES = [372, 380, 368, 391, 385, 379, 374, 383];

export function generateSampleData(today: string): SampleData {
  const dueIn = { ...DRY_DUE_IN_DAYS, ...MILKING_DUE_IN_DAYS };
  const data: SampleData = {
    cows: [], breeding: [], calvings: [], heats: [], treatments: [], milk: [], payments: [],
  };

  // Last calving date of the mothers of young animals = the calf's birth date.
  const calfBirth: Record<number, string> = {};
  for (const calf of Object.values(YOUNG)) {
    // (Filled below once we know each calf's birth date; same formula.)
    calfBirth[calf.mother] = addMonths(today, -calf.months);
  }

  for (let earTag = 1001; earTag <= 1046; earTag++) {
    const young = YOUNG[earTag];
    const isDry = earTag in DRY_DUE_IN_DAYS;
    const status: CowStatus = young ? 'young' : isDry ? 'dry' : 'milking';
    // Mix of breeds. #1042 is a Simmental in the mockups.
    const breed: Breed = earTag !== 1042 && (earTag * 7) % 5 < 2 ? 'Holstein' : 'Simmental';

    if (young) {
      data.cows.push({
        earTag, breed, status,
        birthDate: addMonths(today, -young.months),
        motherEarTag: young.mother,
        calvingCount: 0,
      });
      continue;
    }

    // Adult: 3 to 8 years old. #1042 is exactly 4 years and some days.
    const years = earTag === 1042 ? 4 : 3 + ((earTag * 3) % 6);
    const extraDays = earTag === 1042 ? 100 : (earTag * 37) % 300;
    data.cows.push({
      earTag, breed, status,
      birthDate: addDays(addMonths(today, -12 * years), -extraDays),
      motherEarTag: null,
      calvingCount: years - 1,
    });

    // Last calving: before the service if pregnant, otherwise some months ago.
    let lastCalving: string;
    if (earTag in dueIn) {
      const serviceDate = addDays(today, dueIn[earTag] - PREGNANCY_DAYS);
      const method: Method = earTag === 1042 ? 'bull' : earTag % 2 === 0 ? 'ai' : 'bull';
      data.breeding.push({
        earTag, date: serviceDate, method,
        expectedCalving: addDays(serviceDate, PREGNANCY_DAYS),
      });
      lastCalving = addDays(serviceDate, -(60 + (earTag % 5) * 10));
    } else {
      lastCalving = addDays(today, -(60 + ((earTag * 13) % 240)));
    }
    if (earTag === 1028) lastCalving = addDays(today, -140);
    if (earTag in calfBirth) lastCalving = calfBirth[earTag];
    data.calvings.push({ earTag, date: lastCalving });
  }

  // Heat: #1028 is in heat today (mockup), and was 21 days ago.
  data.heats.push({ earTag: 1028, date: today });
  data.heats.push({ earTag: 1028, date: addDays(today, -21) });

  // Treatments: #1017 has mastitis with milk withdrawal (mockup), plus two old ones.
  data.treatments.push({
    earTag: 1017, date: addDays(today, -3), reason: 'Mastitis',
    withdrawalEndsOn: addDays(today, 2),
  });
  data.treatments.push({
    earTag: 1005, date: addDays(today, -20), reason: 'Hoof trimming', withdrawalEndsOn: null,
  });
  data.treatments.push({
    earTag: 1033, date: addDays(today, -45), reason: 'Vaccination', withdrawalEndsOn: null,
  });

  // Milk: every day of the current period before today. Today is NOT logged.
  const current = periodOf(today);
  for (let day = current.start, i = 0; day < today; day = addDays(day, 1), i++) {
    data.milk.push({ date: day, litres: SAMPLE_LITRES[i % SAMPLE_LITRES.length] });
  }

  // Two past payments with the amounts from the mockups (price 0.42 per litre),
  // each with daily milk entries that add up to exactly the paid litres.
  const last = previousPeriod(current);
  const beforeLast = previousPeriod(last);
  for (const [period, litres] of [[last, 6021], [beforeLast, 5610]] as [Period, number][]) {
    data.milk.push(...periodMilk(period, litres));
    data.payments.push({
      period,
      litres,
      amountEur: Math.round(litres * 0.42 * 100) / 100,
      paidOn: addDays(period.end, 2),
    });
  }

  return data;
}

// Daily litres for a finished period that add up to exactly `total`.
function periodMilk(period: Period, total: number): { date: string; litres: number }[] {
  const days: string[] = [];
  for (let day = period.start; day <= period.end; day = addDays(day, 1)) days.push(day);

  const wobble = [-8, 4, -3, 11, 6, 0, -5, 7]; // small ups and downs around the average
  const base = Math.floor(total / days.length);
  const entries = days.map((date, i) => ({ date, litres: base + wobble[i % wobble.length] }));

  // The last day absorbs the rounding difference so the sum is exact.
  const sum = entries.reduce((acc, e) => acc + e.litres, 0);
  entries[entries.length - 1].litres += total - sum;
  return entries;
}

// ---- Writing to the database ----

async function insertSampleData(db: Db, data: SampleData): Promise<void> {
  await db.runAsync(
    // Upsert: migration 2 has already created a default row, and the language
    // column of that row must stay as the user chose it.
    UPSERT_SETTINGS,
    'Sunny Acres Farm', 'Valley Dairy', 0.42, 15,
  );

  for (const c of data.cows) {
    await db.runAsync(
      'INSERT INTO cows (ear_tag, breed, birth_date, mother_ear_tag, status, calving_count) VALUES (?, ?, ?, ?, ?, ?)',
      c.earTag, c.breed, c.birthDate, c.motherEarTag, c.status, c.calvingCount,
    );
  }

  // cow_id is looked up from the ear tag with a sub-select.
  const cowId = '(SELECT id FROM cows WHERE ear_tag = ?)';
  for (const b of data.breeding) {
    await db.runAsync(
      `INSERT INTO breeding_events (cow_id, date, method, expected_calving_date, confirmed_pregnant) VALUES (${cowId}, ?, ?, ?, 1)`,
      b.earTag, b.date, b.method, b.expectedCalving,
    );
  }
  for (const c of data.calvings) {
    await db.runAsync(`INSERT INTO calvings (cow_id, date) VALUES (${cowId}, ?)`, c.earTag, c.date);
  }
  for (const h of data.heats) {
    await db.runAsync(`INSERT INTO heat_events (cow_id, date) VALUES (${cowId}, ?)`, h.earTag, h.date);
  }
  for (const t of data.treatments) {
    await db.runAsync(
      `INSERT INTO treatments (cow_id, date, reason, withdrawal_ends_on) VALUES (${cowId}, ?, ?, ?)`,
      t.earTag, t.date, t.reason, t.withdrawalEndsOn,
    );
  }
  for (const m of data.milk) {
    await db.runAsync('INSERT INTO milk_entries (date, litres) VALUES (?, ?)', m.date, m.litres);
  }
  for (const p of data.payments) {
    // The sample dairy paid everything in full, in one payment, at EUR 0.42.
    await db.runAsync(
      'INSERT INTO milk_periods (period_start, period_end, litres, price_per_litre_eur, amount_due_eur) VALUES (?, ?, ?, ?, ?)',
      p.period.start, p.period.end, p.litres, 0.42, p.amountEur,
    );
    await db.runAsync(
      'INSERT INTO payments_received (period_start, paid_on, amount_eur) VALUES (?, ?, ?)',
      p.period.start, p.paidOn, p.amountEur,
    );
  }
}

// Deletes every row in every table (the schema stays). Use for "start empty".
export async function wipeAllData(db: Db): Promise<void> {
  await db.withTransactionAsync(async () => {
    for (const table of ALL_TABLES_CHILDREN_FIRST) {
      await db.execAsync(`DELETE FROM ${table}`);
    }
    // Restart the auto-increment ids as well.
    await db.execAsync('DELETE FROM sqlite_sequence');
    // The settings row is kept (it holds the language); put the default values back.
    await db.runAsync(
      UPSERT_SETTINGS,
      DEFAULT_SETTINGS.farmName, DEFAULT_SETTINGS.dairyName,
      DEFAULT_SETTINGS.pricePerLitreEur, DEFAULT_SETTINGS.paymentPeriodDays,
    );
  });
}

// Fills an empty database with the sample herd.
export async function seedSampleData(db: Db, today: string = toIso(new Date())): Promise<void> {
  const data = generateSampleData(today);
  await db.withTransactionAsync(() => insertSampleData(db, data));
}

// "Reset sample data": wipe everything and create the sample herd again.
export async function resetSampleData(db: Db, today?: string): Promise<void> {
  await wipeAllData(db);
  await seedSampleData(db, today);
}
