import type { Types } from 'mongoose';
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

function sameDays(a: number[], b: number[]): boolean {
  if (a.length !== b.length) {
    return false;
  }
  const sortedB = [...b].sort();
  return [...a].sort().every((day, index) => day === sortedB[index]);
}

// Lich co thuc su doi khong. Chi khi doi that moi duoc mo lai cua so gui trong ngay.
function scheduleChanged(
  current: IReminderSetting | null,
  payload: Partial<IReminderSetting>
): boolean {
  if (!current) {
    return true;
  }
  if (payload.time !== undefined && payload.time !== current.time) {
    return true;
  }
  if (
    payload.tz_offset_minutes !== undefined &&
    payload.tz_offset_minutes !== current.tz_offset_minutes
  ) {
    return true;
  }
  if (payload.days !== undefined && !sameDays(payload.days, current.days)) {
    return true;
  }
  // Bat lai sau khi tat thi coi nhu lich moi; tat di thi khong can lam gi.
  return payload.enabled === true && current.enabled === false;
}

export async function updateReminderSetting(userId: string, payload: Partial<IReminderSetting>) {
  const filter = { user_id: toObjectId(userId, 'userId') };
  const current = await ReminderSettingModel.findOne(filter).lean();

  const update: Record<string, unknown> = { ...payload, updated_at: new Date() };
  // Doi gio sang vai phut sau khi hom nay da nhac roi thi van phai nhac duoc ->
  // xoa last_sent_at. Nhung chi khi lich doi that: app dong bo lai dung gia tri cu
  // (xay ra moi lan mo man cai dat) ma cung xoa thi user an mot push trung ngay sau do.
  if (scheduleChanged(current, payload)) {
    update.last_sent_at = null;
  }

  return ReminderSettingModel.findOneAndUpdate(filter, update, {
    upsert: true,
    new: true,
    setDefaultsOnInsert: true,
    runValidators: true,
  });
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
    results.push({ token: device.token, ...result });
  }

  if (staleTokens.length > 0) {
    await DeviceTokenModel.deleteMany({ token: { $in: staleTokens } });
    logger.info(`[notifications] da don ${staleTokens.length} token chet.`);
  }

  const sent = results.filter((item) => item.success).length;

  // Mot ban ghi cho moi lan gui, khong phai moi thiet bi: GET /api/notifications/me
  // la lich su thong bao cua user - ho khong can thay cung mot loi nhac lap lai
  // theo so may dang dang nhap. Chi tiet tung thiet bi tra ve trong `results`.
  if (results.length > 0) {
    await NotificationLogModel.create({
      user_id: userObjectId,
      title,
      body,
      type,
      provider: results[0].provider,
      success: sent > 0,
    });
  }

  return {
    sent,
    failed: results.length - sent,
    removedTokens: staleTokens.length,
    results,
  };
}

function markReminderSent(settingId: Types.ObjectId, now: Date) {
  return ReminderSettingModel.updateOne({ _id: settingId }, { last_sent_at: now });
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

    try {
      if (await hasStudiedToday(userId, now, setting.tz_offset_minutes)) {
        // Danh dau da xu ly de khong hoi lai DB moi phut trong suot cua so.
        await markReminderSent(setting._id, now);
        skipped += 1;
        continue;
      }

      const user = await UserModel.findById(setting.user_id)
        .select('streak_count full_name')
        .lean();
      const message = buildReminderMessage(user?.streak_count ?? 0, user?.full_name);

      const result = await sendNotificationToUser(userId, message.title, message.body, {
        type: NOTIFICATION_TYPE_STREAK,
        data: { route: 'learn', lesson_id: '' },
      });

      if (result.results.length === 0) {
        // Chua co thiet bi nao dang ky. Khong danh dau da gui de cac tick con lai
        // trong cua so van con co hoi, phong khi user vua mo app va dang ky token.
        continue;
      }

      await markReminderSent(setting._id, now);
      dispatched += 1;
    } catch (error) {
      // Mot user loi khong duoc lam mat luot nhac cua nhung user con lai trong tick nay.
      logger.error(
        `[notifications] gui nhac that bai cho user ${userId}: ${(error as Error).message}`
      );
    }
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
