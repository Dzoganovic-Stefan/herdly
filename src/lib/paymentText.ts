// Turns a period's payment account into the words and colors shown on screen.
// Kept apart from milk.ts so the money rules there stay free of UI text.

import { t } from '../i18n';
import { status } from '../theme';
import { formatDay, formatEuro } from './format';
import type { PastPeriod, PeriodState } from './milk';

export type Tone = keyof typeof status;

// "Not paid yet" / "Paid €500.00 of €1,441.44" / "Paid 17 Nov" (+ surplus note).
export function stateLine(p: PastPeriod, today: string): string {
  const s = t.milk.payments;
  const { account } = p;
  if (account.state === 'unpaid') return s.stateUnpaid;
  if (account.state === 'partial') return s.statePartial(formatEuro(account.paidEur), formatEuro(account.dueEur));
  // Settled: show the date of the last payment.
  const last = p.received.map((r) => r.paidOn).sort().pop() ?? today;
  return account.surplusEur > 0
    ? s.statePaidSurplus(formatDay(last, today), formatEuro(account.surplusEur))
    : s.statePaid(formatDay(last, today));
}

// Existing status colors: unpaid red-ish text (warning), partial warning, paid green.
export function stateTone(state: PeriodState): Tone {
  return state === 'paid' ? 'good' : state === 'partial' ? 'warning' : 'danger';
}

export function stateBadge(state: PeriodState): string {
  const s = t.milk.periodDetail.states;
  return s[state];
}
