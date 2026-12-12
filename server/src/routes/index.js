import { Router } from 'express';
import mongoose from 'mongoose';
import * as expenses from '../controllers/expenseController.js';
import * as groups from '../controllers/groupController.js';
import * as notifications from '../controllers/notificationController.js';
import * as settlements from '../controllers/settlementController.js';
import * as users from '../controllers/userController.js';
import { currentUser } from '../middleware/currentUser.js';
import { validate } from '../middleware/validate.js';
import * as s from '../validators/schemas.js';

const byId = { params: s.idParams };

export const api = Router();

api.get('/health', (_req, res) => {
  res.json({ status: 'ok', db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' });
});

api.use(currentUser);

// Users
api.get('/users', validate({ query: s.listUsersQuery }), users.listUsers);
api.post('/users', validate({ body: s.createUserBody }), users.createUser);
api.get('/users/:id', validate(byId), users.getUser);
api.patch('/users/:id', validate({ ...byId, body: s.updateUserBody }), users.updateUser);
api.get('/users/:id/balances', validate(byId), users.getBalances);
api.get('/users/:id/expenses', validate({ ...byId, query: s.userExpensesQuery }), users.getUserExpenses);
api.get('/users/:id/groups', validate(byId), users.getUserGroups);
api.get('/users/:id/notifications', validate(byId), users.getNotifications);
api.post('/users/:id/notifications/read-all', validate(byId), users.markAllNotificationsRead);

// Groups
api.get('/groups', validate({ query: s.listGroupsQuery }), groups.listGroups);
api.post('/groups', validate({ body: s.createGroupBody }), groups.createGroup);
api.get('/groups/:id', validate(byId), groups.getGroup);
api.patch('/groups/:id', validate({ ...byId, body: s.updateGroupBody }), groups.updateGroup);
api.post('/groups/:id/members', validate({ ...byId, body: s.addMembersBody }), groups.addMembers);
api.delete('/groups/:id/members/:userId', validate({ params: s.memberParams }), groups.removeMember);
api.get('/groups/:id/users', validate(byId), groups.getGroupUsers);
api.get('/groups/:id/expenses', validate({ ...byId, query: s.pagination }), groups.getGroupExpenses);
api.get('/groups/:id/settlements', validate(byId), groups.getGroupSettlements);
api.get('/groups/:id/balances', validate(byId), groups.getBalances);
api.get('/groups/:id/payment-graph', validate(byId), groups.getPaymentGraph);
api.get('/groups/:id/summary', validate(byId), groups.getGroupSummary);

// Expenses
api.post('/expenses', validate({ body: s.expenseBody }), expenses.createExpense);
api.get('/expenses/:id', validate(byId), expenses.getExpense);
api.put('/expenses/:id', validate({ ...byId, body: s.updateExpenseBody }), expenses.updateExpense);
api.delete('/expenses/:id', validate(byId), expenses.deleteExpense);
api.post('/expenses/:id/settle', validate(byId), expenses.settleExpense);

// Settlements (payments between users)
api.get('/settlements', validate({ query: s.listSettlementsQuery }), settlements.listSettlements);
api.post('/settlements', validate({ body: s.createSettlementBody }), settlements.createSettlement);
api.delete('/settlements/:id', validate(byId), settlements.deleteSettlement);

// Notifications
api.patch('/notifications/:id/read', validate(byId), notifications.markNotificationRead);
