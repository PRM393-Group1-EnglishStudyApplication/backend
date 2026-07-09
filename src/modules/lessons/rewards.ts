import { type Types } from 'mongoose';
import { toObjectId } from '../../utils/mongo.js';
import { UserModel } from '../auth/model.js';
import { LeaderboardModel } from '../leaderboard/model.js';
import { getWeekStartDate } from '../../utils/mongo.js';
import { AchievementModel, UserAchievementModel } from '../achievements/model.js';

export async function awardXpAndCollectAchievements(
  userId: string | Types.ObjectId,
  earnedXp: number
): Promise<unknown[]> {
  const userObjectId = toObjectId(userId.toString());
  const updatedUser = await UserModel.findByIdAndUpdate(
    userObjectId,
    { $inc: { total_xp: earnedXp } },
    { new: true, runValidators: true }
  );

  await LeaderboardModel.findOneAndUpdate(
    { user_id: userObjectId, week_start_date: getWeekStartDate() },
    { $inc: { xp: earnedXp } },
    { upsert: true, new: true, runValidators: true }
  );

  const unlockedAchievements: unknown[] = [];
  if (updatedUser) {
    const achievements = await AchievementModel.find({
      required_xp: { $lte: updatedUser.total_xp },
    }).lean();

    for (const achievement of achievements) {
      const exists = await UserAchievementModel.exists({
        user_id: userObjectId,
        achievement_id: achievement._id,
      });
      if (!exists) {
        await UserAchievementModel.create({
          user_id: userObjectId,
          achievement_id: achievement._id,
          unlocked_at: new Date(),
        });
        unlockedAchievements.push(achievement);
      }
    }
  }
  return unlockedAchievements;
}
