// The Cows tab is its own stack: the list, and a cow's detail on top of it.
// Whenever we arrive at Cows from somewhere else (tapping the tab, or a link
// on Home) the stack must be reset to the list, never show a leftover cow.

// The small part of the tab navigator's `navigation` object that we use.
type TabNavigation = {
  getState(): { routes: { name: string; state?: { key?: string; index?: number } }[] } | undefined;
  dispatch(action: { type: string; target?: string }): void;
};

// If a cow detail is open on top of the list, pop it. Does nothing when the
// Cows stack has not been opened yet or already shows the list.
export function resetCowsToList(navigation: TabNavigation): void {
  const stack = navigation.getState()?.routes.find((r) => r.name === 'cows')?.state;
  if (stack?.key && (stack.index ?? 0) > 0) {
    navigation.dispatch({ type: 'POP_TO_TOP', target: stack.key });
  }
}
