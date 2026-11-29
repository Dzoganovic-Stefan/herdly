import { Pressable, StyleSheet } from 'react-native';
import type { BottomTabBarButtonProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { layout } from '../theme';

// One slot of the bottom bar. The whole slot is the touch area (full height of
// the bar, never below 44 px); the pill drawn by TabItem is only decoration.
//
// The tab bar tells us "selected" with `aria-selected` in this navigation
// version (no `accessibilityState`; checked in expo-router/build/
// react-navigation/bottom-tabs/views/BottomTabItem.js). It is used for screen
// readers only; the visual state comes from `focused` in tabBarIcon.
export function TabButton(props: BottomTabBarButtonProps) {
  const { children, onPress, onLongPress, testID } = props;
  const selected = (props['aria-selected'] ?? props.accessibilityState?.selected) === true;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={props['aria-label']}
      testID={testID}
      style={styles.slot}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Four equal slots, centred content.
  slot: { flex: 1, minHeight: layout.minTouch, alignItems: 'center', justifyContent: 'center' },
});
