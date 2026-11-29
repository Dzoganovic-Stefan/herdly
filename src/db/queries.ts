// All reading and writing of cow data. Screens call these functions and
// never write SQL themselves.

import type { SQLiteDatabase } from 'expo-sqlite';
import type { BreedingEvent, CowData, Treatment } from '../lib/cows';
import { addDays } from '../lib/dates';
import type { Breed, CowStatus, LeftReason, Method } from './types';

const PREGNANCY_DAYS = 283;

type CowRow = {
  id: number;
  ear_tag: number;
  breed: Breed;
  birth_date: string;
  mother_ear_tag: number | null;
  status: CowStatus;
  calving_count: number;
  left_on: string | null;
  left_reason: LeftReason | null;
};

// Loads every animal, including the ones that have left (they are archived,
// not deleted). Screens split them with hasLeft().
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
    leftOn: c.left_on,
    leftReason: c.left_reason,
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

// Ear tags are never reused, so the check covers animals that have left too.
// `exceptCowId` lets a cow keep her own tag while she is being edited.
// Returns null when the tag is free.
export async function earTagProblem(
  db: SQLiteDatabase, earTag: number, exceptCowId: number | null = null,
): Promise<'taken' | 'left' | null> {
  const row = await db.getFirstAsync<{ id: number; left_on: string | null }>(
    'SELECT id, left_on FROM cows WHERE ear_tag = ?', earTag,
  );
  if (!row || row.id === exceptCowId) return null;
  return row.left_on ? 'left' : 'taken';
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

// Saves the edit form. If the ear tag changed, the calves that point to her
// by the old tag are moved to the new one in the same transaction, so nobody
// loses their mother.
export async function updateCow(db: SQLiteDatabase, cowId: number, cow: NewCow): Promise<void> {
  await db.withTransactionAsync(async () => {
    const old = await db.getFirstAsync<{ ear_tag: number }>('SELECT ear_tag FROM cows WHERE id = ?', cowId);
    await db.runAsync(
      'UPDATE cows SET ear_tag = ?, breed = ?, birth_date = ?, mother_ear_tag = ?, status = ?, calving_count = ? WHERE id = ?',
      cow.earTag, cow.breed, cow.birthDate, cow.motherEarTag, cow.status, cow.calvingCount, cowId,
    );
    if (old && old.ear_tag !== cow.earTag) {
      await db.runAsync('UPDATE cows SET mother_ear_tag = ? WHERE mother_ear_tag = ?', cow.earTag, old.ear_tag);
    }
  });
}

// "Remove from herd": the row stays (history, calves' mother link), only marked.
export async function removeFromHerd(
  db: SQLiteDatabase, cowId: number, date: string, reason: LeftReason,
): Promise<void> {
  await db.runAsync('UPDATE cows SET left_on = ?, left_reason = ? WHERE id = ?', date, reason, cowId);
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
