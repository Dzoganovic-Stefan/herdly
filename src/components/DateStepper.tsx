import { Pressable, StyleSheet, Text, View } from 'react-native';
import { t } from '../i18n/en';
import { addDays } from '../lib/dates';
import { formatDayWithWeekday } from '../lib/format';
import { colors, fonts, layout } from '../theme';

// Pick a date near today with big - and + buttons (one day per tap).
// No typing, which suits dirty hands. maxDate/minDate limit the range.
export function DateStepper({
  value, onChange, today, maxDate, minDate,
}: {
  value: string;
  onChange: (iso: string) => void;
  today: string;
  maxDate?: string;
  minDate?: string;
}) {
  const canGoLater = !maxDate || value < maxDate;
  const canGoEarlier = !minDate || value > minDate;
  return (
    <View style={styles.row}>
      <StepButton symbol="−" label={t.common.earlierDay} disabled={!canGoEarlier}
        onPress={() => onChange(addDays(value, -1))} />
      <Text style={styles.value} accessibilityLiveRegion="polite">
        {value === today ? `${t.dates.today} · ` : ''}{formatDayWithWeekday(value, today)}
      </Text>
      <StepButton symbol="+" label={t.common.laterDay} disabled={!canGoLater}
        onPress={() => onChange(addDays(value, 1))} />
    </View>
  );
}

function StepButton({ symbol, label, onPress, disabled }: {
  symbol: string; label: string; onPress: () => void; disabled: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.step, disabled && { opacity: 0.35 }]}
    >
      <Text style={styles.stepSymbol}>{symbol}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  value: {
    flex: 1,
    textAlign: 'center',
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.ink,
  },
  step: {
    width: layout.stepperSize,
    height: layout.stepperSize,
    borderRadius: layout.stepperRadius,
    backgroundColor: colors.chipFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepSymbol: { fontFamily: fonts.bodyHeavy, fontSize: 26, color: colors.heading },
});
