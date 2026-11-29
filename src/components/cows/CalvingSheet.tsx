import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { addCalving } from '../../db/queries';
import { t } from '../../i18n';
import type { CowView } from '../../lib/cows';
import { addDays } from '../../lib/dates';
import { colors, fonts } from '../../theme';
import { Button } from '../Button';
import { DateStepper } from '../DateStepper';
import { Field, Sheet } from '../Sheet';

// "Record calving" form: just the date (default today). Saving ends the
// pregnancy and puts the cow back to milking. The date given to onSaved lets
// the screen offer the calf form with the same birth date.
export function CalvingSheet({
  visible, cow, today, onClose, onSaved,
}: {
  visible: boolean; cow: CowView; today: string; onClose: () => void; onSaved: (date: string) => void;
}) {
  const db = useSQLiteContext();
  const [date, setDate] = useState(today);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) { setDate(today); setSaving(false); }
  }, [visible, today]);

  // A calving must come after the service that made her pregnant, otherwise
  // the pregnancy would not end.
  const minDate = cow.pregnancy ? addDays(cow.pregnancy.servedOn, 1) : undefined;

  async function save() {
    setSaving(true);
    try {
      await addCalving(db, cow.id, date);
      onSaved(date);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet visible={visible} title={t.calvingForm.title} onClose={onClose}>
      <Field label={t.calvingForm.date}>
        <DateStepper value={date} onChange={setDate} today={today} maxDate={today} minDate={minDate} />
      </Field>
      <Text style={styles.hint}>{t.calvingForm.hint}</Text>
      <Button label={t.common.save} onPress={save} disabled={saving} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  hint: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.muted },
});
