import { Notification } from '../models/index.js';
import { idOf, uniqueIds } from '../utils/ids.js';

/** Users affected by an expense: the payer and everyone with a share. */
export function involvedUsers(expense) {
  return uniqueIds([expense.paidBy, ...expense.splits.map((s) => s.user)]);
}

/**
 * Notifies `recipients` (minus whoever performed the action). Notifications are a side
 * effect: a failure here is logged but never fails the request that triggered it.
 */
export async function notify(recipients, { type, message, expense, group }, actorId) {
  const actor = idOf(actorId);
  const users = uniqueIds(recipients).filter((id) => id !== actor);
  if (users.length === 0) return;

  try {
    await Notification.insertMany(
      users.map((user) => ({ user, type, message, expense: idOf(expense), group: idOf(group) })),
    );
  } catch (error) {
    console.error('Failed to create notifications', error);
  }
}
