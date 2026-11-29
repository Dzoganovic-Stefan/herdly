// The Cows tab and the Milk tab are each their own stack: a main screen (the
// list) and a detail screen on top of it (a cow, a payment period). Whenever we
// arrive at such a tab from somewhere else (tapping the tab, or a link on Home)
// the stack must be reset to the main screen, never show a leftover detail.

// The small part of the tab navigator's `navigation` object that we use.
type TabNavigation = {
  getState(): { routes: { name: string; state?: { key?: string; index?: number } }[] } | undefined;
  dispatch(action: { type: string; target?: string }): void;
};

// If a detail screen is open on top of the main screen of the tab called
// `tabName` ('cows' or 'milk'), pop it. Does nothing when that tab has not been
// opened yet or already shows its main screen.
export function resetTabToMain(navigation: TabNavigation, tabName: 'cows' | 'milk'): void {
  const stack = navigation.getState()?.routes.find((r) => r.name === tabName)?.state;
  if (stack?.key && (stack.index ?? 0) > 0) {
    navigation.dispatch({ type: 'POP_TO_TOP', target: stack.key });
  }
}
