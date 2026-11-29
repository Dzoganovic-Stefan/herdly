import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { layout } from '../theme';

// The floating tab bar sits above the screens and reserves no space, so every
// screen must leave room for it at the bottom of its content.

// Distance from the bottom edge of the screen to the bottom of the bar:
// above the home indicator when there is one, at least 12 px otherwise.
export function useTabBarBottom(): number {
  const { bottom } = useSafeAreaInsets();
  return Math.max(bottom, layout.tabBarMinBottom);
}

// Space to keep free at the bottom of a screen's content:
// bar height + gap below the bar + some breathing room.
export function useTabBarSpace(): number {
  return useTabBarBottom() + layout.tabBarHeight + layout.tabBarBreathing;
}
