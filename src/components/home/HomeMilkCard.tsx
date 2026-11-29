import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useHomeLinks } from '../../hooks/useHomeLinks';
import { t } from '../../i18n';
import { formatDay, formatEuro, formatNumber } from '../../lib/format';
import type { PeriodSummary } from '../../lib/milk';
import { colors, fonts, fontSizes, layout, status } from '../../theme';

// The dark milk card on Home. Tapping it opens the Milk tab.
export function HomeMilkCard({ summary, today }: { summary: PeriodSummary; today: string }) {
  const { openMilk } = useHomeLinks();
  const m = t.home.milk;
  const litres = formatNumber(summary.totalLitres);

  // Nothing logged in this period: big zeros mean nothing yet, so say that instead.
  const empty = summary.loggedDays === 0;

  const footer = empty
    ? ''
    : m.delivered(summary.loggedDays, summary.days.length) + (summary.todayLogged ? '' : m.tapToLog);

  return (
    <Pressable
      onPress={openMilk}
      accessibilityRole="button"
      accessibilityLabel={`${m.label(formatDay(summary.period.end, today))}. ${
        empty ? m.accessibleEmpty(summary.daysToPayday) : m.accessible(litres, summary.totalLitres, summary.daysToPayday, footer)
      }`}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.92 }]}
    >
      <View style={styles.labelRow}>
        <Text style={styles.label}>{m.label(formatDay(summary.period.end, today))}</Text>
        {/* Red "not logged" chip until today's tank is saved, then green. */}
        <Text
          style={[
            styles.chip,
            summary.todayLogged
              ? { backgroundColor: status.good.bg, color: status.good.text }
              : { backgroundColor: status.danger.bg, color: status.danger.text },
          ]}
        >
          {summary.todayLogged ? m.logged : m.notLogged}
        </Text>
      </View>

      <View style={styles.mainRow}>
        <View style={styles.flex}>
          {empty ? (
            <>
              <Text style={styles.emptyTitle}>{m.emptyTitle}</Text>
              <Text style={styles.sub}>{m.emptySub}</Text>
            </>
          ) : (
            <>
              <Text style={styles.bigNumber}>{litres} {t.milk.tank.litresUnit}</Text>
              <Text style={styles.sub}>{m.soFar(formatEuro(summary.totalEur, 0))}</Text>
            </>
          )}
        </View>
        <View style={styles.payday}>
          <Text style={styles.paydayNumber}>{summary.daysToPayday}</Text>
          <Text style={styles.paydayLabel}>{t.milk.period.daysToPayday(summary.daysToPayday)}</Text>
        </View>
      </View>

      {/* One segment per day of the period. */}
      <View style={styles.strip}>
        {summary.days.map((day) => {
          const delivered = summary.litresByDate.has(day);
          const bg = delivered
            ? colors.accentSoft
            : day === today
              ? colors.card
              : 'rgba(255, 255, 255, 0.22)'; // future (and missed) days
          return <View key={day} style={[styles.segment, { backgroundColor: bg }]} />;
        })}
      </View>

      {footer !== '' && <Text style={styles.footer}>{footer}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.hero, borderRadius: layout.cardRadius + 2, padding: 20, gap: 14 },
  flex: { flex: 1 },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  label: {
    flexShrink: 1,
    fontFamily: fonts.bodyHeavy,
    fontSize: fontSizes.label,
    letterSpacing: 0.96,
    textTransform: 'uppercase',
    color: colors.heroLabel,
  },
  chip: {
    fontFamily: fonts.bodyHeavy,
    fontSize: fontSizes.label,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: layout.badgeRadius,
    overflow: 'hidden',
  },
  mainRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bigNumber: {
    fontFamily: fonts.bodyHeavy,
    fontSize: fontSizes.heroNumber,
    letterSpacing: -0.68,
    color: colors.white,
  },
  emptyTitle: { fontFamily: fonts.heading, fontSize: 22, color: colors.white, marginBottom: 2 },
  sub: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.body, color: colors.heroSub },
  payday: { alignItems: 'center', minWidth: 78 },
  paydayNumber: { fontFamily: fonts.heading, fontSize: 40, color: colors.white },
  paydayLabel: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.label, color: colors.heroSub, textAlign: 'center' },
  strip: { flexDirection: 'row', gap: 3 },
  segment: { flex: 1, height: 10, borderRadius: 3 },
  footer: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.label, color: colors.heroSub },
});
