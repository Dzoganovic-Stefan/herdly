import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useHomeLinks } from '../../hooks/useHomeLinks';
import { t } from '../../i18n';
import type { Tone } from '../../lib/cowText';
import type { AttentionItem } from '../../lib/attention';
import { formatDay } from '../../lib/format';
import { colors, fonts, fontSizes, layout, status } from '../../theme';
import { Icon } from '../Icon';
import { TagChip } from '../TagChip';


// Title, subtitle and chip color of one row.
function describe(item: AttentionItem, today: string): { title: string; sub: string; tone: Tone } {
  const a = t.home.attention; // read inside the function so it follows the language
  const { cow } = item;

  if (item.kind === 'withdrawal') {
    return {
      title: a.withdrawalTitle,
      sub: a.withdrawalSub(formatDay(cow.withdrawalEndsOn ?? today, today)),
      tone: 'danger',
    };
  }
  if (item.kind === 'heat') {
    return { title: a.heatTitle, sub: a.heatSub, tone: 'warning' };
  }

  // Calving: the pen hint is only added when it is close (within 7 days).
  const days = item.daysToCalving ?? 0;
  const n = t.cows.note;
  const title = days === 0 ? n.calvingToday : days < 0 ? n.calvingOverdue(-days) : n.calvingIn(days);
  const method = cow.pregnancy?.method === 'ai' ? a.methodAi : a.methodBull;
  const due = formatDay(cow.pregnancy?.dueOn ?? today, today);
  return {
    title,
    sub: a.calvingDue(due, method) + (days <= 7 ? a.calvingPen : ''),
    tone: 'info',
  };
}

export function AttentionList({ items, today }: { items: AttentionItem[]; today: string }) {
  const a = t.home.attention;
  const { openList, openCow } = useHomeLinks();

  return (
    <View>
      <View style={styles.titleRow}>
        <Text style={styles.title} accessibilityRole="header">{a.title}</Text>
        <Pressable
          onPress={() => openList('all')}
          accessibilityRole="link"
          style={styles.link}
        >
          <Text style={styles.linkText}>{a.allCows}</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        {items.length === 0 && (
          <View style={styles.emptyRow}>
            <Icon name="check" color={status.good.text} size={22} />
            <Text style={styles.emptyText}>{a.empty}</Text>
          </View>
        )}
        {items.map((item, i) => {
          const { title, sub, tone } = describe(item, today);
          return (
            <Pressable
              key={item.cow.id}
              onPress={() => openCow(item.cow.earTag)}
              accessibilityRole="button"
              accessibilityLabel={a.rowLabel(item.cow.earTag, title, sub)}
              style={({ pressed }) => [styles.row, i < items.length - 1 && styles.divider, pressed && styles.pressed]}
            >
              <TagChip earTag={item.cow.earTag} tone={tone} />
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>{title}</Text>
                <Text style={styles.rowSub}>{sub}</Text>
              </View>
              <Icon name="chevron" color={colors.muted} size={20} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  title: { fontFamily: fonts.bodyBold, fontSize: fontSizes.sectionTitle, color: colors.ink },
  link: { minHeight: layout.minTouch, justifyContent: 'center', paddingLeft: 12 },
  linkText: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.primary },
  card: {
    backgroundColor: colors.card,
    borderRadius: layout.cardRadius,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    overflow: 'hidden',
  },
  row: {
    minHeight: 66,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  pressed: { backgroundColor: colors.chipFill },
  flex: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: fonts.bodyBold, fontSize: fontSizes.cardTitle, color: colors.ink },
  rowSub: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.label, color: colors.muted },
  emptyRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 18 },
  emptyText: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.body, color: colors.muted },
});
