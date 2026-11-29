import { Pressable, StyleSheet, Text, View } from 'react-native';
import { t } from '../../i18n';
import { ageText, leftReasonText, noteText, noteTone, statusText, statusTone } from '../../lib/cowText';
import type { CowView } from '../../lib/cows';
import { colors, fonts, fontSizes, status } from '../../theme';
import { Badge } from '../Badge';
import { Icon } from '../Icon';
import { TagChip } from '../TagChip';

// One row of the cow list: tag chip, "Breed · age", colored note, status badge, chevron.
export function CowRow({
  cow, today, onPress, isLast,
}: { cow: CowView; today: string; onPress: () => void; isLast: boolean }) {
  const tone = noteTone(cow.note);
  const note = noteText(cow.note, today);
  const age = ageText(cow, today);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t.cows.rowLabel(cow.earTag, t.breeds[cow.breed], age, note)}
      style={({ pressed }) => [styles.row, !isLast && styles.divider, pressed && styles.pressed]}
    >
      <TagChip earTag={cow.earTag} tone={tone} />
      <View style={styles.middle}>
        <Text style={styles.title}>{t.breeds[cow.breed]} · {age}</Text>
        {/* Neutral notes use the muted text color, others their status color. */}
        <Text style={[styles.note, { color: tone === 'neutral' ? colors.muted : status[tone].text }]}>
          {note}
        </Text>
      </View>
      {/* An animal that has left shows why, instead of its old group. */}
      <Badge
        label={cow.leftOn ? leftReasonText(cow.leftReason) : statusText(cow.status)}
        tone={cow.leftOn ? 'neutral' : statusTone(cow.status)}
      />
      <Icon name="chevron" color={colors.muted} size={20} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 66,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  pressed: { backgroundColor: colors.chipFill },
  middle: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.bodyBold, fontSize: fontSizes.cardTitle, color: colors.ink },
  note: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.label },
});
