import { Pressable, StyleSheet, View } from 'react-native';
import type { BottomTabBarButtonProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { colors, layout } from '../theme';

// One tab of the bottom bar. We draw it ourselves because the built-in
// "active background" cannot be rounded. The selected tab gets a rounded
// (radius 16) primary-colored block; the icon and label are the children
// that the tab bar passes in (their color comes from tabBarActiveTintColor).
//
// Which prop says "this tab is selected"? In this navigation version the tab
// bar passes `aria-selected` and no longer passes `accessibilityState`
// (checked in expo-router/build/react-navigation/bottom-tabs/views/BottomTabItem.js).
// We accept both. If neither is present we do NOT quietly treat the tab as
// unselected (that was the "blank active tab" bug): we log an error in dev.
function isSelected(props: BottomTabBarButtonProps): boolean {
  const value = props['aria-selected'] ?? props.accessibilityState?.selected;
  if (value === undefined) {
    if (__DEV__) console.error('TabButton: the tab bar did not pass aria-selected or accessibilityState.selected');
    return false;
  }
  return value === true;
}

export function TabButton(props: BottomTabBarButtonProps) {
  const { children, onPress, onLongPress, testID } = props;
  const selected = isSelected(props);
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
      <View style={[styles.block, selected && styles.blockActive]}>{children}</View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Four equal slots; the slot is the touch area (well above 44 px). Small side
  // padding so "Settings" has room at 12 px on a narrow phone (320 px wide).
  slot: { flex: 1, justifyContent: 'center', paddingHorizontal: 2 },
  block: {
    minHeight: layout.minTouch,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  blockActive: { backgroundColor: colors.primary },
});
