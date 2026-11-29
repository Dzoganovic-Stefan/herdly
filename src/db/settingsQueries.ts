// Reading and writing the single settings row (id = 1).
// Uses our small Db interface so the check script can run it in Node.

import type { Settings } from '../lib/milk';
import { DEFAULT_SETTINGS } from './schema';
import type { Db } from './types';

type SettingsRow = {
  farm_name: string; dairy_name: string; price_per_litre_eur: number; payment_period_days: number;
};

export async function loadSettings(db: Db): Promise<Settings> {
  const s = await db.getFirstAsync<SettingsRow>('SELECT * FROM settings WHERE id = 1');
  // Migration 2 and "Start empty" always create the row. If it is missing
  // anyway, show the same defaults instead of crashing.
  if (!s) return { ...DEFAULT_SETTINGS };
  return {
    farmName: s.farm_name,
    dairyName: s.dairy_name,
    pricePerLitreEur: s.price_per_litre_eur,
    paymentPeriodDays: s.payment_period_days,
  };
}

// Upsert: updates the row, or creates it if it is somehow missing.
export async function saveSettings(db: Db, settings: Settings): Promise<void> {
  await db.runAsync(
    `INSERT INTO settings (id, farm_name, dairy_name, price_per_litre_eur, payment_period_days)
     VALUES (1, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       farm_name = excluded.farm_name, dairy_name = excluded.dairy_name,
       price_per_litre_eur = excluded.price_per_litre_eur,
       payment_period_days = excluded.payment_period_days`,
    settings.farmName, settings.dairyName, settings.pricePerLitreEur, settings.paymentPeriodDays,
  );
}
