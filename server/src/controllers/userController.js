import { Expense, Group, Notification, User } from '../models/index.js';
import { getUserBalances } from '../services/balanceService.js';
import { findUserOr404 } from '../services/lookups.js';
import { ApiError } from '../utils/ApiError.js';
import { EXPENSE_POPULATE } from './populate.js';

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function listUsers(req, res) {
  const { search } = req.valid.query;
  const filter = search
    ? { $or: [{ name: new RegExp(escapeRegex(search), 'i') }, { email: new RegExp(escapeRegex(search), 'i') }] }
    : {};
  const users = await User.find(filter).sort({ name: 1 }).limit(200);
  res.json(users);
}

export async function createUser(req, res) {
  const user = await User.create(req.valid.body);
  res.status(201).json(user);
}

export async function getUser(req, res) {
  res.json(await findUserOr404(req.valid.params.id));
}

export async function updateUser(req, res) {
  const user = await User.findByIdAndUpdate(req.valid.params.id, req.valid.body, {
    new: true,
    runValidators: true,
  });
  if (!user) throw ApiError.notFound('User not found');
  res.json(user);
}

export async function getBalances(req, res) {
  const { id } = req.valid.params;
  await findUserOr404(id);
  res.json(await getUserBalances(id));
}

/** All of a user's expenses, or only those shared with one friend (`?with=<userId>`). */
export async function getUserExpenses(req, res) {
  const { id } = req.valid.params;
  const { with: friendId, page, limit } = req.valid.query;
  await findUserOr404(id);

  const involves = (userId) => ({ $or: [{ paidBy: userId }, { 'splits.user': userId }] });
  const filter = friendId ? { $and: [involves(id), involves(friendId)] } : involves(id);

  const [items, total] = await Promise.all([
    Expense.find(filter)
      .sort({ date: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(EXPENSE_POPULATE),
    Expense.countDocuments(filter),
  ]);
  res.json({ items, total, page, limit });
}

export async function getUserGroups(req, res) {
  const { id } = req.valid.params;
  await findUserOr404(id);
  const groups = await Group.find({ members: id }).sort({ updatedAt: -1 }).populate('members', 'name email');
  res.json(groups);
}

export async function getNotifications(req, res) {
  const { id } = req.valid.params;
  await findUserOr404(id);
  const [items, unread] = await Promise.all([
    Notification.find({ user: id }).sort({ createdAt: -1 }).limit(50),
    Notification.countDocuments({ user: id, read: false }),
  ]);
  res.json({ items, unread });
}

export async function markAllNotificationsRead(req, res) {
  const { id } = req.valid.params;
  await findUserOr404(id);
  const result = await Notification.updateMany({ user: id, read: false }, { read: true });
  res.json({ updated: result.modifiedCount });
}
