import { Expense, Settlement, User } from '../models/index.js';
import { idOf } from '../utils/ids.js';
import { balancesWith, buildDebts, netBalances, summarise } from './ledger.js';
import { simplifyDebts } from './simplifyDebts.js';

const LEDGER_EXPENSE_FIELDS = 'paidBy splits isSettled';
const LEDGER_SETTLEMENT_FIELDS = 'from to amount';

async function loadGroupDebts(groupId) {
  const [expenses, settlements] = await Promise.all([
    Expense.find({ group: groupId, isSettled: false }).select(LEDGER_EXPENSE_FIELDS).lean(),
    Settlement.find({ group: groupId }).select(LEDGER_SETTLEMENT_FIELDS).lean(),
  ]);
  return buildDebts(expenses, settlements);
}

/** Net balance for every member of a group plus the simplified payment graph. */
export async function getGroupBalances(group) {
  const debts = await loadGroupDebts(group._id);
  const balances = netBalances(debts, group.members);
  const memberIds = new Set(group.members.map(idOf));
  // Former members who still have history in the group must stay visible.
  const userIds = [...balances.keys()];
  const users = await User.find({ _id: { $in: userIds } }).select('name email').lean();
  const userById = new Map(users.map((u) => [String(u._id), { id: String(u._id), name: u.name, email: u.email }]));

  return {
    balances: userIds.map((id) => ({
      user: userById.get(id) ?? { id, name: 'Unknown user' },
      amount: balances.get(id),
      isMember: memberIds.has(id),
    })),
    payments: simplifyDebts(balances).map((p) => ({
      from: userById.get(p.from) ?? { id: p.from },
      to: userById.get(p.to) ?? { id: p.to },
      amount: p.amount,
    })),
  };
}

export async function getMemberGroupBalance(groupId, userId) {
  const debts = await loadGroupDebts(groupId);
  return netBalances(debts).get(idOf(userId)) ?? 0;
}

/** Pairwise balances between `userId` and everybody they share expenses with, across all groups. */
export async function getUserBalances(userId) {
  const [expenses, settlements] = await Promise.all([
    Expense.find({ isSettled: false, $or: [{ paidBy: userId }, { 'splits.user': userId }] })
      .select(LEDGER_EXPENSE_FIELDS)
      .lean(),
    Settlement.find({ $or: [{ from: userId }, { to: userId }] }).select(LEDGER_SETTLEMENT_FIELDS).lean(),
  ]);

  const balances = balancesWith(userId, buildDebts(expenses, settlements));
  const users = await User.find({ _id: { $in: [...balances.keys()] } }).select('name email').lean();
  const userById = new Map(users.map((u) => [String(u._id), u]));

  return {
    summary: summarise(balances),
    balances: [...balances]
      .map(([id, amount]) => {
        const u = userById.get(id);
        return { user: { id, name: u?.name ?? 'Unknown user', email: u?.email }, amount };
      })
      .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)),
  };
}
