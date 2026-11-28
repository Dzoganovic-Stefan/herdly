import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { addCow, earTagExists } from '../../db/queries';
import type { Breed, CowStatus } from '../../db/types';
import { t } from '../../i18n/en';
import { parseDate } from '../../lib/dates';
import { colors, fonts, status as statusColors } from '../../theme';
import { Button } from '../Button';
import { ChoiceChip } from '../ChoiceChip';
import { Field, inputStyle, Sheet } from '../Sheet';

const digitsOnly = (text: string) => text.replace(/\D/g, '');

// "Add a cow" form. Birth date is typed as day / month / year because a
// stepper would take far too many taps for a date years ago.
export function AddCowSheet({
  visible, today, onClose, onSaved,
}: { visible: boolean; today: string; onClose: () => void; onSaved: () => void }) {
  const db = useSQLiteContext();
  const [earTag, setEarTag] = useState('');
  const [breed, setBreed] = useState<Breed>('Simmental');
  const [status, setStatus] = useState<CowStatus>('milking');
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [mother, setMother] = useState('');
  const [calvings, setCalvings] = useState('1');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setEarTag(''); setBreed('Simmental'); setStatus('milking');
      setDay(''); setMonth(''); setYear(''); setMother(''); setCalvings('1');
      setError(null); setSaving(false);
    }
  }, [visible]);

  async function save() {
    const tag = Number(earTag);
    if (!earTag || !Number.isInteger(tag) || tag <= 0) return setError(t.addCowForm.errorTag);
    const birthDate = parseDate(day, month, year);
    if (!birthDate || birthDate > today) return setError(t.addCowForm.errorDate);

    setSaving(true);
    try {
      if (await earTagExists(db, tag)) {
        setError(t.addCowForm.errorTagTaken);
        return;
      }
      await addCow(db, {
        earTag: tag,
        breed,
        status,
        birthDate,
        motherEarTag: status === 'young' && mother ? Number(mother) : null,
        calvingCount: status === 'young' ? 0 : Number(calvings || '0'),
      });
      onSaved();
    } catch {
      setError(t.addCowForm.errorSave);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet visible={visible} title={t.addCowForm.title} onClose={onClose}>
      <Field label={t.addCowForm.earTag}>
        <TextInput
          style={inputStyle}
          value={earTag}
          onChangeText={(v) => setEarTag(digitsOnly(v).slice(0, 9))}
          keyboardType="number-pad"
          placeholder={t.addCowForm.earTagPlaceholder}
          placeholderTextColor={colors.muted}
        />
      </Field>

      <Field label={t.addCowForm.breed}>
        <View style={styles.chips}>
          <ChoiceChip label={t.breeds.Simmental} selected={breed === 'Simmental'} onPress={() => setBreed('Simmental')} />
          <ChoiceChip label={t.breeds.Holstein} selected={breed === 'Holstein'} onPress={() => setBreed('Holstein')} />
        </View>
      </Field>

      <Field label={t.addCowForm.status}>
        <View style={styles.chips}>
          <ChoiceChip label={t.cows.status.milking} selected={status === 'milking'} onPress={() => setStatus('milking')} />
          <ChoiceChip label={t.cows.status.dry} selected={status === 'dry'} onPress={() => setStatus('dry')} />
          <ChoiceChip label={t.cows.status.young} selected={status === 'young'} onPress={() => setStatus('young')} />
        </View>
      </Field>

      <Field label={t.addCowForm.birthDate}>
        <View style={styles.dateRow}>
          <TextInput
            style={[inputStyle, styles.dateSmall]}
            value={day}
            onChangeText={(v) => setDay(digitsOnly(v).slice(0, 2))}
            keyboardType="number-pad"
            placeholder={t.common.dayAbbrev}
            placeholderTextColor={colors.muted}
            accessibilityLabel={t.common.dayAbbrev}
          />
          <TextInput
            style={[inputStyle, styles.dateSmall]}
            value={month}
            onChangeText={(v) => setMonth(digitsOnly(v).slice(0, 2))}
            keyboardType="number-pad"
            placeholder={t.common.monthAbbrev}
            placeholderTextColor={colors.muted}
            accessibilityLabel={t.common.monthAbbrev}
          />
          <TextInput
            style={[inputStyle, styles.dateYear]}
            value={year}
            onChangeText={(v) => setYear(digitsOnly(v).slice(0, 4))}
            keyboardType="number-pad"
            placeholder={t.common.yearAbbrev}
            placeholderTextColor={colors.muted}
            accessibilityLabel={t.common.yearAbbrev}
          />
        </View>
      </Field>

      {status === 'young' ? (
        <Field label={t.addCowForm.motherTag}>
          <TextInput
            style={inputStyle}
            value={mother}
            onChangeText={(v) => setMother(digitsOnly(v).slice(0, 9))}
            keyboardType="number-pad"
            placeholderTextColor={colors.muted}
          />
        </Field>
      ) : (
        <Field label={t.addCowForm.calvings}>
          <TextInput
            style={inputStyle}
            value={calvings}
            onChangeText={(v) => setCalvings(digitsOnly(v).slice(0, 2))}
            keyboardType="number-pad"
            placeholderTextColor={colors.muted}
          />
        </Field>
      )}

      {error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}

      <Button label={t.common.save} onPress={save} disabled={saving} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  dateRow: { flexDirection: 'row', gap: 10 },
  dateSmall: { flex: 1, textAlign: 'center', paddingHorizontal: 8 },
  dateYear: { flex: 1.4, textAlign: 'center', paddingHorizontal: 8 },
  error: { fontFamily: fonts.bodyBold, fontSize: 14, color: statusColors.danger.text },
});
