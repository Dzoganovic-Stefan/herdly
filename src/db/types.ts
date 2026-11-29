// The small part of the database API that our own code needs.
// expo-sqlite's SQLiteDatabase fits this shape. Using our own interface lets
// the same migration and seed code also run in plain Node for the check
// script (scripts/check-db.ts), like coding against a Java interface.

export interface Db {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, ...params: (string | number | null)[]): Promise<unknown>;
  getFirstAsync<T>(sql: string, ...params: (string | number | null)[]): Promise<T | null>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}

// Row shapes (one per table), matching the schema.
export type Breed = 'Simmental' | 'Holstein';
export type CowStatus = 'milking' | 'dry' | 'young';
export type LeftReason = 'sold' | 'died' | 'other';
export type Method = 'ai' | 'bull';
