/**
 * Client-side preview of how an expense will be split, so users see each share and
 * any shortfall while typing. The server recomputes and is the source of truth.
 *
 * @param {number|null} amount total in minor units
 * @param {'EQUAL'|'EXACT'|'PERCENTAGE'} splitType
 * @param {{user: string, amount?: number|null, percent?: number|null}[]} participants
 * @returns {{shares: Record<string, number>, error: string|null, remaining: number}}
 */
export function previewSplit(amount, splitType, participants) {
  const shares = {};
  if (!amount || amount <= 0) return { shares, error: 'Enter an amount', remaining: 0 };
  if (participants.length === 0) return { shares, error: 'Pick at least one person', remaining: 0 };

  if (splitType === 'EQUAL') {
    const base = Math.floor(amount / participants.length);
    const extra = amount - base * participants.length;
    participants.forEach((p, i) => {
      shares[p.user] = base + (i < extra ? 1 : 0);
    });
    return { shares, error: null, remaining: 0 };
  }

  if (splitType === 'EXACT') {
    let total = 0;
    for (const p of participants) {
      if (p.amount == null) return { shares, error: 'Enter an amount for everyone', remaining: amount - total };
      shares[p.user] = p.amount;
      total += p.amount;
    }
    const remaining = amount - total;
    return { shares, remaining, error: remaining === 0 ? null : 'Shares must add up to the total' };
  }

  // PERCENTAGE
  let totalPercent = 0;
  for (const p of participants) {
    if (p.percent == null) return { shares, error: 'Enter a percentage for everyone', remaining: 100 - totalPercent };
    totalPercent += p.percent;
    shares[p.user] = Math.floor((amount * p.percent) / 100);
  }
  const remaining = Math.round((100 - totalPercent) * 100) / 100;
  return { shares, remaining, error: Math.abs(remaining) <= 0.01 ? null : 'Percentages must add up to 100%' };
}
