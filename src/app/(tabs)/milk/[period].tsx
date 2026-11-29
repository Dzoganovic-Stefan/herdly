import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Badge } from '../../../components/Badge';
import { Button } from '../../../components/Button';
import { Icon } from '../../../components/Icon';
import { DailyBreakdown } from '../../../components/milk/DailyBreakdown';
import { PaymentSheet } from '../../../components/milk/PaymentSheet';
import { loadMilkData, type MilkData } from '../../../db/milkQueries';
import { useTabBarSpace } from '../../../hooks/useTabBarSpace';
import { t, useLanguage } from '../../../i18n';
import { todayIso } from '../../../lib/dates';
import { formatDay, formatEuro, formatNumber, formatPeriod } from '../../../lib/format';
import { accountOf, daysOfPeriod, type PastPeriod, type ReceivedPayment } from '../../../lib/milk';
import { stateBadge, stateTone } from '../../../lib/paymentText';
import { colors, fonts, fontSizes, layout, status } from '../../../theme';

// One finished payment period: what is owed, what was received (several
// payments are possible), what is left, and the day-by-day milk behind it.
// The route parameter is the first day of the period, e.g. /milk/2026-10-16.
export default function PeriodDetailScreen() {
  const router = useRouter();
  const db = useSQLiteContext();
  useLanguage(); // redraw this screen (and everything in it) when the language changes
  const tabBarSpace = useTabBarSpace(); // the floating tab bar covers the bottom
  const { period: start } = useLocalSearchParams<{ period: string }>();
  const today = todayIso();

  const [data, setData] = useState<MilkData | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<ReceivedPayment | null>(null);

  const reload = useCallback(async () => {
    setData(await loadMilkData(db, todayIso()));
  }, [db]);
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  // The saved record of this period, with its derived account.
  const past: PastPeriod | null = useMemo(() => {
    const record = data?.periods.find((p) => p.period.start === start);
    return record ? { ...record, account: accountOf(record.amountDueEur, record.received) } : null;
  }, [data, start]);

  // Litres per day of this period, for the day-by-day list.
  const litresByDate = useMemo(() => {
    const map = new Map<string, number>();
    if (!past || !data) return map;
    for (const e of data.entries) {
      if (e.date >= past.period.start && e.date <= past.period.end) map.set(e.date, e.litres);
    }
    return map;
  }, [data, past]);

  const back = (
    <Pressable
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/milk'))}
      accessibilityRole="button"
      style={styles.backButton}
    >
      <Icon name="back" color={colors.primary} size={20} />
      <Text style={styles.backText}>{t.milk.periodDetail.back}</Text>
    </Pressable>
  );

  if (!past) {
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        <View style={styles.content}>
          {back}
          <Text style={styles.empty}>{data ? t.milk.periodDetail.notFound : t.common.loading}</Text>
        </View>
      </SafeAreaView>
    );
  }

  const d = t.milk.periodDetail;
  const { account } = past;
  const settled = account.state === 'paid';

  function openSheet(payment: ReceivedPayment | null) {
    setEditing(payment);
    setSheetOpen(true);
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: tabBarSpace }]}>
        {back}

        <View style={styles.titleRow}>
          <Text style={styles.title} accessibilityRole="header">{formatPeriod(past.period)}</Text>
          <Badge label={stateBadge(account.state)} tone={stateTone(account.state)} />
        </View>

        <View style={styles.tiles}>
          <InfoTile label={d.litres} value={`${formatNumber(past.litres)} ${t.milk.tank.litresUnit}`} />
          <InfoTile label={d.price} value={formatEuro(past.pricePerLitreEur, 2)} />
          <InfoTile label={d.due} value={formatEuro(account.dueEur)} />
        </View>

        {/* The summary line: due, received, remaining. */}
        <View style={[styles.summary, settled && styles.summarySettled]} accessible>
          <Text style={styles.summaryText}>
            {settled
              ? d.summarySettled(formatEuro(account.dueEur), formatEuro(account.paidEur))
              : d.summary(formatEuro(account.dueEur), formatEuro(account.paidEur), formatEuro(account.remainingEur))}
          </Text>
          {account.surplusEur > 0 && <Text style={styles.surplus}>{d.surplus(formatEuro(account.surplusEur))}</Text>}
        </View>

        <Text style={styles.sectionTitle} accessibilityRole="header">{d.receivedTitle}</Text>
        <View style={styles.card}>
          {past.received.length === 0 && <Text style={styles.empty}>{d.receivedEmpty}</Text>}
          {past.received.map((payment, i) => {
            const date = formatDay(payment.paidOn, today);
            const amount = formatEuro(payment.amountEur);
            return (
              <Pressable
                key={payment.id}
                onPress={() => openSheet(payment)}
                accessibilityRole="button"
                accessibilityLabel={d.receivedRow(date, amount)}
                style={({ pressed }) => [styles.paymentRow, i < past.received.length - 1 && styles.divider, pressed && styles.pressed]}
              >
                <Text style={styles.paymentDate}>{date}</Text>
                <Text style={styles.paymentAmount}>{amount}</Text>
                <Icon name="chevron" color={colors.muted} size={20} />
              </Pressable>
            );
          })}
        </View>
        <Button label={d.add} onPress={() => openSheet(null)} />

        {/* Uses the price this period was saved with, not today's price. */}
        <DailyBreakdown
          days={daysOfPeriod(past.period)}
          litresByDate={litresByDate}
          price={past.pricePerLitreEur}
          today={today}
        />
      </ScrollView>

      <PaymentSheet
        period={sheetOpen ? past : null}
        editing={editing}
        today={today}
        onClose={() => setSheetOpen(false)}
        onSaved={() => { setSheetOpen(false); reload(); }}
      />
    </SafeAreaView>
  );
}

function InfoTile({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: layout.screenPadding, gap: 14 },
  backButton: {
    alignSelf: 'flex-start',
    height: layout.minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingRight: 16,
    paddingLeft: 10,
    borderRadius: 22,
    backgroundColor: colors.chipFill,
  },
  backText: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.primary },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  title: { fontFamily: fonts.heading, fontSize: fontSizes.screenTitle, color: colors.heading, flexShrink: 1 },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 12,
    gap: 2,
  },
  tileValue: { fontFamily: fonts.bodyHeavy, fontSize: 18, color: colors.ink },
  tileLabel: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.label, color: colors.muted },
  summary: {
    backgroundColor: colors.card,
    borderRadius: layout.cardRadius,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 16,
    gap: 6,
  },
  summarySettled: { backgroundColor: status.good.bg, borderColor: status.good.bg },
  summaryText: { fontFamily: fonts.bodyBold, fontSize: fontSizes.cardTitle, color: colors.ink },
  surplus: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.body, color: status.good.text },
  sectionTitle: { fontFamily: fonts.bodyBold, fontSize: fontSizes.sectionTitle, color: colors.ink, marginTop: 6 },
  card: {
    backgroundColor: colors.card,
    borderRadius: layout.cardRadius,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    overflow: 'hidden',
  },
  paymentRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  pressed: { backgroundColor: colors.chipFill },
  paymentDate: { flex: 1, fontFamily: fonts.bodyBold, fontSize: fontSizes.body, color: colors.muted },
  paymentAmount: { fontFamily: fonts.bodyHeavy, fontSize: 16, color: status.good.text },
  empty: { padding: 16, fontFamily: fonts.bodyMedium, fontSize: fontSizes.body, color: colors.muted },
});
