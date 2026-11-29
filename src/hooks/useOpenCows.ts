import { useNavigation, useRouter } from 'expo-router';
import { resetCowsToList } from '../lib/cowsStack';
import type { Filter } from '../lib/cows';

// Links from the Home screen into the Cows tab.
// Both reset the Cows stack first (same as tapping the tab), so the user never
// lands on a cow that was left open, and `navigate` (not `push`) so repeating
// Home -> Cows -> Home -> Cows does not pile up identical screens.
export function useOpenCows() {
  const router = useRouter();
  const navigation = useNavigation();

  // Show the list with one filter selected (the list also clears its search).
  function openList(filter: Filter) {
    resetCowsToList(navigation);
    router.navigate({ pathname: '/cows', params: { filter } });
  }

  // Show the list with a cow's detail on top, so "back" returns to the list.
  function openCow(earTag: number) {
    resetCowsToList(navigation);
    router.push(`/cows/${earTag}`);
  }

  return { openList, openCow };
}
