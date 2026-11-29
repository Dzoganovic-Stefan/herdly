import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { addCow, earTagProblem, updateCow } from '../../db/queries';
import type { Breed, CowStatus } from '../../db/types';
import { t } from '../../i18n';
import type { CowData } from '../../lib/cows';
import { parseDate } from '../../lib/dates';
import { digitsOnly, parseCalvings, parseEarTag, parseMotherTag, typeCalvings, typeEarTag } from '../../lib/inputs';
import { colors, fonts, status as statusColors } from '../../theme';
import { Button } from '../Button';
import { ChoiceChip } from '../ChoiceChip';
import { Field, inputStyle, Sheet } from '../Sheet';

// "Add a cow" form, also used as the "Edit cow" form: pass `cow` to edit her.
// Birth date is typed as day / month / year because a stepper would take far
// too many taps for a date years ago.
export function AddCowSheet({
  visible, today, cow, onClose, onSaved,
}: {
  visible: boolean; today: string; cow?: CowData; onClose: () => void;
  onSaved: (earTag: number) => void; // the saved ear tag (it may have been changed)
}) {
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
    if (!visible) return;
    if (cow) {
      const [y, m, d] = cow.birthDate.split('-');
      setEarTag(String(cow.earTag)); setBreed(cow.breed); setStatus(cow.status);
      setDay(String(Number(d))); setMonth(String(Number(m))); setYear(y);
      setMother(cow.motherEarTag ? String(cow.motherEarTag) : '');
      setCalvings(String(cow.calvingCount));
    } else {
      setEarTag(''); setBreed('Simmental'); setStatus('milking');
      setDay(''); setMonth(''); setYear(''); setMother(''); setCalvings('1');
    }
    setError(null); setSaving(false);
  }, [visible, cow]);

  async function save() {
    const tag = parseEarTag(earTag);
    if (tag === null) return setError(t.addCowForm.errorTag);
    const birthDate = parseDate(day, month, year);
    if (!birthDate || birthDate > today) return setError(t.addCowForm.errorDate);

    setSaving(true);
    try {
      // Ear tags are never reused, not even from animals that have left.
      const problem = await earTagProblem(db, tag, cow?.id ?? null);
      if (problem) {
        setError(problem === 'left' ? t.addCowForm.errorTagLeft : t.addCowForm.errorTagTaken);
        return;
      }
      if (mother && parseMotherTag(mother) === tag) return setError(t.addCowForm.errorMotherSelf);
      const values = {
        earTag: tag,
        breed,
        status,
        birthDate,
        // A cow born on the farm keeps her mother whatever her status.
        motherEarTag: parseMotherTag(mother),
        calvingCount: status === 'young' ? 0 : parseCalvings(calvings),
      };
      if (cow) await updateCow(db, cow.id, values);
      else await addCow(db, values);
      onSaved(tag);
    } catch {
      setError(t.addCowForm.errorSave);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet visible={visible} title={cow ? t.addCowForm.editTitle : t.addCowForm.title} onClose={onClose}>
      <Field label={t.addCowForm.earTag}>
        <TextInput
          style={inputStyle}
          value={earTag}
          onChangeText={(v) => setEarTag(typeEarTag(v))}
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

      <Field label={t.addCowForm.motherTag}>
        <TextInput
          style={inputStyle}
          value={mother}
          onChangeText={(v) => setMother(digitsOnly(v).slice(0, 9))}
          keyboardType="number-pad"
          placeholderTextColor={colors.muted}
        />
      </Field>

      {status !== 'young' && (
        <Field label={t.addCowForm.calvings}>
          <TextInput
            style={inputStyle}
            value={calvings}
            onChangeText={(v) => setCalvings(typeCalvings(v))}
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
