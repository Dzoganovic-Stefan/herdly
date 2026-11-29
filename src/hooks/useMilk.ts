import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { loadMilkData, type MilkData } from '../db/milkQueries';
import { todayIso } from '../lib/dates';
import { pastPeriods, summarizePeriod, suggestedTankLitres } from '../lib/milk';
import { periodOf } from '../lib/periods';

// Everything the Milk screen shows, loaded from the database and reloaded
// whenever the screen comes into focus or reload() is called after a save.
export function useMilk() {
  const db = useSQLiteContext();
  const [data, setData] = useState<MilkData | null>(null);
  const today = todayIso();

  const reload = useCallback(async () => {
    setData(await loadMilkData(db, todayIso()));
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  const view = useMemo(() => {
    if (!data) return null;
    const period = periodOf(today);
    const price = data.settings.pricePerLitreEur;
    return {
      settings: data.settings,
      summary: summarizePeriod(data.entries, period, today, price),
      past: pastPeriods(data.entries, data.periods, period, price),
      tankStart: suggestedTankLitres(data.entries, today),
    };
  }, [data, today]);

  return { view, today, reload };
}
