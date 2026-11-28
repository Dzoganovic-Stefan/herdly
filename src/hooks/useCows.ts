import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { loadCows } from '../db/queries';
import { compareCows, deriveCow, type CowData, type CowView } from '../lib/cows';
import { todayIso } from '../lib/dates';

// Gives a screen the whole herd (sorted, with derived values) and a reload()
// function. It reloads each time the screen comes into focus, so changes made
// on another screen show up when you come back.
export function useCows() {
  const db = useSQLiteContext();
  const [data, setData] = useState<CowData[] | null>(null);
  const today = todayIso();

  const reload = useCallback(async () => {
    setData(await loadCows(db));
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  const cows: CowView[] | null = useMemo(
    () => (data ? data.map((c) => deriveCow(c, today)).sort(compareCows) : null),
    [data, today],
  );

  return { cows, today, reload };
}
