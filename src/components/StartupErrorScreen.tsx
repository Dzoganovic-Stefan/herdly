import { useState } from 'react';
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DATABASE_NAME } from '../db';
import { t, useLanguage } from '../i18n';
import { shareDatabaseFile } from '../lib/startupFiles';
import { startupCase, startupText, type StartupDiagnostic } from '../lib/startupDiagnostic';
import { colors, fonts, fontSizes, layout, status } from '../theme';
import { Button } from './Button';

// Shown instead of the whole app when the database could not be opened or
// updated. It is drawn OUTSIDE the database provider, so it must not read the
// database. For a family member: what happened in plain words, what to do, and
// two buttons that send the report and the data file through the share sheet.
// The technical details (error, stack) are only in the report, never on screen.
export function StartupErrorScreen({ diagnostic }: { diagnostic: StartupDiagnostic }) {
  useLanguage(); // the language is the default one here: the saved one lives in the database that failed
  const insets = useSafeAreaInsets();
  const [message, setMessage] = useState<string | null>(null);

  const body = {
    'bad-data': t.startup.badData,
    'old-data-kept': t.startup.oldDataKept,
    untouched: t.startup.untouched,
    'at-risk': t.startup.atRisk,
    unknown: t.startup.unknown,
  }[startupCase(diagnostic)];

  async function run(send: () => Promise<unknown>) {
    setMessage(null);
    try {
      await send();
    } catch (e) {
      setMessage(e instanceof Error && e.message === 'share-unavailable' ? t.startup.shareUnavailable : t.startup.shareFailed);
    }
  }

  // Plain text through the text share sheet, the same way Settings sends the import report.
  const sendReport = () =>
    run(() => Share.share({ message: startupText(diagnostic) }, { dialogTitle: t.startup.reportTitle }));
  const sendDatabase = () => run(() => shareDatabaseFile(DATABASE_NAME));

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 32, paddingBottom: insets.bottom + 32 }]}
    >
      <Text style={styles.title} accessibilityRole="header">{t.startup.title}</Text>
      <Text style={styles.body}>{body}</Text>

      <View style={styles.buttons}>
        <Button label={t.startup.reportButton} onPress={sendReport} />
        <Button variant="outline" label={t.startup.databaseButton} onPress={sendDatabase} />
        <Text style={styles.note}>{t.startup.databaseNote}</Text>
        {message !== null && <Text style={styles.error} accessibilityLiveRegion="polite">{message}</Text>}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: layout.screenPadding, gap: 16 },
  title: { fontFamily: fonts.heading, fontSize: fontSizes.screenTitle, color: colors.heading },
  body: { fontFamily: fonts.bodyMedium, fontSize: 16, lineHeight: 24, color: colors.ink },
  buttons: { gap: 12, marginTop: 8 },
  note: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.label, color: colors.muted },
  error: { fontFamily: fonts.bodySemi, fontSize: fontSizes.body, color: status.danger.text },
});
