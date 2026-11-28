import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { addHeat, addService, PREGNANCY_LENGTH_DAYS } from '../../db/queries';
import type { Method } from '../../db/types';
import { t } from '../../i18n/en';
import type { CowView } from '../../lib/cows';
import { addDays } from '../../lib/dates';
import { formatDay } from '../../lib/format';
import { colors, fonts } from '../../theme';
import { Button } from '../Button';
import { ChoiceChip } from '../ChoiceChip';
import { DateStepper } from '../DateStepper';
import { Field, Sheet } from '../Sheet';

// "Heat or service" form: date + what happened. A service starts a pregnancy
// with the expected calving date = service date + 283 days.
export function ServiceSheet({
  visible, cow, today, onClose, onSaved,
}: {
  visible: boolean; cow: CowView; today: string; onClose: () => void; onSaved: () => void;
}) {
  const db = useSQLiteContext();
  const [kind, setKind] = useState<'heat' | 'served'>('served');
  const [method, setMethod] = useState<Method>('ai');
  const [date, setDate] = useState(today);
  const [saving, setSaving] = useState(false);

  // Start fresh every time the form opens.
  useEffect(() => {
    if (visible) { setKind('served'); setMethod('ai'); setDate(today); setSaving(false); }
  }, [visible, today]);

  async function save() {
    setSaving(true);
    try {
      if (kind === 'heat') await addHeat(db, cow.id, date);
      else await addService(db, cow.id, date, method);
      onSaved();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet visible={visible} title={t.serviceForm.title} onClose={onClose}>
      <Field label={t.serviceForm.kind}>
        <View style={styles.chips}>
          <ChoiceChip label={t.serviceForm.served} selected={kind === 'served'} onPress={() => setKind('served')} />
          <ChoiceChip label={t.serviceForm.heat} selected={kind === 'heat'} onPress={() => setKind('heat')} />
        </View>
      </Field>

      <Field label={t.serviceForm.date}>
        <DateStepper value={date} onChange={setDate} today={today} maxDate={today} />
      </Field>

      {kind === 'served' && (
        <>
          <Field label={t.serviceForm.method}>
            <View style={styles.chips}>
              <ChoiceChip label={t.serviceForm.ai} selected={method === 'ai'} onPress={() => setMethod('ai')} />
              <ChoiceChip label={t.serviceForm.bull} selected={method === 'bull'} onPress={() => setMethod('bull')} />
            </View>
          </Field>
          <Text style={styles.hint}>
            {t.serviceForm.willCalve(formatDay(addDays(date, PREGNANCY_LENGTH_DAYS), today))}
          </Text>
        </>
      )}

      <Button label={t.common.save} onPress={save} disabled={saving} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  hint: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.muted },
});
