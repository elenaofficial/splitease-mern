import { resolveCurrency } from '../utils/currency.js';
import { Group, Settlement } from '../models/index.js';
import { ensureMembers, ensureUsersExist } from '../services/lookups.js';
import { notify } from '../services/notificationService.js';
import { ApiError } from '../utils/ApiError.js';
import { formatMoney } from '../utils/money.js';
import { SETTLEMENT_POPULATE } from './populate.js';

/** Records a cash payment ("settle up") between two users, optionally inside a group. */
export async function createSettlement(req, res) {
  const { from, to, amount, currency, group, note, date } = req.valid.body;
  await ensureUsersExist([from, to]);

  if (group) {
    const groupDoc = await Group.findById(group).lean();
    if (!groupDoc) throw ApiError.badRequest('Group does not exist');
    ensureMembers(groupDoc, [from, to], 'Both people must be members of the group');
  }

  const settlement = await Settlement.create({
    from,
    to,
    amount,
    currency: resolveCurrency(currency),
    group: group ?? null,
    note,
    date: date ?? new Date(),
    createdBy: req.currentUser?._id,
  });
  await settlement.populate(SETTLEMENT_POPULATE);

  await notify(
    [from, to],
    {
      type: 'PAYMENT_RECORDED',
      message: `${settlement.from.name} paid ${settlement.to.name} ${formatMoney(amount, settlement.currency)}`,
      group: settlement.group,
    },
    req.currentUser?._id,
  );
  res.status(201).json(settlement);
}

export async function listSettlements(req, res) {
  const { user, group, page, limit } = req.valid.query;
  const filter = {};
  if (user) filter.$or = [{ from: user }, { to: user }];
  if (group) filter.group = group;

  const [items, total] = await Promise.all([
    Settlement.find(filter)
      .sort({ date: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(SETTLEMENT_POPULATE),
    Settlement.countDocuments(filter),
  ]);
  res.json({ items, total, page, limit });
}

/** Undo a payment recorded by mistake. */
export async function deleteSettlement(req, res) {
  const settlement = await Settlement.findByIdAndDelete(req.valid.params.id);
  if (!settlement) throw ApiError.notFound('Payment not found');
  res.status(204).end();
}
