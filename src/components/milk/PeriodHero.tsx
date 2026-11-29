import { StyleSheet, Text, View } from 'react-native';
import { t } from '../../i18n';
import { formatDay, formatEuro, formatNumber, formatPeriod } from '../../lib/format';
import type { PeriodSummary } from '../../lib/milk';
import { colors, fonts, fontSizes, layout } from '../../theme';

// Dark brown card: litres so far this period, money, days to payday and the forecast.
export function PeriodHero({ summary, today }: { summary: PeriodSummary; today: string }) {
  const m = t.milk.period;
  const litres = formatNumber(summary.totalLitres);
  // Nothing logged in this period: no total, no forecast (they would only be zeros).
  const empty = summary.loggedDays === 0;

  return (
    <View
      style={styles.card}
      accessible
      accessibilityLabel={`${m.label(formatPeriod(summary.period))}. ${empty ? m.accessibleEmpty(summary.daysToPayday) : m.accessible(litres, summary.totalLitres, summary.daysToPayday)}`}
    >
      <View style={styles.topRow}>
        <View style={styles.flex}>
          <Text style={styles.label}>{m.label(formatPeriod(summary.period))}</Text>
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
        <View style={styles.paydayBox}>
          <Text style={styles.paydayNumber}>{summary.daysToPayday}</Text>
          <Text style={styles.paydayLabel}>{m.daysToPayday(summary.daysToPayday)}</Text>
        </View>
      </View>

      {!empty && (
      <View style={styles.expectedRow}>
        <Text style={styles.expectedLabel}>{m.expectedBy(formatDay(summary.period.end, today))}</Text>
        <Text style={styles.expectedValue}>
          {m.expected(formatNumber(summary.expectedLitres), formatEuro(summary.expectedEur, 0))}
        </Text>
      </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.hero, borderRadius: layout.cardRadius + 2, padding: 20, gap: 16 },
  flex: { flex: 1 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  label: {
    fontFamily: fonts.bodyHeavy,
    fontSize: fontSizes.label,
    letterSpacing: 0.96,
    textTransform: 'uppercase',
    color: colors.heroLabel,
  },
  bigNumber: {
    fontFamily: fonts.bodyHeavy,
    fontSize: fontSizes.heroNumber,
    letterSpacing: -0.68, // -0.02em
    color: colors.white,
    marginTop: 4,
  },
  emptyTitle: { fontFamily: fonts.heading, fontSize: 22, color: colors.white, marginTop: 4 },
  sub: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.body, color: colors.heroSub },
  paydayBox: {
    alignItems: 'center',
    minWidth: 84,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  paydayNumber: { fontFamily: fonts.heading, fontSize: fontSizes.countdown + 2, color: colors.white },
  paydayLabel: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.label, color: colors.heroSub, textAlign: 'center' },
  expectedRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.2)',
  },
  expectedLabel: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.body, color: colors.heroSub },
  expectedValue: { fontFamily: fonts.bodyBold, fontSize: fontSizes.body, color: colors.white, flexShrink: 1, textAlign: 'right' },
});
