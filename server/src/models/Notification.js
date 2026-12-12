import mongoose from 'mongoose';
import { toJSONPlugin } from './plugins/toJSON.js';

export const NOTIFICATION_TYPES = Object.freeze([
  'EXPENSE_CREATED',
  'EXPENSE_UPDATED',
  'EXPENSE_DELETED',
  'EXPENSE_SETTLED',
  'PAYMENT_RECORDED',
  'ADDED_TO_GROUP',
]);

const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    message: { type: String, required: true, maxlength: 300 },
    expense: { type: mongoose.Schema.Types.ObjectId, ref: 'Expense' },
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group' },
    read: { type: Boolean, default: false },
  },
  { timestamps: true },
);

notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.plugin(toJSONPlugin);

export const Notification = mongoose.model('Notification', notificationSchema);
