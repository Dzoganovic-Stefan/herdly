import { StyleSheet, View } from 'react-native';
import { colors, layout } from '../theme';
import { Icon, type IconName } from './Icon';

// The look of one bottom tab: icon only. Active = a soft pill (chipFill) around
// a primary icon; inactive = no pill and a muted icon. This is decoration only;
// the touch area is the whole slot and carries the accessibility label
// (see TabButton), because there is no visible text.
export function TabItem({ icon, active }: { icon: IconName; active: boolean }) {
  return (
    <View style={[styles.pill, active && styles.pillActive]}>
      <Icon name={icon} color={active ? colors.primary : colors.muted} size={24} />
    </View>
  );
}

const styles = StyleSheet.create({
  // Radius is half the height so the ends are fully round.
  pill: {
    width: layout.tabPillWidth,
    height: layout.tabPillHeight,
    borderRadius: layout.tabPillHeight / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillActive: { backgroundColor: colors.chipFill },
});
