import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useSQLiteContext } from 'expo-sqlite';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Badge } from '../../../components/Badge';
import { Button } from '../../../components/Button';
import { AddCowSheet } from '../../../components/cows/AddCowSheet';
import { RemoveCowSheet } from '../../../components/cows/RemoveCowSheet';
import { CalfSheet } from '../../../components/cows/CalfSheet';
import { CalvingSheet } from '../../../components/cows/CalvingSheet';
import { BreedingCard, FamilyCard, HealthCard } from '../../../components/cows/DetailCards';
import { ServiceSheet } from '../../../components/cows/ServiceSheet';
import { TreatmentSheet } from '../../../components/cows/TreatmentSheet';
import { Icon } from '../../../components/Icon';
import { setCowStatus } from '../../../db/queries';
import { useTabBarSpace } from '../../../hooks/useTabBarSpace';
import { useCows } from '../../../hooks/useCows';
import { t, useLanguage } from '../../../i18n';
import { ageText, historyText, leftReasonText, statusText, statusTone } from '../../../lib/cowText';
import { historyOf, offspringOf } from '../../../lib/cows';
import { formatDay } from '../../../lib/format';
import { colors, fonts, fontSizes, layout } from '../../../theme';

export default function CowDetailScreen() {
  const router = useRouter();
  const db = useSQLiteContext();
  useLanguage(); // redraw this screen (and everything in it) when the language changes
  const tabBarSpace = useTabBarSpace(); // the floating tab bar covers the bottom
  const { tag } = useLocalSearchParams<{ tag: string }>();
  // `herd` includes animals that have left, so a mother who left can still be opened.
  const { herd: cows, today, reload } = useCows();
  const [serviceOpen, setServiceOpen] = useState(false);
  const [treatmentOpen, setTreatmentOpen] = useState(false);
  const [calvingOpen, setCalvingOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);
  // Set to the calving date right after a calving is saved: opens the calf form.
  const [calfDate, setCalfDate] = useState<string | null>(null);

  const cow = cows?.find((c) => String(c.earTag) === tag);
  const history = cow ? historyOf(cow) : [];
  // Mother and calves come from the herd already in memory (no extra query).
  const mother = cow?.motherEarTag ? cows?.find((c) => c.earTag === cow.motherEarTag) : undefined;
  const offspring = cow && cows ? offspringOf(cow, cows) : [];
  const openCow = (earTag: number) => router.push(`/cows/${earTag}`);

  async function changeStatus(status: 'milking' | 'dry') {
    if (!cow) return;
    await setCowStatus(db, cow.id, status);
    reload();
  }

  const back = (
    <Pressable
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/cows'))}
      accessibilityRole="button"
      style={styles.backButton}
    >
      <Icon name="back" color={colors.primary} size={20} />
      <Text style={styles.backText}>{t.cowDetail.back}</Text>
    </Pressable>
  );

  if (!cow) {
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        {back}
        <Text style={styles.empty}>{cows ? t.cows.notFound : t.common.loading}</Text>
      </SafeAreaView>
    );
  }

  const isYoung = cow.status === 'young';
  const hasLeft = cow.leftOn !== null;

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: tabBarSpace }]}>
        {back}

        <View style={styles.titleRow}>
          <View>
            <Text style={styles.eyebrow}>{t.cowDetail.earTag}</Text>
            <Text style={styles.tag} accessibilityRole="header">#{cow.earTag}</Text>
          </View>
          <Badge
            label={hasLeft ? leftReasonText(cow.leftReason) : statusText(cow.status)}
            tone={hasLeft ? 'neutral' : statusTone(cow.status)}
          />
        </View>

        {cow.leftOn && (
          <View style={styles.leftBanner} accessibilityRole="alert">
            <Text style={styles.leftTitle}>{t.cowDetail.leftTheHerd}</Text>
            <Text style={styles.leftSub}>
              {t.cowDetail.leftSub(leftReasonText(cow.leftReason).toLowerCase(), formatDay(cow.leftOn, today))}
            </Text>
          </View>
        )}

        <View style={styles.tiles}>
          <InfoTile label={t.cowDetail.breed} value={t.breeds[cow.breed]} />
          <InfoTile label={t.cowDetail.age} value={ageText(cow, today)} />
          {/* A young animal has no calvings yet; its mother is in the family card below. */}
          {!isYoung && <InfoTile label={t.cowDetail.calvings} value={String(cow.calvingCount)} />}
        </View>

        {(cow.motherEarTag || isYoung || offspring.length > 0) && (
          <FamilyCard cow={cow} mother={mother} offspring={offspring} onOpen={openCow} />
        )}

        {/* Breeding and health only make sense for an animal that is still here. */}
        {!hasLeft && <BreedingCard cow={cow} today={today} />}
        {!hasLeft && <HealthCard cow={cow} today={today} />}

        <Text style={styles.sectionTitle} accessibilityRole="header">{t.cowDetail.historyTitle}</Text>
        <View style={styles.card}>
          {history.length === 0 && <Text style={styles.empty}>{t.cowDetail.historyEmpty}</Text>}
          {history.map((event, i) => (
            <View key={i} style={[styles.historyRow, i < history.length - 1 && styles.divider]}>
              <Text style={styles.historyDate}>{formatDay(event.date, today)}</Text>
              <Text style={styles.historyText}>{historyText(event)}</Text>
            </View>
          ))}
        </View>

        <View style={styles.buttons}>
          {!hasLeft && (
            <>
              {/* A young animal cannot be served, so the button is switched off. */}
              <Button label={t.cowDetail.heatOrService} onPress={() => setServiceOpen(true)} disabled={isYoung} />
              {cow.pregnancy && (
                <Button label={t.cowDetail.recordCalving} onPress={() => setCalvingOpen(true)} />
              )}
              <Button label={t.cowDetail.addTreatment} variant="outline" onPress={() => setTreatmentOpen(true)} />
              {cow.status === 'milking' && (
                <Button label={t.cowDetail.dryOff} variant="outline" onPress={() => changeStatus('dry')} />
              )}
              {cow.status === 'dry' && (
                <Button label={t.cowDetail.backToMilking} variant="outline" onPress={() => changeStatus('milking')} />
              )}
            </>
          )}
          <Button label={t.cowDetail.editCow} variant="outline" onPress={() => setEditOpen(true)} />
          {!hasLeft && (
            <Button label={t.cowDetail.removeFromHerd} variant="outline" onPress={() => setRemoveOpen(true)} />
          )}
        </View>
      </ScrollView>

      <ServiceSheet
        visible={serviceOpen}
        cow={cow}
        today={today}
        onClose={() => setServiceOpen(false)}
        onSaved={() => { setServiceOpen(false); reload(); }}
      />
      <CalvingSheet
        visible={calvingOpen}
        cow={cow}
        today={today}
        onClose={() => setCalvingOpen(false)}
        onSaved={(date) => { setCalvingOpen(false); setCalfDate(date); reload(); }}
      />
      <CalfSheet
        visible={calfDate !== null}
        motherEarTag={cow.earTag}
        motherBreed={cow.breed}
        birthDate={calfDate ?? today}
        today={today}
        onClose={() => setCalfDate(null)}
        onSaved={() => { setCalfDate(null); reload(); }}
      />
      <AddCowSheet
        visible={editOpen}
        today={today}
        cow={cow}
        onClose={() => setEditOpen(false)}
        onSaved={(earTag) => {
          setEditOpen(false);
          // The ear tag is in the address of this screen: follow it if it changed.
          if (earTag !== cow.earTag) router.replace(`/cows/${earTag}`);
          reload();
        }}
      />
      <RemoveCowSheet
        visible={removeOpen}
        cow={cow}
        today={today}
        onClose={() => setRemoveOpen(false)}
        onSaved={() => { setRemoveOpen(false); reload(); }}
      />
      <TreatmentSheet
        visible={treatmentOpen}
        cow={cow}
        today={today}
        onClose={() => setTreatmentOpen(false)}
        onSaved={() => { setTreatmentOpen(false); reload(); }}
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
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  eyebrow: {
    fontFamily: fonts.bodyHeavy,
    fontSize: fontSizes.label,
    letterSpacing: 0.96,
    textTransform: 'uppercase',
    color: colors.muted,
  },
  tag: { fontFamily: fonts.heading, fontSize: fontSizes.cowTag, color: colors.heading },
  leftBanner: {
    backgroundColor: colors.chipFill,
    borderRadius: layout.cardRadius,
    padding: 16,
    gap: 2,
  },
  leftTitle: { fontFamily: fonts.bodyBold, fontSize: 17, color: colors.ink },
  leftSub: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.body, color: colors.muted },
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
  sectionTitle: { fontFamily: fonts.bodyBold, fontSize: fontSizes.sectionTitle, color: colors.ink, marginTop: 6 },
  card: {
    backgroundColor: colors.card,
    borderRadius: layout.cardRadius,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    overflow: 'hidden',
  },
  historyRow: { flexDirection: 'row', gap: 14, paddingHorizontal: 16, paddingVertical: 14, minHeight: 50 },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  historyDate: { width: 64, fontFamily: fonts.bodyBold, fontSize: fontSizes.body, color: colors.muted },
  historyText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: fontSizes.body, color: colors.ink },
  empty: { padding: 16, fontFamily: fonts.bodyMedium, fontSize: fontSizes.body, color: colors.muted },
  buttons: { gap: 10, marginTop: 6 },
});
