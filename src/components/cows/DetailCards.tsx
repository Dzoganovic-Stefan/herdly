import { StyleSheet, Text, View } from 'react-native';
import { t } from '../../i18n';
import type { CowView } from '../../lib/cows';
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
            {d.servedAndDue(formatDay(p.servedOn, today), formatDay(p.dueOn, today))}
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
