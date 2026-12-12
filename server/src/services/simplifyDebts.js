/** Minimal binary max-heap keyed on `amount` (ties broken by user id for deterministic output). */
class MaxHeap {
  #items = [];

  get size() {
    return this.#items.length;
  }

  push(item) {
    this.#items.push(item);
    this.#siftUp(this.#items.length - 1);
  }

  pop() {
    const items = this.#items;
    const top = items[0];
    const last = items.pop();
    if (items.length > 0) {
      items[0] = last;
      this.#siftDown(0);
    }
    return top;
  }

  static #higher(a, b) {
    return a.amount > b.amount || (a.amount === b.amount && a.user < b.user);
  }

  #siftUp(index) {
    const items = this.#items;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (!MaxHeap.#higher(items[index], items[parent])) break;
      [items[index], items[parent]] = [items[parent], items[index]];
      index = parent;
    }
  }

  #siftDown(index) {
    const items = this.#items;
    for (;;) {
      const left = 2 * index + 1;
      const right = left + 1;
      let best = index;
      if (left < items.length && MaxHeap.#higher(items[left], items[best])) best = left;
      if (right < items.length && MaxHeap.#higher(items[right], items[best])) best = right;
      if (best === index) return;
      [items[index], items[best]] = [items[best], items[index]];
      index = best;
    }
  }
}

/**
 * Greedy debt simplification from the design doc ("payment graph").
 * Creditors and debtors go into two max-heaps; we repeatedly settle the largest debtor
 * against the largest creditor. Produces at most n-1 payments for n users with non-zero
 * balances and preserves every user's net position.
 *
 * @param {Map<string, number>|Record<string, number>} netBalances positive = is owed, negative = owes
 * @returns {{from: string, to: string, amount: number}[]}
 */
export function simplifyDebts(netBalances) {
  const entries = netBalances instanceof Map ? [...netBalances] : Object.entries(netBalances);
  const creditors = new MaxHeap();
  const debtors = new MaxHeap();

  for (const [user, amount] of entries) {
    if (amount > 0) creditors.push({ user, amount });
    else if (amount < 0) debtors.push({ user, amount: -amount });
  }

  const payments = [];
  while (creditors.size > 0 && debtors.size > 0) {
    const creditor = creditors.pop();
    const debtor = debtors.pop();
    const amount = Math.min(creditor.amount, debtor.amount);

    payments.push({ from: debtor.user, to: creditor.user, amount });

    if (creditor.amount > amount) creditors.push({ user: creditor.user, amount: creditor.amount - amount });
    if (debtor.amount > amount) debtors.push({ user: debtor.user, amount: debtor.amount - amount });
  }

  return payments;
}
