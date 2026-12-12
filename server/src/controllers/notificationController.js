import { Notification } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';

export async function markNotificationRead(req, res) {
  const notification = await Notification.findByIdAndUpdate(req.valid.params.id, { read: true }, { new: true });
  if (!notification) throw ApiError.notFound('Notification not found');
  res.json(notification);
}
