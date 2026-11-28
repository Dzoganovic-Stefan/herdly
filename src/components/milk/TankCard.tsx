import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { t } from '../../i18n/en';
import { formatDayWithWeekday, formatEuro, formatNumber } from '../../lib/format';
import { colors, fonts, fontSizes, layout } from '../../theme';
import { Badge } from '../Badge';
import { Button } from '../Button';

const STEP = 5; // litres per tap
const MAX_LITRES = 9999;

// "Today's tank": a stepper (5 L per tap) plus typing an exact value by
// tapping the number. Saving writes one row for today (see saveMilkEntry).
export function TankCard({
  today, price, startLitres, logged, onSave,
}: {
  today: string;
  price: number;
  startLitres: number; // saved value if logged, otherwise yesterday's litres
  logged: boolean;
  onSave: (litres: number) => Promise<void>;
}) {
  const [litres, setLitres] = useState(startLitres);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);

  // When the data (re)loads, start from the new value.
  useEffect(() => setLitres(startLitres), [startLitres]);

  const clamp = (n: number) => Math.max(0, Math.min(MAX_LITRES, n));

  function startEditing() {
    setDraft(String(litres));
    setEditing(true);
  }

  function finishEditing() {
    const n = parseInt(draft, 10);
    if (!Number.isNaN(n)) setLitres(clamp(n));
    setEditing(false);
  }

  async function save() {
    setSaving(true);
    try {
      await onSave(litres);
    } finally {
      setSaving(false);
    }
  }

  const tank = t.milk.tank;

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <Text style={styles.title}>{tank.title(formatDayWithWeekday(today, today))}</Text>
        <Badge label={logged ? tank.saved : tank.notLogged} tone={logged ? 'good' : 'danger'} />
      </View>

      <View style={styles.stepperRow}>
        <Pressable
          onPress={() => setLitres(clamp(litres - STEP))}
          accessibilityRole="button"
          accessibilityLabel={tank.less}
          style={[styles.stepButton, styles.minus]}
        >
          <Text style={styles.stepSymbol}>−</Text>
        </Pressable>

        <View style={styles.valueBox}>
          {editing ? (
            <TextInput
              style={styles.valueInput}
              value={draft}
              onChangeText={(v) => setDraft(v.replace(/\D/g, '').slice(0, 4))}
              keyboardType="number-pad"
              autoFocus
              selectTextOnFocus
              onBlur={finishEditing}
              onSubmitEditing={finishEditing}
              accessibilityLabel={tank.litresLabel}
            />
          ) : (
            <Pressable
              onPress={startEditing}
              accessibilityRole="button"
              accessibilityLabel={`${tank.litresLabel}: ${litres}`}
              accessibilityHint={tank.typeExact}
              style={styles.valuePress}
            >
              <Text style={styles.value}>{formatNumber(litres)}</Text>
            </Pressable>
          )}
          <Text style={styles.unit}>{tank.litresUnit}</Text>
        </View>

        <Pressable
          onPress={() => setLitres(clamp(litres + STEP))}
          accessibilityRole="button"
          accessibilityLabel={tank.more}
          style={[styles.stepButton, styles.plus]}
        >
          <Text style={styles.stepSymbol}>+</Text>
        </Pressable>
      </View>

      <Text style={styles.worth}>{tank.worth(formatEuro(litres * price), formatEuro(price))}</Text>

      <Button label={logged ? tank.update : tank.save} onPress={save} disabled={saving} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: layout.cardRadius,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 18,
    gap: 16,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontFamily: fonts.bodyBold, fontSize: fontSizes.cardTitle, color: colors.ink },
  stepperRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepButton: {
    width: layout.stepperSize,
    height: layout.stepperSize,
    borderRadius: layout.stepperRadius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  minus: { borderWidth: 1.5, borderColor: colors.inputBorder, backgroundColor: colors.card },
  plus: { backgroundColor: colors.chipFill },
  stepSymbol: { fontFamily: fonts.bodyHeavy, fontSize: 28, color: colors.heading },
  valueBox: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 6, flex: 1 },
  valuePress: { minHeight: layout.minTouch, justifyContent: 'center', paddingHorizontal: 8 },
  value: { fontFamily: fonts.bodyHeavy, fontSize: 44, letterSpacing: -0.88, color: colors.ink },
  valueInput: {
    minWidth: 110,
    minHeight: layout.minTouch + 8,
    textAlign: 'center',
    fontFamily: fonts.bodyHeavy,
    fontSize: 44,
    color: colors.ink,
    borderBottomWidth: 2,
    borderBottomColor: colors.accent,
    padding: 0,
  },
  unit: { fontFamily: fonts.bodyBold, fontSize: 18, color: colors.muted },
  worth: { textAlign: 'center', fontFamily: fonts.bodyMedium, fontSize: fontSizes.body, color: colors.muted },
});
