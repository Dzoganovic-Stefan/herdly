import { Pressable, StyleSheet, Text, View } from 'react-native';
import { t } from '../../i18n';
import type { CowData, CowView } from '../../lib/cows';
import { daysBetween } from '../../lib/dates';
import { formatDay } from '../../lib/format';
import { colors, fonts, fontSizes, layout, status } from '../../theme';

// Breeding card. Which variant is shown (first match wins):
// pregnant (dark hero card) > too young > heat today (amber) > not pregnant.
export function BreedingCard({ cow, today }: { cow: CowView; today: string }) {
  const d = t.cowDetail;

  if (cow.pregnancy) {
    const p = cow.pregnancy;
    return (
      <View style={[styles.card, styles.hero]}>
        <View style={styles.flex}>
          <Text style={styles.heroLabel}>{d.breedingTitle}</Text>
          <Text style={styles.heroTitle}>{p.method === 'ai' ? d.pregnantAi : d.pregnantBull}</Text>
          <Text style={styles.heroSub}>
            {d.servedAndDue(formatDay(p.servedOn, today), formatDay(p.dueOn, today), p.method)}
          </Text>
        </View>
        <View style={styles.countdown}>
          <Text style={styles.countdownNumber}>{p.daysToCalving}</Text>
          <Text style={styles.heroSub}>{d.daysToCalving(p.daysToCalving)}</Text>
        </View>
      </View>
    );
  }

  if (cow.status === 'young') {
    return <PlainCard label={d.breedingTitle} title={d.tooYoung} sub={d.tooYoungSub} />;
  }

  if (cow.heatToday) {
    // The newest calving date, if one is recorded.
    const lastCalving = [...cow.calvings].sort().pop() ?? null;
    return (
      <PlainCard
        label={d.breedingTitle}
        title={d.heatTitle}
        sub={d.heatSub(lastCalving ? formatDay(lastCalving, today) : null)}
        bg={status.warning.bg}
        titleColor={status.warning.text}
      />
    );
  }

  return <PlainCard label={d.breedingTitle} title={t.cows.note.notPregnant} sub={d.notPregnantSub} />;
}

// Health card: green "Healthy", or a red-tinted card while milk is in withdrawal.
export function HealthCard({ cow, today }: { cow: CowView; today: string }) {
  const d = t.cowDetail;

  if (cow.withdrawalEndsOn) {
    const left = daysBetween(today, cow.withdrawalEndsOn);
    return (
      <PlainCard
        label={d.healthTitle}
        title={d.withdrawalTitle}
        sub={d.withdrawalSub(formatDay(cow.withdrawalEndsOn, today), d.inDays(left))}
        bg={colors.dangerCardBg}
        border={colors.dangerCardBorder}
        titleColor={status.danger.text}
      />
    );
  }

  // Any treatment in the last 30 days is mentioned; otherwise the plain "no treatments" line.
  const recent = [...cow.treatments]
    .filter((x) => daysBetween(x.date, today) <= 30)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const sub = recent
    ? d.healthyLastTreatment(formatDay(recent.date, today), recent.reason.toLowerCase())
    : d.healthyNoTreatments;

  return (
    <PlainCard label={d.healthTitle} title={d.healthy} sub={sub} titleColor={status.good.text} />
  );
}

// Family card: the mother and the calves, as tappable ear tags. Shown for a
// cow born on the farm and for a cow that has calves, whatever her status.
export function FamilyCard({
  cow, mother, offspring, onOpen,
}: {
  cow: CowView; mother: CowData | undefined; offspring: CowData[]; onOpen: (earTag: number) => void;
}) {
  const d = t.cowDetail;
  return (
    <View style={[styles.card, styles.column]}>
      <View style={styles.familyRow}>
        <Text style={styles.familyLabel}>{d.mother}</Text>
        {!cow.motherEarTag ? (
          <Text style={styles.familyNone}>{d.noMother}</Text>
        ) : mother ? (
          <>
            <TagButton earTag={mother.earTag} onPress={() => onOpen(mother.earTag)} />
            {mother.leftOn && <Text style={styles.familyNone}>{d.leftTheHerd}</Text>}
          </>
        ) : (
          // The mother is not in the app (sold or never added): show the number only.
          <Text style={styles.familyNone}>#{cow.motherEarTag}</Text>
        )}
      </View>
      {offspring.length > 0 && (
        <View style={styles.familyRow}>
          <Text style={styles.familyLabel}>{d.offspring}</Text>
          <View style={styles.familyTags}>
            {offspring.map((c) => (
              <TagButton key={c.earTag} earTag={c.earTag} onPress={() => onOpen(c.earTag)} />
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

function TagButton({ earTag, onPress }: { earTag: number; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t.cowDetail.openCow(earTag)}
      style={styles.tagButton}
    >
      <Text style={styles.tagButtonText}>#{earTag}</Text>
    </Pressable>
  );
}

function PlainCard({
  label, title, sub, bg, border, titleColor,
}: {
  label: string; title: string; sub: string; bg?: string; border?: string; titleColor?: string;
}) {
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: bg ?? colors.card, borderColor: border ?? colors.cardBorder },
      ]}
    >
      <View style={styles.flex}>
        <Text style={styles.label}>{label}</Text>
        <Text style={[styles.title, { color: titleColor ?? colors.ink }]}>{title}</Text>
        <Text style={styles.sub}>{sub}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: layout.cardRadius,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  hero: { backgroundColor: colors.hero, borderColor: colors.hero },
  flex: { flex: 1, gap: 3 },
  column: { flexDirection: 'column', alignItems: 'stretch', gap: 6 },
  familyRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: layout.minTouch },
  familyLabel: {
    width: 84,
    fontFamily: fonts.bodyHeavy,
    fontSize: fontSizes.label,
    letterSpacing: 0.96,
    textTransform: 'uppercase',
    color: colors.muted,
  },
  familyNone: { fontFamily: fonts.bodyBold, fontSize: fontSizes.body, color: colors.muted },
  familyTags: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tagButton: {
    minHeight: layout.minTouch,
    minWidth: 68,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: layout.tagChipRadius,
    backgroundColor: colors.chipFill,
  },
  tagButtonText: { fontFamily: fonts.bodyHeavy, fontSize: 14, color: colors.heading },
  label: {
    fontFamily: fonts.bodyHeavy,
    fontSize: fontSizes.label,
    letterSpacing: 0.96,
    textTransform: 'uppercase',
    color: colors.muted,
  },
  title: { fontFamily: fonts.bodyBold, fontSize: 17 },
  sub: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.body, color: colors.muted },
  heroLabel: {
    fontFamily: fonts.bodyHeavy,
    fontSize: fontSizes.label,
    letterSpacing: 0.96,
    textTransform: 'uppercase',
    color: colors.heroLabel,
  },
  heroTitle: { fontFamily: fonts.bodyBold, fontSize: 17, color: colors.white },
  heroSub: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.label, color: colors.heroSub },
  countdown: { alignItems: 'center', minWidth: 70 },
  countdownNumber: { fontFamily: fonts.heading, fontSize: 32, color: colors.white },
});
