// All reading and writing of cow data. Screens call these functions and
// never write SQL themselves.

import type { SQLiteDatabase } from 'expo-sqlite';
import type { BreedingEvent, CowData, Treatment } from '../lib/cows';
import { addDays } from '../lib/dates';
import type { Breed, CowStatus, Method } from './types';

const PREGNANCY_DAYS = 283;

type CowRow = {
  id: number;
  ear_tag: number;
  breed: Breed;
  birth_date: string;
  mother_ear_tag: number | null;
  status: CowStatus;
  calving_count: number;
};

// Loads the whole herd with every event attached. With 20-70 cows this is a
// handful of small queries, and it keeps the rules in plain TypeScript.
export async function loadCows(db: SQLiteDatabase): Promise<CowData[]> {
  const cows = await db.getAllAsync<CowRow>('SELECT * FROM cows ORDER BY ear_tag');
  const breeding = await db.getAllAsync<{
    cow_id: number; date: string; method: Method; expected_calving_date: string; confirmed_pregnant: number;
  }>('SELECT cow_id, date, method, expected_calving_date, confirmed_pregnant FROM breeding_events');
  const calvings = await db.getAllAsync<{ cow_id: number; date: string }>('SELECT cow_id, date FROM calvings');
  const heats = await db.getAllAsync<{ cow_id: number; date: string }>('SELECT cow_id, date FROM heat_events');
  const treatments = await db.getAllAsync<{
    cow_id: number; date: string; reason: string; withdrawal_ends_on: string | null;
  }>('SELECT cow_id, date, reason, withdrawal_ends_on FROM treatments');

  // Group each event list by cow id.
  const byCow = <T extends { cow_id: number }>(rows: T[]) => {
    const map = new Map<number, T[]>();
    for (const row of rows) {
      const list = map.get(row.cow_id) ?? [];
      list.push(row);
      map.set(row.cow_id, list);
    }
    return map;
  };
  const breedingBy = byCow(breeding);
  const calvingsBy = byCow(calvings);
  const heatsBy = byCow(heats);
  const treatmentsBy = byCow(treatments);

  return cows.map((c): CowData => ({
    id: c.id,
    earTag: c.ear_tag,
    breed: c.breed,
    birthDate: c.birth_date,
    motherEarTag: c.mother_ear_tag,
    status: c.status,
    calvingCount: c.calving_count,
    breeding: (breedingBy.get(c.id) ?? []).map((b): BreedingEvent => ({
      date: b.date,
      method: b.method,
      expectedCalvingDate: b.expected_calving_date,
      confirmed: b.confirmed_pregnant === 1,
    })),
    calvings: (calvingsBy.get(c.id) ?? []).map((x) => x.date),
    heats: (heatsBy.get(c.id) ?? []).map((x) => x.date),
    treatments: (treatmentsBy.get(c.id) ?? []).map((x): Treatment => ({
      date: x.date,
      reason: x.reason,
      withdrawalEndsOn: x.withdrawal_ends_on,
    })),
  }));
}

export async function earTagExists(db: SQLiteDatabase, earTag: number): Promise<boolean> {
  const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM cows WHERE ear_tag = ?', earTag);
  return (row?.n ?? 0) > 0;
}

export type NewCow = {
  earTag: number;
  breed: Breed;
  status: CowStatus;
  birthDate: string;
  motherEarTag: number | null;
  calvingCount: number;
};

export async function addCow(db: SQLiteDatabase, cow: NewCow): Promise<void> {
  await db.runAsync(
    'INSERT INTO cows (ear_tag, breed, birth_date, mother_ear_tag, status, calving_count) VALUES (?, ?, ?, ?, ?, ?)',
    cow.earTag, cow.breed, cow.birthDate, cow.motherEarTag, cow.status, cow.calvingCount,
  );
}

export async function addHeat(db: SQLiteDatabase, cowId: number, date: string): Promise<void> {
  await db.runAsync('INSERT INTO heat_events (cow_id, date) VALUES (?, ?)', cowId, date);
}

// A service sets the pregnancy: expected calving date = service date + 283 days.
export async function addService(
  db: SQLiteDatabase, cowId: number, date: string, method: Method,
): Promise<void> {
  await db.runAsync(
    'INSERT INTO breeding_events (cow_id, date, method, expected_calving_date, confirmed_pregnant) VALUES (?, ?, ?, ?, 1)',
    cowId, date, method, addDays(date, PREGNANCY_DAYS),
  );
}

export async function addTreatment(
  db: SQLiteDatabase, cowId: number, date: string, reason: string, withdrawalEndsOn: string | null,
): Promise<void> {
  await db.runAsync(
    'INSERT INTO treatments (cow_id, date, reason, withdrawal_ends_on) VALUES (?, ?, ?, ?)',
    cowId, date, reason, withdrawalEndsOn,
  );
}

// A calving ends the pregnancy (deriveCow sees a calving after the last service),
// counts one more calving and puts the cow back in the milking group. A young
// animal that calves for the first time becomes milking too.
export async function addCalving(db: SQLiteDatabase, cowId: number, date: string): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('INSERT INTO calvings (cow_id, date) VALUES (?, ?)', cowId, date);
    await db.runAsync(
      "UPDATE cows SET calving_count = calving_count + 1, status = 'milking' WHERE id = ?",
      cowId,
    );
  });
}

// Dry off (milking -> dry) and back to milking (dry -> milking).
export async function setCowStatus(db: SQLiteDatabase, cowId: number, status: 'milking' | 'dry'): Promise<void> {
  await db.runAsync('UPDATE cows SET status = ? WHERE id = ?', status, cowId);
}

export const PREGNANCY_LENGTH_DAYS = PREGNANCY_DAYS;
