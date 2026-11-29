import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { removeFromHerd } from '../../db/queries';
import type { LeftReason } from '../../db/types';
import { t } from '../../i18n';
import type { CowData } from '../../lib/cows';
import { colors, fonts } from '../../theme';
import { Button } from '../Button';
import { ChoiceChip } from '../ChoiceChip';
import { DateStepper } from '../DateStepper';
import { Field, Sheet } from '../Sheet';

const REASONS: LeftReason[] = ['sold', 'died', 'other'];

// "Remove from herd": a reason and a date. The animal is archived, not deleted.
export function RemoveCowSheet({
  visible, cow, today, onClose, onSaved,
}: {
  visible: boolean; cow: CowData; today: string; onClose: () => void; onSaved: () => void;
}) {
  const db = useSQLiteContext();
  const [reason, setReason] = useState<LeftReason>('sold');
  const [date, setDate] = useState(today);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) { setReason('sold'); setDate(today); setSaving(false); }
  }, [visible, today]);

  async function save() {
    setSaving(true);
    try {
      await removeFromHerd(db, cow.id, date, reason);
      onSaved();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet visible={visible} title={t.removeForm.title(cow.earTag)} onClose={onClose}>
      <Field label={t.removeForm.reason}>
        <View style={styles.chips}>
          {REASONS.map((r) => (
            <ChoiceChip key={r} label={t.cows.leftReason[r]} selected={reason === r} onPress={() => setReason(r)} />
          ))}
        </View>
      </Field>
      <Field label={t.removeForm.date}>
        {/* Not before she was born, not in the future. */}
        <DateStepper value={date} onChange={setDate} today={today} maxDate={today} minDate={cow.birthDate} />
      </Field>
      <Text style={styles.hint}>{t.removeForm.hint}</Text>
      <Button label={t.removeForm.confirm} onPress={save} disabled={saving} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  hint: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.muted },
});
