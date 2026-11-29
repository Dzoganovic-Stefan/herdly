import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput } from 'react-native';
import { savePayment } from '../../db/milkQueries';
import { t } from '../../i18n';
import { formatEuro, formatInputNumber, formatNumber, formatPeriod } from '../../lib/format';
import type { PastPeriod } from '../../lib/milk';
import { colors, fonts, fontSizes } from '../../theme';
import { Button } from '../Button';
import { DateStepper } from '../DateStepper';
import { Field, inputStyle, Sheet } from '../Sheet';

// Record or correct what the dairy actually paid for a finished period.
export function PaymentSheet({
  period, today, onClose, onSaved,
}: { period: PastPeriod | null; today: string; onClose: () => void; onSaved: () => void }) {
  const db = useSQLiteContext();
  const [amountText, setAmountText] = useState('');
  const [paidOn, setPaidOn] = useState(today);
  const [saving, setSaving] = useState(false);

  // Fill the form each time a period is opened.
  useEffect(() => {
    if (period) {
      setAmountText(formatInputNumber(period.amountEur, 2));
      setPaidOn(period.payment?.paidOn ?? today);
      setSaving(false);
    }
  }, [period, today]);

  // Accept "2528,82" as well as "2528.82" (phone keyboards often give a comma).
  const normalized = amountText.replace(',', '.');
  const valid = /^\d+(\.\d{1,2})?$/.test(normalized);

  async function save() {
    if (!period || !valid) return;
    setSaving(true);
    try {
      await savePayment(db, period.period, period.litres, Number(normalized), paidOn);
      onSaved();
    } finally {
      setSaving(false);
    }
  }

  const f = t.milk.paymentForm;

  return (
    <Sheet visible={period !== null} title={f.title} onClose={onClose}>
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
            />
            <Text style={styles.hint}>{f.calculated(formatEuro(period.calculatedEur))}</Text>
          </Field>

          <Field label={f.paidOn}>
            <DateStepper value={paidOn} onChange={setPaidOn} today={today} maxDate={today} minDate={period.period.end} />
          </Field>

          <Button label={t.common.save} onPress={save} disabled={!valid || saving} />
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  period: { fontFamily: fonts.bodyBold, fontSize: fontSizes.cardTitle, color: colors.ink },
  hint: { fontFamily: fonts.bodyMedium, fontSize: fontSizes.body, color: colors.muted },
});
