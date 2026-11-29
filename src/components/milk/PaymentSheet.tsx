import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, TextInput } from 'react-native';
import { addReceivedPayment, deleteReceivedPayment, updateReceivedPayment } from '../../db/milkQueries';
import { t } from '../../i18n';
import { formatDay, formatEuro, formatInputNumber, formatNumber, formatPeriod } from '../../lib/format';
import type { PastPeriod, ReceivedPayment } from '../../lib/milk';
import { colors, fonts, fontSizes, status } from '../../theme';
import { Button } from '../Button';
import { DateStepper } from '../DateStepper';
import { Field, inputStyle, Sheet } from '../Sheet';

// Add a payment the dairy made for a finished period, or edit / remove one
// that was entered before (`editing`). A period can have several payments.
export function PaymentSheet({
  period, editing, today, onClose, onSaved,
}: {
  period: PastPeriod | null; // the sheet is open while this is set
  editing: ReceivedPayment | null; // null = adding a new payment
  today: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const db = useSQLiteContext();
  const [amountText, setAmountText] = useState('');
  const [paidOn, setPaidOn] = useState(today);
  const [saving, setSaving] = useState(false);

  // Fill the form each time the sheet opens. A new payment starts with what is
  // still owed (the usual case: the rest arrives in one go).
  useEffect(() => {
    if (!period) return;
    const remaining = period.account.remainingEur;
    setAmountText(
      editing ? formatInputNumber(editing.amountEur, 2) : remaining > 0 ? formatInputNumber(remaining, 2) : '',
    );
    setPaidOn(editing?.paidOn ?? today);
    setSaving(false);
  }, [period, editing, today]);

  // Accept "500,00" as well as "500.00" (phone keyboards often give a comma).
  const normalized = amountText.replace(',', '.');
  const valid = /^\d+(\.\d{1,2})?$/.test(normalized) && Number(normalized) > 0;

  async function save() {
    if (!period || !valid) return;
    setSaving(true);
    try {
      if (editing) await updateReceivedPayment(db, editing.id, paidOn, Number(normalized));
      else await addReceivedPayment(db, period.period.start, paidOn, Number(normalized));
      onSaved();
    } finally {
      setSaving(false);
    }
  }

  const f = t.milk.paymentForm;

  function confirmRemove() {
    if (!editing) return;
    Alert.alert(f.removeTitle, f.removeBody(formatDay(editing.paidOn, today), formatEuro(editing.amountEur)), [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: f.removeConfirm,
        style: 'destructive',
        onPress: async () => {
          await deleteReceivedPayment(db, editing.id);
          onSaved();
        },
      },
    ]);
  }

  return (
    <Sheet visible={period !== null} title={editing ? f.editTitle : f.title} onClose={onClose}>
      {period && (
        <>
          <Text style={styles.period}>{f.period(formatPeriod(period.period), formatNumber(period.litres))}</Text>

          <Field label={f.amount}>
            <TextInput
              style={inputStyle}
              value={amountText}
              onChangeText={(v) => setAmountText(v.replace(/[^0-9.,]/g, '').slice(0, 10))}
              keyboardType="decimal-pad"
              placeholder={f.amountPlaceholder}
              placeholderTextColor={colors.muted}
              accessibilityLabel={f.amount}
            />
            {amountText !== '' && !valid && <Text style={styles.error}>{f.errorAmount}</Text>}
            <Text style={styles.hint}>{f.owed(formatEuro(period.account.remainingEur))}</Text>
          </Field>

          <Field label={f.paidOn}>
            <DateStepper value={paidOn} onChange={setPaidOn} today={today} maxDate={today} minDate={period.period.end} />
          </Field>

          <Button label={t.common.save} onPress={save} disabled={!valid || saving} />
          {editing && <Button label={f.remove} variant="outline" onPress={confirmRemove} />}
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  period: { fontFamily: fonts.bodyBold, fontSize: fontSizes.cardTitle, color: colors.ink },
  hint: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.body, color: colors.muted },
  error: { fontFamily: fonts.bodySemi, fontSize: fontSizes.body, color: status.danger.text },
});
