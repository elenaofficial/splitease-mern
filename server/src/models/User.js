import mongoose from 'mongoose';
import { toJSONPlugin } from './plugins/toJSON.js';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Invalid email address'],
    },
    phone: { type: String, trim: true },
    bio: { type: String, trim: true, maxlength: 200 },
    imageUri: { type: String, trim: true },
  },
  { timestamps: true },
);

userSchema.plugin(toJSONPlugin);

export const User = mongoose.model('User', userSchema);
