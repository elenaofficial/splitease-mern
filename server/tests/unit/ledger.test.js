import { describe, expect, it } from 'vitest';
import { balancesWith, buildDebts, netBalances, summarise } from '../../src/services/ledger.js';
import { simplifyDebts } from '../../src/services/simplifyDebts.js';

const expense = (paidBy, shares, isSettled = false) => ({
  paidBy,
  isSettled,
  splits: Object.entries(shares).map(([user, amount]) => ({ user, amount })),
});

describe('ledger', () => {
  it('turns an expense into debts owed to the payer (payer share excluded)', () => {
    const debts = buildDebts([expense('a', { a: 100, b: 100, c: 100 })]);
    expect(debts).toEqual([
      { from: 'b', to: 'a', amount: 100 },
      { from: 'c', to: 'a', amount: 100 },
    ]);
  });

  it('ignores settled expenses', () => {
    expect(buildDebts([expense('a', { a: 50, b: 50 }, true)])).toEqual([]);
  });

  it('nets payments against debts', () => {
    const debts = buildDebts([expense('a', { a: 100, b: 100 })], [{ from: 'b', to: 'a', amount: 60 }]);
    const net = netBalances(debts);
    expect(net.get('a')).toBe(40);
    expect(net.get('b')).toBe(-40);
  });

  it('computes pairwise balances for one user', () => {
    const debts = buildDebts([expense('a', { a: 100, b: 100 }), expense('c', { a: 30, c: 30 })]);
    const mine = balancesWith('a', debts);
    expect(Object.fromEntries(mine)).toEqual({ b: 100, c: -30 });
    expect(summarise(mine)).toEqual({ owed: 100, owes: 30, net: 70 });
  });
});

describe('simplifyDebts', () => {
  it('collapses a chain of debts into a single payment', () => {
    // b owes a 10, c owes b 10  =>  c pays a 10 directly
    const net = netBalances([
      { from: 'b', to: 'a', amount: 10 },
      { from: 'c', to: 'b', amount: 10 },
    ]);
    expect(simplifyDebts(net)).toEqual([{ from: 'c', to: 'a', amount: 10 }]);
  });

  it('preserves every net balance and never needs more than n-1 payments', () => {
    const net = new Map([
      ['a', 500],
      ['b', -200],
      ['c', -250],
      ['d', 100],
      ['e', -150],
    ]);
    const payments = simplifyDebts(net);
    expect(payments.length).toBeLessThanOrEqual(4);

    const after = new Map(net);
    for (const { from, to, amount } of payments) {
      after.set(from, after.get(from) + amount);
      after.set(to, after.get(to) - amount);
    }
    expect([...after.values()].every((v) => v === 0)).toBe(true);
  });

  it('returns nothing when everyone is settled', () => {
    expect(simplifyDebts({ a: 0, b: 0 })).toEqual([]);
  });
});
