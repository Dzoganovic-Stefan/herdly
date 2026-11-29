import { StyleSheet, Text, View } from 'react-native';
import { t } from '../../i18n';
import { fromIso } from '../../lib/dates';
import type { PeriodSummary } from '../../lib/milk';
import { colors, fonts, fontSizes, layout } from '../../theme';

const PLOT_HEIGHT = 64;
const MAX_LITRES = 420; // top of the scale
const EMPTY_HEIGHT = 26; // height of the dashed "no data" outline

// One column per day of the period (15 or 16). Bars are the primary color,
// today's bar is the accent color, days without data are dashed outlines.
export function LitresChart({ summary, today }: { summary: PeriodSummary; today: string }) {
  const { days, litresByDate } = summary;
  const empty = summary.loggedDays === 0;
  const first = fromIso(summary.period.start);
  const last = fromIso(summary.period.end);

  // Text version of the chart for screen readers.
  const description = t.milk.chart.description(
    first.getDate(), last.getDate(), t.dates.monthsLong[last.getMonth()],
    summary.loggedDays, Math.round(summary.averageLitres),
  );

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <Text style={styles.title}>{t.milk.chart.title}</Text>
        {!empty && <Text style={styles.average}>{t.milk.chart.average(Math.round(summary.averageLitres))}</Text>}
      </View>

      {empty && <Text style={styles.emptyNote}>{t.milk.chart.empty}</Text>}

      {/* The chart is one picture for screen readers; the bars themselves are hidden from them. */}
      <View accessible accessibilityRole="image" accessibilityLabel={description}>
        <View style={styles.plot} importantForAccessibility="no-hide-descendants">
          {days.map((day) => {
            const litres = litresByDate.get(day);
            const isToday = day === today;
            return (
              <View key={day} style={styles.column}>
                {litres !== undefined ? (
                  <View
                    style={[
                      styles.bar,
                      {
                        height: Math.max(4, Math.min(litres / MAX_LITRES, 1) * PLOT_HEIGHT),
                        backgroundColor: isToday ? colors.accent : colors.primary,
                      },
                    ]}
                  />
                ) : (
                  <View
                    style={[
                      styles.bar,
                      styles.dashed,
                      { borderColor: isToday ? colors.accent : colors.inputBorder },
                    ]}
                  />
                )}
              </View>
            );
          })}
        </View>
        <View style={styles.labels} importantForAccessibility="no-hide-descendants">
          {days.map((day) => (
            <Text
              key={day}
              style={[styles.dayLabel, day === today && styles.dayLabelToday]}
              numberOfLines={1}
            >
              {fromIso(day).getDate()}
            </Text>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: layout.cardRadius,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 18,
    gap: 14,
  },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  title: { fontFamily: fonts.bodyBold, fontSize: fontSizes.cardTitle, color: colors.ink },
  emptyNote: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.body, color: colors.muted },
  average: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.label, color: colors.muted },
  plot: { height: PLOT_HEIGHT, flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  column: { flex: 1, justifyContent: 'flex-end' },
  bar: { width: '100%', borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  dashed: {
    height: EMPTY_HEIGHT,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
  },
  labels: { flexDirection: 'row', gap: 3, marginTop: 6 },
  dayLabel: {
    flex: 1,
    textAlign: 'center',
    fontFamily: fonts.bodyMedium,
    fontSize: fontSizes.label,
    color: colors.muted,
  },
  dayLabelToday: { fontFamily: fonts.bodyHeavy, color: colors.accentInk },
});
