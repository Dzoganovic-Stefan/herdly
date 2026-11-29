import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, fontSizes, layout } from '../theme';
import { Button } from './Button';

// A friendly "nothing here yet" block: a title, one sentence on what to do,
// and optionally one button that does it.
export function EmptyState({
  title, body, actionLabel, onAction,
}: { title: string; body: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <View style={styles.box}>
      <Text style={styles.title} accessibilityRole="header">{title}</Text>
      <Text style={styles.body}>{body}</Text>
      {actionLabel && onAction && <Button label={actionLabel} onPress={onAction} />}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: colors.card,
    borderRadius: layout.cardRadius,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 20,
    gap: 10,
  },
  title: { fontFamily: fonts.heading, fontSize: 20, color: colors.heading },
  body: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.body, color: colors.muted },
});
