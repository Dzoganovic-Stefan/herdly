import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../../components/Button';
import { Field, inputStyle } from '../../components/Sheet';
import { useTabBarSpace } from '../../hooks/useTabBarSpace';
import { ChoiceChip } from '../../components/ChoiceChip';
import { APP_SCHEMA_VERSION, type Backup } from '../../db/backup';
import { countsOfDatabase, restoreBackup } from '../../db/backupImport';
import {
  exportBackup, findSafetyCopy, pickBackup, readLastExport, saveSafetyCopy, shareSafetyCopy,
} from '../../lib/backupFiles';
import { diagnosticText } from '../../lib/backupDiagnostic';
import { backupDay, backupIsStale, confirmBody, lastBackupText, problemText } from '../../lib/backupText';
import { snapshotFinishedPeriods } from '../../db/milkQueries';
import { loadLanguage, loadSettings, saveLanguage, saveSettings } from '../../db/settingsQueries';
import { resetSampleData, wipeAllData } from '../../db/seed';
import { LANGUAGES, setLanguage, t, useLanguage, type Language } from '../../i18n';
import { todayIso } from '../../lib/dates';
import { formatInputNumber } from '../../lib/format';
import { parseName, parsePeriodDays, parsePrice } from '../../lib/settingsForm';
import { colors, fonts, fontSizes, layout, status } from '../../theme';

// The form keeps what the user typed as text. It is checked and converted to
// numbers only when "Save settings" is pressed.
type Form = { farmName: string; dairyName: string; price: string; periodDays: string };
type Errors = Partial<Record<keyof Form, string>>;

export default function SettingsScreen() {
  const db = useSQLiteContext();
  const tabBarSpace = useTabBarSpace(); // the floating tab bar covers the bottom
  const [form, setForm] = useState<Form | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [saved, setSaved] = useState(false);
  const language = useLanguage(); // redraw this screen when the language changes
  const [backupBusy, setBackupBusy] = useState(false);
  const [lastExport, setLastExport] = useState<string | null>(null);
  const [safetyCopy, setSafetyCopy] = useState<string | null>(null);
  const [report, setReport] = useState<string | null>(null); // technical text about the last refused file
  const [backupMessage, setBackupMessage] = useState<{ text: string; good: boolean } | null>(null);

  // Fill the form from the database. Runs every time the tab comes into focus.
  const load = useCallback(async () => {
    const s = await loadSettings(db);
    setForm({
      farmName: s.farmName,
      dairyName: s.dairyName,
      price: formatInputNumber(s.pricePerLitreEur),
      periodDays: String(s.paymentPeriodDays),
    });
    setErrors({});
    setSaved(false);
    setLastExport(readLastExport());
    setSafetyCopy(findSafetyCopy());
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  function change(field: keyof Form, value: string) {
    setForm((f) => (f ? { ...f, [field]: value } : f));
    setSaved(false);
    setErrors((e) => ({ ...e, [field]: undefined }));
  }

  // Language takes effect at once (no Save button): store it, then switch.
  // Error messages already on screen are in the old language, so clear them.
  async function chooseLanguage(next: Language) {
    await saveLanguage(db, next);
    setLanguage(next);
    // Show a price that is already typed with the new language's decimal separator.
    setForm((f) => {
      const price = f ? parsePrice(f.price) : null;
      return f && price !== null ? { ...f, price: formatInputNumber(price) } : f;
    });
    setErrors({});
    setSaved(false);
  }

  async function save() {
    if (!form) return;
    const farmName = parseName(form.farmName);
    const dairyName = parseName(form.dairyName);
    const price = parsePrice(form.price);
    const days = parsePeriodDays(form.periodDays);

    const found: Errors = {};
    if (farmName === null) found.farmName = t.settings.errors.name;
    if (dairyName === null) found.dairyName = t.settings.errors.name;
    if (price === null) found.price = t.settings.errors.price;
    if (days === null) found.periodDays = t.settings.errors.periodDays;
    setErrors(found);
    if (farmName === null || dairyName === null || price === null || days === null) return;

    try {
      // Keep the OLD price for periods that already ended, before the new one is saved.
      const before = await loadSettings(db);
      await snapshotFinishedPeriods(db, todayIso(), before.pricePerLitreEur);
      await saveSettings(db, {
        farmName, dairyName, pricePerLitreEur: price, paymentPeriodDays: days,
      });
      await load(); // show the cleaned values (trimmed names, "0,42" -> "0.42")
      setSaved(true);
    } catch {
      setErrors({ farmName: t.settings.errors.saveFailed });
    }
  }

  // "Save a copy": write the file and open the share sheet. Changes nothing on the phone.
  async function exportData() {
    setBackupBusy(true);
    setBackupMessage({ text: t.settings.backup.exporting, good: true });
    try {
      const fileName = await exportBackup(db);
      setLastExport(readLastExport());
      setBackupMessage({ text: t.settings.backup.exportDone(fileName), good: true });
    } catch (e) {
      const unavailable = e instanceof Error && e.message === 'share-unavailable';
      setBackupMessage({
        text: unavailable ? t.settings.backup.shareUnavailable : t.settings.backup.exportFailed,
        good: false,
      });
    } finally {
      setBackupBusy(false);
    }
  }

  // "Restore from a copy": pick a file, check it completely, show what will be
  // lost, and only then replace everything. A refused file changes nothing.
  async function importData() {
    setBackupBusy(true);
    setBackupMessage(null);
    setReport(null);
    try {
      const picked = await pickBackup();
      if (!picked) return; // closed the picker
      const { result } = picked;
      if (!result.ok) {
        setBackupMessage({ text: problemText(result.problem, APP_SCHEMA_VERSION), good: false });
        // The sentence above stays simple; the details go in a report the user can send.
        setReport(diagnosticText(picked.diagnostic));
        return;
      }
      const current = await countsOfDatabase(db);
      Alert.alert(t.settings.backup.confirmTitle, confirmBody(current, result.backup, todayIso()), [
        { text: t.common.cancel, style: 'cancel' },
        { text: t.settings.backup.confirmButton, style: 'destructive', onPress: () => replaceWith(result.backup) },
      ]);
    } catch {
      setBackupMessage({ text: t.settings.backup.importFailed, good: false });
    } finally {
      setBackupBusy(false);
    }
  }

  async function replaceWith(backup: Backup) {
    setBackupBusy(true);
    setBackupMessage({ text: t.settings.backup.importing, good: true });
    // 1. A copy of what is on the phone now. If that fails, do not go on.
    let safetyFile: string;
    try {
      safetyFile = await saveSafetyCopy(db);
      setSafetyCopy(safetyFile);
    } catch {
      setBackupMessage({ text: t.settings.backup.safetyFailed, good: false });
      setBackupBusy(false);
      return;
    }
    // 2. Replace everything (one transaction).
    try {
      await restoreBackup(db, backup);
      // The copy has its own language and settings: switch to them, then reload
      // the form. The other tabs reload their data when they come into focus.
      setLanguage(await loadLanguage(db));
      await load();
      setBackupMessage({ text: t.settings.backup.importDone(backupDay(backup, todayIso()), safetyFile), good: true });
    } catch {
      // The transaction was rolled back: the old data is still there.
      setBackupMessage({ text: t.settings.backup.importFailed, good: false });
    } finally {
      setBackupBusy(false);
    }
  }

  // Sends the technical report about a refused file as plain text (message, mail...).
  async function shareReport() {
    if (report) await Share.share({ message: report });
  }

  // Sends the safety copy (made before the last restore) through the share sheet.
  async function shareSafety() {
    try {
      await shareSafetyCopy();
    } catch (e) {
      const unavailable = e instanceof Error && e.message === 'share-unavailable';
      setBackupMessage({
        text: unavailable ? t.settings.backup.shareUnavailable : t.settings.backup.exportFailed,
        good: false,
      });
    }
  }

  // Ask first, then run the destructive action, then show the new settings.
  function confirmThen(title: string, body: string, action: () => Promise<void>) {
    Alert.alert(title, body, [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: t.settings.developer.confirm,
        style: 'destructive',
        onPress: async () => {
          await action();
          await load();
        },
      },
    ]);
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: tabBarSpace }]}
          keyboardShouldPersistTaps="handled"
        >
          <View>
            <Text style={styles.title} accessibilityRole="header">{t.settings.title}</Text>
            <Text style={styles.subtitle}>{t.settings.subtitle}</Text>
          </View>

          <View style={styles.languageBlock}>
            <Text style={styles.languageLabel}>{t.settings.language}</Text>
            <View style={styles.languageRow}>
              {LANGUAGES.map((code) => (
                <ChoiceChip
                  key={code}
                  label={t.settings.languageNames[code]}
                  selected={language === code}
                  onPress={() => chooseLanguage(code)}
                />
              ))}
            </View>
          </View>

          {!form ? (
            <Text style={styles.subtitle}>{t.common.loading}</Text>
          ) : (
            <>
              <FormField label={t.settings.farmName} error={errors.farmName}>
                <TextInput
                  style={inputStyle}
                  value={form.farmName}
                  onChangeText={(v) => change('farmName', v)}
                  maxLength={60}
                  accessibilityLabel={t.settings.farmName}
                />
              </FormField>
              <FormField label={t.settings.dairyName} error={errors.dairyName}>
                <TextInput
                  style={inputStyle}
                  value={form.dairyName}
                  onChangeText={(v) => change('dairyName', v)}
                  maxLength={60}
                  accessibilityLabel={t.settings.dairyName}
                />
              </FormField>
              <FormField label={t.settings.price} error={errors.price}>
                <TextInput
                  style={inputStyle}
                  value={form.price}
                  onChangeText={(v) => change('price', v)}
                  keyboardType="decimal-pad"
                  maxLength={6}
                  accessibilityLabel={t.settings.price}
                />
              </FormField>
              <FormField label={t.settings.periodDays} error={errors.periodDays}>
                <TextInput
                  style={inputStyle}
                  value={form.periodDays}
                  onChangeText={(v) => change('periodDays', v.replace(/\D/g, ''))}
                  keyboardType="number-pad"
                  maxLength={2}
                  accessibilityLabel={t.settings.periodDays}
                />
              </FormField>

              <Button label={t.settings.save} onPress={save} />
              {saved && <Text style={styles.savedText} accessibilityLiveRegion="polite">{t.settings.saved}</Text>}
            </>
          )}

          {/* Backup is for the family, so it is NOT inside the __DEV__ block below. */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle} accessibilityRole="header">{t.settings.backup.title}</Text>
            <Text style={styles.note}>{t.settings.backup.note}</Text>
            <Text style={backupIsStale(lastExport, todayIso()) ? styles.error : styles.lastBackup}>
              {lastBackupText(lastExport, todayIso())}
            </Text>
            <Text style={styles.languageLabel}>{t.settings.backup.exportHeading}</Text>
            <Button label={t.settings.backup.exportButton} onPress={exportData} disabled={backupBusy} />
            <Text style={styles.note}>{t.settings.backup.exportNote}</Text>

            {/* The opposite direction, set apart with its own heading and an
                outline button, so the two cannot be mixed up. */}
            <View style={styles.importBlock}>
              <Text style={styles.languageLabel}>{t.settings.backup.importHeading}</Text>
              <Button variant="outline" label={t.settings.backup.importButton} onPress={importData} disabled={backupBusy} />
              <Text style={styles.note}>{t.settings.backup.importNote}</Text>
              {safetyCopy && (
                <>
                  <Button variant="outline" label={t.settings.backup.safetyButton} onPress={shareSafety} disabled={backupBusy} />
                  <Text style={styles.note}>{t.settings.backup.safetyNote(safetyCopy)}</Text>
                </>
              )}
            </View>
            {backupMessage && (
              <Text
                style={backupMessage.good ? styles.savedText : styles.error}
                accessibilityLiveRegion="polite"
              >
                {backupMessage.text}
              </Text>
            )}
            {report && (
              <Button variant="outline" label={t.settings.backup.problems.diagnosticButton} onPress={shareReport} />
            )}
          </View>

          {/* Wiping data is only possible in development builds. The family's
              release build does not contain this section at all. */}
          {__DEV__ && (
            <View style={styles.developer}>
              <Text style={styles.sectionTitle} accessibilityRole="header">{t.settings.developer.title}</Text>
              <Text style={styles.note}>{t.settings.developer.note}</Text>
              <Button
                variant="outline"
                label={t.settings.developer.reset}
                onPress={() => confirmThen(t.settings.developer.resetTitle, t.settings.developer.resetBody, () => resetSampleData(db))}
              />
              <Button
                variant="outline"
                label={t.settings.developer.empty}
                onPress={() => confirmThen(t.settings.developer.emptyTitle, t.settings.developer.emptyBody, () => wipeAllData(db))}
              />
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// A labelled input with its error message underneath.
function FormField({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <View style={styles.fieldWrap}>
      <Field label={label}>{children}</Field>
      {error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { padding: layout.screenPadding, gap: 16 },
  title: { fontFamily: fonts.heading, fontSize: fontSizes.screenTitle, color: colors.heading },
  subtitle: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.body, color: colors.muted, marginTop: 2 },
  languageBlock: { gap: 8 },
  // Same small uppercase label as the form fields (see Field in Sheet.tsx).
  languageLabel: {
    fontFamily: fonts.bodyHeavy,
    fontSize: fontSizes.label,
    letterSpacing: 0.96,
    textTransform: 'uppercase',
    color: colors.muted,
  },
  languageRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  fieldWrap: { gap: 6 },
  error: { fontFamily: fonts.bodySemi, fontSize: fontSizes.body, color: status.danger.text },
  savedText: { fontFamily: fonts.bodyBold, fontSize: fontSizes.body, color: status.good.text, textAlign: 'center' },
  section: { gap: 12, marginTop: 24, paddingTop: 20, borderTopWidth: 1, borderTopColor: colors.divider },
  lastBackup: { fontFamily: fonts.bodyBold, fontSize: fontSizes.body, color: colors.ink },
  importBlock: { gap: 12, marginTop: 8 },
  developer: { gap: 12, marginTop: 24, paddingTop: 20, borderTopWidth: 1, borderTopColor: colors.divider },
  sectionTitle: { fontFamily: fonts.bodyBold, fontSize: fontSizes.sectionTitle, color: colors.ink },
  note: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.body, color: colors.muted },
});
