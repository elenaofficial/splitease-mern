import mongoose from 'mongoose';
import { toJSONPlugin } from './plugins/toJSON.js';

/** A cash payment `from` one user `to` another (the design's PaymentNode, once recorded). */
const settlementSchema = new mongoose.Schema(
  {
    from: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    to: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    amount: {
      type: Number,
      required: true,
      min: 1,
      validate: { validator: Number.isInteger, message: 'amount must be an integer (minor currency units)' },
    },
    currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', default: null },
    note: { type: String, trim: true, maxlength: 200 },
    date: { type: Date, default: Date.now },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

settlementSchema.index({ group: 1, date: -1 });
settlementSchema.index({ from: 1 });
settlementSchema.index({ to: 1 });
settlementSchema.plugin(toJSONPlugin);

export const Settlement = mongoose.model('Settlement', settlementSchema);
