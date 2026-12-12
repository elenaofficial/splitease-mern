import { resolveCurrency } from '../utils/currency.js';
import { Expense, Group } from '../models/index.js';
import { ensureMembers, ensureUsersExist } from '../services/lookups.js';
import { involvedUsers, notify } from '../services/notificationService.js';
import { computeSplits } from '../services/splitService.js';
import { ApiError } from '../utils/ApiError.js';
import { formatMoney } from '../utils/money.js';
import { EXPENSE_POPULATE } from './populate.js';

const actorName = (req) => req.currentUser?.name ?? 'Someone';

/** Validates references (users, group membership) and computes the shares. */
async function buildExpense(body) {
  const participantIds = body.participants.map((p) => p.user);
  await ensureUsersExist([body.paidBy, ...participantIds]);

  if (body.group) {
    const group = await Group.findById(body.group).lean();
    if (!group) throw ApiError.badRequest('Group does not exist');
    ensureMembers(group, [body.paidBy, ...participantIds], 'The payer and all participants must be group members');
  }

  return {
    title: body.title,
    amount: body.amount,
    currency: resolveCurrency(body.currency),
    paidBy: body.paidBy,
    splitType: body.splitType,
    splits: computeSplits(body.amount, body.splitType, body.participants),
    group: body.group ?? null,
    notes: body.notes,
    date: body.date,
  };
}

async function findExpenseOr404(id) {
  const expense = await Expense.findById(id);
  if (!expense) throw ApiError.notFound('Expense not found');
  return expense;
}

export async function createExpense(req, res) {
  const data = await buildExpense(req.valid.body);
  const expense = await Expense.create({ ...data, date: data.date ?? new Date(), createdBy: req.currentUser?._id });

  await notify(
    involvedUsers(expense),
    {
      type: 'EXPENSE_CREATED',
      message: `${actorName(req)} added "${expense.title}" (${formatMoney(expense.amount, expense.currency)})`,
      expense,
      group: expense.group,
    },
    req.currentUser?._id,
  );
  res.status(201).json(await expense.populate(EXPENSE_POPULATE));
}

export async function getExpense(req, res) {
  const expense = await findExpenseOr404(req.valid.params.id);
  res.json(await expense.populate(EXPENSE_POPULATE));
}

/**
 * Full replacement of an expense. The client must send the `version` it last read;
 * the update is an atomic compare-and-swap on `__v`, so two people editing the same
 * expense at once can't silently overwrite each other (the second gets 409).
 */
export async function updateExpense(req, res) {
  const { id } = req.valid.params;
  const { version, ...body } = req.valid.body;
  const previous = await findExpenseOr404(id);
  if (previous.isSettled) throw ApiError.conflict('Settled expenses cannot be edited');

  const { notes, date, ...fields } = await buildExpense(body);
  const update = { $set: { ...fields, ...(date ? { date } : {}) }, $inc: { __v: 1 } };
  if (notes) update.$set.notes = notes;
  else update.$unset = { notes: 1 };

  const expense = await Expense.findOneAndUpdate({ _id: id, __v: version, isSettled: false }, update, {
    new: true,
    runValidators: true,
  });

  if (!expense) {
    const current = await Expense.findById(id).lean();
    if (!current) throw ApiError.notFound('Expense not found');
    if (current.isSettled) throw ApiError.conflict('Settled expenses cannot be edited');
    throw ApiError.conflict('This expense was changed by someone else. Reload it and try again.', {
      currentVersion: current.__v,
    });
  }

  await notify(
    [...involvedUsers(previous), ...involvedUsers(expense)],
    {
      type: 'EXPENSE_UPDATED',
      message: `${actorName(req)} updated "${expense.title}" (${formatMoney(expense.amount, expense.currency)})`,
      expense,
      group: expense.group,
    },
    req.currentUser?._id,
  );
  res.json(await expense.populate(EXPENSE_POPULATE));
}

export async function deleteExpense(req, res) {
  const expense = await Expense.findByIdAndDelete(req.valid.params.id);
  if (!expense) throw ApiError.notFound('Expense not found');

  await notify(
    involvedUsers(expense),
    {
      type: 'EXPENSE_DELETED',
      message: `${actorName(req)} deleted "${expense.title}" (${formatMoney(expense.amount, expense.currency)})`,
      group: expense.group,
    },
    req.currentUser?._id,
  );
  res.status(204).end();
}

/** settleExpense(expenseId) from the design: marks every share of this expense as paid. */
export async function settleExpense(req, res) {
  const { id } = req.valid.params;
  const expense = await Expense.findOneAndUpdate(
    { _id: id, isSettled: false },
    { $set: { isSettled: true, settledAt: new Date() }, $inc: { __v: 1 } },
    { new: true },
  );

  if (!expense) {
    if (await Expense.exists({ _id: id })) throw ApiError.conflict('Expense is already settled');
    throw ApiError.notFound('Expense not found');
  }

  await notify(
    involvedUsers(expense),
    {
      type: 'EXPENSE_SETTLED',
      message: `${actorName(req)} marked "${expense.title}" as settled`,
      expense,
      group: expense.group,
    },
    req.currentUser?._id,
  );
  res.json(await expense.populate(EXPENSE_POPULATE));
}
