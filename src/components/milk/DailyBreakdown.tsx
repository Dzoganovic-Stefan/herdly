import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { t } from '../../i18n';
import { formatDayWithWeekday, formatEuro, formatNumber } from '../../lib/format';
import { roundCents } from '../../lib/milk';
import { colors, fonts, fontSizes, layout } from '../../theme';
import { Icon } from '../Icon';

const NO_ENTRY = '–'; // shown instead of 0 for a day with no entry

// One row per day of a period: date, litres logged and what the litres are
// worth at `price`. A total row at the bottom. Days without an entry show a
// dash and are not counted. The card is collapsed behind a header that already
// shows the totals; tap it to open the rows.
//
// Used for the current period (Milk screen) and for a past period (period
// detail), so it only needs the days, the litres per day and the price.
export function DailyBreakdown({
  days, litresByDate, price, today, defaultOpen = false,
}: {
  days: string[];
  litresByDate: Map<string, number>;
  price: number; // EUR per litre for this period
  today: string;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const b = t.milk.breakdown;

  // Only days with an entry count. The total is worth = total litres x price
  // (not the sum of the rounded rows, so it never drifts by a cent).
  const totalLitres = days.reduce((sum, day) => sum + (litresByDate.get(day) ?? 0), 0);
  const totalEur = roundCents(totalLitres * price);
  // Nothing logged: say so instead of "0 L · €0.00", and there is nothing to open.
  const empty = days.every((day) => !litresByDate.has(day));
  const totalText = empty
    ? b.empty
    : `${formatNumber(totalLitres)} ${t.milk.tank.litresUnit} · ${formatEuro(totalEur)}`;

  return (
    <View style={styles.card}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        disabled={empty}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={empty ? `${b.title}. ${b.empty}` : b.headerLabel(formatNumber(totalLitres), totalLitres, formatEuro(totalEur))}
        style={styles.header}
      >
        <View style={styles.headerText}>
          <Text style={styles.title}>{b.title}</Text>
          <Text style={styles.totals}>{totalText}</Text>
        </View>
        {/* The chevron points right; turn it down while the list is open. */}
        {!empty && (
          <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
            <Icon name="chevron" color={colors.muted} size={20} />
          </View>
        )}
      </Pressable>

      {open && !empty && (
        <View>
          {days.map((day) => {
            const litres = litresByDate.get(day);
            const date = formatDayWithWeekday(day, today);
            const money = litres === undefined ? null : formatEuro(roundCents(litres * price));
            return (
              <View
                key={day}
                style={[styles.row, styles.divider]}
                accessible
                accessibilityLabel={
                  litres === undefined ? b.rowEmpty(date) : b.rowLabel(date, formatNumber(litres), litres, money ?? '')
                }
              >
                <Text style={[styles.date, day === today && styles.dateToday]}>{date}</Text>
                <Text style={[styles.litres, litres === undefined && styles.dash]}>
                  {litres === undefined ? NO_ENTRY : `${formatNumber(litres)} ${t.milk.tank.litresUnit}`}
                </Text>
                <Text style={[styles.money, litres === undefined && styles.dash]}>{money ?? NO_ENTRY}</Text>
              </View>
            );
          })}
          <View style={[styles.row, styles.totalRow]}>
            <Text style={styles.totalLabel}>{b.total}</Text>
            <Text style={styles.totalLitres}>{formatNumber(totalLitres)} {t.milk.tank.litresUnit}</Text>
            <Text style={styles.totalMoney}>{formatEuro(totalEur)}</Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: layout.cardRadius,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    overflow: 'hidden',
  },
  header: {
    minHeight: layout.minTouch + 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerText: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.bodyBold, fontSize: fontSizes.cardTitle, color: colors.ink },
  totals: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.body, color: colors.muted },
  row: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
  date: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: fontSizes.body, color: colors.ink },
  dateToday: { fontFamily: fonts.bodyHeavy, color: colors.accentInk },
  litres: { minWidth: 70, textAlign: 'right', fontFamily: fonts.bodyBold, fontSize: fontSizes.body, color: colors.ink },
  money: { minWidth: 84, textAlign: 'right', fontFamily: fonts.bodyMedium, fontSize: fontSizes.body, color: colors.muted },
  dash: { color: colors.muted },
  totalRow: { borderTopWidth: 1, borderTopColor: colors.cardBorder, backgroundColor: colors.chipFill },
  totalLabel: { flex: 1, fontFamily: fonts.bodyHeavy, fontSize: fontSizes.body, color: colors.ink },
  totalLitres: { minWidth: 70, textAlign: 'right', fontFamily: fonts.bodyHeavy, fontSize: fontSizes.body, color: colors.ink },
  totalMoney: { minWidth: 84, textAlign: 'right', fontFamily: fonts.bodyHeavy, fontSize: fontSizes.body, color: colors.ink },
});
