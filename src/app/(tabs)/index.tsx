import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AttentionList } from '../../components/home/AttentionList';
import { HerdTiles } from '../../components/home/HerdTiles';
import { HomeMilkCard } from '../../components/home/HomeMilkCard';
import { Icon } from '../../components/Icon';
import { useTabBarSpace } from '../../hooks/useTabBarSpace';
import { EmptyState } from '../../components/EmptyState';
import { useHomeLinks } from '../../hooks/useHomeLinks';
import { useCows } from '../../hooks/useCows';
import { useMilk } from '../../hooks/useMilk';
import { t, useLanguage } from '../../i18n';
import { attentionItems } from '../../lib/attention';
import { herdCounts } from '../../lib/cows';
import { formatHomeDate } from '../../lib/format';
import { colors, fonts, fontSizes, layout, status } from '../../theme';

// Home ("front page"): milk card, herd tiles and the cows that need attention.
// Everything is read from the phone's own database, so it works without internet.
// The static weather card from the mockup is left out until real weather exists.
export default function HomeScreen() {
  const { cows, today } = useCows();
  useLanguage(); // redraw this screen (and everything in it) when the language changes
  const tabBarSpace = useTabBarSpace(); // the floating tab bar covers the bottom
  const { view } = useMilk();
  const { openList } = useHomeLinks();

  const counts = useMemo(() => (cows ? herdCounts(cows) : null), [cows]);
  const attention = useMemo(() => (cows ? attentionItems(cows) : []), [cows]);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: tabBarSpace }]}>
        <View style={styles.header}>
          <View style={styles.flex}>
            <Text style={styles.title} accessibilityRole="header">{t.home.greeting}</Text>
            <Text style={styles.subtitle}>
              {t.home.subtitle(view?.settings.farmName ?? '', formatHomeDate(today))}
            </Text>
          </View>
          <View style={styles.offline} accessible accessibilityLabel={t.home.offline}>
            <Icon name="check" color={status.good.text} size={16} />
            <Text style={styles.offlineText}>{t.home.offline}</Text>
          </View>
        </View>

        {!view || !counts ? (
          <Text style={styles.loading}>{t.common.loading}</Text>
        ) : (
          <>
            <HomeMilkCard summary={view.summary} today={today} />
            {counts.all === 0 ? (
              // No cows yet: tiles of zeros and "Nothing needs attention" would say nothing.
              <EmptyState
                title={t.home.empty.title}
                body={t.home.empty.body}
                actionLabel={t.cows.add}
                onAction={() => openList('all')}
              />
            ) : (
              <>
                <HerdTiles counts={counts} />
                <AttentionList items={attention} today={today} />
              </>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: layout.screenPadding, gap: 16 },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  title: { fontFamily: fonts.heading, fontSize: fontSizes.screenTitle, color: colors.heading },
  subtitle: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.body, color: colors.muted, marginTop: 2 },
  offline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: status.good.bg,
    marginTop: 4,
  },
  offlineText: { fontFamily: fonts.bodyHeavy, fontSize: fontSizes.label, color: status.good.text },
  loading: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.body, color: colors.muted },
});
