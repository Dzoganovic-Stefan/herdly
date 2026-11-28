import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, fonts, layout } from '../theme';

type Props = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'outline';
  disabled?: boolean;
};

// Pill button, 50 px tall (above the 44 px minimum touch target).
export function Button({ label, onPress, variant = 'primary', disabled }: Props) {
  const primary = variant === 'primary';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        styles.button,
        primary ? styles.primary : styles.outline,
        (pressed || disabled) && { opacity: disabled ? 0.4 : 0.85 },
      ]}
    >
      <Text style={[styles.label, { color: primary ? colors.white : colors.primary }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    height: layout.pillHeight,
    borderRadius: layout.pillRadius,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  primary: { backgroundColor: colors.primary },
  outline: { borderWidth: 1.5, borderColor: colors.primary, backgroundColor: 'transparent' },
  label: { fontFamily: fonts.bodyBold, fontSize: 15 },
});
