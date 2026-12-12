import { Expense, Group, Settlement, User } from '../models/index.js';
import { getGroupBalances, getMemberGroupBalance } from '../services/balanceService.js';
import { ensureUsersExist, findGroupOr404, findUserOr404 } from '../services/lookups.js';
import { notify } from '../services/notificationService.js';
import { ApiError } from '../utils/ApiError.js';
import { idOf, uniqueIds } from '../utils/ids.js';
import { formatMoney } from '../utils/money.js';
import { EXPENSE_POPULATE, SETTLEMENT_POPULATE } from './populate.js';

const MEMBER_FIELDS = 'name email imageUri';

export async function listGroups(req, res) {
  const { member } = req.valid.query;
  const groups = await Group.find(member ? { members: member } : {})
    .sort({ updatedAt: -1 })
    .populate('members', MEMBER_FIELDS);
  res.json(groups);
}

export async function createGroup(req, res) {
  const { members, ...fields } = req.valid.body;
  const creator = req.currentUser?._id;
  // The creator is always part of the group they create.
  const memberIds = await ensureUsersExist(creator ? [creator, ...members] : members);

  const group = await Group.create({ ...fields, members: memberIds, createdBy: creator });
  await notify(
    memberIds,
    { type: 'ADDED_TO_GROUP', message: `${req.currentUser?.name ?? 'Someone'} added you to "${group.title}"`, group },
    creator,
  );
  res.status(201).json(await group.populate('members', MEMBER_FIELDS));
}

export async function getGroup(req, res) {
  const group = await findGroupOr404(req.valid.params.id);
  res.json(await group.populate('members', MEMBER_FIELDS));
}

export async function updateGroup(req, res) {
  const group = await Group.findByIdAndUpdate(req.valid.params.id, req.valid.body, {
    new: true,
    runValidators: true,
  }).populate('members', MEMBER_FIELDS);
  if (!group) throw ApiError.notFound('Group not found');
  res.json(group);
}

export async function addMembers(req, res) {
  const group = await findGroupOr404(req.valid.params.id);
  const memberIds = await ensureUsersExist(req.valid.body.members);
  const existing = new Set(group.members.map(String));
  const newcomers = memberIds.filter((id) => !existing.has(id));

  const updated = await Group.findByIdAndUpdate(
    group._id,
    { $addToSet: { members: { $each: memberIds } } },
    { new: true },
  ).populate('members', MEMBER_FIELDS);

  await notify(
    newcomers,
    { type: 'ADDED_TO_GROUP', message: `${req.currentUser?.name ?? 'Someone'} added you to "${group.title}"`, group },
    req.currentUser?._id,
  );
  res.json(updated);
}

/** Members can only leave once their balance in the group is zero. */
export async function removeMember(req, res) {
  const { id, userId } = req.valid.params;
  const group = await findGroupOr404(id);
  await findUserOr404(userId);

  if (!group.members.some((m) => idOf(m) === userId)) {
    throw ApiError.notFound('User is not a member of this group');
  }
  if (group.members.length === 1) {
    throw ApiError.conflict('A group must keep at least one member');
  }
  const balance = await getMemberGroupBalance(group._id, userId);
  if (balance !== 0) {
    throw ApiError.conflict(
      `This member still has an outstanding balance of ${formatMoney(Math.abs(balance))} and cannot be removed`,
      { balance },
    );
  }

  const updated = await Group.findByIdAndUpdate(group._id, { $pull: { members: userId } }, { new: true }).populate(
    'members',
    MEMBER_FIELDS,
  );
  res.json(updated);
}

/** getUsersInGroup(groupId) from the design. */
export async function getGroupUsers(req, res) {
  const group = await findGroupOr404(req.valid.params.id);
  await group.populate('members', MEMBER_FIELDS);
  res.json(group.members);
}

export async function getGroupExpenses(req, res) {
  const { id } = req.valid.params;
  const { page, limit } = req.valid.query;
  await findGroupOr404(id);

  const [items, total] = await Promise.all([
    Expense.find({ group: id })
      .sort({ date: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(EXPENSE_POPULATE),
    Expense.countDocuments({ group: id }),
  ]);
  res.json({ items, total, page, limit });
}

export async function getGroupSettlements(req, res) {
  const { id } = req.valid.params;
  await findGroupOr404(id);
  const settlements = await Settlement.find({ group: id }).sort({ date: -1 }).populate(SETTLEMENT_POPULATE);
  res.json(settlements);
}

/** Net balances for all members plus the simplified "who pays whom" plan. */
export async function getBalances(req, res) {
  const group = await findGroupOr404(req.valid.params.id);
  res.json(await getGroupBalances(group));
}

/** getGroupPaymentGraph(groupId) from the design: just the simplified payments. */
export async function getPaymentGraph(req, res) {
  const group = await findGroupOr404(req.valid.params.id);
  const { payments } = await getGroupBalances(group);
  res.json({ nodes: uniqueIds(payments.flatMap((p) => [p.from.id, p.to.id])), payments });
}

/** Group summary: total spend, number of expenses, and top payer by amount paid. */
export async function getGroupSummary(req, res) {
  const { id } = req.valid.params;
  await findGroupOr404(id);

  // Total spend and expense count
  const [expenses, totalExpenses] = await Promise.all([
    Expense.find({ group: id }).select('amount paidBy').lean(),
    Expense.countDocuments({ group: id }),
  ]);

  const totalSpend = expenses.reduce((sum, e) => sum + e.amount, 0);

  // Top payer by total amount paid
  const payerTotals = expenses.reduce((acc, e) => {
    const payerId = String(e.paidBy);
    acc[payerId] = (acc[payerId] || 0) + e.amount;
    return acc;
  }, {});

  let topPayer = null;
  let topPayerAmount = 0;
  for (const [payerId, amount] of Object.entries(payerTotals)) {
    if (amount > topPayerAmount) {
      topPayerAmount = amount;
      topPayer = payerId;
    }
  }

  // Look up payer name if we have one
  let topPayerInfo = null;
  if (topPayer) {
    const user = await User.findById(topPayer).select('name email').lean();
    topPayerInfo = user ? { id: topPayer, name: user.name, email: user.email } : { id: topPayer, name: 'Unknown user' };
  }

  res.json({
    totalSpend,
    totalExpenses,
    topPayer: topPayerInfo,
    topPayerAmount,
  });
}
