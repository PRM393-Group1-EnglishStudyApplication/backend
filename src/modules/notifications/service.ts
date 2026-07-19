import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { toObjectId } from '../../utils/mongo.js';
import { UserModel } from '../auth/model.js';
import { PracticeAttemptModel } from '../practice/model.js';
import { UserExerciseAnswerModel, UserProgressModel } from '../progress/model.js';
import {
  DeviceTokenModel,
  NotificationLogModel,
  ReminderSettingModel,
  type DevicePlatform,
  type IReminderSetting,
} from './model.js';
import { buildReminderMessage, isReminderDue, localDayRangeUtc } from './reminder.js';
import { STUDY_REMINDER_CHANNEL, sendPush } from './provider.js';

// Loai thong bao gui kem trong data payload (FR-6). Client switch theo field nay.
export const NOTIFICATION_TYPE_STREAK = 'streak_reminder';

export interface SendOptions {
  type?: string;
  // Cac cap key/value them vao data payload. FCM bat buoc value la string.
  data?: Record<string, string>;
}

// Dang ky token thiet bi (upsert theo token)
export function registerDeviceToken(userId: string, token: string, platform: DevicePlatform) {
  return DeviceTokenModel.findOneAndUpdate(
    { token },
    { user_id: toObjectId(userId, 'userId'), token, platform },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

export async function removeDeviceToken(userId: string, token: string) {
  await DeviceTokenModel.deleteOne({ user_id: toObjectId(userId, 'userId'), token });
  return { token, removed: true };
}

// Lay (hoac tao mac dinh) cau hinh nhac hoc
export function getReminderSetting(userId: string) {
  return ReminderSettingModel.findOneAndUpdate(
    { user_id: toObjectId(userId, 'userId') },
    { $setOnInsert: { enabled: true, time: '19:00', days: [], tz_offset_minutes: 0 } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

export function updateReminderSetting(userId: string, payload: Partial<IReminderSetting>) {
  return ReminderSettingModel.findOneAndUpdate(
    { user_id: toObjectId(userId, 'userId') },
    // Xoa last_sent_at moi lan doi cai dat: neu khong, user vua nhan nhac roi doi gio
    // sang vai phut sau se bi coi la "da gui hom nay" va khong nhan duoc gi.
    { ...payload, last_sent_at: null, updated_at: new Date() },
    { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true }
  );
}

export function listMyNotifications(userId: string, limit = 50) {
  return NotificationLogModel.find({ user_id: toObjectId(userId, 'userId') })
    .sort({ created_at: -1 })
    .limit(limit)
    .lean();
}

// FR-9: user da hoc trong ngay (theo lich dia phuong cua ho) thi khong nhac nua.
// Xet ca 3 nguon: hoan thanh lesson, tra loi bai tap le, va lam practice.
export async function hasStudiedToday(
  userId: string,
  now: Date,
  tzOffsetMinutes?: number | null
): Promise<boolean> {
  const userObjectId = toObjectId(userId, 'userId');
  const { start, end } = localDayRangeUtc(now, tzOffsetMinutes);
  const range = { $gte: start, $lt: end };

  const [lessonDone, answered, practiced] = await Promise.all([
    UserProgressModel.exists({ user_id: userObjectId, completed_at: range }),
    UserExerciseAnswerModel.exists({ user_id: userObjectId, answered_at: range }),
    PracticeAttemptModel.exists({ user_id: userObjectId, created_at: range }),
  ]);

  return Boolean(lessonDone || answered || practiced);
}

// Gui thong bao toi tat ca thiet bi cua 1 user, co ghi log.
// Token bi FCM bao chet se bi xoa luon khoi DB (FR-11).
export async function sendNotificationToUser(
  userId: string,
  title: string,
  body: string,
  options: SendOptions = {}
) {
  const userObjectId = toObjectId(userId, 'userId');
  const tokens = await DeviceTokenModel.find({ user_id: userObjectId }).lean();

  const type = options.type ?? 'general';
  const data: Record<string, string> = { type, ...(options.data ?? {}) };

  const results = [];
  const staleTokens: string[] = [];

  for (const device of tokens) {
    const result = await sendPush({
      token: device.token,
      title,
      body,
      data,
      androidChannelId: STUDY_REMINDER_CHANNEL,
    });
    if (result.tokenInvalid) {
      staleTokens.push(device.token);
    }
    await NotificationLogModel.create({
      user_id: userObjectId,
      title,
      body,
      type,
      provider: result.provider,
      success: result.success,
    });
    results.push({ token: device.token, ...result });
  }

  if (staleTokens.length > 0) {
    await DeviceTokenModel.deleteMany({ token: { $in: staleTokens } });
    logger.info(`[notifications] da don ${staleTokens.length} token chet.`);
  }

  return {
    sent: results.filter((item) => item.success).length,
    failed: results.filter((item) => !item.success).length,
    removedTokens: staleTokens.length,
    results,
  };
}

// Quet tat ca cau hinh dang bat, gui nhac cho user den gio (chay dinh ky)
export async function dispatchDueReminders(now = new Date()) {
  const settings = await ReminderSettingModel.find({ enabled: true }).lean();
  let dispatched = 0;
  let skipped = 0;

  for (const setting of settings) {
    if (!isReminderDue(setting, now)) {
      continue;
    }

    const userId = setting.user_id.toString();

    // Danh dau da xu ly trong ngay truoc khi gui: neu sau do gui loi thi cung khong
    // spam lai moi phut trong cua so, user chi mat 1 lan nhac.
    await ReminderSettingModel.updateOne({ _id: setting._id }, { last_sent_at: now });

    if (await hasStudiedToday(userId, now, setting.tz_offset_minutes)) {
      skipped += 1;
      continue;
    }

    const user = await UserModel.findById(setting.user_id).select('streak_count full_name').lean();
    const message = buildReminderMessage(user?.streak_count ?? 0, user?.full_name);

    await sendNotificationToUser(userId, message.title, message.body, {
      type: NOTIFICATION_TYPE_STREAK,
      data: { route: 'learn', lesson_id: '' },
    });
    dispatched += 1;
  }

  if (dispatched > 0 || skipped > 0) {
    logger.info(`[notifications] da gui ${dispatched} nhac hoc, bo qua ${skipped} (da hoc hom nay).`);
  }
  return { dispatched, skipped };
}

let schedulerTimer: NodeJS.Timeout | null = null;

// Bo lap lich chay moi phut (chi bat khi NOTIFICATIONS_SCHEDULER_ENABLED=true)
export function startReminderScheduler(): void {
  if (!env.notifications.schedulerEnabled) {
    return;
  }
  if (schedulerTimer) {
    return;
  }
  schedulerTimer = setInterval(() => {
    dispatchDueReminders().catch((error) => logger.error(error));
  }, 60_000);
  logger.info('Reminder scheduler started (moi 60s)');
}

export function stopReminderScheduler(): void {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}
