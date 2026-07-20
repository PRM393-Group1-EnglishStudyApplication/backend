import { sendSuccess } from '../../utils/ApiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { toSafeUser } from './model.js';
import { refreshExpiredStreak } from '../streak/service.js';

export const me = asyncHandler(async (req, res) => {
  const user = await refreshExpiredStreak(req.user!._id);
  return sendSuccess(res, toSafeUser(user ?? req.user!), 'Success');
});
