import { idOf } from '../utils/ids.js';

/**
 * Pure balance maths. Everything is reduced to "debt edges": `{ from, to, amount }`
 * meaning `from` owes `to` `amount` minor units. Balances are always derived from the
 * immutable history of expenses and payments rather than stored as mutable counters,
 * which sidesteps the lost-update problem the design doc warns about.
 */

/** Every participant (other than the payer) owes the payer their share. Settled expenses carry no debt. */
export function expenseToDebts(expense) {
  if (expense.isSettled) return [];
  const payer = idOf(expense.paidBy);
  return expense.splits
    .filter((split) => idOf(split.user) !== payer && split.amount > 0)
    .map((split) => ({ from: idOf(split.user), to: payer, amount: split.amount }));
}

/** A payment from A to B cancels out A's debt to B, i.e. it is a debt edge from B to A. */
export function settlementToDebt(settlement) {
  return { from: idOf(settlement.to), to: idOf(settlement.from), amount: settlement.amount };
}

export function buildDebts(expenses = [], settlements = []) {
  return [...expenses.flatMap(expenseToDebts), ...settlements.map(settlementToDebt)];
}

/** Net position per user: positive = is owed money, negative = owes money. */
export function netBalances(debts, users = []) {
  const balances = new Map(users.map((u) => [idOf(u), 0]));
  for (const { from, to, amount } of debts) {
    balances.set(from, (balances.get(from) ?? 0) - amount);
    balances.set(to, (balances.get(to) ?? 0) + amount);
  }
  return balances;
}

/**
 * Pairwise view for one user: for each counterpart, how much they owe `userId`
 * (positive) or how much `userId` owes them (negative). Zero balances are dropped.
 */
export function balancesWith(userId, debts) {
  const me = idOf(userId);
  const balances = new Map();
  for (const { from, to, amount } of debts) {
    if (from === me && to !== me) balances.set(to, (balances.get(to) ?? 0) - amount);
    else if (to === me && from !== me) balances.set(from, (balances.get(from) ?? 0) + amount);
  }
  for (const [other, amount] of balances) {
    if (amount === 0) balances.delete(other);
  }
  return balances;
}

export function summarise(balanceMap) {
  let owed = 0;
  let owes = 0;
  for (const amount of balanceMap.values()) {
    if (amount > 0) owed += amount;
    else owes -= amount;
  }
  return { owed, owes, net: owed - owes };
}
