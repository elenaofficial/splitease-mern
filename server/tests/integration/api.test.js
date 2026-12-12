import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { Expense, Notification, User } from '../../src/models/index.js';

let mongo;
let app;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri('splitease-test'));
  await User.init(); // build the unique email index before duplicate tests
  app = createApp();
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});

beforeEach(async () => {
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.filter((c) => c.collectionName !== 'users').map((c) => c.deleteMany({})));
  await User.deleteMany({});
});

const api = () => request(app);
const createUser = async (name) => {
  const res = await api().post('/api/users').send({ name, email: `${name.toLowerCase()}@test.dev` });
  expect(res.status).toBe(201);
  return res.body;
};
const createGroup = async (actor, members, title = 'Trip') => {
  const res = await api()
    .post('/api/groups')
    .set('X-User-Id', actor.id)
    .send({ title, members: members.map((m) => m.id) });
  expect(res.status).toBe(201);
  return res.body;
};
const addExpense = (actor, body) => api().post('/api/expenses').set('X-User-Id', actor.id).send(body);
const amountFor = (balances, user) => balances.find((b) => b.user.id === user.id)?.amount;

describe('health & routing', () => {
  it('reports health', async () => {
    const res = await api().get('/api/health');
    expect(res.body).toEqual({ status: 'ok', db: 'connected' });
  });

  it('returns JSON 404 for unknown routes', async () => {
    const res = await api().get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.message).toMatch(/not found/);
  });

  it('rejects malformed JSON', async () => {
    const res = await api().post('/api/users').set('Content-Type', 'application/json').send('{"name":');
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/not valid JSON/);
  });
});

describe('users', () => {
  it('creates and fetches a user with a clean JSON shape', async () => {
    const user = await createUser('Asha');
    expect(user).toMatchObject({ name: 'Asha', email: 'asha@test.dev' });
    expect(user.id).toMatch(/^[a-f\d]{24}$/);
    expect(user._id).toBeUndefined();

    const res = await api().get(`/api/users/${user.id}`);
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Asha');
  });

  it('validates input', async () => {
    const res = await api().post('/api/users').send({ name: 'A', email: 'not-an-email' });
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d) => d.path)).toEqual(['name', 'email']);
  });

  it('rejects unknown fields', async () => {
    const res = await api().post('/api/users').send({ name: 'Asha', email: 'a@b.co', isAdmin: true });
    expect(res.status).toBe(400);
  });

  it('returns 409 for a duplicate email (case-insensitive)', async () => {
    await createUser('Asha');
    const res = await api().post('/api/users').send({ name: 'Other', email: 'ASHA@test.dev' });
    expect(res.status).toBe(409);
  });

  it('returns 400 for a malformed id and 404 for a missing one', async () => {
    expect((await api().get('/api/users/123')).status).toBe(400);
    expect((await api().get(`/api/users/${new mongoose.Types.ObjectId()}`)).status).toBe(404);
  });

  it('rejects an unknown X-User-Id', async () => {
    const res = await api().get('/api/users').set('X-User-Id', String(new mongoose.Types.ObjectId()));
    expect(res.status).toBe(400);
  });
});

describe('groups', () => {
  it('adds the creator as a member and notifies the others', async () => {
    const [a, b] = [await createUser('Asha'), await createUser('Bala')];
    const group = await createGroup(a, [b]);
    expect(group.members.map((m) => m.id).sort()).toEqual([a.id, b.id].sort());

    const notes = await api().get(`/api/users/${b.id}/notifications`);
    expect(notes.body.unread).toBe(1);
    expect(notes.body.items[0].type).toBe('ADDED_TO_GROUP');
    expect((await api().get(`/api/users/${a.id}/notifications`)).body.unread).toBe(0);
  });

  it('rejects members that do not exist', async () => {
    const a = await createUser('Asha');
    const res = await api()
      .post('/api/groups')
      .send({ title: 'Trip', members: [a.id, String(new mongoose.Types.ObjectId())] });
    expect(res.status).toBe(400);
    expect(res.body.error.details.missing).toHaveLength(1);
  });

  it('only lets members with a zero balance leave', async () => {
    const [a, b] = [await createUser('Asha'), await createUser('Bala')];
    const group = await createGroup(a, [b]);
    await addExpense(a, {
      title: 'Taxi',
      amount: 1000,
      paidBy: a.id,
      splitType: 'EQUAL',
      participants: [{ user: a.id }, { user: b.id }],
      group: group.id,
    });

    const blocked = await api().delete(`/api/groups/${group.id}/members/${b.id}`);
    expect(blocked.status).toBe(409);

    await api().post('/api/settlements').send({ from: b.id, to: a.id, amount: 500, group: group.id });
    const ok = await api().delete(`/api/groups/${group.id}/members/${b.id}`);
    expect(ok.status).toBe(200);
    expect(ok.body.members.map((m) => m.id)).toEqual([a.id]);
  });
});

describe('expenses, balances and settling up', () => {
  let a, b, c, group;

  beforeEach(async () => {
    [a, b, c] = [await createUser('Asha'), await createUser('Bala'), await createUser('Chen')];
    group = await createGroup(a, [b, c]);
  });

  it('creates an EQUAL expense with exact shares and updates group balances', async () => {
    const res = await addExpense(a, {
      title: 'Dinner',
      amount: 1000,
      paidBy: a.id,
      splitType: 'EQUAL',
      participants: [{ user: a.id }, { user: b.id }, { user: c.id }],
      group: group.id,
    });
    expect(res.status).toBe(201);
    expect(res.body.splits.map((s) => s.amount)).toEqual([334, 333, 333]);
    expect(res.body.paidBy).toMatchObject({ id: a.id, name: 'Asha' });
    expect(res.body.version).toBe(0);

    const { body } = await api().get(`/api/groups/${group.id}/balances`);
    expect(amountFor(body.balances, a)).toBe(666);
    expect(amountFor(body.balances, b)).toBe(-333);
    expect(amountFor(body.balances, c)).toBe(-333);
    expect(body.payments).toHaveLength(2);
  });

  it('rejects EXACT shares that do not add up and payers outside the group', async () => {
    const bad = await addExpense(a, {
      title: 'Hotel',
      amount: 1000,
      paidBy: a.id,
      splitType: 'EXACT',
      participants: [
        { user: a.id, amount: 500 },
        { user: b.id, amount: 400 },
      ],
      group: group.id,
    });
    expect(bad.status).toBe(400);
    expect(bad.body.error.details).toEqual({ expected: 1000, actual: 900 });

    const outsider = await createUser('Dev');
    const res = await addExpense(a, {
      title: 'Hotel',
      amount: 1000,
      paidBy: outsider.id,
      splitType: 'EQUAL',
      participants: [{ user: a.id }],
      group: group.id,
    });
    expect(res.status).toBe(400);
    expect(res.body.error.details.outsiders).toEqual([outsider.id]);
    expect(await Expense.countDocuments()).toBe(0);
  });

  it('rejects decimal amounts (money is in minor units)', async () => {
    const res = await addExpense(a, {
      title: 'Coffee',
      amount: 10.5,
      paidBy: a.id,
      splitType: 'EQUAL',
      participants: [{ user: a.id }],
    });
    expect(res.status).toBe(400);
  });

  it('simplifies a chain of debts in the payment graph', async () => {
    // b owes a 500, c owes b 500 => c should pay a directly
    await addExpense(a, {
      title: 'Tickets',
      amount: 500,
      paidBy: a.id,
      splitType: 'EXACT',
      participants: [{ user: b.id, amount: 500 }],
      group: group.id,
    });
    await addExpense(b, {
      title: 'Snacks',
      amount: 500,
      paidBy: b.id,
      splitType: 'EXACT',
      participants: [{ user: c.id, amount: 500 }],
      group: group.id,
    });

    const { body } = await api().get(`/api/groups/${group.id}/payment-graph`);
    expect(body.payments).toEqual([{ from: expect.objectContaining({ id: c.id }), to: expect.objectContaining({ id: a.id }), amount: 500 }]);
  });

  it('edits with optimistic concurrency and rejects stale versions', async () => {
    const created = (
      await addExpense(a, {
        title: 'Fuel',
        amount: 900,
        paidBy: a.id,
        splitType: 'EQUAL',
        participants: [{ user: a.id }, { user: b.id }, { user: c.id }],
        group: group.id,
      })
    ).body;

    const edit = {
      title: 'Fuel + tolls',
      amount: 1200,
      paidBy: a.id,
      splitType: 'PERCENTAGE',
      participants: [
        { user: b.id, percent: 50 },
        { user: c.id, percent: 50 },
      ],
      group: group.id,
      version: created.version,
    };

    const first = await api().put(`/api/expenses/${created.id}`).set('X-User-Id', a.id).send(edit);
    expect(first.status).toBe(200);
    expect(first.body.version).toBe(1);
    expect(first.body.splits.map((s) => s.amount)).toEqual([600, 600]);

    const stale = await api().put(`/api/expenses/${created.id}`).send({ ...edit, title: 'Lost update' });
    expect(stale.status).toBe(409);
    expect(stale.body.error.details.currentVersion).toBe(1);
    expect((await Expense.findById(created.id)).title).toBe('Fuel + tolls');
  });

  it('settles an expense, removing it from balances and blocking edits', async () => {
    const created = (
      await addExpense(a, {
        title: 'Groceries',
        amount: 600,
        paidBy: a.id,
        splitType: 'EQUAL',
        participants: [{ user: a.id }, { user: b.id }],
      })
    ).body;

    const settled = await api().post(`/api/expenses/${created.id}/settle`);
    expect(settled.status).toBe(200);
    expect(settled.body.isSettled).toBe(true);

    const again = await api().post(`/api/expenses/${created.id}/settle`);
    expect(again.status).toBe(409);

    const edit = await api()
      .put(`/api/expenses/${created.id}`)
      .send({ title: 'x', amount: 100, paidBy: a.id, splitType: 'EQUAL', participants: [{ user: a.id }], version: settled.body.version });
    expect(edit.status).toBe(409);

    const balances = await api().get(`/api/users/${a.id}/balances`);
    expect(balances.body.balances).toEqual([]);
  });

  it('tracks pairwise balances across groups and non-group expenses, and payments reduce them', async () => {
    await addExpense(a, {
      title: 'Group dinner',
      amount: 900,
      paidBy: a.id,
      splitType: 'EQUAL',
      participants: [{ user: a.id }, { user: b.id }, { user: c.id }],
      group: group.id,
    });
    await addExpense(b, {
      title: 'Coffee (no group)',
      amount: 200,
      paidBy: b.id,
      splitType: 'EQUAL',
      participants: [{ user: a.id }, { user: b.id }],
    });

    let res = await api().get(`/api/users/${a.id}/balances`);
    expect(amountFor(res.body.balances, b)).toBe(200); // 300 owed - 100 owing
    expect(amountFor(res.body.balances, c)).toBe(300);
    expect(res.body.summary).toEqual({ owed: 500, owes: 0, net: 500 });

    const pay = await api().post('/api/settlements').set('X-User-Id', b.id).send({ from: b.id, to: a.id, amount: 200 });
    expect(pay.status).toBe(201);

    res = await api().get(`/api/users/${a.id}/balances`);
    expect(amountFor(res.body.balances, b)).toBeUndefined();

    const shared = await api().get(`/api/users/${a.id}/expenses?with=${b.id}`);
    expect(shared.body.total).toBe(2);
  });

  // Found while reviewing Code0's balance audit: the ledger sums `amount` regardless of
  // `currency`, so a USD expense would be silently added to INR balances.
  it('rejects a currency other than the configured one', async () => {
    const expense = await addExpense(a, {
      title: 'Duty free',
      amount: 5000,
      currency: 'USD',
      paidBy: a.id,
      splitType: 'EQUAL',
      participants: [{ user: a.id }, { user: b.id }],
    });
    expect(expense.status).toBe(400);
    expect(expense.body.error.message).toMatch(/Only INR/);

    const payment = await api().post('/api/settlements').send({ from: b.id, to: a.id, amount: 100, currency: 'EUR' });
    expect(payment.status).toBe(400);
    expect(await Expense.countDocuments()).toBe(0);
  });

  it('supports partial payments, and an overpayment flips who owes whom', async () => {
    await addExpense(a, {
      title: 'Dinner',
      amount: 1000,
      paidBy: a.id,
      splitType: 'EQUAL',
      participants: [{ user: a.id }, { user: b.id }],
    });
    await api().post('/api/settlements').send({ from: b.id, to: a.id, amount: 200 });
    let res = await api().get(`/api/users/${a.id}/balances`);
    expect(amountFor(res.body.balances, b)).toBe(300);

    await api().post('/api/settlements').send({ from: b.id, to: a.id, amount: 400 });
    res = await api().get(`/api/users/${a.id}/balances`);
    expect(amountFor(res.body.balances, b)).toBe(-100); // a now owes b the 100 overpaid
  });

  // Endpoint generated by Code0; these tests were added during review.
  it('summarises group spend, expense count and top payer', async () => {
    let res = await api().get(`/api/groups/${group.id}/summary`);
    expect(res.body).toEqual({ totalSpend: 0, totalExpenses: 0, topPayer: null, topPayerAmount: 0 });

    const everyone = [{ user: a.id }, { user: b.id }, { user: c.id }];
    await addExpense(a, { title: 'Hotel', amount: 900, paidBy: a.id, splitType: 'EQUAL', participants: everyone, group: group.id });
    await addExpense(b, { title: 'Taxi', amount: 600, paidBy: b.id, splitType: 'EQUAL', participants: everyone, group: group.id });
    await addExpense(b, { title: 'Lunch', amount: 600, paidBy: b.id, splitType: 'EQUAL', participants: everyone, group: group.id });
    await addExpense(a, { title: 'Not in group', amount: 5000, paidBy: a.id, splitType: 'EQUAL', participants: [{ user: a.id }, { user: b.id }] });

    res = await api().get(`/api/groups/${group.id}/summary`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ totalSpend: 2100, totalExpenses: 3, topPayerAmount: 1200 });
    expect(res.body.topPayer).toMatchObject({ id: b.id, name: 'Bala' });

    expect((await api().get(`/api/groups/${new mongoose.Types.ObjectId()}/summary`)).status).toBe(404);
  });

  it('rejects paying yourself', async () => {
    const res = await api().post('/api/settlements').send({ from: a.id, to: a.id, amount: 100 });
    expect(res.status).toBe(400);
  });

  it('notifies involved users (not the actor) on create, update and delete', async () => {
    await Notification.deleteMany({});
    const created = (
      await addExpense(a, {
        title: 'Cab',
        amount: 400,
        paidBy: a.id,
        splitType: 'EQUAL',
        participants: [{ user: a.id }, { user: b.id }],
      })
    ).body;
    await api()
      .put(`/api/expenses/${created.id}`)
      .set('X-User-Id', a.id)
      .send({ title: 'Cab', amount: 500, paidBy: a.id, splitType: 'EQUAL', participants: [{ user: a.id }, { user: b.id }], version: 0 });
    const del = await api().delete(`/api/expenses/${created.id}`).set('X-User-Id', a.id);
    expect(del.status).toBe(204);

    const types = (await Notification.find({ user: b.id }).sort({ createdAt: 1 })).map((n) => n.type);
    expect(types).toEqual(['EXPENSE_CREATED', 'EXPENSE_UPDATED', 'EXPENSE_DELETED']);
    expect(await Notification.countDocuments({ user: a.id })).toBe(0);
    expect((await api().get(`/api/expenses/${created.id}`)).status).toBe(404);
  });
});
