import { describe, expect, it } from 'vitest';
import { computeSplits } from '../../src/services/splitService.js';

const sum = (splits) => splits.reduce((total, s) => total + s.amount, 0);

describe('computeSplits', () => {
  describe('EQUAL', () => {
    it('splits evenly when divisible', () => {
      const splits = computeSplits(900, 'EQUAL', [{ user: 'a' }, { user: 'b' }, { user: 'c' }]);
      expect(splits).toEqual([
        { user: 'a', amount: 300 },
        { user: 'b', amount: 300 },
        { user: 'c', amount: 300 },
      ]);
    });

    it('hands leftover paise to the first participants so the total is exact', () => {
      const splits = computeSplits(1000, 'EQUAL', [{ user: 'a' }, { user: 'b' }, { user: 'c' }]);
      expect(splits.map((s) => s.amount)).toEqual([334, 333, 333]);
      expect(sum(splits)).toBe(1000);
    });
  });

  describe('EXACT', () => {
    it('accepts amounts that add up to the total', () => {
      const splits = computeSplits(500, 'EXACT', [
        { user: 'a', amount: 200 },
        { user: 'b', amount: 300 },
      ]);
      expect(sum(splits)).toBe(500);
    });

    it('rejects amounts that do not add up', () => {
      expect(() =>
        computeSplits(500, 'EXACT', [
          { user: 'a', amount: 200 },
          { user: 'b', amount: 200 },
        ]),
      ).toThrow(/add up to 400 but the expense total is 500/);
    });

    it('rejects a missing share', () => {
      expect(() => computeSplits(500, 'EXACT', [{ user: 'a', amount: 500 }, { user: 'b' }])).toThrow(
        /non-negative integer amount/,
      );
    });
  });

  describe('PERCENTAGE', () => {
    it('splits by percentage and keeps the total exact', () => {
      const splits = computeSplits(1000, 'PERCENTAGE', [
        { user: 'a', percent: 33.33 },
        { user: 'b', percent: 33.33 },
        { user: 'c', percent: 33.34 },
      ]);
      expect(sum(splits)).toBe(1000);
      expect(splits.map((s) => s.amount)).toEqual([333, 333, 334]);
      expect(splits[0].percent).toBe(33.33);
    });

    it('rejects percentages that do not total 100', () => {
      expect(() =>
        computeSplits(1000, 'PERCENTAGE', [
          { user: 'a', percent: 50 },
          { user: 'b', percent: 40 },
        ]),
      ).toThrow(/add up to 90%/);
    });
  });

  it('rejects duplicate participants', () => {
    expect(() => computeSplits(100, 'EQUAL', [{ user: 'a' }, { user: 'a' }])).toThrow(/only appear once/);
  });

  it('rejects non-integer amounts and unknown split types', () => {
    expect(() => computeSplits(10.5, 'EQUAL', [{ user: 'a' }])).toThrow(/positive integer/);
    expect(() => computeSplits(100, 'SHARES', [{ user: 'a' }])).toThrow(/Unsupported split type/);
  });
});
