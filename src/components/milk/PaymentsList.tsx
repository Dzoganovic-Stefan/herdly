import { Pressable, StyleSheet, Text, View } from 'react-native';
import { t } from '../../i18n';
import { formatEuro, formatNumber, formatPeriod } from '../../lib/format';
import type { PastPeriod } from '../../lib/milk';
import { stateLine } from '../../lib/paymentText';
import { colors, fonts, fontSizes, layout, status } from '../../theme';
import { Icon } from '../Icon';

// Finished periods and where each stands: what is still owed, or what was
// received once it is settled. Tap a row to open the period.
export function PaymentsList({
  periods, today, onPress,
}: { periods: PastPeriod[]; today: string; onPress: (p: PastPeriod) => void }) {
  const s = t.milk.payments;
  return (
    <View style={styles.card}>
      {periods.length === 0 && <Text style={styles.empty}>{s.empty}</Text>}
      {periods.map((p, i) => {
        const range = formatPeriod(p.period);
        const litres = formatNumber(p.litres);
        const state = stateLine(p, today);
        const settled = p.account.state === 'paid';
        // Settled: the money received, in green. Otherwise: what is still owed.
        const amount = formatEuro(settled ? p.account.paidEur : p.account.remainingEur);
        return (
          <Pressable
            key={p.period.start}
            onPress={() => onPress(p)}
            accessibilityRole="button"
            accessibilityLabel={s.rowLabel(range, litres, p.litres, state, settled ? s.receivedLabel(amount) : s.owedLabel(amount))}
            style={({ pressed }) => [styles.row, i < periods.length - 1 && styles.divider, pressed && styles.pressed]}
          >
            <View style={styles.flex}>
              <Text style={styles.rowTitle}>{range} · {litres} {t.milk.tank.litresUnit}</Text>
              <Text style={[styles.rowSub, !settled && styles.owed]}>{state}</Text>
            </View>
            <Text style={[styles.amount, { color: settled ? status.good.text : status.warning.text }]}>{amount}</Text>
            <Icon name="chevron" color={colors.muted} size={20} />
          </Pressable>
        );
      })}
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
  empty: { padding: 18, fontFamily: fonts.bodyMedium, fontSize: fontSizes.body, color: colors.muted },
  row: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  pressed: { backgroundColor: colors.chipFill },
  flex: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: fonts.bodyBold, fontSize: fontSizes.cardTitle, color: colors.ink },
  rowSub: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.label, color: colors.muted },
  owed: { color: status.warning.text },
  amount: { fontFamily: fonts.bodyHeavy, fontSize: 16 },
});
