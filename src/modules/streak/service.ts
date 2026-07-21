import { type Types } from 'mongoose';
import { toObjectId } from '../../utils/mongo.js';
import { UserModel, type UserDocument } from '../auth/model.js';
import { ReminderSettingModel } from '../notifications/model.js';
import { localDayRangeUtc, normalizeTzOffset } from '../notifications/reminder.js';

const DAY_MS = 24 * 60 * 60_000;

async function getUserTzOffset(userId: Types.ObjectId): Promise<number> {
  const setting = await ReminderSettingModel.findOne({ user_id: userId })
    .select('tz_offset_minutes')
    .lean();
  return normalizeTzOffset(setting?.tz_offset_minutes);
}

function streakDayRanges(now: Date, tzOffsetMinutes: number) {
  const today = localDayRangeUtc(now, tzOffsetMinutes);
  return {
    today,
    yesterdayStart: new Date(today.start.getTime() - DAY_MS),
  };
}

export async function recordLessonCompletion(
  userId: string | Types.ObjectId,
  now = new Date()
): Promise<number> {
  const userObjectId = toObjectId(userId.toString());
  const tzOffset = await getUserTzOffset(userObjectId);
  const { today, yesterdayStart } = streakDayRanges(now, tzOffset);

  const alreadyRecorded = await UserModel.findOne({
    _id: userObjectId,
    last_streak_at: { $gte: today.start, $lt: today.end },
  })
    .select('streak_count')
    .lean();
  if (alreadyRecorded) {
    return alreadyRecorded.streak_count;
  }

  const continued = await UserModel.findOneAndUpdate(
    {
      _id: userObjectId,
      last_streak_at: { $gte: yesterdayStart, $lt: today.start },
    },
    {
      $inc: { streak_count: 1 },
      $set: { last_streak_at: now },
    },
    { new: true, runValidators: true }
  );
  if (continued) {
    return continued.streak_count;
  }

  const restarted = await UserModel.findOneAndUpdate(
    {
      _id: userObjectId,
      $or: [
        { last_streak_at: { $exists: false } },
        { last_streak_at: { $lt: yesterdayStart } },
        { last_streak_at: { $gte: today.end } },
      ],
    },
    {
      $set: {
        streak_count: 1,
        last_streak_at: now,
      },
    },
    { new: true, runValidators: true }
  );
  if (restarted) {
    return restarted.streak_count;
  }

  // Mot request song song co the da ghi streak cua ngay hom nay truoc request nay.
  const current = await UserModel.findById(userObjectId).select('streak_count').lean();
  return current?.streak_count ?? 0;
}

export async function refreshExpiredStreak(
  userId: string | Types.ObjectId,
  now = new Date()
): Promise<UserDocument | null> {
  const userObjectId = toObjectId(userId.toString());
  const tzOffset = await getUserTzOffset(userObjectId);
  const { today, yesterdayStart } = streakDayRanges(now, tzOffset);

  await UserModel.updateOne(
    {
      _id: userObjectId,
      streak_count: { $gt: 0 },
      $or: [
        { last_streak_at: { $lt: yesterdayStart } },
        { last_streak_at: { $gte: today.end } },
      ],
    },
    { $set: { streak_count: 0 } }
  );

  return UserModel.findById(userObjectId);
}
