import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, fonts, fontSizes, layout } from '../theme';

// Temporary screen body used until the real screens are built.
export function Placeholder({ title, note }: { title: string; note: string }) {
  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.content}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.note}>{note}</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: layout.screenPadding },
  title: {
    fontFamily: fonts.heading,
    fontSize: fontSizes.screenTitle,
    color: colors.heading,
  },
  note: {
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    color: colors.muted,
    marginTop: 8,
  },
});
