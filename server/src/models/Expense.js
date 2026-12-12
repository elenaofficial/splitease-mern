import mongoose from 'mongoose';
import { toJSONPlugin } from './plugins/toJSON.js';

export const SPLIT_TYPES = Object.freeze(['EQUAL', 'EXACT', 'PERCENTAGE']);

const isInteger = { validator: Number.isInteger, message: '{PATH} must be an integer (minor currency units)' };

/** One participant's share of an expense. Amounts are stored in minor units (paise/cents). */
const splitSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    amount: { type: Number, required: true, min: 0, validate: isInteger },
    percent: { type: Number, min: 0, max: 100 },
  },
  { _id: false },
);

const expenseSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 100 },
    amount: { type: Number, required: true, min: 1, validate: isInteger },
    currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
    paidBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    splitType: { type: String, enum: SPLIT_TYPES, required: true },
    splits: {
      type: [splitSchema],
      validate: [(splits) => splits.length > 0, 'An expense needs at least one participant'],
    },
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', default: null },
    notes: { type: String, trim: true, maxlength: 500 },
    date: { type: Date, default: Date.now },
    isSettled: { type: Boolean, default: false },
    settledAt: { type: Date },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

// Defence in depth: the split service already guarantees this, but never persist shares
// that don't add up to the total.
expenseSchema.pre('validate', function ensureSplitsMatchTotal(next) {
  const total = (this.splits || []).reduce((sum, split) => sum + split.amount, 0);
  if (total !== this.amount) {
    this.invalidate('splits', `Split amounts (${total}) must add up to the expense amount (${this.amount})`);
  }
  next();
});

expenseSchema.index({ group: 1, date: -1 });
expenseSchema.index({ paidBy: 1 });
expenseSchema.index({ 'splits.user': 1 });
expenseSchema.plugin(toJSONPlugin);

export const Expense = mongoose.model('Expense', expenseSchema);
