import { StyleSheet, Text } from 'react-native';
import type { Tone } from '../lib/cowText';
import { colors, fonts, layout, status } from '../theme';

// The ear tag as a colored chip, e.g. "#1042". Neutral uses the warm chip fill.
export function TagChip({ earTag, tone }: { earTag: number; tone: Tone }) {
  const bg = tone === 'neutral' ? colors.chipFill : status[tone].bg;
  const fg = tone === 'neutral' ? colors.heading : status[tone].text;
  return <Text style={[styles.chip, { backgroundColor: bg, color: fg }]}>#{earTag}</Text>;
}

const styles = StyleSheet.create({
  chip: {
    width: 60,
    paddingVertical: 10,
    textAlign: 'center',
    fontFamily: fonts.bodyHeavy,
    fontSize: 14,
    borderRadius: layout.tagChipRadius,
    overflow: 'hidden',
  },
});
