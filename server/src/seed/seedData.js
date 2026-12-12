import { config } from '../config/env.js';
import { Expense, Group, Notification, Settlement, User } from '../models/index.js';
import { computeSplits } from '../services/splitService.js';

const daysAgo = (n) => new Date(Date.now() - n * 24 * 60 * 60 * 1000);

/** Replaces all data with a small, realistic demo dataset. */
export async function seedDatabase() {
  await Promise.all([
    User.deleteMany({}),
    Group.deleteMany({}),
    Expense.deleteMany({}),
    Settlement.deleteMany({}),
    Notification.deleteMany({}),
  ]);

  const [asha, rahul, priya, vikram] = await User.create([
    { name: 'Asha Rao', email: 'asha@example.com', bio: 'Keeps the receipts' },
    { name: 'Rahul Mehta', email: 'rahul@example.com' },
    { name: 'Priya Nair', email: 'priya@example.com' },
    { name: 'Vikram Singh', email: 'vikram@example.com' },
  ]);

  const [goa, flat] = await Group.create([
    {
      title: 'Goa Trip',
      description: 'Long weekend in December',
      members: [asha._id, rahul._id, priya._id, vikram._id],
      createdBy: asha._id,
    },
    { title: 'Flat 302', description: 'Rent and utilities', members: [asha._id, priya._id], createdBy: priya._id },
  ]);

  const expense = (title, amount, paidBy, splitType, participants, extra = {}) => ({
    title,
    amount,
    currency: config.currency,
    paidBy: paidBy._id,
    splitType,
    splits: computeSplits(
      amount,
      splitType,
      participants.map((p) => (p.user ? { ...p, user: p.user._id } : { user: p._id })),
    ),
    createdBy: paidBy._id,
    ...extra,
  });

  const expenses = await Expense.create([
    expense('Villa booking', 2400000, asha, 'EQUAL', [asha, rahul, priya, vikram], { group: goa._id, date: daysAgo(6) }),
    expense('Seafood dinner', 680000, rahul, 'EXACT', [
      { user: asha, amount: 150000 },
      { user: rahul, amount: 200000 },
      { user: priya, amount: 150000 },
      { user: vikram, amount: 180000 },
    ], { group: goa._id, date: daysAgo(5) }),
    expense('Scooter rental', 300000, vikram, 'PERCENTAGE', [
      { user: rahul, percent: 50 },
      { user: vikram, percent: 50 },
    ], { group: goa._id, date: daysAgo(4) }),
    expense('December rent', 3000000, priya, 'PERCENTAGE', [
      { user: asha, percent: 40 },
      { user: priya, percent: 60 },
    ], { group: flat._id, date: daysAgo(10) }),
    expense('Electricity bill', 245050, asha, 'EQUAL', [asha, priya], { group: flat._id, date: daysAgo(3) }),
    expense('Movie tickets', 90000, rahul, 'EQUAL', [asha, rahul, priya], { date: daysAgo(1), notes: 'Outside any group' }),
  ]);

  await Settlement.create({
    from: rahul._id,
    to: asha._id,
    amount: 300000,
    currency: config.currency,
    group: goa._id,
    note: 'UPI transfer',
    date: daysAgo(2),
    createdBy: rahul._id,
  });

  return { users: 4, groups: 2, expenses: expenses.length };
}
