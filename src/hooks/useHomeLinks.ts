import { useNavigation, useRouter } from 'expo-router';
import type { Filter } from '../lib/cows';
import { resetTabToMain } from '../lib/tabStacks';

// Links from the Home screen into the Cows and Milk tabs.
// They reset that tab's stack first (same as tapping the tab), so the user
// never lands on a cow or a payment period that was left open, and they use
// `navigate` (not `push`) so repeating Home -> Cows -> Home -> Cows does not
// pile up identical screens.
export function useHomeLinks() {
  const router = useRouter();
  const navigation = useNavigation();

  // Show the cow list with one filter selected (the list also clears its search).
  function openList(filter: Filter) {
    resetTabToMain(navigation, 'cows');
    router.navigate({ pathname: '/cows', params: { filter } });
  }

  // Show the list with a cow's detail on top, so "back" returns to the list.
  function openCow(earTag: number) {
    resetTabToMain(navigation, 'cows');
    router.push(`/cows/${earTag}`);
  }

  function openMilk() {
    resetTabToMain(navigation, 'milk');
    router.navigate('/milk');
  }

  return { openList, openCow, openMilk };
}
