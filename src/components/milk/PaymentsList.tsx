import { Pressable, StyleSheet, Text, View } from 'react-native';
import { t } from '../../i18n';
import { formatDay, formatEuro, formatNumber, formatPeriod } from '../../lib/format';
import type { PastPeriod } from '../../lib/milk';
import { colors, fonts, fontSizes, layout, status } from '../../theme';
import { Icon } from '../Icon';

// Past periods with what was paid. Tap a row to correct the amount or record a payment.
export function PaymentsList({
  periods, today, onPress,
}: { periods: PastPeriod[]; today: string; onPress: (p: PastPeriod) => void }) {
  return (
    <View style={styles.card}>
      {periods.length === 0 && <Text style={styles.empty}>{t.milk.payments.empty}</Text>}
      {periods.map((p, i) => {
        const range = formatPeriod(p.period);
        const litres = formatNumber(p.litres);
        const state = p.payment ? t.milk.payments.paid(formatDay(p.payment.paidOn, today)) : t.milk.payments.notPaid;
        const amount = formatEuro(p.amountEur);
        return (
          <Pressable
            key={p.period.start}
            onPress={() => onPress(p)}
            accessibilityRole="button"
            accessibilityLabel={t.milk.payments.rowLabel(range, litres, p.litres, state, amount)}
            style={({ pressed }) => [styles.row, i < periods.length - 1 && styles.divider, pressed && styles.pressed]}
          >
            <View style={styles.flex}>
              <Text style={styles.rowTitle}>{range} · {litres} {t.milk.tank.litresUnit}</Text>
              <Text style={[styles.rowSub, !p.payment && styles.unpaid]}>{state}</Text>
            </View>
            {/* Paid amounts are green; an unpaid period shows the calculated amount in muted ink. */}
            <Text style={[styles.amount, { color: p.payment ? status.good.text : colors.muted }]}>{amount}</Text>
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
  unpaid: { color: status.warning.text },
  amount: { fontFamily: fonts.bodyHeavy, fontSize: 16 },
});
