import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { addTreatment } from '../../db/queries';
import { t } from '../../i18n/en';
import type { CowView } from '../../lib/cows';
import { addDays } from '../../lib/dates';
import { colors } from '../../theme';
import { Button } from '../Button';
import { ChoiceChip } from '../ChoiceChip';
import { DateStepper } from '../DateStepper';
import { Field, inputStyle, Sheet } from '../Sheet';

// "Add treatment" form: date, what for, and an optional milk withdrawal end date.
export function TreatmentSheet({
  visible, cow, today, onClose, onSaved,
}: {
  visible: boolean; cow: CowView; today: string; onClose: () => void; onSaved: () => void;
}) {
  const db = useSQLiteContext();
  const [date, setDate] = useState(today);
  const [reason, setReason] = useState('');
  const [withdrawal, setWithdrawal] = useState(false);
  const [endsOn, setEndsOn] = useState(addDays(today, 4)); // a typical antibiotic withdrawal
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setDate(today); setReason(''); setWithdrawal(false); setEndsOn(addDays(today, 4)); setSaving(false);
    }
  }, [visible, today]);

  // The end date can never be before the treatment date.
  const effectiveEnd = endsOn < date ? date : endsOn;
  const canSave = reason.trim().length > 0 && !saving;

  async function save() {
    setSaving(true);
    try {
      await addTreatment(db, cow.id, date, reason.trim(), withdrawal ? effectiveEnd : null);
      onSaved();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet visible={visible} title={t.treatmentForm.title} onClose={onClose}>
      <Field label={t.treatmentForm.date}>
        <DateStepper value={date} onChange={setDate} today={today} maxDate={today} />
      </Field>

      <Field label={t.treatmentForm.reason}>
        <View style={styles.chips}>
          {t.treatmentForm.reasonChips.map((chip) => (
            <ChoiceChip key={chip} label={chip} selected={reason === chip} onPress={() => setReason(chip)} />
          ))}
        </View>
        <TextInput
          style={inputStyle}
          value={reason}
          onChangeText={setReason}
          placeholder={t.treatmentForm.reasonPlaceholder}
          placeholderTextColor={colors.muted}
          maxLength={60}
        />
      </Field>

      <Field label={t.treatmentForm.withdrawal}>
        <View style={styles.chips}>
          <ChoiceChip label={t.treatmentForm.noWithdrawal} selected={!withdrawal} onPress={() => setWithdrawal(false)} />
          <ChoiceChip label={t.treatmentForm.withdrawalYes} selected={withdrawal} onPress={() => setWithdrawal(true)} />
        </View>
      </Field>

      {withdrawal && (
        <Field label={t.treatmentForm.withdrawalEnds}>
          <DateStepper value={effectiveEnd} onChange={setEndsOn} today={today} minDate={date} />
        </Field>
      )}

      <Button label={t.common.save} onPress={save} disabled={!canSave} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
});
