import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, fonts, fontSizes, layout } from '../theme';

// A selectable pill (filter chip style): selected = primary fill with white text.
// Used for filters, breed, method and similar "pick one" choices.
export function ChoiceChip({
  label,
  count,
  selected,
  onPress,
}: {
  label: string;
  count?: number;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[styles.chip, selected && styles.chipSelected]}
    >
      <Text style={[styles.label, selected && styles.labelSelected]}>{label}</Text>
      {count !== undefined && (
        <Text style={[styles.count, selected && styles.countSelected]}>{count}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    height: layout.filterChipHeight,
    borderRadius: layout.filterChipRadius,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    backgroundColor: colors.card,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  label: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink },
  labelSelected: { color: colors.white },
  count: { fontFamily: fonts.bodyBold, fontSize: fontSizes.label, color: colors.muted },
  countSelected: { color: colors.heroLabel }, // light count on the primary fill
});
