import { StyleSheet, Text } from 'react-native';
import type { Tone } from '../lib/cowText';
import { fonts, fontSizes, layout, status } from '../theme';

// Small colored pill using the status pairs (good, danger, warning, ...).
export function Badge({ label, tone }: { label: string; tone: Tone }) {
  return (
    <Text style={[styles.badge, { backgroundColor: status[tone].bg, color: status[tone].text }]}>
      {label}
    </Text>
  );
}

const styles = StyleSheet.create({
  badge: {
    fontFamily: fonts.bodyHeavy,
    fontSize: fontSizes.label,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: layout.badgeRadius,
    overflow: 'hidden', // Android needs this to clip the background to the radius
  },
});
