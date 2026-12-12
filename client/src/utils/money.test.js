import { describe, expect, it } from 'vitest';
import { formatMoney, parseAmount, toInputAmount } from './money.js';
import { previewSplit } from './splits.js';

describe('parseAmount', () => {
  it('converts decimal text to minor units without float errors', () => {
    expect(parseAmount('120')).toBe(12000);
    expect(parseAmount('120.5')).toBe(12050);
    expect(parseAmount('0.29')).toBe(29);
    expect(parseAmount(' 19.99 ')).toBe(1999);
  });

  it('rejects invalid input', () => {
    for (const bad of ['', 'abc', '-5', '1.234', '1,000']) expect(parseAmount(bad)).toBeNull();
  });

  it('round-trips with toInputAmount', () => {
    expect(toInputAmount(parseAmount('42.1'))).toBe('42.10');
  });

  it('formats rupees', () => {
    expect(formatMoney(12050)).toBe('₹120.50');
  });
});

describe('previewSplit', () => {
  const people = [{ user: 'a' }, { user: 'b' }, { user: 'c' }];

  it('previews an equal split that sums to the total', () => {
    expect(previewSplit(1000, 'EQUAL', people).shares).toEqual({ a: 334, b: 333, c: 333 });
  });

  it('reports what is left to assign for exact splits', () => {
    const result = previewSplit(1000, 'EXACT', [
      { user: 'a', amount: 400 },
      { user: 'b', amount: 500 },
    ]);
    expect(result.remaining).toBe(100);
    expect(result.error).toMatch(/add up/);
  });

  it('accepts percentages that total 100', () => {
    const result = previewSplit(1000, 'PERCENTAGE', [
      { user: 'a', percent: 25 },
      { user: 'b', percent: 75 },
    ]);
    expect(result.error).toBeNull();
    expect(result.shares).toEqual({ a: 250, b: 750 });
  });
});
