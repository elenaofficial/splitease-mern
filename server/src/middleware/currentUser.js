import { User } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { objectId } from '../validators/schemas.js';

/**
 * The design doc keeps authentication out of scope, so the client identifies the acting
 * user with an `X-User-Id` header. It is used for attribution (createdBy) and to avoid
 * notifying people about their own actions. Missing header = anonymous action.
 */
export async function currentUser(req, _res, next) {
  const header = req.get('x-user-id');
  req.currentUser = null;
  if (!header) return next();

  if (!objectId.safeParse(header).success) {
    throw ApiError.badRequest('X-User-Id header is not a valid id');
  }
  const user = await User.findById(header).lean();
  if (!user) throw ApiError.badRequest('X-User-Id header refers to an unknown user');

  req.currentUser = user;
  next();
}
