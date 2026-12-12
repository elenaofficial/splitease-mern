import { ApiError } from '../utils/ApiError.js';

/**
 * Turns an expense total and its participants into per-user shares (minor units).
 * Every strategy guarantees the shares add up to exactly `amount`; leftover paise from
 * rounding are handed out one at a time so nobody is short-changed by floating point.
 *
 * @param {number} amount         total in minor units (positive integer)
 * @param {'EQUAL'|'EXACT'|'PERCENTAGE'} splitType
 * @param {{user: string, amount?: number, percent?: number}[]} participants
 * @returns {{user: string, amount: number, percent?: number}[]}
 */
export function computeSplits(amount, splitType, participants) {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw ApiError.badRequest('Amount must be a positive integer in minor units');
  }
  if (!Array.isArray(participants) || participants.length === 0) {
    throw ApiError.badRequest('At least one participant is required');
  }

  const ids = participants.map((p) => String(p.user));
  if (new Set(ids).size !== ids.length) {
    throw ApiError.badRequest('Each participant can only appear once');
  }

  switch (splitType) {
    case 'EQUAL':
      return splitEqually(amount, ids);
    case 'EXACT':
      return splitExactly(amount, participants);
    case 'PERCENTAGE':
      return splitByPercentage(amount, participants);
    default:
      throw ApiError.badRequest(`Unsupported split type: ${splitType}`);
  }
}

function splitEqually(amount, ids) {
  const base = Math.floor(amount / ids.length);
  const remainder = amount - base * ids.length;
  return ids.map((user, index) => ({ user, amount: base + (index < remainder ? 1 : 0) }));
}

function splitExactly(amount, participants) {
  const splits = participants.map((p) => {
    if (!Number.isInteger(p.amount) || p.amount < 0) {
      throw ApiError.badRequest('Exact splits need a non-negative integer amount for every participant');
    }
    return { user: String(p.user), amount: p.amount };
  });

  const total = splits.reduce((sum, s) => sum + s.amount, 0);
  if (total !== amount) {
    throw ApiError.badRequest(`Exact amounts add up to ${total} but the expense total is ${amount}`, {
      expected: amount,
      actual: total,
    });
  }
  return splits;
}

function splitByPercentage(amount, participants) {
  const percents = participants.map((p) => {
    if (typeof p.percent !== 'number' || !Number.isFinite(p.percent) || p.percent < 0 || p.percent > 100) {
      throw ApiError.badRequest('Percentage splits need a percent between 0 and 100 for every participant');
    }
    return p.percent;
  });

  const totalPercent = percents.reduce((sum, p) => sum + p, 0);
  if (Math.abs(totalPercent - 100) > 0.01) {
    throw ApiError.badRequest(`Percentages add up to ${round2(totalPercent)}%, they must add up to 100%`, {
      expected: 100,
      actual: round2(totalPercent),
    });
  }

  // Largest-remainder method: floor every share, then give the leftover units to the
  // participants with the biggest fractional parts (ties broken by input order).
  const raw = percents.map((percent) => Math.round(((amount * percent) / 100) * 1e6) / 1e6);
  const floors = raw.map(Math.floor);
  let leftover = amount - floors.reduce((sum, n) => sum + n, 0);

  const order = raw
    .map((value, index) => ({ index, fraction: value - floors[index] }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);

  for (let i = 0; leftover > 0; i = (i + 1) % order.length, leftover -= 1) {
    floors[order[i].index] += 1;
  }

  return participants.map((p, index) => ({ user: String(p.user), amount: floors[index], percent: p.percent }));
}

function round2(n) {
  return Math.round(n * 100) / 100;
}
