import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { loadCows } from '../db/queries';
import { compareCows, deriveCow, hasLeft, type CowData, type CowView } from '../lib/cows';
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

  // `herd` is every animal ever added. `cows` is the animals in the herd now
  // (use it for lists, counts and attention); `left` is the archive. Lookups
  // by ear tag (mother, calves, opening a detail) use `herd`.
  const herd: CowView[] | null = useMemo(
    () => (data ? data.map((c) => deriveCow(c, today)).sort(compareCows) : null),
    [data, today],
  );
  const cows = useMemo(() => (herd ? herd.filter((c) => !hasLeft(c)) : null), [herd]);
  const left = useMemo(() => (herd ? herd.filter(hasLeft) : []), [herd]);

  return { cows, left, herd, today, reload };
}
