import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { t } from '../i18n/en';
import { colors, fonts, fontSizes, layout } from '../theme';

// A form that slides up from the bottom over the current screen.
export function Sheet({
  visible, title, onClose, children,
}: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* Tapping the dark area closes the sheet. */}
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t.common.close} />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header">{title}</Text>
            <Pressable onPress={onClose} style={styles.closeBtn} accessibilityRole="button">
              <Text style={styles.closeText}>{t.common.cancel}</Text>
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// A small uppercase label above a form control.
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {children}
    </View>
  );
}

// Shared look of text inputs (pill, 50 px tall, 1.5 px border).
export const inputStyle = {
  height: layout.pillHeight,
  borderRadius: layout.pillRadius,
  borderWidth: 1.5,
  borderColor: colors.inputBorder,
  backgroundColor: colors.card,
  paddingHorizontal: 18,
  fontFamily: fonts.bodyMedium,
  fontSize: 16,
  color: colors.ink,
} as const;

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(42, 26, 15, 0.45)' },
  sheet: {
    maxHeight: '92%',
    backgroundColor: colors.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: layout.screenPadding,
    paddingTop: 16,
  },
  title: { fontFamily: fonts.heading, fontSize: 22, color: colors.heading },
  closeBtn: { minHeight: layout.minTouch, justifyContent: 'center', paddingHorizontal: 8 },
  closeText: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.primary },
  body: { padding: layout.screenPadding, paddingBottom: 32, gap: 18 },
  field: { gap: 8 },
  fieldLabel: {
    fontFamily: fonts.bodyHeavy,
    fontSize: fontSizes.label,
    letterSpacing: 0.96, // 0.08em of 12 px
    textTransform: 'uppercase',
    color: colors.muted,
  },
});
