import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DailyBreakdown } from '../../components/milk/DailyBreakdown';
import { LitresChart } from '../../components/milk/LitresChart';
import { PaymentSheet } from '../../components/milk/PaymentSheet';
import { PaymentsList } from '../../components/milk/PaymentsList';
import { PeriodHero } from '../../components/milk/PeriodHero';
import { TankCard } from '../../components/milk/TankCard';
import { saveMilkEntry } from '../../db/milkQueries';
import { useTabBarSpace } from '../../hooks/useTabBarSpace';
import { useMilk } from '../../hooks/useMilk';
import { t, useLanguage } from '../../i18n';
import type { PastPeriod } from '../../lib/milk';
import { colors, fonts, fontSizes, layout } from '../../theme';

export default function MilkScreen() {
  const db = useSQLiteContext();
  useLanguage(); // redraw this screen (and everything in it) when the language changes
  const tabBarSpace = useTabBarSpace(); // the floating tab bar covers the bottom
  const { view, today, reload } = useMilk();
  const [editingPayment, setEditingPayment] = useState<PastPeriod | null>(null);

  async function saveTank(litres: number) {
    await saveMilkEntry(db, today, litres);
    await reload();
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: tabBarSpace }]}
        keyboardShouldPersistTaps="handled"
      >
        <View>
          <Text style={styles.title} accessibilityRole="header">{t.milk.title}</Text>
          {view && (
            <Text style={styles.subtitle}>
              {t.milk.subtitle(view.settings.dairyName, view.settings.paymentPeriodDays)}
            </Text>
          )}
        </View>

        {!view ? (
          <Text style={styles.loading}>{t.common.loading}</Text>
        ) : (
          <>
            <PeriodHero summary={view.summary} today={today} />

            <TankCard
              today={today}
              price={view.settings.pricePerLitreEur}
              startLitres={view.tankStart}
              logged={view.summary.todayLogged}
              onSave={saveTank}
            />

            <LitresChart summary={view.summary} today={today} />

            {/* Collapsed by default so the screen does not grow by 15 rows. */}
            <DailyBreakdown
              days={view.summary.days}
              litresByDate={view.summary.litresByDate}
              price={view.settings.pricePerLitreEur}
              today={today}
            />

            <Text style={styles.sectionTitle} accessibilityRole="header">{t.milk.payments.title}</Text>
            <PaymentsList periods={view.past} today={today} onPress={setEditingPayment} />
          </>
        )}
      </ScrollView>

      <PaymentSheet
        period={editingPayment}
        today={today}
        onClose={() => setEditingPayment(null)}
        onSaved={() => { setEditingPayment(null); reload(); }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: layout.screenPadding, gap: 16 },
  title: { fontFamily: fonts.heading, fontSize: fontSizes.screenTitle, color: colors.heading },
  subtitle: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.body, color: colors.muted, marginTop: 2 },
  loading: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.body, color: colors.muted },
  sectionTitle: { fontFamily: fonts.bodyBold, fontSize: fontSizes.sectionTitle, color: colors.ink, marginTop: 4 },
});
