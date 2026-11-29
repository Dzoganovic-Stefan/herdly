import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, fontSizes } from '../theme';
import { Icon, type IconName } from './Icon';

// The look of one bottom tab: a pill around the icon only, label below.
// Active = soft chipFill pill with primary icon and label.
// Inactive = no pill, muted icon and label.
// This is decoration only; the touch area is the whole slot (see TabButton).
// We draw the label here (the tab bar's own label is switched off) so the
// pill can sit around the icon without the label inside it.
export function TabItem({ icon, label, active }: { icon: IconName; label: string; active: boolean }) {
  const color = active ? colors.primary : colors.muted;
  return (
    <View style={styles.item}>
      <View style={[styles.pill, active && styles.pillActive]}>
        <Icon name={icon} color={color} />
      </View>
      <Text style={[styles.label, { color }]} numberOfLines={1} allowFontScaling={false}>
        {label}
      </Text>
    </View>
  );
}

const PILL_HEIGHT = 34;

const styles = StyleSheet.create({
  item: { alignItems: 'center', gap: 2 },
  // 60 x 34, radius = half the height so the ends are fully round.
  pill: {
    width: 60,
    height: PILL_HEIGHT,
    borderRadius: PILL_HEIGHT / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillActive: { backgroundColor: colors.chipFill },
  label: { fontFamily: fonts.bodyBold, fontSize: fontSizes.label },
});
