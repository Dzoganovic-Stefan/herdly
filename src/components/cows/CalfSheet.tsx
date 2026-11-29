import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { addCow, earTagProblem } from '../../db/queries';
import type { Breed } from '../../db/types';
import { t } from '../../i18n';
import { parseEarTag, typeEarTag } from '../../lib/inputs';
import { colors, fonts, status as statusColors } from '../../theme';
import { Button } from '../Button';
import { ChoiceChip } from '../ChoiceChip';
import { DateStepper } from '../DateStepper';
import { Field, inputStyle, Sheet } from '../Sheet';

// Shown right after a calving. Registers the calf with the mother already set.
// The ear tag is often not known yet, so "Not now" closes it without saving;
// the calf can be added later from "Add a cow" with the mother's tag.
export function CalfSheet({
  visible, motherEarTag, motherBreed, birthDate, today, onClose, onSaved,
}: {
  visible: boolean;
  motherEarTag: number;
  motherBreed: Breed;
  birthDate: string; // the calving date
  today: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const db = useSQLiteContext();
  const [earTag, setEarTag] = useState('');
  const [breed, setBreed] = useState<Breed>(motherBreed);
  const [date, setDate] = useState(birthDate);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setEarTag(''); setBreed(motherBreed); setDate(birthDate); setError(null); setSaving(false);
    }
  }, [visible, motherBreed, birthDate]);

  async function save() {
    const tag = parseEarTag(earTag);
    if (tag === null) return setError(t.addCowForm.errorTag);
    setSaving(true);
    try {
      const problem = await earTagProblem(db, tag);
      if (problem) {
        setError(problem === 'left' ? t.addCowForm.errorTagLeft : t.addCowForm.errorTagTaken);
        return;
      }
      await addCow(db, {
        earTag: tag, breed, status: 'young', birthDate: date, motherEarTag, calvingCount: 0,
      });
      onSaved();
    } catch {
      setError(t.addCowForm.errorSave);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet visible={visible} title={t.calfForm.title} onClose={onClose}>
      <Text style={styles.hint}>{t.calfForm.bornTo(motherEarTag)}</Text>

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

      <Field label={t.addCowForm.birthDate}>
        <DateStepper value={date} onChange={setDate} today={today} maxDate={today} />
      </Field>

      {error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}
      <Text style={styles.hint}>{t.calfForm.later}</Text>

      <Button label={t.common.save} onPress={save} disabled={saving} />
      <Button label={t.calfForm.skip} variant="outline" onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  hint: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.muted },
  error: { fontFamily: fonts.bodyBold, fontSize: 14, color: statusColors.danger.text },
});
