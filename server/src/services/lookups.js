import { Group, User } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { uniqueIds } from '../utils/ids.js';

export async function findUserOr404(id) {
  const user = await User.findById(id);
  if (!user) throw ApiError.notFound('User not found');
  return user;
}

export async function findGroupOr404(id) {
  const group = await Group.findById(id);
  if (!group) throw ApiError.notFound('Group not found');
  return group;
}

/** Throws 400 listing any ids that don't belong to an existing user. */
export async function ensureUsersExist(ids) {
  const wanted = uniqueIds(ids);
  const found = await User.find({ _id: { $in: wanted } }).select('_id').lean();
  const foundIds = new Set(found.map((u) => String(u._id)));
  const missing = wanted.filter((id) => !foundIds.has(id));
  if (missing.length > 0) {
    throw ApiError.badRequest('Some users do not exist', { missing });
  }
  return wanted;
}

/** Throws 400 if any of `userIds` is not a member of `group`. */
export function ensureMembers(group, userIds, message = 'All users must be members of the group') {
  const members = new Set(group.members.map(String));
  const outsiders = uniqueIds(userIds).filter((id) => !members.has(id));
  if (outsiders.length > 0) {
    throw ApiError.badRequest(message, { outsiders });
  }
}
