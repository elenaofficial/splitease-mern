import mongoose from 'mongoose';
import { toJSONPlugin } from './plugins/toJSON.js';

const groupSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 300 },
    imageUri: { type: String, trim: true },
    members: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      validate: [(members) => members.length > 0, 'A group needs at least one member'],
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

groupSchema.index({ members: 1 });
groupSchema.plugin(toJSONPlugin);

export const Group = mongoose.model('Group', groupSchema);
