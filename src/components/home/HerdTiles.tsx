import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { t } from '../../i18n';
import { colors, fonts, fontSizes, status } from '../../theme';

type Counts = { all: number; milking: number; dry: number; pregnant: number };

// Four tiles: total, milking (green), dry, pregnant (blue). Each opens the Cows tab.
export function HerdTiles({ counts }: { counts: Counts }) {
  const router = useRouter();
  const h = t.home.herd;
  const tiles = [
    { label: h.cows, value: counts.all, color: colors.ink },
    { label: h.milking, value: counts.milking, color: status.good.text },
    { label: h.dry, value: counts.dry, color: colors.ink },
    { label: h.pregnant, value: counts.pregnant, color: status.info.text },
  ];

  return (
    <View style={styles.row}>
      {tiles.map((tile) => (
        <Pressable
          key={tile.label}
          onPress={() => router.push('/cows')}
          accessibilityRole="button"
          accessibilityLabel={`${tile.label}: ${tile.value}`}
          style={({ pressed }) => [styles.tile, pressed && { backgroundColor: colors.chipFill }]}
        >
          <Text style={[styles.value, { color: tile.color }]}>{tile.value}</Text>
          <Text style={styles.label} numberOfLines={1}>{tile.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  tile: {
    flex: 1,
    minHeight: 64,
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    paddingVertical: 12,
    paddingHorizontal: 4, // narrow: a long label such as "Zasušene" must fit on one line
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: { fontFamily: fonts.bodyHeavy, fontSize: fontSizes.statNumber },
  label: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.label, color: colors.muted },
});
