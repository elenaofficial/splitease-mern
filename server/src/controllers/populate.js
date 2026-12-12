/** Shared populate specs so every endpoint returns expenses/settlements in the same shape. */
export const EXPENSE_POPULATE = [
  { path: 'paidBy', select: 'name email' },
  { path: 'splits.user', select: 'name email' },
  { path: 'group', select: 'title' },
];

export const SETTLEMENT_POPULATE = [
  { path: 'from', select: 'name email' },
  { path: 'to', select: 'name email' },
  { path: 'group', select: 'title' },
];
