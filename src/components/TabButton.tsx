import { Pressable, StyleSheet, View, type PressableProps } from 'react-native';
import { colors, layout } from '../theme';

// One tab of the bottom bar. We draw it ourselves because the built-in
// "active background" cannot be rounded. The selected tab gets a rounded
// (radius 16) primary-colored block; the icon and label are the children
// that the tab bar passes in (their color comes from tabBarActiveTintColor).
export function TabButton({ children, onPress, onLongPress, accessibilityState, accessibilityLabel, testID }: PressableProps) {
  const selected = accessibilityState?.selected === true;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="tab"
      accessibilityState={accessibilityState}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={styles.slot}
    >
      <View style={[styles.block, selected && styles.blockActive]}>{children as React.ReactNode}</View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Three equal slots; the slot is the touch area (well above 44 px).
  slot: { flex: 1, justifyContent: 'center', paddingHorizontal: 4 },
  block: {
    minHeight: layout.minTouch,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  blockActive: { backgroundColor: colors.primary },
});
