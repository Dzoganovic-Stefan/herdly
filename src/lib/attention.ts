// The "Needs attention" list on Home. It uses the same rules and the same
// order as the Cows list (see compareCows), so the two screens never disagree.

import type { CowView } from './cows';

export type AttentionKind = 'calving' | 'withdrawal' | 'heat';

export type AttentionItem = {
  cow: CowView;
  kind: AttentionKind;
  daysToCalving: number | null; // only for kind 'calving'
};

// `cows` must already be sorted with compareCows. Sort groups 0-3 are the
// urgent ones: 0 calving within 7 days, 1 withdrawal, 2 heat, 3 calving within 30 days.
export function attentionItems(cows: CowView[], limit = 3): AttentionItem[] {
  const items: AttentionItem[] = [];
  for (const cow of cows) {
    if (items.length >= limit) break;
    if (cow.sortGroup === 0 || cow.sortGroup === 3) {
      items.push({ cow, kind: 'calving', daysToCalving: cow.pregnancy?.daysToCalving ?? null });
    } else if (cow.sortGroup === 1) {
      items.push({ cow, kind: 'withdrawal', daysToCalving: null });
    } else if (cow.sortGroup === 2) {
      items.push({ cow, kind: 'heat', daysToCalving: null });
    }
  }
  return items;
}
