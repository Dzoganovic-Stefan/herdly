import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChoiceChip } from '../../../components/ChoiceChip';
import { AddCowSheet } from '../../../components/cows/AddCowSheet';
import { CowRow } from '../../../components/cows/CowRow';
import { EmptyState } from '../../../components/EmptyState';
import { Icon } from '../../../components/Icon';
import { useTabBarSpace } from '../../../hooks/useTabBarSpace';
import { useCows } from '../../../hooks/useCows';
import { t, useLanguage } from '../../../i18n';
import { herdCounts, matchesFilter, type Filter } from '../../../lib/cows';
import { colors, fonts, fontSizes, layout } from '../../../theme';

const FILTERS: Filter[] = ['all', 'milking', 'dry', 'pregnant', 'young', 'left'];

export default function CowsScreen() {
  const router = useRouter();
  const language = useLanguage(); // redraw this screen (and everything in it) when the language changes
  const tabBarSpace = useTabBarSpace(); // the floating tab bar covers the bottom
  const { cows, herd, today, reload } = useCows();
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);

  // Links on Home open this list with a filter (?filter=milking). Apply it,
  // clear the search so the filter is not hidden by old typing, then remove
  // the param so the same link works again next time.
  const { filter: filterParam } = useLocalSearchParams<{ filter?: string }>();
  useEffect(() => {
    const wanted = FILTERS.find((f) => f === filterParam);
    if (!wanted) return;
    setFilter(wanted);
    setSearch('');
    router.setParams({ filter: undefined });
  }, [filterParam, router]);

  // Counts leave out the animals that have left; the "Left" chip counts the archive.
  const counts = useMemo(() => (herd ? herdCounts(herd) : null), [herd]);

  // Filter first, then match the typed digits anywhere in the ear tag.
  const visible = useMemo(
    () =>
      (herd ?? []).filter(
        (c) => matchesFilter(c, filter) && String(c.earTag).includes(search),
      ),
    [herd, filter, search],
  );

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title} accessibilityRole="header">{t.cows.title}</Text>
          {counts && (
            <Text style={styles.summary}>
              {counts.all === 0 ? t.cows.summaryEmpty : t.cows.summary(counts.all, counts.milking, counts.breeds)}
            </Text>
          )}
        </View>
        <Pressable
          onPress={() => setAdding(true)}
          accessibilityRole="button"
          accessibilityLabel={t.cows.add}
          style={styles.addButton}
        >
          <Icon name="plus" color={colors.white} size={26} />
        </Pressable>
      </View>

      <View style={styles.searchWrap}>
        <Icon name="search" color={colors.muted} size={20} />
        <TextInput
          style={styles.searchInput}
          value={search}
          // Only digits are accepted: ear tags are numbers.
          onChangeText={(text) => setSearch(text.replace(/\D/g, ''))}
          keyboardType="number-pad"
          placeholder={t.cows.searchPlaceholder}
          placeholderTextColor={colors.muted}
          accessibilityLabel={t.cows.searchLabel}
        />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipScroll}
        contentContainerStyle={styles.chips}
      >
        {FILTERS.map((f) => (
          <ChoiceChip
            key={f}
            label={t.cows.filters[f]}
            count={counts?.[f]}
            selected={filter === f}
            onPress={() => setFilter(f)}
          />
        ))}
      </ScrollView>

      {/* The card ends above the floating tab bar, so the last row can always be reached. */}
      <View style={[styles.listCard, { marginBottom: tabBarSpace }]}>
        <FlatList
          data={visible}
          extraData={language}
          keyExtractor={(c) => String(c.id)}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item, index }) => (
            <CowRow
              cow={item}
              today={today}
              isLast={index === visible.length - 1}
              onPress={() => router.push(`/cows/${item.earTag}`)}
            />
          )}
          ListEmptyComponent={
            !cows ? (
              <Text style={styles.empty}>{t.common.loading}</Text>
            ) : search === '' && filter === 'all' && counts?.all === 0 ? (
              // The herd itself is empty (first start): say what to do, not "no match".
              <View style={styles.emptyWrap}>
                <EmptyState
                  title={t.cows.emptyHerdTitle}
                  body={t.cows.emptyHerd}
                  actionLabel={t.cows.add}
                  onAction={() => setAdding(true)}
                />
              </View>
            ) : (
              <Text style={styles.empty}>
                {filter === 'left' && search === '' ? t.cows.emptyLeft
                  : search === '' ? t.cows.emptyGroup : t.cows.emptyFiltered}
              </Text>
            )
          }
        />
      </View>

      <AddCowSheet
        visible={adding}
        today={today}
        onClose={() => setAdding(false)}
        onSaved={() => { setAdding(false); reload(); }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, paddingHorizontal: layout.screenPadding },
  header: { flexDirection: 'row', alignItems: 'center', paddingTop: 20, paddingBottom: 14 },
  headerText: { flex: 1 },
  title: { fontFamily: fonts.heading, fontSize: fontSizes.screenTitle, color: colors.heading },
  summary: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.body, color: colors.muted, marginTop: 2 },
  addButton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchWrap: {
    height: layout.pillHeight,
    borderRadius: layout.pillRadius,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    backgroundColor: colors.card,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 10,
  },
  searchInput: { flex: 1, height: '100%', fontFamily: fonts.bodyMedium, fontSize: 16, color: colors.ink },
  chipScroll: { flexGrow: 0, marginTop: 12 },
  chips: { gap: 8, paddingRight: 4 },
  emptyWrap: { padding: 12 },
  listCard: {
    flex: 1,
    marginTop: 12,
    backgroundColor: colors.card,
    borderRadius: layout.cardRadius,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    overflow: 'hidden',
  },
  empty: {
    padding: 24,
    textAlign: 'center',
    fontFamily: fonts.bodyMedium,
    fontSize: fontSizes.body,
    color: colors.muted,
  },
});
